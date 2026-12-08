/* ============================================================================
   CONSULTAS LOCALES  ·  js/core/consultas.js
   ----------------------------------------------------------------------------
   Responde las preguntas de cada página ("¿qué muestro en el inicio?",
   "¿qué productos tiene esta categoría?"…) usando un catálogo completo que
   ya está en memoria. Se usa SIN servidor (doble clic en index.html, hosting
   sin PHP o claude.ai).

   Con servidor, las mismas preguntas las responde api/catalogo.php con
   consultas a MySQL (solo trae lo necesario, así escala a miles de productos).

   ⚠ CONTRATO: cada función de aquí devuelve EXACTAMENTE la misma forma que su
     acción equivalente en api/lib/consultas.php. Las páginas no saben (ni les
     importa) de dónde vino la respuesta. Si cambias una forma, cambia las dos
     y corre la prueba de paridad (ver README → "Pruebas").

   Depende de: utilidades.js, modelo.js

   Todas reciben "c" = catálogo normalizado (Modelo.normalizar).
   ============================================================================ */
"use strict";

window.Consultas = (() => {
  const M = Modelo;

  /* Categorías activas en orden. */
  const categoriasActivas = c => c.categorias.filter(x => x.activa).sort(M.porOrden);
  /* Productos que se ven en la tienda, ordenados por categoría y luego por su orden. */
  function productosVisibles(c){
    const x = M.indice(c);
    return c.productos.filter(p => M.visible(c, p, x)).sort((a, b) =>
      (x.categorias.get(a.categoria).orden - x.categorias.get(b.categoria).orden) || M.cmp(a.categoria, b.categoria) || M.porOrden(a, b));
  }

  /* Datos que necesita cualquier página: sitio, textos y menú de categorías. */
  function base(c){
    return { sitio: c.sitio, contenido: c.contenido, menu: categoriasActivas(c).map(x => ({ id: x.id, nombre: x.nombre })) };
  }

  /* Categoría para tarjetas: cuántos productos tiene y desde qué precio. */
  function categoriaResumen(c, cat, visibles){
    const ps = visibles.filter(p => p.categoria === cat.id);
    const precios = ps.map(p => M.desde(c, p)).filter(v => v !== null);
    return { id: cat.id, nombre: cat.nombre, descripcion: cat.descripcion, imagen: cat.imagen, icono: cat.icono, conteo: ps.length, desde: precios.length ? Math.min(...precios) : null };
  }

  function inicio(c){
    const vis = productosVisibles(c), activas = categoriasActivas(c);
    const idsAct = new Set(activas.map(x => x.id));
    const listas = c.listas.filter(l => idsAct.has(l.categoria));
    const dest = vis.filter(p => p.destacado);
    // Rango de presentaciones ("14g – 224g") solo si todas usan la misma unidad
    const conCant = listas.filter(l => l.presentaciones.some(p => p.cantidad > 0));
    let rango = "";
    if (conCant.length && conCant.every(l => l.unidad === conCant[0].unidad)){
      const cs = conCant.flatMap(l => l.presentaciones.filter(p => p.cantidad > 0).map(p => p.cantidad));
      const u = conCant[0].unidad, mn = Math.min(...cs), mx = Math.max(...cs);
      rango = mn === mx ? M.etiquetaPresentacion({ cantidad: mn }, u) : M.etiquetaPresentacion({ cantidad: mn }, u) + " – " + M.etiquetaPresentacion({ cantidad: mx }, u);
    }
    return {
      base: base(c),
      categorias: activas.map(cat => categoriaResumen(c, cat, vis)),
      destacados: (dest.length ? dest : vis).slice(0, 8).map(p => M.resumen(c, p)),
      cinta: vis.slice(0, 30).map(p => M.resumen(c, p)),
      promociones: c.contenido.promociones.filter(p => M.promocionVigente(p)&&p.ubicacion!=="catalogo").sort((a,b)=>b.prioridad-a.prioridad),
      cifras: { productos: vis.length, categorias: activas.length, listas: listas.length, rango }
    };
  }

  function categorias(c){
    const vis = productosVisibles(c);
    return { base: base(c), categorias: categoriasActivas(c).map(cat => categoriaResumen(c, cat, vis)) };
  }

  /* Una categoría con sus listas y productos. null si no existe o está oculta. */
  function categoria(c, id){
    const cat = c.categorias.find(x => x.id === id);
    if (!cat || !cat.activa) return null;
    const conFiltro = cat.atributos.filter(a => a.filtro);
    return {
      base: base(c),
      categoria: { id: cat.id, nombre: cat.nombre, descripcion: cat.descripcion, imagen: cat.imagen, icono: cat.icono, info: cat.info, etiquetaLista: cat.etiquetaLista, respaldo: cat.respaldo, atributos: cat.atributos },
      listas: c.listas.filter(l => l.categoria === id).sort(M.porOrden).map(l => ({
        id: l.id, nombre: l.nombre, etiqueta: l.etiqueta, descripcion: l.descripcion, unidad: l.unidad,
        presentaciones: l.presentaciones.map(p => ({ id: p.id, nombre: M.etiquetaPresentacion(p, l.unidad) }))
      })),
      productos: productosVisibles(c).filter(p => p.categoria === id).map(p => Object.assign(M.resumen(c, p), {
        filtros: Object.fromEntries(conFiltro.filter(a => p.atributos[a.id] !== undefined).map(a => [a.id, M.valorAtributo(a, p.atributos[a.id])]))
      }))
    };
  }

  /* Página de un producto: todo su detalle + relacionados. null si no se ve. */
  function producto(c, id){
    const x = M.indice(c), p = x.productos.get(id);
    if (!p || !M.visible(c, p, x)) return null;
    const cat = x.categorias.get(p.categoria), l = p.lista ? x.listas.get(p.lista) : null;
    const detalle = Object.assign(M.resumen(c, p), {
      galeria: p.galeria, atributos: M.atributosDe(cat, p), extras: p.extras,
      variantes: M.variantesDe(c, p),
      listaInfo: l ? { id: l.id, nombre: l.nombre, etiqueta: l.etiqueta, descripcion: l.descripcion, unidad: l.unidad } : null,
      etiquetaLista: cat.etiquetaLista,
      mismoPrecio: p.grupo ? (x.porGrupo.get(p.grupo) || []).filter(o => o.id !== p.id).map(o => ({ id: o.id, nombre: o.nombre })) : []
    });
    // Relacionados: misma categoría; primero los de la misma lista de precios
    const rel = productosVisibles(c).filter(o => o.categoria === p.categoria && o.id !== p.id)
      .sort((a, b) => ((p.lista && b.lista === p.lista) - (p.lista && a.lista === p.lista)) || M.porOrden(a, b))
      .slice(0, 8).map(o => M.resumen(c, o));
    return { base: base(c), producto: detalle, relacionados: rel };
  }

  const mini = (c, p) => { const r = M.resumen(c, p); return { id: r.id, nombre: r.nombre, imagen: r.imagen, dibujo: r.dibujo, ajustes: r.ajustes, respaldo: r.respaldo }; };

  /* Listas de precios de todas las categorías (o de una, con catId). */
  function precios(c, catId){
    const x = M.indice(c), vis = productosVisibles(c);
    const cats = categoriasActivas(c).filter(cat => !catId || cat.id === catId).map(cat => {
      const listas = c.listas.filter(l => l.categoria === cat.id).sort(M.porOrden).map(l => {
        const grupos = l.grupos.filter(g => (x.porGrupo.get(g.id) || []).length);
        return {
          id: l.id, nombre: l.nombre, etiqueta: l.etiqueta, descripcion: l.descripcion, unidad: l.unidad,
          presentaciones: l.presentaciones.map(p => ({ id: p.id, nombre: M.etiquetaPresentacion(p, l.unidad), cantidad: p.cantidad })),
          grupos: grupos.map((g, i) => ({
            id: g.id, nombre: g.nombre || (grupos.length > 1 ? "Precio " + M.letra(i) : ""),
            precios: l.presentaciones.map(p => g.precios[p.id] || 0),
            productos: x.porGrupo.get(g.id).map(p => mini(c, p))
          }))
        };
      });
      const propios = vis.filter(p => p.categoria === cat.id && !p.grupo && p.variantes.length)
        .map(p => Object.assign(mini(c, p), { variantes: p.variantes.map(v => ({ id: v.id, nombre: v.nombre, precio: v.precio, existencia: v.existencia })) }));
      return { id: cat.id, nombre: cat.nombre, etiquetaLista: cat.etiquetaLista, listas, propios };
    }).filter(cat => cat.listas.length || cat.propios.length);
    return { base: base(c), categorias: cats };
  }

  /* Buscador: todas las palabras deben aparecer (en nombre, categoría, lista,
     descripción, atributos, extras o variantes). Primero los que EMPIEZAN con
     lo que se escribió, luego los que lo contienen en el nombre. */
  function buscar(c, q, limite = 8){
    const terms = Util.norm(q).split(" ").filter(Boolean).slice(0, 6);
    if (!terms.length) return { resultados: [], total: 0 };
    const t0 = terms[0];
    const lista = productosVisibles(c).map((p, i) => ({ p, i, n: Util.norm(p.nombre) })).filter(o => {
      const hay = M.textoBusqueda(c, o.p); return terms.every(t => hay.includes(t));
    });
    lista.sort((a, b) => ((a.n.startsWith(t0) ? 0 : 1) - (b.n.startsWith(t0) ? 0 : 1)) || ((a.n.includes(t0) ? 0 : 1) - (b.n.includes(t0) ? 0 : 1)) || (a.i - b.i));
    return { resultados: lista.slice(0, Math.max(1, Math.min(100, limite))).map(o => M.resumen(c, o.p)), total: lista.length };
  }

  /* Varios productos por id (carrito): resumen + presentaciones con precio. */
  function varios(c, ids){
    const x = M.indice(c);
    return { productos: ids.slice(0, 100).map(id => x.productos.get(id)).filter(p => p && M.visible(c, p, x))
      .map(p => Object.assign(M.resumen(c, p), { variantes: M.variantesDe(c, p) })) };
  }

  return { base, inicio, categorias, categoria, producto, precios, buscar, varios, productosVisibles };
})();
