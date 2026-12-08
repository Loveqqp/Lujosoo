/* ============================================================================
   LISTA DE PRECIOS  ·  js/paginas/precios.js   (precios.html[?categoria=…])
   ----------------------------------------------------------------------------
   Muestra una categoría a la vez:
   · pestañas con sus listas de precio (Exterior, Premium…) → tablero de la
     lista elegida (componente ListaPrecios, sirve para cualquier categoría);
   · debajo, los productos con precio propio (variantes), si hay.
   Las pastillas de arriba cambian de categoría sin recargar la página.
   ============================================================================ */
"use strict";

(async () => {
  Layout.iniciar("precios");
  const cont = $("#listasPrecios");
  cont.innerHTML = `<div class="esqueleto" style="height:64px;margin-bottom:18px"></div><div class="esqueleto" style="height:360px"></div>`;
  const cache = new Map();          // idCategoria → datos de sus precios
  const listaActiva = new Map();    // idCategoria → id de la lista elegida
  let actual = Util.param("categoria");

  let r;
  try { r = await Datos.precios(actual); }
  catch(e){ cont.innerHTML = Tarjetas.error(e.message); return; }
  Layout.usarBase(r.base);
  Layout.titulo("Lista de precios");
  Layout.aviso(r.aviso);
  r.categorias.forEach(c => cache.set(c.id, c));
  if (!actual && r.categorias[0]) actual = r.categorias[0].id;

  const menu = r.base.menu;
  if (menu.length > 1){
    $("#elegirCategoria").innerHTML = menu.map(m => `<button class="pastilla" type="button" data-cat="${esc(m.id)}" aria-pressed="${m.id === actual}">${esc(m.nombre)}</button>`).join("");
    $("#elegirCategoria").addEventListener("click", async e => {
      const b = e.target.closest("[data-cat]"); if (!b || b.dataset.cat === actual) return;
      actual = b.dataset.cat;
      $$("[data-cat]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      history.replaceState(null, "", "precios.html?categoria=" + encodeURIComponent(actual));
      await mostrar();
    });
  }
  const aviso = r.base.contenido.avisoPrecios;

  let turno = 0;   // si el visitante cambia de categoría rápido, solo cuenta la última respuesta
  async function mostrar(){
    const mio = ++turno;
    let c = cache.get(actual);
    if (!c && actual){
      cont.innerHTML = `<div class="esqueleto" style="height:360px"></div>`;
      try { const x = await Datos.precios(actual); c = x.categorias[0] || null; if (c) cache.set(actual, c); }
      catch(e){ if (mio === turno) cont.innerHTML = Tarjetas.error(e.message); return; }
      if (mio !== turno) return;
    }
    if (!c){
      const nombre = (menu.find(m => m.id === actual) || {}).nombre;
      cont.innerHTML = Tarjetas.vacio({ icono: "lista", titulo: nombre ? `${nombre} todavía no tiene precios publicados` : "Todavía no hay precios publicados", texto: "Escríbenos y te damos precio al momento.", accion: { href: "index.html#contacto", txt: "Contactar" } });
      $("#notasPrecios").textContent = "";
      return;
    }
    Layout.titulo(`Precios de ${c.nombre}`);
    if (!c.listas.some(l => l.id === listaActiva.get(c.id))) listaActiva.set(c.id, c.listas[0] && c.listas[0].id);
    const activa = c.listas.find(l => l.id === listaActiva.get(c.id));
    cont.innerHTML = `
      ${c.listas.length > 1 ? `<div class="pestanas-lista" role="tablist" aria-label="${esc(c.etiquetaLista)}s de ${esc(c.nombre)}">${ListaPrecios.pestanas(c.listas, activa.id)}</div>` : ""}
      <div id="tableroActivo" role="tabpanel">${activa ? ListaPrecios.tablero(activa) : ""}</div>
      ${ListaPrecios.propios(c.propios)}`;
    ListaPrecios.animar(cont);
    const porUnidad = c.listas.some(l => l.presentaciones.filter(p => p.cantidad > 0).length > 1);
    $("#notasPrecios").innerHTML = `<span>${esc(aviso)}</span>${porUnidad ? "<span>Mientras más grande la presentación, menor el precio por unidad.</span>" : ""}`;
  }
  cont.addEventListener("click", e => {
    const b = e.target.closest("[data-lista]"); if (!b) return;
    const c = cache.get(actual); listaActiva.set(actual, b.dataset.lista);
    $$("[data-lista]", cont).forEach(x => x.setAttribute("aria-selected", String(x === b)));
    $("#tableroActivo").innerHTML = ListaPrecios.tablero(c.listas.find(l => l.id === b.dataset.lista));
    ListaPrecios.animar($("#tableroActivo"));
  });
  // Flechas del teclado para moverse entre pestañas
  cont.addEventListener("keydown", e => {
    const b = e.target.closest("[data-lista]"); if (!b || !["ArrowRight", "ArrowLeft"].includes(e.key)) return;
    const todos = $$("[data-lista]", cont), i = todos.indexOf(b), sig = todos[(i + (e.key === "ArrowRight" ? 1 : -1) + todos.length) % todos.length];
    sig.focus(); sig.click();
  });
  await mostrar();
})();
