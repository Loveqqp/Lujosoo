"use strict";
window.Sesion = (() => {
  const callback = new URLSearchParams(location.hash.slice(1));
  if (callback.has("access_token")) {
    if (callback.get("type") === "recovery")
      window.__lujosoRecovery = { access_token: callback.get("access_token") };
    else window.__correoConfirmado = true;
    history.replaceState(null, "", location.pathname + location.search);
  }

  let p = null;
  const oyentes = [];
  const fijar = (s) => {
    p = Promise.resolve(s);
    Almacen.estado.sesion = s;
    oyentes.forEach((fn) => fn(s));
    return s;
  };
  async function servidor() {
    if ((await Almacen.detectar()) !== "servidor")
      throw new Error("Inicia el servidor para usar tu cuenta.");
  }
  const seguridad = () => window.tokenSeguridad?.() || "";
  async function actual() {
    if (!p)
      p = (async () => {
        await servidor();
        return Almacen.estado.sesion || null;
      })();
    return p;
  }
  async function entrar(usuario, contrasena) {
    await servidor();
    return fijar(
      (
        await Almacen.api("api/auth.php", {
          json: {
            accion: "entrar",
            usuario,
            contrasena,
            turnstile: seguridad(),
          },
        })
      ).usuario,
    );
  }
  async function registrar(nombre, correo, contrasena) {
    await servidor();
    return fijar(
      (
        await Almacen.api("api/auth.php", {
          json: {
            accion: "registrar",
            nombre,
            correo,
            contrasena,
            turnstile: seguridad(),
          },
        })
      ).usuario,
    );
  }
  async function salir() {
    if (window.Cliente) await Cliente.sincronizar();
    await Almacen.api("api/auth.php", { json: { accion: "salir" } });
    return fijar(null);
  }
  async function cambiarClave(actual, nueva) {
    await servidor();
    const r = await Almacen.api("api/auth.php", {
      json: { accion: "cambiar_clave", actual, nueva },
    });
    if (r.usuario) fijar(r.usuario);
  }
  return {
    actual,
    entrar,
    registrar,
    salir,
    cambiarClave,
    refrescar: fijar,
    esAdmin: (s) => s?.r === "admin",
    registroPermitido: async () => {
      await servidor();
      return Almacen.estado.registro;
    },
    alCambiar: (fn) => oyentes.push(fn),
  };
})();
