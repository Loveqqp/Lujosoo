/* ============================================================================
   DATOS DE LA TIENDA  ·  js/core/datos.js
   ----------------------------------------------------------------------------
   Única puerta por la que las páginas piden información. Cada función
   devuelve una Promise con la respuesta ya lista para dibujar:

     Datos.inicio()              → portada: categorías, destacados, cinta, promociones, cifras
     Datos.categorias()          → tarjetas de categorías (catalogo.html)
     Datos.categoria(id)         → una categoría con sus listas y productos (null si no existe)
     Datos.producto(id)          → detalle de un producto + relacionados (null si no existe)
     Datos.precios(idCategoria?) → listas de precios (de todas o de una categoría)
     Datos.buscar(texto, { limite, ligero }) → { resultados, total }
     Datos.varios(ids)           → productos del pedido con precios actuales

   Toda respuesta (menos buscar ligero y varios) trae "base":
     { sitio, contenido, menu: [{ id, nombre }] }  → para encabezado y pie.

   Con servidor pregunta a api/catalogo.php (MySQL). Sin servidor responde
   js/core/consultas.js con el catálogo del navegador. Si el servidor falla,
   se muestra el catálogo de js/catalogo-inicial.js y la respuesta trae
   "aviso" con el problema, para que la página lo diga (nunca queda en blanco).

   Depende de: utilidades.js, modelo.js, consultas.js, almacen.js
   ============================================================================ */
"use strict";

window.Datos = (() => {
  const cache = new Map();   // respuestas ya pedidas en esta página (evita repetir peticiones)

  async function pedir(accion, params, local){
    const modo = await Almacen.detectar();
    if (modo === "servidor"){
      const qs = new URLSearchParams(Object.assign({ accion }, params,Util.param("vistaPrevia")==="1"?{preview:"1",perfil:Util.param("perfil")}:{})).toString();
      if (cache.has(qs)) return cache.get(qs);
      try {
        const j = await Almacen.api("api/catalogo.php?" + qs);
        const r = j.respuesta === undefined ? null : j.respuesta;
        cache.set(qs, r);
        return r;
      } catch(e){
        if (e.status === 404) return null;     // no existe (categoría o producto borrado)
        console.warn("Lujoso: el servidor no respondió, se muestra el catálogo del código.", e);
        const r = local(Modelo.normalizar(Util.clone(await Almacen.cargarInicial())));
        if (r && typeof r === "object") r.aviso = e.message;
        return r;
      }
    }
    return local(await Almacen.catalogoLocal());
  }

  return {
    inicio: () => pedir("inicio", {}, c => Consultas.inicio(c)),
    categorias: () => pedir("categorias", {}, c => Consultas.categorias(c)),
    categoria: id => pedir("categoria", { id }, c => Consultas.categoria(c, id)),
    producto: id => pedir("producto", { id }, c => Consultas.producto(c, id)),
    precios: (cat = "") => pedir("precios", cat ? { categoria: cat } : {}, c => Consultas.precios(c, cat)),
    buscar: (q, { limite = 8, ligero = false } = {}) => pedir("buscar", Object.assign({ q, limite }, ligero ? { ligero: 1 } : {}), c => {
      const r = Consultas.buscar(c, q, limite);
      return ligero ? r : Object.assign({ base: Consultas.base(c) }, r);
    }),
    varios: ids => ids.length ? pedir("varios", { ids: ids.join(",") }, c => Consultas.varios(c, ids)) : Promise.resolve({ productos: [] })
  };
})();
