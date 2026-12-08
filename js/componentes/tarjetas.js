/* ============================================================================
   TARJETAS Y PIEZAS REUTILIZABLES  ·  js/componentes/tarjetas.js
   ----------------------------------------------------------------------------
   HTML de las piezas que se repiten en varias páginas. Todas reciben datos ya
   listos (las formas "resumen" que devuelve Datos) y regresan texto HTML.

     Tarjetas.producto(p, { contexto })   → tarjeta que lleva a producto.html
         contexto "general"   → debajo del nombre dice la categoría
         contexto "categoria" → dice la lista de precios (ya estás en la categoría)
     Tarjetas.categoria(c)                → tarjeta que lleva a categoria.html
     Tarjetas.chip(p)                     → botón pequeño con miniatura
     Tarjetas.precio(p)                   → "Desde $350" / "Precio a consultar"
     Tarjetas.esqueletos(n, tipo)         → recuadros grises mientras carga
     Tarjetas.vacio({ icono, titulo, texto, accion })
     Tarjetas.error(mensaje, reintentar?)

   Depende de: utilidades, imagenes (Visual)
   ============================================================================ */
"use strict";

window.Tarjetas = (() => {
  const url = {
    producto: id => `producto.html?id=${encodeURIComponent(id)}`,
    categoria: id => `categoria.html?id=${encodeURIComponent(id)}`
  };

  function precio(p){
    if (p.desde === null || p.desde === undefined) return `<span class="precio sin">Precio a consultar</span>`;
    return `<span class="precio"><small>Desde</small> <b class="num">${Util.dinero(p.desde)}</b></span>`;
  }

  function producto(p, { contexto = "general", i = 0 } = {}){
    const meta = contexto === "categoria"
      ? [p.listaNombre, p.precioNombre].filter(Boolean).join(" · ")
      : p.categoriaNombre;
    return `<a class="tarjeta-producto" href="${url.producto(p.id)}" style="--i:${Math.min(i, 12)}">
      <div class="marco-foto sec-tarjeta">${Visual.producto(p, "tarjeta")}${p.disponible ? "" : `<span class="sello">Agotado</span>`}</div>
      <div class="tp-info">
        ${meta ? `<p class="tp-meta">${esc(meta)}</p>` : ""}
        <h3>${esc(p.nombre)}</h3>
        ${p.descripcion ? `<p class="tp-desc">${esc(p.descripcion)}</p>` : ""}
        ${p.tarjeta && p.tarjeta.length ? `<p class="tp-atr">${p.tarjeta.map(a => `<span>${esc(a.nombre)}: ${esc(a.valor)}</span>`).join("")}</p>` : ""}
        <div class="tp-pie">${precio(p)}<span class="tp-ver" aria-hidden="true">${Visual.icono("flecha")}</span></div>
      </div>
    </a>`;
  }

  function categoria(c){
    const foto = Modelo.ruta(c.imagen);
    return `<a class="tarjeta-categoria" href="${url.categoria(c.id)}">
      <div class="tc-imagen">${foto ? Visual.foto(foto, { alt: "", respaldo: () => `<span class="tc-icono">${Visual.icono(c.icono)}</span>` }) : `<span class="tc-icono">${Visual.icono(c.icono)}</span>`}</div>
      <div class="tc-info">
        <h3>${esc(c.nombre)}</h3>
        ${c.descripcion ? `<p>${esc(c.descripcion)}</p>` : ""}
        <p class="tc-meta"><span>${Util.plural(c.conteo, "producto")}</span>${c.desde !== null ? `<span>desde <b class="num">${Util.dinero(c.desde)}</b></span>` : ""}</p>
      </div>
    </a>`;
  }

  const chip = p => `<a class="chip" href="${url.producto(p.id)}">${Visual.miniatura(p)}<span>${esc(p.nombre)}</span></a>`;

  function esqueletos(n, tipo = "producto"){
    return Array.from({ length: n }, () => tipo === "categoria"
      ? `<div class="tarjeta-categoria esq" aria-hidden="true"><div class="tc-imagen esqueleto"></div><div class="tc-info"><div class="esqueleto" style="height:26px;width:60%"></div><div class="esqueleto" style="height:14px"></div></div></div>`
      : `<div class="tarjeta-producto esq" aria-hidden="true"><div class="marco-foto sec-tarjeta esqueleto"></div><div class="tp-info"><div class="esqueleto" style="height:12px;width:40%"></div><div class="esqueleto" style="height:22px;width:70%"></div><div class="esqueleto" style="height:14px"></div></div></div>`).join("");
  }

  function vacio({ icono = "buscar", titulo, texto = "", accion = null }){
    return `<div class="vacio">${Visual.icono(icono)}<h2>${esc(titulo)}</h2>${texto ? `<p>${esc(texto)}</p>` : ""}${accion ? `<a class="btn secundario" href="${esc(accion.href)}">${esc(accion.txt)}</a>` : ""}</div>`;
  }

  function error(mensaje){
    return `<div class="aviso error" role="alert">${Visual.icono("alerta")}<div><b>No se pudo cargar esta parte.</b> ${esc(mensaje || "")} <button type="button" class="enlace" onclick="location.reload()">Volver a intentar</button></div></div>`;
  }

  return { url, precio, producto, categoria, chip, esqueletos, vacio, error };
})();
