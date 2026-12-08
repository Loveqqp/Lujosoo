/* ============================================================================
   RESULTADOS DE BÚSQUEDA  ·  js/paginas/buscar.js   (buscar.html?q=…)
   ----------------------------------------------------------------------------
   Muestra hasta 60 resultados de todas las categorías (mismo buscador que el
   encabezado: Datos.buscar). Cada tarjeta lleva a su producto.
   ============================================================================ */
"use strict";

(async () => {
  Layout.iniciar("");
  const q = Util.param("q").trim(), grid = $("#gridResultados");
  if (!q){
    Layout.titulo("Buscar");
    grid.innerHTML = Tarjetas.vacio({ icono: "buscar", titulo: "¿Qué estás buscando?", texto: "Escribe en el buscador de arriba el nombre de un producto, una categoría o una característica." });
    const b = await Datos.categorias().catch(() => null); if (b) Layout.usarBase(b.base);
    return;
  }
  $("#tituloBusqueda").textContent = `Resultados para “${q}”`;
  grid.innerHTML = Tarjetas.esqueletos(4);
  let r;
  try { r = await Datos.buscar(q, { limite: 60 }); }
  catch(e){ grid.innerHTML = Tarjetas.error(e.message); return; }
  Layout.usarBase(r.base);
  Layout.titulo(`Buscar: ${q}`);
  Layout.aviso(r.aviso);
  $("#totalBusqueda").textContent = r.total > r.resultados.length ? `Se muestran ${r.resultados.length} de ${r.total}. Escribe algo más específico para afinar.` : Util.plural(r.total, "resultado");
  grid.innerHTML = r.resultados.length
    ? r.resultados.map((p, i) => Tarjetas.producto(p, { i })).join("")
    : Tarjetas.vacio({ icono: "buscar", titulo: "No encontramos productos", texto: "Revisa cómo se escribe o prueba con otra palabra (un color, un tamaño, una marca).", accion: { href: "catalogo.html", txt: "Ver catálogo" } });
  Visual.marcarCargadas(grid);
})();
