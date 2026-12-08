/* ============================================================================
   ALMACÉN (dónde viven los datos)  ·  js/core/almacen.js
   ----------------------------------------------------------------------------
   La tienda detecta sola dónde está corriendo:

   ┌───────────┬──────────────────────────────┬───────────────────────────────┐
   │ Modo      │ Cuándo                       │ Dónde se guarda               │
   ├───────────┼──────────────────────────────┼───────────────────────────────┤
   │ servidor  │ XAMPP / hosting con PHP      │ Base de datos + uploads/      │
   │ claude    │ Publicada en claude.ai       │ Archivos del Artifact         │
   │ local     │ Doble clic en index.html o   │ Solo en este navegador        │
   │           │ hosting sin PHP              │ (localStorage)                │
   └───────────┴──────────────────────────────┴───────────────────────────────┘

   Qué ofrece (Almacen.*):
     detectar()             → Promise con el modo ("servidor" | "claude" | "local").
                              La primera llamada consulta api/auth.php; esa misma
                              respuesta trae la sesión y el token de seguridad.
     api(url, opciones)     → llamada a la API PHP (agrega el token CSRF).
     catalogoLocal()        → catálogo completo en memoria (modos sin servidor).
     admin(accion, datos)   → guarda algo desde el panel (ver lista abajo) y
                              regresa el catálogo actualizado.
     subirImagen(blob, nombre) → guarda una foto y regresa su ruta.
     descargar(catalogo)    → baja el catálogo como js/catalogo-inicial.js.

   Acciones del panel (mismas en PHP, ver api/admin.php):
     guardar_categoria, eliminar_categoria, ordenar_categorias,
     guardar_lista, eliminar_lista,
     guardar_producto, eliminar_producto, ordenar_productos,
     guardar_contenido, guardar_sitio, importar

   Depende de: utilidades.js, modelo.js
   ============================================================================ */
"use strict";

window.Almacen = (() => {
  const CLAVE_LOCAL = "lujoso-catalogo-v2";          // catálogo en el navegador (modo local)
  const CLAVE_LOCAL_V1 = "lujoso-catalogo-local";    // versión anterior (se migra sola)
  const TEXTO_MODO = {
    servidor: "Modo servidor: lo que guardas queda en la base de datos y lo ven todos tus clientes.",
    claude: "Modo claude.ai: al guardar se publica una nueva versión de la página.",
    local: "Modo local (sin servidor): lo que guardas queda solo en este navegador. Usa “Descargar catálogo” para llevarlo a tu sitio."
  };
  const perfilEdicion=()=>{try{return sessionStorage.getItem("lujoso-perfil-edicion")||"";}catch{return "";}};
  const estado = { modo: "", csrf: "", sesion: undefined, registro: true };
  let promesaModo = null;

  /* ---------- Detección de modo ---------- */
  function detectar(){
    if (promesaModo) return promesaModo;
    promesaModo = (async () => {
      if (location.protocol !== "file:"){
        try {
          const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 5000);
          const r = await fetch("api/auth.php", { cache: "no-store", credentials: "same-origin", signal: ctrl.signal });
          clearTimeout(t);
          const j = await r.json();
          if (j && j.app === "lujoso"){
            estado.modo = "servidor"; estado.csrf = j.csrf || "";
            estado.sesion = j.usuario || null; estado.registro = j.registro !== false; estado.turnstile=j.turnstile||"";
            return estado.modo;
          }
        } catch(e){ /* sin PHP: se sigue con los otros modos */ }
      }
      if(location.protocol!=="file:" && !["localhost","127.0.0.1","[::1]"].includes(location.hostname)) throw new Error("No está disponible el servidor de cuentas. Intenta de nuevo más tarde.");
      estado.modo = window.claude && typeof window.claude.use === "function" ? "claude" : "local";
      return estado.modo;
    })();
    return promesaModo;
  }

  /* ---------- API PHP ---------- */
  async function api(url, o = {}){
    const op = { method: o.method || "GET", headers: {}, credentials: "same-origin", cache: "no-store" };
    if (o.json !== undefined){ op.method = "POST"; op.headers["Content-Type"] = "application/json"; op.body = JSON.stringify(o.json); }
    if (o.form){ op.method = "POST"; op.body = o.form; }
    if (op.method !== "GET") op.headers["X-CSRF"] = estado.csrf;
    let r, j;
    try { r = await fetch(url, op); } catch(e){ throw new Error("No hay conexión con el servidor. Revisa que XAMPP (Apache y MySQL) esté encendido e intenta de nuevo."); }
    try { j = await r.json(); } catch(e){ throw new Error("El servidor respondió algo inesperado (código " + r.status + "). Revisa el registro de errores de PHP."); }
    if (j && j.csrf) estado.csrf = j.csrf;
    if (!r.ok || !j || !j.ok) throw Object.assign(new Error((j && j.error) || "El servidor respondió con un error."), { status: r.status });
    return j;
  }

  /* ---------- Catálogo completo en memoria (modos local y claude) ---------- */
  /* js/catalogo-inicial.js NO se carga en cada página: con servidor no hace falta
     (y con miles de productos pesaría mucho). Se pide solo cuando se necesita. */
  let promesaInicial = null;
  function cargarInicial(){
    if (window.CATALOGO_INICIAL) return Promise.resolve(window.CATALOGO_INICIAL);
    if (!promesaInicial) promesaInicial = new Promise(res => {
      const s = document.createElement("script");
      s.src = "js/catalogo-inicial.js";
      s.onload = () => res(window.CATALOGO_INICIAL || {});
      s.onerror = () => { console.warn("Lujoso: no se encontró js/catalogo-inicial.js"); res({}); };
      document.head.appendChild(s);
    });
    return promesaInicial;
  }
  let local = null;
  async function catalogoLocal(){
    if (local) return local;
    let crudo = null;
    if (estado.modo === "claude"){
      try { const r = await fetch("data/catalogo.json", { cache: "no-store" }); if (r.ok) crudo = await r.json(); } catch(e){}
    } else {
      crudo = Util.guardado.leer(CLAVE_LOCAL) || Util.guardado.leer(CLAVE_LOCAL_V1);   // v1 se migra en normalizar()
    }
    local = Modelo.normalizar(crudo || Util.clone(await cargarInicial()));
    return local;
  }
  /* Borra lo guardado en este navegador y vuelve al catálogo de js/catalogo-inicial.js. */
  function olvidarLocal(){ Util.guardado.borrar(CLAVE_LOCAL); Util.guardado.borrar(CLAVE_LOCAL_V1); local = null; }

  /* Guarda el catálogo completo en el modo sin servidor. */
  async function persistirLocal(c, anterior){
    if (estado.modo === "claude") return publicarClaude(c, anterior);
    if (!Util.guardado.escribir(CLAVE_LOCAL, c)) throw new Error("El navegador ya no tiene espacio (las fotos ocupan mucho). Usa “Descargar catálogo” para no perder los cambios.");
    Util.guardado.borrar(CLAVE_LOCAL_V1);
    return "Guardado en este navegador.";
  }

  /* ---------- Guardar desde el panel ---------- */
  const OPS_LOCALES = {
    guardar_categoria: (c, d) => Modelo.ops.guardarCategoria(c, d.categoria, !!d.nueva),
    eliminar_categoria: (c, d) => Modelo.ops.eliminarCategoria(c, d.id),
    ordenar_categorias: (c, d) => Modelo.ops.ordenar(c, "categorias", d.ids),
    guardar_lista: (c, d) => Modelo.ops.guardarLista(c, d.lista, !!d.nueva),
    eliminar_lista: (c, d) => Modelo.ops.eliminarLista(c, d.id),
    guardar_producto: (c, d) => Modelo.ops.guardarProducto(c, d.producto, !!d.nuevo),
    eliminar_producto: (c, d) => Modelo.ops.eliminarProducto(c, d.id),
    ordenar_productos: (c, d) => Modelo.ops.ordenar(c, "productos", d.ids),
    guardar_contenido: (c, d) => Modelo.ops.guardarContenido(c, d.contenido),
    guardar_sitio: (c, d) => Modelo.ops.guardarSitio(c, d.sitio),
    importar: (c, d) => Modelo.ops.importar(c, d.catalogo)
  };
  /* Ejecuta una acción del panel. Regresa { catalogo, mensaje, id }. */
  async function admin(accion, datos = {}){
    await detectar();
    if (estado.modo === "servidor"){
      const j = await api("api/admin.php"+(perfilEdicion()?"?perfil="+encodeURIComponent(perfilEdicion()):""), { json: Object.assign({ accion }, datos) });
      local = null;
      return { catalogo: Modelo.normalizar(j.catalogo), mensaje: j.mensaje || "Guardado. Tus clientes ya ven los cambios.", id: j.id || null };
    }
    if (!OPS_LOCALES[accion]) throw new Error("Acción desconocida: " + accion);
    const anterior = await catalogoLocal();
    const r = OPS_LOCALES[accion](Util.clone(anterior), Util.clone(datos));
    const MENSAJES = { eliminar_categoria: "Categoría eliminada", eliminar_lista: "Lista de precios eliminada", eliminar_producto: "Producto eliminado",
      ordenar_categorias: "Orden guardado", ordenar_productos: "Orden guardado", importar: "Catálogo importado" };
    const guardadoEn = await persistirLocal(r.catalogo, anterior);
    const mensaje = MENSAJES[accion] ? `${MENSAJES[accion]}. ${guardadoEn}` : guardadoEn;
    local = r.catalogo;
    return { catalogo: r.catalogo, mensaje, id: r.id || null };
  }
  /* Catálogo completo para el panel (incluye productos y categorías ocultos). */
  async function catalogoAdmin(){
    await detectar();
    if (estado.modo === "servidor") return Modelo.normalizar((await api("api/catalogo.php?accion=todo"+(perfilEdicion()?"&perfil="+encodeURIComponent(perfilEdicion()):""))).catalogo);
    return Util.clone(await catalogoLocal());
  }

  /* ---------- claude.ai: publica el catálogo y las fotos nuevas ---------- */
  const pendientes = new Map();   // ruta → blob de fotos subidas aún sin publicar
  const blobUrls = {};            // ruta → URL temporal para verlas antes de publicar
  function rutasSubidas(c){
    const s = new Set(), add = p => { if (typeof p === "string" && p.startsWith("uploads/")) s.add(p); };
    add(c.sitio.portada); add(c.sitio.fondo);
    c.categorias.forEach(x => add(x.imagen));
    c.contenido.promociones.forEach(x => add(x.imagen));
    c.productos.forEach(p => { add(p.imagen); p.galeria.forEach(add); });
    return s;
  }
  async function publicarClaude(c, anterior){
    let ns = null;
    try { ns = await window.claude.use("artifact"); } catch(e){}
    if (!ns) throw new Error("Aquí no se puede publicar. Abre la página desde tu cuenta de claude.ai.");
    const ahora = rutasSubidas(c), antes = anterior ? rutasSubidas(anterior) : new Set();
    const files = { "data/catalogo.json": { content: JSON.stringify(c), contentType: "application/json" } };
    for (const p of ahora) if (pendientes.has(p)) files[p] = pendientes.get(p);
    for (const p of antes) if (!ahora.has(p)) files[p] = null;
    try { await ns.publish(files); }
    catch(err){
      const code = err && err.code;
      throw new Error(
        code === "conflict" ? "Alguien publicó otra versión al mismo tiempo. Recarga la página y vuelve a hacer tus cambios." :
        code === "not_writer" || code === "not_granted" || code === "consent_required" ? "Tu cuenta de claude.ai no tiene permiso para publicar esta página." :
        code === "rate_limited" ? "Publicaste hace muy poco. Espera unos segundos e intenta de nuevo." :
        code === "too_large" ? "Las imágenes pesan demasiado para publicarlas juntas. Publica menos fotos a la vez." :
        "No se pudo publicar" + (code ? " (" + code + ")" : "") + ". Intenta de nuevo.");
    }
    for (const p of ahora) pendientes.delete(p);
    return "Publicado. Tus clientes ya ven los cambios.";
  }

  /* ---------- Fotos ---------- */
  /* Guarda una foto ya reducida (blob) y regresa la ruta que se escribe en el catálogo. */
  async function subirImagen(blob, nombre){
    await detectar();
    const ext = blob.type === "image/webp" ? "webp" : "png";
    if (estado.modo === "servidor"){
      const fd = new FormData();
      fd.append("imagen", blob, `${Util.slug(nombre) || "foto"}.${ext}`);
      fd.append("nombre", nombre);
      return (await api("api/subir.php", { form: fd })).ruta;
    }
    if (estado.modo === "claude"){
      const ruta = `uploads/${Util.slug(nombre) || "foto"}-${Date.now().toString(36)}.${ext}`;
      pendientes.set(ruta, blob); blobUrls[ruta] = URL.createObjectURL(blob);
      return ruta;
    }
    // local: la foto se guarda dentro del catálogo como imagen incrustada
    return await new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result); fr.onerror = () => rej(new Error("No se pudo leer la imagen."));
      fr.readAsDataURL(blob);
    });
  }
  /* Tamaño máximo (px) al reducir fotos. En modo local se reduce más (se guardan en el navegador). */
  const ladoMaximo = destino => estado.modo === "local" ? (destino === "fondo" ? 1000 : 800) : (destino === "fondo" ? 1600 : 1200);

  /* Descarga el catálogo como js/catalogo-inicial.js (para llevarlo a otro sitio o como respaldo). */
  function descargar(c){
    const txt = "/* Catálogo exportado desde el panel de Lujoso el " + new Date().toLocaleString("es-MX") + ".\n"
      + "   Reemplaza con este archivo js/catalogo-inicial.js o cárgalo con “Importar catálogo”. */\n"
      + "window.CATALOGO_INICIAL = " + JSON.stringify(c, null, 1) + ";\n";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([txt], { type: "text/javascript" }));
    a.download = "catalogo-inicial.js";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  return {
    estado, TEXTO_MODO, detectar, api, cargarInicial, catalogoLocal, olvidarLocal, admin, catalogoAdmin,
    subirImagen, ladoMaximo, descargar, blobUrls,
    get modo(){ return estado.modo; }
  };
})();
