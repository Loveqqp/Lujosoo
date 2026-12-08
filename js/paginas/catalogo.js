/* ============================================================================
   CATÁLOGO  ·  js/paginas/catalogo.js   (catalogo.html)
   ----------------------------------------------------------------------------
   Muestra las categorías activas como tarjetas. Cada tarjeta lleva a
   categoria.html?id=… Las categorías se administran en Panel → Categorías.
   ============================================================================ */
"use strict";

(async () => {
  Layout.iniciar("catalogo");
  const grid = $("#gridCategorias");
  grid.innerHTML = Tarjetas.esqueletos(3, "categoria");
  let r;
  try { r = await Datos.categorias(); }
  catch(e){ grid.innerHTML = Tarjetas.error(e.message); return; }
  Layout.usarBase(r.base);
  Layout.titulo("Catálogo");
  Layout.aviso(r.aviso);
  grid.innerHTML = r.categorias.length
    ? r.categorias.map(Tarjetas.categoria).join("")
    : Tarjetas.vacio({ icono: "tienda", titulo: "Todavía no hay categorías", texto: "Vuelve pronto. Si eres el administrador, créalas en Panel → Categorías.", accion: { href: "index.html", txt: "Volver al inicio" } });
  Visual.marcarCargadas(grid);
})();
