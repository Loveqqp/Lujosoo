/* ============================================================================
   IMÁGENES E ÍCONOS  ·  js/core/imagenes.js
   ----------------------------------------------------------------------------
   Todo lo visual que no es texto:

   1. Fotos de producto con su AJUSTE por sección (zoom, mover, girar, encaje).
      Secciones: "tarjeta" (16:10), "detalle" (cuadrada), "miniatura" (3:2).
   2. RESPALDO cuando no hay foto o la foto no carga:
        · categoría con respaldo "grano" y producto con "dibujo" → granos dibujados
          con los colores del producto (como los frijoles de siempre);
        · cualquier otro → recuadro con la inicial y el ícono de la categoría.
      Así una categoría nueva (Herramientas…) se ve bien aunque no tenga fotos.
   3. Íconos SVG de la interfaz y de las categorías (Visual.icono("caja")).
   4. Fondo del sitio y portada.

   De dónde sale la foto de un producto (en este orden):
     a) la que subió el administrador (campo "imagen");
     b) js/config.js → IMAGENES.productos[id] (o IMAGENES.frijoles[id], nombre viejo).

   Depende de: utilidades.js, modelo.js (Modelo.ruta, Modelo.normAjuste)
   ============================================================================ */
"use strict";

window.Visual = (() => {
  const CFG = window.IMAGENES || {};
  let sitio = {};   // se llena con Visual.usarSitio(base.sitio) al cargar cada página

  /* ---------- Rutas ---------- */
  const resolver = p => (window.Almacen && Almacen.blobUrls[p]) || (/^(blob:|data:|https?:)/.test(p) ? p : encodeURI(p));
  function fotoDe(p){
    const mapa = Object.assign({}, CFG.frijoles || {}, CFG.productos || {});
    return Modelo.ruta(p.imagen) || Modelo.ruta(mapa[p.id]);
  }
  const imgSitio = k => Modelo.ruta(sitio[k]) || Modelo.ruta(CFG[k]);
  const encajeGeneral = () => (sitio.ajuste || CFG.ajuste) === "contain" ? "contain" : "cover";

  /* ---------- Ajustes ---------- */
  const estiloAjuste = a => `--z:${a.z};--tx:${a.x}%;--ty:${a.y}%;--r:${a.r}deg`;
  const claseAjuste = a => "adj fit-" + (a.fit || encajeGeneral());
  function aplicarAjuste(el, a){ el.className = claseAjuste(a); el.setAttribute("style", estiloAjuste(a)); }

  /* Respaldos registrados: si una foto falla, se cambia por el HTML de su respaldo. */
  const respaldos = new Map();
  let nResp = 0;

  /* <img> dentro de su marco de ajuste.
     o = { alt, ajuste, respaldo: () => html, prioridad: bool } */
  function foto(ruta, o = {}){
    const a = Modelo.normAjuste(o.ajuste);
    let fb = "";
    if (o.respaldo){ fb = "r" + (++nResp); respaldos.set(fb, o.respaldo); }
    return `<span class="${claseAjuste(a)}" style="${estiloAjuste(a)}"><img class="pimg" src="${esc(resolver(ruta))}" alt="${esc(o.alt || "")}"${fb ? ` data-fb="${fb}"` : ""} ${o.prioridad ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" draggable="false"></span>`;
  }

  /* Foto (o respaldo) de un producto para una sección.
     p: producto o resumen (necesita id, nombre, imagen, dibujo, respaldo, ajustes). */
  function producto(p, seccion = "tarjeta", o = {}){
    const r = fotoDe(p), resp = () => respaldo(p, seccion, o.icono);
    if (!r) return resp();
    return foto(r, { alt: o.alt ?? p.nombre, ajuste: p.ajustes && p.ajustes[seccion], respaldo: resp, prioridad: o.prioridad });
  }
  /* Miniatura 3:2 lista para poner en chips, resultados y listas. */
  const miniatura = p => `<span class="thumb sec-miniatura">${producto(p, "miniatura", { alt: "" })}</span>`;

  /* ---------- Respaldos ---------- */
  function respaldo(p, seccion, icono){
    if (p.dibujo && p.respaldo === "grano"){
      if (seccion === "miniatura") return granoSVG(p);
      return racimoSVG(p, seccion === "detalle" ? 12 : 7, seccion === "detalle" ? p.nombre : "", seccion === "detalle");
    }
    return inicial(p.nombre, p.id, icono);
  }
  /* Recuadro con la inicial del nombre (color estable según el id). */
  const TONOS = [["#1d4a31", "#e8c872"], ["#2a3f2c", "#f1ead8"], ["#3b2f14", "#e8c872"], ["#173a3a", "#cfe3d3"], ["#3a2230", "#f0d7c8"], ["#28361a", "#e2d59a"]];
  function inicial(nombre, id, icono){
    const [bg, fg] = TONOS[semilla(id || nombre) % TONOS.length];
    const letra = esc((String(nombre || "?").trim().charAt(0) || "?").toUpperCase());
    return `<span class="inicial" style="--bg:${bg};--fg:${fg}" aria-hidden="true">${icono ? `<span class="inicial-ic">${icono_(icono)}</span>` : ""}<b>${letra}</b></span>`;
  }

  /* ---------- Aparición y fallas ---------- */
  function marcarCargadas(raiz = document){ $$("img.pimg:not(.ok)", raiz).forEach(i => { if (i.complete && i.naturalWidth) i.classList.add("ok"); }); }
  document.addEventListener("load", e => { const t = e.target; if (t && t.classList && t.classList.contains("pimg")) t.classList.add("ok"); }, true);
  document.addEventListener("error", e => {
    const t = e.target; if (!t || t.tagName !== "IMG" || !t.classList.contains("pimg")) return;
    console.warn("Lujoso: no se encontró la imagen", t.getAttribute("src"), "— revisa la ruta (js/config.js o la foto subida). Se muestra el respaldo.");
    const fb = respaldos.get(t.dataset.fb), marco = t.closest(".adj") || t;
    if (fb) marco.outerHTML = fb(); else marco.remove();
  }, true);

  /* ---------- Dibujos de grano (respaldo de los frijoles) ---------- */
  const GRANO = "M8 34C5 16 28 5 50 9c15 3 19 9 29 4 12-6 21 9 15 24-6 15-31 20-49 17C29 51 10 50 8 34z";
  let uidSvg = 0;
  function rng(seed){ let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  function semilla(str){ let h = 7; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) % 2147483647; return h || 1; }
  const colorOk = (c, d) => /^#[0-9a-f]{6}$/i.test(c || "") ? c : d;
  function grupoGrano(d, seed){
    d = d || {};
    const id = "gr" + (uidSvg++), r = rng(seed);
    const c1 = colorOk(d.c1, "#c79d63"), c2 = colorOk(d.c2, "#e3c592"), c3 = colorOk(d.c3, "#3a2413");
    let marcas = "";
    if (d.pat === "bicolor"){
      marcas += `<path d="M46 2 C40 18 58 30 50 44 C45 54 60 60 64 70 L110 70 L110 -5 Z" fill="${c3}"/>`;
      for (let i = 0; i < 6; i++) marcas += `<circle cx="${(30 + r()*20).toFixed(1)}" cy="${(14 + r()*36).toFixed(1)}" r="${(0.8 + r()*1.6).toFixed(1)}" fill="${c3}"/>`;
    }
    if (d.pat === "manchas" || d.pat === "vetas"){
      const vetas = d.pat === "vetas", n = vetas ? 20 : 16;
      for (let i = 0; i < n; i++){
        const x = 6 + r()*90, y = 6 + r()*50;
        marcas += vetas
          ? `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(6 + r()*12).toFixed(1)}" ry="${(0.9 + r()*1.4).toFixed(1)}" transform="rotate(${(-25 + r()*50).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${c3}" opacity="${(0.55 + r()*0.4).toFixed(2)}"/>`
          : `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(2 + r()*5).toFixed(1)}" ry="${(1.5 + r()*3.5).toFixed(1)}" transform="rotate(${(r()*180).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${c3}" opacity="${(0.6 + r()*0.35).toFixed(2)}"/>`;
      }
    }
    return `<defs><clipPath id="${id}c"><path d="${GRANO}"/></clipPath>
      <radialGradient id="${id}g" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="${c2}"/><stop offset=".55" stop-color="${c1}"/><stop offset="1" stop-color="${c1}"/></radialGradient>
      <radialGradient id="${id}s" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="52" cy="56" rx="44" ry="6" fill="url(#${id}s)"/>
      <path d="${GRANO}" fill="url(#${id}g)"/>
      <g clip-path="url(#${id}c)">${marcas}
        <path d="${GRANO}" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="5" transform="translate(1.5 2.5)"/>
        <ellipse cx="34" cy="22" rx="16" ry="5" fill="#fff" opacity=".22" transform="rotate(-12 34 22)"/></g>
      <ellipse cx="66" cy="15.5" rx="6" ry="2" fill="#f4ecd8" opacity=".85" transform="rotate(-18 66 15.5)"/>
      <path d="${GRANO}" fill="none" stroke="#000" stroke-opacity=".25" stroke-width=".8"/>`;
  }
  /* Un solo grano. */
  const granoSVG = p => `<svg class="grano" viewBox="0 0 104 64" aria-hidden="true">${grupoGrano(p.dibujo, semilla(p.id))}</svg>`;
  /* Un puñado de granos del mismo producto. */
  const LUGARES = [[150,150,0,1.15],[70,110,-30,.95],[230,95,25,1],[95,210,15,1.05],[215,205,-20,1.05],[150,70,8,.9],[35,175,40,.85],[265,160,-45,.9],[160,245,-8,.95],[60,55,-60,.8],[250,250,30,.85],[285,60,60,.8]];
  function racimoSVG(p, n = 11, etiqueta, animar){
    const r = rng(semilla(p.id + "cl"));
    const g = LUGARES.slice(0, n).map((s, i) => [...s, i]).sort((a, c) => a[1] - c[1]).map(([x, y, a, s, i], k) =>
      `<g${animar ? ` class="pop" style="--i:${k}"` : ""}><g transform="translate(${x} ${y}) rotate(${(a + (r()*20 - 10)).toFixed(1)}) scale(${s}) translate(-52 -32)">${grupoGrano(p.dibujo, semilla(p.id) + i*97)}</g></g>`).join("");
    return `<svg class="racimo" viewBox="0 0 320 300" ${etiqueta ? `role="img" aria-label="${esc(etiqueta)}"` : 'aria-hidden="true"'}>${g}</svg>`;
  }
  /* Mezcla de granos flotando (portada sin imagen). productos = resúmenes con dibujo. */
  function mezclaSVG(productos, n = 12){
    const ps = productos.filter(p => p.dibujo); if (!ps.length) return "";
    const lugares = [[160,160,0,1.3],[80,120,-30,1.05],[245,105,25,1.1],[100,225,15,1.1],[230,220,-20,1.15],[160,75,8,1],[45,185,40,.9],[280,170,-45,.95],[170,265,-8,1],[75,55,-60,.85],[260,270,30,.85],[270,55,60,.8]].slice(0, n);
    const g = lugares.map((s, i) => [...s, i]).sort((a, c) => a[1] - c[1]).map(([x, y, a, s, i]) =>
      `<g class="fl" style="--d:${(-i*0.7).toFixed(1)}s;--dur:${(4.5 + (i % 4)*0.9).toFixed(1)}s"><g transform="translate(${x} ${y}) rotate(${a}) scale(${s}) translate(-52 -32)">${grupoGrano(ps[(i * 5) % ps.length].dibujo, 11 + i*53)}</g></g>`).join("");
    return `<svg viewBox="0 0 320 320" aria-hidden="true">${g}</svg>`;
  }

  /* ---------- Íconos (trazos de 24×24) ---------- */
  const IC = {
    buscar: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    usuario: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    bolsa: '<path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    cerrar: '<path d="M6 6l12 12M18 6 6 18"/>',
    flecha: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    atras: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    whatsapp: '<path d="M20.5 11.6a8.5 8.5 0 0 1-12.6 7.5L3.5 20.5l1.4-4.3a8.5 8.5 0 1 1 15.6-4.6z"/><path d="M9 8.3c-.4 2.6 2.4 6.3 6.5 6.9l1.2-1.5-2.1-1.1-1 .8a5 5 0 0 1-2.6-2.7l.8-1-1-2.1L9 8.3z"/>',
    correo: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    ubicacion: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    mas: '<path d="M12 5v14M5 12h14"/>',
    menos: '<path d="M5 12h14"/>',
    basura: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    editar: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>',
    arriba: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    abajo: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    ojo: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    oculto: '<path d="M3 3l18 18M10.6 5.1A9.6 9.6 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.8M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.5 9.5 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    estrella: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    copiar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    check: '<path d="M5 12l5 5L20 7"/>',
    alerta: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4M12 17v.5"/>',
    casa: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
    panel: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    salir: '<path d="M15 12H4M9 7l-5 5 5 5"/><path d="M13 4h6v16h-6"/>',
    lista: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
    imagen: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/>',
    tienda: '<path d="M4 9l1.5-5h13L20 9"/><path d="M4 9h16v2a3 3 0 0 1-5.3 2 3 3 0 0 1-5.4 0A3 3 0 0 1 4 11V9z"/><path d="M5 13v7h14v-7"/>',
    texto: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
    respaldo: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>',
    // Categorías
    grano: '<path d="M3.2 13C2.4 8 7 4.3 12 5.1c3 .5 3.9 2 5.8 1.1 2.8-1.4 4.8 2 3.6 5.3C20 15.2 14.3 16.9 10 16.2 6.9 15.7 3.7 16 3.2 13z"/><path d="M14.5 8.5c-.8.3-1.8.3-2.5.1"/>',
    herramienta: '<path d="M14.7 6.3a4.5 4.5 0 0 0 5.9 5.9L12 20.8a2.3 2.3 0 0 1-3.2-3.2l8.6-8.6"/><path d="M14.7 6.3 17 4l3 3-2.3 2.3"/>',
    canasta: '<path d="M3 10h18l-2 10H5L3 10z"/><path d="M7 10l3-6M17 10l-3-6M9 14v3M12 14v3M15 14v3"/>',
    limpieza: '<path d="M9 9h5v2.5l2 2V21H8v-7.5l1-2V9z"/><path d="M9 9V5.5h5M14 5.5l3.5-1.5M14 7l3.5 1"/>',
    caja: '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9z"/><path d="m3 7.5 9 4.5 9-4.5M12 12v9"/>',
    hoja: '<path d="M5 19C5 10.5 10 5 20 5c0 10-6 15-14 15"/><path d="M5 19l7-7"/>',
    botella: '<path d="M10 2.5h4V6l2 3v11.5a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9l2-3V2.5z"/><path d="M8 13h8"/>',
    etiqueta: '<path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    // Ventajas
    lupa: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
    camion: '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    escudo: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/><path d="m9 12 2 2 4-4"/>',
    corazon: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/>'
  };
  IC.bolsaCompra = IC.bolsa;
  function icono_(nombre, clase = ""){ return `<svg class="ic${clase ? " " + clase : ""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[nombre] || IC.caja}</svg>`; }

  /* ---------- Fondo y portada ---------- */
  let tokenFondo = 0;
  function aplicarFondo(){
    const raiz = document.documentElement, capa = $("#fondo");
    if (!capa) return;
    const modo = (sitio.fondoModo || CFG.fondoModo) === "cubrir" ? "cubrir" : "mosaico";
    capa.classList.toggle("cubrir", modo === "cubrir");
    raiz.classList.toggle("fondo-quieto", sitio.animarFondo === false);
    const p = imgSitio("fondo"), tok = ++tokenFondo;
    if (!p){ raiz.style.removeProperty("--fondo-img"); return; }
    const url = resolver(p), im = new Image();
    im.onload = () => {
      if (tok !== tokenFondo) return;
      // Dirección completa: una ruta relativa dentro de una variable CSS se resolvería desde css/
      raiz.style.setProperty("--fondo-img", `url("${new URL(url, document.baseURI).href}")`);
      raiz.style.setProperty("--tw", im.naturalWidth + "px");
      raiz.style.setProperty("--th", im.naturalHeight + "px");
    };
    im.onerror = () => console.warn("Lujoso: no se encontró la imagen de fondo", p);
    im.src = url;
  }
  function usarSitio(s){ sitio = s || {}; for(const [k,v] of [["--oro",sitio.colorPrincipal],["--monte",sitio.colorFondo],["--crema",sitio.colorTexto],["--hoja",sitio.colorSuperficie]]){ if(/^#[0-9a-f]{6}$/i.test(v||"")) document.documentElement.style.setProperty(k,v); else document.documentElement.style.removeProperty(k); } aplicarFondo(); }

  return {
    usarSitio, get sitio(){ return sitio; }, imgSitio, encajeGeneral, fotoDe, resolver,
    foto, producto, miniatura, respaldo, inicial, granoSVG, racimoSVG, mezclaSVG,
    estiloAjuste, claseAjuste, aplicarAjuste, marcarCargadas,
    icono: icono_, iconos: Object.keys(IC)
  };
})();
