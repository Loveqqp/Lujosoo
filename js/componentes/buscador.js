/* ============================================================================
   BUSCADOR DEL ENCABEZADO  ·  js/componentes/buscador.js
   ----------------------------------------------------------------------------
   Cómo funciona:
   1. Al escribir (espera 150 ms a que dejes de teclear) pide
      Datos.buscar(texto, { limite: 6, ligero: true }).
        · Con servidor: busca en MySQL (columna productos.busqueda), así no
          hace falta tener el catálogo cargado en la página.
        · Sin servidor: busca en el catálogo del navegador (Consultas.buscar).
   2. Muestra foto, nombre (resaltando lo escrito), categoría y precio.
   3. Elegir un resultado lleva a producto.html?id=… ; Enter sin elegir lleva a
      buscar.html?q=… con todos los resultados.
   Teclado: ↑ ↓ para moverse, Enter para abrir, Esc para cerrar, "/" para enfocar.

   Si llega una respuesta vieja (escribiste más rápido que la red), se ignora.

   Depende de: utilidades, imagenes (Visual), datos
   ============================================================================ */
"use strict";

window.Buscador = (() => {
  function montar(cont, { placeholder = "Buscar productos" } = {}){
    if (!cont) return;
    cont.innerHTML = `<form class="campo-buscar" role="search" action="buscar.html">
        ${Visual.icono("buscar")}
        <input name="q" type="search" placeholder="${esc(placeholder)}" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="resultadosBusqueda" aria-autocomplete="list" aria-label="Buscar en la tienda">
        <kbd aria-hidden="true">/</kbd>
      </form>
      <div class="resultados-busqueda" id="resultadosBusqueda" role="listbox" aria-label="Resultados" hidden></div>`;
    const form = cont.querySelector("form"), q = cont.querySelector("input"), caja = cont.querySelector("#resultadosBusqueda");
    let turno = 0, idx = -1;

    const cerrar = () => { caja.hidden = true; q.setAttribute("aria-expanded", "false"); q.removeAttribute("aria-activedescendant"); idx = -1; };
    const abrir = () => { caja.hidden = false; q.setAttribute("aria-expanded", "true"); };
    function resaltar(nombre, texto){
      const n = Util.norm(nombre), t = Util.norm(texto).split(" ")[0];
      const i = t ? n.indexOf(t) : -1;
      // Util.norm conserva la longitud en español (quita acentos, no letras), así que las posiciones coinciden
      return i < 0 || n.length !== nombre.length ? esc(nombre) : esc(nombre.slice(0, i)) + "<mark>" + esc(nombre.slice(i, i + t.length)) + "</mark>" + esc(nombre.slice(i + t.length));
    }
    function marcar(nuevo){
      const ops = $$(".res", caja); if (!ops.length) return;
      idx = (nuevo + ops.length) % ops.length;
      ops.forEach((o, i) => o.setAttribute("aria-selected", String(i === idx)));
      q.setAttribute("aria-activedescendant", ops[idx].id);
      ops[idx].scrollIntoView({ block: "nearest" });
    }

    const buscar = Util.debounce(async () => {
      const texto = q.value.trim();
      if (!texto){ cerrar(); return; }
      const mio = ++turno;
      caja.innerHTML = `<p class="res-nada">Buscando…</p>`; abrir();
      let r;
      try { r = await Datos.buscar(texto, { limite: 6, ligero: true }); }
      catch(e){ if (mio === turno) caja.innerHTML = `<p class="res-nada">No se pudo buscar: ${esc(e.message)}</p>`; return; }
      if (mio !== turno) return;   // respuesta vieja
      idx = -1;
      if (!r.resultados.length){
        caja.innerHTML = `<p class="res-nada">No encontramos “${esc(texto)}”. Prueba con otra palabra, una categoría o una característica.</p>`;
        return;
      }
      caja.innerHTML = r.resultados.map((p, i) => `<a class="res" id="res${i}" role="option" aria-selected="false" href="producto.html?id=${encodeURIComponent(p.id)}">
          ${Visual.miniatura(p)}
          <span class="res-txt"><span class="res-nombre">${resaltar(p.nombre, texto)}</span><span class="res-meta">${esc(p.categoriaNombre)}${p.listaNombre ? " · " + esc(p.listaNombre) : ""}</span></span>
          <span class="res-precio num">${p.desde !== null ? Util.dinero(p.desde) : ""}</span></a>`).join("")
        + `<a class="res-todos" href="buscar.html?q=${encodeURIComponent(texto)}">${r.total > r.resultados.length ? `Ver los ${r.total} resultados` : "Ver en una página"}</a>`;
      Visual.marcarCargadas(caja);
    }, 150);

    q.addEventListener("input", buscar);
    q.addEventListener("focus", () => { if (q.value.trim() && caja.innerHTML) abrir(); });
    q.addEventListener("keydown", e => {
      if (e.key === "ArrowDown"){ e.preventDefault(); if (caja.hidden) buscar(); else marcar(idx + 1); }
      else if (e.key === "ArrowUp"){ e.preventDefault(); marcar(idx - 1); }
      else if (e.key === "Escape"){ cerrar(); }
      else if (e.key === "Enter" && idx >= 0){ e.preventDefault(); const o = $$(".res", caja)[idx]; if (o) location.href = o.getAttribute("href"); }
    });
    form.addEventListener("submit", e => { if (!q.value.trim()){ e.preventDefault(); q.focus(); } });
    document.addEventListener("pointerdown", e => { if (!cont.contains(e.target)) cerrar(); });
    document.addEventListener("keydown", e => {
      const t = document.activeElement && document.activeElement.tagName;
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(t || "") && !document.querySelector("dialog[open]")){ e.preventDefault(); q.focus(); }
    });
    // En buscar.html el campo muestra lo que se buscó
    if (/buscar\.html$/.test(location.pathname)) q.value = Util.param("q");
  }
  return { montar };
})();
