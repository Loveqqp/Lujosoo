/* ============================================================================
   ENCABEZADO, PIE Y ARRANQUE DE PÁGINA  ·  js/componentes/encabezado.js
   ----------------------------------------------------------------------------
   Cada página de la tienda tiene en su HTML solo:
       <header id="cabecera" class="cabecera"></header>
       <main id="contenido">…</main>
       <footer id="pie" class="pie"></footer>
   y al final llama:
       Layout.iniciar("catalogo");          // id de la página activa del menú
       … pide sus datos …
       Layout.usarBase(respuesta.base);     // nombre, fondo, contacto y categorías

   Así el menú, el buscador, la cuenta, "Mi pedido" y el pie se escriben UNA vez
   (aquí) y se ven igual en todas las páginas.

   Para agregar una página al menú: añádela a PAGINAS.

   Depende de: utilidades, imagenes (Visual), sesion, pedido, buscador
   ============================================================================ */
"use strict";

window.Layout = (() => {
  const PAGINAS = [
    { id: "inicio", href: "index.html", txt: "Inicio", ic: "casa" },
    { id: "catalogo", href: "catalogo.html", txt: "Catálogo", ic: "tienda" },
    { id: "precios", href: "precios.html", txt: "Precios", ic: "lista" },
    { id: "contacto", href: "index.html#contacto", txt: "Contacto", ic: "whatsapp" }
  ];
  const MARCA_SVG = '<svg viewBox="0 0 100 60" aria-hidden="true"><path fill="#d9ab3f" d="M8 34C5 16 28 5 50 9c15 3 19 9 29 4 12-6 21 9 15 24-6 15-31 20-49 17C29 51 10 50 8 34z"/></svg>';
  const I = n => Visual.icono(n);
  let activo = "", base = null, usuario = null;

  /* Dirección para volver aquí después de iniciar sesión. */
  const aqui = () => (location.pathname.split("/").pop() || "index.html") + location.search;

  function cabeceraHTML(){
    return `<div class="contenedor barra">
      <button class="btn icono suave btn-menu" type="button" id="abrirMenu" aria-label="Abrir menú" aria-expanded="false">${I("menu")}</button>
      <a class="marca" href="index.html">${MARCA_SVG}<span data-nombre-tienda>${esc((base && base.sitio.nombre) || "Lujoso")}</span></a>
      <nav class="nav" aria-label="Principal">${PAGINAS.map(p => `<a href="${p.href}"${p.id === activo ? ' aria-current="page"' : ""}>${p.txt}</a>`).join("")}</nav>
      <div class="buscador" id="buscador"></div>
      <div class="cab-acciones">
        <div class="menu-usuario" id="menuUsuario">${cuentaHTML()}</div>
        <a class="cab-btn" href="carrito.html" id="btnPedido" aria-label="Mi pedido">${I("bolsa")}<span class="txt">Mi pedido</span><span class="cuenta-num num" id="numPedido" hidden>0</span></a>
      </div>
    </div>`;
  }

  function cuentaHTML(){
    if (!usuario) return `<a class="cab-btn" href="perfil.html">${I("usuario")}<span class="txt">Invitado</span></a>`;
    const nombre = usuario.n || usuario.u, admin = Sesion.esAdmin(usuario);
    return `<button class="cab-btn" type="button" id="btnUsuario" aria-expanded="false" aria-haspopup="true"><span class="avatar${admin ? " admin" : ""}">${esc(nombre.trim().charAt(0).toUpperCase())}</span><span class="txt">${esc(nombre.split(" ")[0])}</span></button>
      <div class="desplegable" id="desplegableUsuario" hidden>
        <div class="quien"><b>${esc(nombre)}</b><span>${admin ? "Administrador" : "Cliente"} · @${esc(usuario.u)}</span></div>
        ${admin ? `<a href="admin/index.html">${I("panel")}Panel de administración</a>` : ""}
        <a href="perfil.html">${I("usuario")}Mi cuenta</a>
        <a href="carrito.html">${I("bolsa")}Mi pedido</a>
        <button type="button" id="btnSalir">${I("salir")}Cerrar sesión</button>
      </div>`;
  }

  function pieHTML(){
    const s = base ? base.sitio : { nombre: "Lujoso", lema: "" }, c = base ? base.contenido : null, con = c ? c.contacto : {};
    const menu = base ? base.menu : [];
    return `<div class="contenedor">
      <div class="pie-cols">
        <div><a class="marca" href="index.html">${MARCA_SVG}<span>${esc(s.nombre)}</span></a><p class="apagado">${esc(s.lema)}</p></div>
        <div><h2>Tienda</h2><ul>
          <li><a href="catalogo.html">Catálogo</a></li><li><a href="precios.html">Lista de precios</a></li>
          <li><a href="carrito.html">Mi pedido</a></li><li><a href="${usuario ? "perfil.html" : "cuenta.html"}">Mi cuenta</a></li></ul></div>
        <div><h2>Categorías</h2><ul>${menu.map(m => `<li><a href="categoria.html?id=${encodeURIComponent(m.id)}">${esc(m.nombre)}</a></li>`).join("") || '<li class="apagado">—</li>'}</ul></div>
        <div><h2>Contacto</h2><ul class="contacto-pie">
          ${con.facebook?`<li><a href="${esc(con.facebook)}" target="_blank" rel="noopener">Facebook</a></li>`:""}${con.instagram?`<li><a href="${esc(con.instagram)}" target="_blank" rel="noopener">Instagram</a></li>`:""}${con.whatsapp ? `<li>${I("whatsapp")}<a href="${esc(Pedido.whatsapp(con.whatsapp, "Hola, tengo una pregunta."))}" target="_blank" rel="noopener">${esc(con.whatsapp)}</a></li>` : ""}
          ${con.correo ? `<li>${I("correo")}<a href="mailto:${esc(con.correo)}">${esc(con.correo)}</a></li>` : ""}
          ${con.horario ? `<li>${I("reloj")}<span>${esc(con.horario)}</span></li>` : ""}
          ${con.direccion ? `<li>${I("ubicacion")}<span>${esc(con.direccion)}</span></li>` : ""}
        </ul></div>
      </div>
      <div class="pie-final"><span>${esc((c && c.pie) || "")}</span><a href="#">Volver arriba</a></div>
    </div>`;
  }

  /* ---------- Menú móvil ---------- */
  function abrirMenu(){
    const menu = (base ? base.menu : []);
    const div = document.createElement("div");
    div.className = "menu-movil"; div.id = "menuMovil";
    div.innerHTML = `<div class="velo" data-cerrar></div>
      <nav aria-label="Menú">
        <button class="btn icono suave cerrar-menu" type="button" data-cerrar aria-label="Cerrar menú">${I("cerrar")}</button>
        ${PAGINAS.map(p => `<a href="${p.href}"${p.id === activo ? ' aria-current="page"' : ""}>${I(p.ic)}${p.txt}</a>`).join("")}
        ${menu.length ? `<p class="grupo-menu">Categorías</p>${menu.map(m => `<a href="categoria.html?id=${encodeURIComponent(m.id)}">${I("etiqueta")}${esc(m.nombre)}</a>`).join("")}` : ""}
        <p class="grupo-menu">Tu cuenta</p>
        ${usuario ? `<a href="perfil.html">${I("usuario")}Mi cuenta</a>${Sesion.esAdmin(usuario) ? `<a href="admin/index.html">${I("panel")}Panel de administración</a>` : ""}`
                  : `<a href="cuenta.html?volver=${encodeURIComponent(aqui())}">${I("usuario")}Entrar o crear cuenta</a>`}
        <a href="carrito.html">${I("bolsa")}Mi pedido</a>
      </nav>`;
    document.body.appendChild(div);
    $("#abrirMenu").setAttribute("aria-expanded", "true");
    document.documentElement.classList.add("pausa");
    div.addEventListener("click", e => { if (e.target.closest("[data-cerrar]") || e.target.closest("nav a")) cerrarMenu(); });
    setTimeout(() => { const a = div.querySelector("nav a"); if (a) a.focus(); }, 50);
  }
  function cerrarMenu(){
    const m = $("#menuMovil"); if (!m) return;
    m.remove(); document.documentElement.classList.remove("pausa");
    const b = $("#abrirMenu"); if (b){ b.setAttribute("aria-expanded", "false"); b.focus(); }
  }

  /* ---------- Contador de "Mi pedido" ---------- */
  function contarPedido(animar){
    const n = Pedido.piezas(), el = $("#numPedido"), btn = $("#btnPedido");
    if (!el) return;
    el.hidden = !n; el.textContent = n > 99 ? "99+" : String(n);
    btn.setAttribute("aria-label", n ? `Mi pedido: ${Util.plural(n, "pieza")}` : "Mi pedido (vacío)");
    if (animar && n){ el.classList.remove("pulso"); void el.offsetWidth; el.classList.add("pulso"); }
  }

  /* ---------- Sesión ---------- */
  function usarSesion(s){
    usuario = s;
    const cont = $("#menuUsuario"); if (cont) cont.innerHTML = cuentaHTML();
    if (base) $("#pie").innerHTML = pieHTML();
  }

  /* ---------- Eventos globales ---------- */
  function eventos(){
    document.addEventListener("click", async e => {
      if (e.target.closest("#abrirMenu")){ abrirMenu(); return; }
      const bu = e.target.closest("#btnUsuario");
      if (bu){ const d = $("#desplegableUsuario"); d.hidden = !d.hidden; bu.setAttribute("aria-expanded", String(!d.hidden)); return; }
      if (e.target.closest("#btnSalir")){ await Sesion.salir(); Util.toast("Cerraste sesión."); return; }
      const d = $("#desplegableUsuario");
      if (d && !d.hidden && !e.target.closest("#menuUsuario")){ d.hidden = true; const b = $("#btnUsuario"); if (b) b.setAttribute("aria-expanded", "false"); }
    });
    document.addEventListener("keydown", e => {
      if (e.key !== "Escape") return;
      if ($("#menuMovil")) cerrarMenu();
      const d = $("#desplegableUsuario"); if (d && !d.hidden){ d.hidden = true; $("#btnUsuario").focus(); }
    });
    // Mientras hay una ventana abierta se pausa el fondo (se siente más fluido)
    new MutationObserver(() => document.documentElement.classList.toggle("pausa", !!document.querySelector("dialog[open]") || !!$("#menuMovil")))
      .observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });
    Pedido.alCambiar(() => contarPedido(true));
    Sesion.alCambiar(usarSesion);
  }

  /* Dibuja encabezado y pie y arranca lo común. activo: id de PAGINAS. */
  function iniciar(idActivo){
    activo = idActivo || "";
    const luces = document.createElement("div");
    luces.className = "luces"; luces.setAttribute("aria-hidden", "true"); luces.innerHTML = "<i></i><i></i>";
    const fondo = $("#fondo"); if (fondo) fondo.after(luces);
    $("#cabecera").innerHTML = cabeceraHTML();
    $("#pie").innerHTML = pieHTML();
    Buscador.montar($("#buscador"));
    contarPedido(false);
    eventos();
    Sesion.actual().then(usarSesion).catch(e=>console.warn(e.message));
    Cliente.preparar().catch(e=>Util.toast(e.message,"error"));
  }

  /* Datos comunes que llegan con la respuesta de cada página. */
  function usarBase(b){
    if (!b) return;
    base = b;
    if(b.sitio.logo){const marca=$("#cabecera .marca");const logo=marca?.querySelector("svg,img");if(logo){const im=document.createElement("img");im.src=Visual.resolver(b.sitio.logo);im.alt="";im.width=38;im.height=38;logo.replaceWith(im);}}
    Visual.usarSitio(b.sitio);
    $$("[data-nombre-tienda]").forEach(el => el.textContent = b.sitio.nombre);
    $("#pie").innerHTML = pieHTML();
  }

  /* Título de la pestaña del navegador: "Producto · Lujoso". */
  function titulo(t){ const n = (base && base.sitio.nombre) || "Lujoso"; document.title = t ? `${t} · ${n}` : n; }

  /* Aviso fijo arriba del contenido (por ejemplo, si el servidor no respondió). */
  function aviso(texto, tipo = "error"){
    if (!texto) return;
    const div = document.createElement("div");
    div.className = "contenedor"; div.style.marginTop = "16px";
    div.innerHTML = `<div class="aviso ${tipo}" role="status">${I(tipo === "error" ? "alerta" : "check")}<div>${esc(texto)} Se muestra el catálogo guardado en el código.</div></div>`;
    $("#contenido").prepend(div);
  }

  return { iniciar, usarBase, titulo, aviso, get base(){ return base; }, get usuario(){ return usuario; } };
})();
