/* ============================================================================
   PANEL DE ADMINISTRACIÓN (estructura)  ·  js/admin/admin.js
   ----------------------------------------------------------------------------
   Cómo está armado el panel:

   · admin/index.html es UNA sola página. Cada sección es una "vista" que vive
     en su propio archivo y se registra así:
         Admin.vista("productos", { titulo, icono, orden, dibujar(ruta) })
     La dirección decide qué vista se ve:  admin/index.html#productos/editar/negro
         → vista "productos", ruta = ["editar", "negro"], y ruta.q = parámetros.
     Para agregar una sección nueva al panel: crea js/admin/mi-seccion.js que
     llame Admin.vista(...) y agrégalo a admin/index.html.

   · Admin.cat es el catálogo COMPLETO (incluye ocultos). Se carga al abrir y
     se reemplaza con lo que responde el servidor después de cada guardado.

   · Guardar: cada editor llama Admin.guardar("guardar_producto", {...}, boton).
     Eso usa Almacen.admin(), que en servidor llama api/admin.php y sin
     servidor guarda en el navegador. Muestra el resultado y actualiza todo.

   · Formularios: los campos llevan data-c="ruta.del.dato" (ej. data-c="nombre",
     data-c="atributos.2.tipo") y Admin.enlazar() copia lo que escribes al
     objeto que se está editando. Si hay cambios sin guardar, el panel avisa
     antes de salir (Admin.sucio).

   Depende de: todo js/core, js/componentes/tarjetas.js
   ============================================================================ */
"use strict";

window.Admin = (() => {
  const vistas = new Map();
  const I = n => Visual.icono(n);
  let cat = null, usuario = null, sucio = false, hashAnterior = "", ignorarHash = false;

  /* ---------- Registro de vistas ---------- */
  function vista(id, def){ vistas.set(id, Object.assign({ id, orden: 50 }, def)); }

  /* ---------- Utilidades de datos ---------- */
  function obtener(obj, ruta){ return String(ruta).split(".").reduce((o, k) => o == null ? undefined : o[k], obj); }
  function poner(obj, ruta, valor){
    const ks = String(ruta).split("."), ult = ks.pop();
    const destino = ks.reduce((o, k, i) => { if (o[k] == null) o[k] = /^\d+$/.test(ks[i + 1] || ult) ? [] : {}; return o[k]; }, obj);
    destino[ult] = valor;
  }
  /* Valor de un campo según su tipo (casilla → true/false; data-tipo="numero" → número o ""). */
  function valorDe(el){
    if (el.type === "checkbox") return el.checked;
    if (el.dataset.tipo === "numero") return el.value === "" ? "" : Number(el.value);
    return el.value;
  }
  /* Copia lo que se escribe en los campos [data-c] al objeto "obj". */
  function enlazar(raiz, obj, alCambiar){
    const f = e => {
      const el = e.target.closest("[data-c]"); if (!el || !raiz.contains(el)) return;
      if (e.type === "input" && (el.type === "checkbox" || el.type === "radio" || el.tagName === "SELECT")) return;   // esos avisan con "change"
      if (el.type === "radio" && !el.checked) return;
      poner(obj, el.dataset.c, valorDe(el));
      marcarSucio(true);
      if (alCambiar) alCambiar(el.dataset.c, el, e.type);
    };
    raiz.addEventListener("input", f);
    raiz.addEventListener("change", f);
  }

  /* ---------- HTML de campos ---------- */
  let nCampo = 0;
  /* o = { etiqueta, c, valor, tipo: "text"|"number"|"textarea"|"select"|"checkbox"|"email"|"tel", opciones: [[valor, texto]], ayuda, placeholder, filas, min, max, paso, clase } */
  function campo(o){
    const id = o.id || "c" + (++nCampo), v = o.valor ?? "";
    const attrs = `id="${id}"${o.c ? ` data-c="${esc(o.c)}"` : ""}${o.placeholder ? ` placeholder="${esc(o.placeholder)}"` : ""}${o.ayuda ? ` aria-describedby="${id}a"` : ""}${o.requerido ? " required" : ""}${o.extra ? " " + o.extra : ""}`;
    let control;
    if (o.tipo === "checkbox") return `<label class="casilla${o.clase ? " " + o.clase : ""}"><input type="checkbox" ${attrs}${v ? " checked" : ""}>${esc(o.etiqueta)}</label>${o.ayuda ? `<p class="ayuda" id="${id}a" style="margin-top:-6px">${o.ayuda}</p>` : ""}`;
    if (o.tipo === "textarea") control = `<textarea ${attrs} rows="${o.filas || 3}">${esc(v)}</textarea>`;
    else if (o.tipo === "select") control = `<select ${attrs}>${o.opciones.map(([val, txt]) => `<option value="${esc(val)}"${String(val) === String(v) ? " selected" : ""}>${esc(txt)}</option>`).join("")}</select>`;
    else if (o.tipo === "number") control = `${o.dinero ? '<span class="con-signo">' : ""}<input type="number" data-tipo="numero" inputmode="decimal" ${attrs} value="${esc(v)}"${o.min !== undefined ? ` min="${o.min}"` : ""}${o.max !== undefined ? ` max="${o.max}"` : ""} step="${o.paso || "any"}">${o.dinero ? "</span>" : ""}`;
    else control = `<input type="${o.tipo || "text"}" ${attrs} value="${esc(v)}">`;
    return `<div class="campo${o.clase ? " " + o.clase : ""}"><label for="${id}">${esc(o.etiqueta)}</label>${control}${o.ayuda ? `<p class="ayuda" id="${id}a">${o.ayuda}</p>` : ""}</div>`;
  }
  /* Botones subir/bajar/quitar para filas repetibles. */
  function accionesFila(lista, i, total, { quitar = "Quitar" } = {}){
    return `<div class="fila-acciones">
      <button class="btn icono chico suave" type="button" data-fila="subir" data-lista="${lista}" data-i="${i}" aria-label="Subir"${i === 0 ? " disabled" : ""}>${I("arriba")}</button>
      <button class="btn icono chico suave" type="button" data-fila="bajar" data-lista="${lista}" data-i="${i}" aria-label="Bajar"${i === total - 1 ? " disabled" : ""}>${I("abajo")}</button>
      <button class="btn icono chico peligro" type="button" data-fila="quitar" data-lista="${lista}" data-i="${i}" aria-label="${esc(quitar)}">${I("basura")}</button></div>`;
  }
  /* Maneja los botones de accionesFila sobre obj[lista]. Regresa true si hizo algo. */
  function moverFila(obj, btn){
    const accion = btn.dataset.fila; if (!accion) return false;
    const arr = obtener(obj, btn.dataset.lista), i = +btn.dataset.i;
    if (!Array.isArray(arr)) return false;
    if (accion === "quitar") arr.splice(i, 1);
    else { const j = accion === "subir" ? i - 1 : i + 1; if (j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; }
    marcarSucio(true);
    return true;
  }
  /* Botón "Agregar…" de una lista repetible; al llegar al máximo que acepta el servidor muestra el límite. */
  function botonAgregar(tipo, texto, cuantos, maximo){
    return cuantos >= maximo ? `<p class="ayuda">Máximo ${maximo}.</p>`
      : `<button class="btn chico suave agregar" type="button" data-agregar="${esc(tipo)}">${I("mas")}${esc(texto)}</button>`;
  }
  function barraGuardar({ texto = "Guardar cambios", eliminar = "", cancelar = true } = {}){
    return `<div class="barra-guardar" id="barraGuardar">
      <span class="estado" aria-live="polite"><i></i><span id="estadoGuardar">Sin cambios</span></span>
      ${eliminar ? `<button class="btn peligro" type="button" data-accion="eliminar" aria-label="${esc(eliminar)}">${I("basura")}<span class="txt-accion">${esc(eliminar)}</span></button>` : ""}
      ${cancelar ? `<button class="btn suave" type="button" data-accion="cancelar">Cancelar</button>` : ""}
      <button class="btn primario" type="button" data-accion="guardar">${I("check")}${esc(texto)}</button>
      <p class="mensaje-form" id="mensajeForm" role="alert" hidden></p>
    </div>`;
  }
  function marcarSucio(v){
    sucio = v;
    const b = $("#barraGuardar"); if (b) b.classList.toggle("sucio", v);
    const e = $("#estadoGuardar"); if (e) e.textContent = v ? "Cambios sin guardar" : "Sin cambios";
  }
  function errorForm(msg){ const m = $("#mensajeForm"); if (m){ m.hidden = !msg; m.textContent = msg || ""; } if (msg) Util.toast(msg, "error"); }

  /* ---------- Guardar ---------- */
  async function guardar(accion, datos, boton){
    if (boton){ boton.classList.add("cargando"); boton.disabled = true; }
    errorForm("");
    try {
      const r = await Almacen.admin(accion, datos);
      cat = r.catalogo;
      marcarSucio(false);
      dibujarMenu();
      Util.toast(r.mensaje, "ok");
      return r;
    } catch(e){
      if (e.status === 403 && /sesión|administrador/i.test(e.message)) errorForm(e.message + " Vuelve a entrar como administrador.");
      else errorForm(e.message || "No se pudo guardar. Intenta de nuevo.");
      return null;
    } finally { if (boton){ boton.classList.remove("cargando"); boton.disabled = false; } }
  }

  /* ---------- Menú y navegación ---------- */
  function cuenta(id){
    if (!cat) return "";
    return { categorias: cat.categorias.length, productos: cat.productos.length, precios: cat.listas.length }[id] ?? "";
  }
  function dibujarMenu(){
    const actual = (location.hash.slice(1).split("?")[0].split("/")[0]) || "resumen";
    $("#admMenu").innerHTML = [...vistas.values()].sort((a, b) => a.orden - b.orden).map(v =>
      `<a href="admin/index.html#${v.id}"${v.id === actual ? ' aria-current="page"' : ""}>${I(v.icono)}${esc(v.titulo)}<span class="num">${cuenta(v.id)}</span></a>`).join("");
  }
  function ruta(){
    const [camino, qs] = location.hash.slice(1).split("?");
    const partes = (camino || "resumen").split("/").map(decodeURIComponent);
    const r = partes.slice(1); r.q = new URLSearchParams(qs || "");
    return { id: partes[0] || "resumen", r };
  }
  async function mostrar(){
    if (!cat) return;
    const { id, r } = ruta();
    const v = vistas.get(id) || vistas.get("resumen");
    let perfilEdicion=sessionStorage.getItem('lujoso-perfil-edicion');
    if(perfilEdicion&&!['productos','categorias','precios','contenido','apariencia','promociones','lote'].includes(id)){sessionStorage.removeItem('lujoso-perfil-edicion');perfilEdicion='';cat=await Almacen.catalogoAdmin();}
    marcarSucio(false);
    dibujarMenu();
    document.title = `${v.titulo} · Panel · ${cat.sitio.nombre}`;
    // Se usa un contenedor NUEVO en cada vista: así los eventos de la vista anterior no se quedan pegados
    const viejo = $("#admTrabajo"), t = viejo.cloneNode(false);
    viejo.replaceWith(t);
    try { await v.dibujar(t, r);
      if(perfilEdicion){const aviso=document.createElement('div');aviso.className='aviso';aviso.innerHTML='<p>Estás editando un perfil guardado. La tienda publicada no cambia.</p><button class="btn suave" id="terminarPerfil">Terminar edición del perfil</button>';t.prepend(aviso);aviso.querySelector('button').onclick=()=>{sessionStorage.removeItem('lujoso-perfil-edicion');location.href='admin/index.html#perfiles';location.reload();};}
    }
    catch(e){ console.error(e); t.innerHTML = Tarjetas.error("Hubo un problema al mostrar esta sección: " + e.message); }
    Visual.marcarCargadas(t);
    window.scrollTo(0, 0);
  }
  function ir(h){ location.hash = h; }
  addEventListener("hashchange", () => {
    if (ignorarHash){ ignorarHash = false; return; }
    if (sucio && !confirm("Tienes cambios sin guardar. ¿Salir sin guardarlos?")){ ignorarHash = true; location.hash = hashAnterior; return; }
    hashAnterior = location.hash;
    mostrar();
  });
  addEventListener("beforeunload", e => { if (sucio){ e.preventDefault(); e.returnValue = ""; } });

  /* ---------- Arranque ---------- */
  async function iniciar(){
    // Si se abrió como ".../admin/" se escribe "admin/index.html" en la dirección: así los enlaces
    // del menú (admin/index.html#…) son la misma página y no la vuelven a cargar
    if (/\/admin\/$/.test(location.pathname)) history.replaceState(null, "", "admin/index.html" + location.hash);
    const t = $("#admTrabajo");
    t.innerHTML = `<div class="esqueleto" style="height:44px;width:40%;margin-bottom:20px"></div><div class="esqueleto" style="height:300px"></div>`;
    await Almacen.detectar();
    usuario = await Sesion.actual();
    $("#admModo").textContent = { servidor: "Base de datos", local: "Solo este navegador", claude: "claude.ai" }[Almacen.modo];
    $("#admModo").title = Almacen.TEXTO_MODO[Almacen.modo];
    $("#admModo").classList.toggle("local", Almacen.modo !== "servidor");
    if (!Sesion.esAdmin(usuario)){
      $("#admMenu").innerHTML = "";
      t.innerHTML = `<div class="vacio" style="max-width:560px;margin:40px auto">${I("usuario")}<h1 style="font-size:var(--t-2xl)">Entra como administrador</h1>
        <p>${usuario ? "Tu cuenta es de cliente. Cierra sesión y entra con una cuenta de administrador." : "Para administrar la tienda necesitas iniciar sesión con tu cuenta de administrador."}</p>
        <a class="btn primario" href="cuenta.html?volver=${encodeURIComponent("admin/index.html" + location.hash)}">Iniciar sesión</a></div>`;
      $("#admUsuario").innerHTML = usuario ? `<button class="btn chico suave" type="button" id="admSalir">${I("salir")}Salir</button>` : "";
      return;
    }
    $("#admUsuario").innerHTML = `<span class="apagado pequeno txt-largo">${esc(usuario.n || usuario.u)}</span><button class="btn chico suave" type="button" id="admSalir">${I("salir")}<span class="txt-largo">Salir</span></button>`;
    try { cat = await Almacen.catalogoAdmin(); }
    catch(e){ t.innerHTML = Tarjetas.error(e.message); return; }
    Visual.usarSitio(cat.sitio);
    hashAnterior = location.hash;
    mostrar();
  }
  document.addEventListener("click", async e => {
    // "Saltar al contenido": enfoca el área de trabajo sin pasar por el enrutador (#…)
    if (e.target.closest(".saltar")){ e.preventDefault(); $("#admTrabajo").focus(); return; }
    if (e.target.closest("#admSalir")){
      if (sucio && !confirm("Tienes cambios sin guardar. ¿Salir sin guardarlos?")) return;
      sucio = false; await Sesion.salir(); location.href = "index.html";
    }
  });
  document.addEventListener("DOMContentLoaded", iniciar);

  return {
    vista, ir, mostrar, guardar, enlazar, campo, accionesFila, moverFila, botonAgregar, barraGuardar, marcarSucio, errorForm, obtener, poner,
    get cat(){ return cat; }, set cat(c){ cat = c; }, get sucio(){ return sucio; }, get usuario(){ return usuario; }
  };
})();
