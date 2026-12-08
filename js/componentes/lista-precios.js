/* ============================================================================
   LISTA DE PRECIOS (componente)  ·  js/componentes/lista-precios.js
   ----------------------------------------------------------------------------
   Dibuja las listas de precio de CUALQUIER categoría con los datos de
   Datos.precios(). No sabe nada de frijoles: filas = presentaciones de la
   lista (14g, 1 kg, Pieza…), columnas = grupos de precio (los productos de
   una misma columna cuestan lo mismo).

     ListaPrecios.pestanas(listas, activa)  → botones para elegir la lista
     ListaPrecios.tablero(lista)            → tabla de la lista elegida
     ListaPrecios.propios(productos)        → tabla de productos con precio propio
     ListaPrecios.animar(raiz)              → cuenta los precios hacia arriba

   Depende de: utilidades, tarjetas (chip)
   ============================================================================ */
"use strict";

window.ListaPrecios = (() => {
  function pestanas(listas, activa){
    return listas.map(l => {
      const n = l.grupos.reduce((a, g) => a + g.productos.length, 0);
      const min = Math.min(...l.grupos.flatMap(g => g.precios.filter(p => p > 0)));
      return `<button type="button" role="tab" data-lista="${esc(l.id)}" aria-selected="${l.id === activa}">
        <span class="lp-tn">${esc(l.nombre)}</span><span class="lp-ts">${Util.plural(n, "producto")}${isFinite(min) ? " · desde " + Util.dinero(min) : ""}</span></button>`;
    }).join("");
  }

  function tablero(l){
    const cabeza = `<div class="tablero-cabeza"><div>${l.etiqueta ? `<p class="lp-etiqueta">${esc(l.etiqueta)}</p>` : ""}<h2>${esc(l.nombre)}</h2></div>${l.descripcion ? `<p>${esc(l.descripcion)}</p>` : ""}</div>`;
    if (!l.grupos.length) return `<div class="tablero">${cabeza}<p class="apagado" style="padding:0 24px 24px">Esta lista todavía no tiene productos.</p></div>`;
    const cols = l.grupos;
    return `<div class="tablero">${cabeza}
      <div class="tabla-desliza"><table class="tabla-precios num">
        <caption class="sr-only">Precios de ${esc(l.nombre)}</caption>
        <thead><tr><th scope="col" class="lp-pres">Presentación</th>${cols.map(g => `<th scope="col"><div class="lp-col">${g.nombre ? `<span class="lp-gnombre">${esc(g.nombre)}</span>` : ""}<div class="lp-chips">${g.productos.map(Tarjetas.chip).join("")}</div></div></th>`).join("")}</tr></thead>
        <tbody>${l.presentaciones.map((p, pi) => `<tr><th scope="row">${esc(p.nombre)}</th>${cols.map(g => `<td>${g.precios[pi] > 0 ? `<span class="rodar" data-v="${g.precios[pi]}">${Util.dinero(g.precios[pi])}</span>` : `<span class="apagado">—</span>`}</td>`).join("")}</tr>`).join("")}</tbody>
      </table></div></div>`;
  }

  function propios(productos){
    if (!productos.length) return "";
    return `<div class="tablero"><div class="tablero-cabeza"><div><h2>Precio por producto</h2></div><p>Productos con precio propio para cada variante.</p></div>
      <div class="tabla-desliza"><table class="tabla-precios propios num">
        <thead><tr><th scope="col">Producto</th><th scope="col">Variante</th><th scope="col" class="der">Precio</th></tr></thead>
        <tbody>${productos.map(p => p.variantes.map((v, i) => `<tr>${i === 0 ? `<th scope="rowgroup" rowspan="${p.variantes.length}">${Tarjetas.chip(p)}</th>` : ""}
          <td>${esc(v.nombre)}${v.existencia === 0 ? ` <span class="etiqueta-estado no">Agotado</span>` : ""}</td><td class="der">${v.precio > 0 ? Util.dinero(v.precio) : "—"}</td></tr>`).join("")).join("")}</tbody>
      </table></div></div>`;
  }

  function animar(raiz){ $$(".rodar", raiz).forEach(r => Util.contar(r, +r.dataset.v, 700, Util.dinero)); Visual.marcarCargadas(raiz); }

  return { pestanas, tablero, propios, animar };
})();
