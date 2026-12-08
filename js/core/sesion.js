/* ============================================================================
   SESIÓN Y CUENTAS  ·  js/core/sesion.js
   ----------------------------------------------------------------------------
   Sesion.actual()                  → Promise con el usuario { u, n, r } o null
                                      (r = "admin" | "cliente")
   Sesion.entrar(usuario, clave)    → inicia sesión (lanza Error con mensaje claro)
   Sesion.registrar(nombre, usuario, clave)
   Sesion.salir()
   Sesion.cambiarClave(actual, nueva)
   Sesion.registroPermitido()       → ¿se pueden crear cuentas nuevas?
   Sesion.esAdmin(usuario)

   · Servidor: cuentas reales en la base de datos (contraseñas con bcrypt,
     sesión con cookie httponly y token CSRF). Ver api/auth.php.
   · Local / claude.ai: cuentas de PRUEBA guardadas en este navegador. Sirven
     para probar la tienda; cualquiera que lea el código puede ver cómo
     funcionan, así que no las uses para nada privado.
     Administrador de prueba: Admin / Admin123.

   Depende de: utilidades.js, almacen.js
   ============================================================================ */
"use strict";

window.Sesion = (() => {
  const ADMIN_DEMO = { u: "Admin", n: "Administrador", h: "d8665b893eb5c7a0a0d5e1a0c3aaee16e5b33d68b5ebf9984d5659e8fc7992ce" }; // Admin123
  const K_USUARIOS = "lujoso-usuarios", K_SESION = "lujoso-sesion", K_ADMIN = "lujoso-admin-clave";
  let actualP = null;
  const oyentes = [];

  /* Huella de contraseña para las cuentas de prueba (no es seguridad real). */
  async function huella(u, p){
    const t = "lujoso-v1|" + String(u).toLowerCase() + "|" + p;
    if (window.crypto && crypto.subtle){
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
      return [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, "0")).join("");
    }
    let h = 5381; for (const ch of t) h = ((h << 5) + h + ch.charCodeAt(0)) | 0; return "x" + (h >>> 0).toString(16);
  }
  const usuariosDemo = () => { const u = Util.guardado.leer(K_USUARIOS, []); return Array.isArray(u) ? u : []; };
  const huellaAdmin = () => Util.guardado.leer(K_ADMIN, ADMIN_DEMO.h);
  function fijar(s){
    actualP = Promise.resolve(s);
    oyentes.forEach(fn => { try { fn(s); } catch(e){ console.error(e); } });
    return s;
  }

  async function actual(){
    if (actualP) return actualP;
    actualP = (async () => {
      const modo = await Almacen.detectar();
      if (modo === "servidor") return Almacen.estado.sesion || null;
      const s = Util.guardado.leer(K_SESION);
      return s && s.u && (s.r === "admin" || s.r === "cliente") ? s : null;
    })();
    return actualP;
  }

  async function entrar(u, p){
    u = String(u || "").trim();
    if (!u || !p) throw new Error("Escribe tu usuario y tu contraseña.");
    if (await Almacen.detectar() === "servidor") return fijar((await Almacen.api("api/auth.php", { json: { accion: "entrar", usuario: u, contrasena: p } })).usuario);
    const h = await huella(u, p);
    let s;
    if (u.toLowerCase() === ADMIN_DEMO.u.toLowerCase()){
      if (h !== huellaAdmin()) throw new Error("Usuario o contraseña incorrectos.");
      s = { u: ADMIN_DEMO.u, n: ADMIN_DEMO.n, r: "admin", ci: h === ADMIN_DEMO.h };   // ci: sigue con la contraseña inicial
    } else {
      const user = usuariosDemo().find(x => x.u.toLowerCase() === u.toLowerCase());
      if (!user || user.h !== h) throw new Error("Usuario o contraseña incorrectos.");
      s = { u: user.u, n: user.n, r: "cliente" };
    }
    Util.guardado.escribir(K_SESION, s);
    return fijar(s);
  }

  /* Mismas reglas que api/auth.php. */
  function validarNueva(n, u, p){
    if (!String(n || "").trim()) throw new Error("Escribe tu nombre.");
    if (!/^[A-Za-z0-9_.-]{3,20}$/.test(u)) throw new Error("El usuario debe tener de 3 a 20 letras o números, sin espacios.");
    if (String(p || "").length < 6) throw new Error("La contraseña debe tener al menos 6 caracteres.");
  }

  async function registrar(n, u, p){
    n = String(n || "").trim(); u = String(u || "").trim();
    validarNueva(n, u, p);
    if (await Almacen.detectar() === "servidor") return fijar((await Almacen.api("api/auth.php", { json: { accion: "registrar", nombre: n, usuario: u, contrasena: p } })).usuario);
    const users = usuariosDemo();
    if (u.toLowerCase() === ADMIN_DEMO.u.toLowerCase() || users.some(x => x.u.toLowerCase() === u.toLowerCase())) throw new Error("Ese usuario ya existe. Elige otro.");
    users.push({ u, n, h: await huella(u, p) });
    if (!Util.guardado.escribir(K_USUARIOS, users)) throw new Error("Este navegador no permite guardar cuentas (modo privado o almacenamiento bloqueado).");
    const s = { u, n, r: "cliente" };
    Util.guardado.escribir(K_SESION, s);
    return fijar(s);
  }

  async function salir(){
    if (await Almacen.detectar() === "servidor"){ try { await Almacen.api("api/auth.php", { json: { accion: "salir" } }); } catch(e){} }
    else Util.guardado.borrar(K_SESION);
    return fijar(null);
  }

  async function cambiarClave(actualClave, nueva){
    if (String(nueva || "").length < 6) throw new Error("La contraseña nueva debe tener al menos 6 caracteres.");
    const s = await actual();
    if (!s) throw new Error("Inicia sesión para cambiar tu contraseña.");
    if (await Almacen.detectar() === "servidor"){
      const j = await Almacen.api("api/auth.php", { json: { accion: "cambiar_clave", actual: actualClave, nueva } });
      fijar(j.usuario || s);
      return;
    }
    const hActual = await huella(s.u, actualClave);
    if (s.r === "admin"){
      if (hActual !== huellaAdmin()) throw new Error("La contraseña actual no es correcta.");
      const h = await huella(s.u, nueva);
      Util.guardado.escribir(K_ADMIN, h);
      const actualizada = Object.assign({}, s, { ci: h === ADMIN_DEMO.h });
      Util.guardado.escribir(K_SESION, actualizada); fijar(actualizada);
      return;
    }
    const users = usuariosDemo(), user = users.find(x => x.u.toLowerCase() === s.u.toLowerCase());
    if (!user || user.h !== hActual) throw new Error("La contraseña actual no es correcta.");
    user.h = await huella(s.u, nueva);
    Util.guardado.escribir(K_USUARIOS, users);
  }

  return {
    actual, entrar, registrar, salir, cambiarClave,
    esAdmin: s => !!s && s.r === "admin",
    registroPermitido: async () => { await Almacen.detectar(); return Almacen.estado.modo !== "servidor" || Almacen.estado.registro; },
    alCambiar: fn => oyentes.push(fn)
  };
})();
