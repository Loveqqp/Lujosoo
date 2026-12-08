/* ============================================================================
   CATEGORÍA  ·  js/paginas/categoria.js   (categoria.html?id=…)
   ----------------------------------------------------------------------------
   Una sola página para TODAS las categorías. Todo sale de los datos:

   · Filtros:
       - por lista de precios (si la categoría tiene más de una), con el
         nombre que la categoría le da ("Línea", "Lista"…);
       - por cada atributo marcado como "filtro" (Tamaño, Material…): las
         opciones son los valores que de verdad tienen los productos;
       - buscar dentro de la categoría;
       - ordenar (recomendados, nombre, precio).
   · Los productos se muestran de 24 en 24 ("Mostrar más") para que la página
     siga ligera aunque la categoría tenga cientos de productos.
   · El estado de los filtros se guarda en la dirección (?id=…&lista=…&q=…),
     así el botón "atrás" del navegador y los enlaces compartidos funcionan.
   ============================================================================ */
"use strict";

(async () => {
  Layout.iniciar("catalogo");
  const POR_PAGINA = 24;
  const id = Util.param("id");
  const grid = $("#gridProductos");
  grid.innerHTML = Tarjetas.esqueletos(6);

  let r;
  try { r = id ? await Datos.categoria(id) : null; }
  catch(e){ grid.innerHTML = Tarjetas.error(e.message); return; }
  if (!r){
    Layout.titulo("Categoría no encontrada");
    $("#migaCategoria").textContent = "No encontrada";
    $("#nombreCategoria").textContent = "No encontramos esa categoría";
    $("#descCategoria").textContent = "Puede que se haya ocultado o cambiado de nombre.";
    grid.innerHTML = Tarjetas.vacio({ icono: "tienda", titulo: "Revisa el catálogo", texto: "Ahí están todas las categorías disponibles.", accion: { href: "catalogo.html", txt: "Ver catálogo" } });
    const b = await Datos.categorias().catch(() => null); if (b) Layout.usarBase(b.base);
    return;
  }
  Layout.usarBase(r.base);
  Layout.aviso(r.aviso);
  const cat = r.categoria;
  Layout.titulo(cat.nombre);
  $("#migaCategoria").textContent = cat.nombre;
  $("#nombreCategoria").textContent = cat.nombre;
  $("#descCategoria").textContent = cat.descripcion;
  if (cat.info) $("#cabezaCategoria").insertAdjacentHTML("beforeend", `<div class="aviso">${Visual.icono("alerta")}<p class="info-extra">${esc(cat.info)}</p></div>`);

  /* ---------- Filtros disponibles (solo los que tienen sentido) ---------- */
  const listasUsadas = r.listas.filter(l => r.productos.some(p => p.lista === l.id));
  const atributosFiltro = cat.atributos.filter(a => a.filtro).map(a => {
    const valores = [...new Set(r.productos.map(p => p.filtros[a.id]).filter(v => v !== undefined))];
    const orden = a.opciones || [];
    valores.sort((x, y) => (orden.indexOf(x) - orden.indexOf(y)) || Modelo.cmp(Util.norm(x), Util.norm(y)));
    return { ...a, valores };
  }).filter(a => a.valores.length > 1);

  const url = new URLSearchParams(location.search);
  const estado = {
    lista: listasUsadas.some(l => l.id === url.get("lista")) ? url.get("lista") : "",
    q: url.get("q") || "",
    orden: ["nombre", "precio-menor", "precio-mayor"].includes(url.get("orden")) ? url.get("orden") : "",
    atr: Object.fromEntries(atributosFiltro.map(a => [a.id, a.valores.includes(url.get("f-" + a.id)) ? url.get("f-" + a.id) : ""])),
    mostrar: POR_PAGINA
  };

  const hayFiltros = listasUsadas.length > 1 || atributosFiltro.length || r.productos.length > 8;
  if (hayFiltros){
    const f = $("#filtros");
    f.hidden = false;
    // En celular los filtros empiezan cerrados (salvo que ya haya alguno activo) para no tapar los productos
    const activos = !!(estado.lista || estado.q || estado.orden || Object.values(estado.atr).some(Boolean));
    f.open = !matchMedia("(max-width: 720px)").matches || activos;
    f.innerHTML = `<summary>${Visual.icono("panel")}Filtrar y ordenar</summary><div class="filtros-cuerpo">
      ${listasUsadas.length > 1 ? `<div class="campo"><span class="etiqueta" id="tListas">${esc(cat.etiquetaLista)}</span>
        <div class="pastillas" role="group" aria-labelledby="tListas">${[["", "Todas"], ...listasUsadas.map(l => [l.id, l.nombre])].map(([v, t]) => `<button class="pastilla" type="button" data-lista="${esc(v)}" aria-pressed="${estado.lista === v}">${esc(t)}</button>`).join("")}</div></div>` : ""}
      <div class="filtros-fila">
        <div class="campo buscar-cat"><label for="qCategoria">Buscar en ${esc(cat.nombre)}</label><input id="qCategoria" type="search" value="${esc(estado.q)}" placeholder="Nombre, característica…" autocomplete="off"></div>
        ${atributosFiltro.map(a => `<div class="campo"><label for="f-${esc(a.id)}">${esc(a.nombre)}</label><select id="f-${esc(a.id)}" data-atr="${esc(a.id)}"><option value="">Todos</option>${a.valores.map(v => `<option${estado.atr[a.id] === v ? " selected" : ""}>${esc(v)}</option>`).join("")}</select></div>`).join("")}
        <div class="campo"><label for="ordenar">Ordenar</label><select id="ordenar">
          <option value="">Recomendados</option><option value="nombre"${estado.orden === "nombre" ? " selected" : ""}>Nombre (A–Z)</option>
          <option value="precio-menor"${estado.orden === "precio-menor" ? " selected" : ""}>Precio: menor a mayor</option><option value="precio-mayor"${estado.orden === "precio-mayor" ? " selected" : ""}>Precio: mayor a menor</option></select></div>
      </div></div>`;
    f.addEventListener("click", e => {
      const b = e.target.closest("[data-lista]"); if (!b) return;
      estado.lista = b.dataset.lista; estado.mostrar = POR_PAGINA;
      $$("[data-lista]", f).forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      dibujar();
    });
    f.addEventListener("input", Util.debounce(e => {
      if (e.target.id === "qCategoria"){ estado.q = e.target.value.trim(); estado.mostrar = POR_PAGINA; dibujar(); }
    }, 180));
    f.addEventListener("change", e => {
      if (e.target.id === "ordenar") estado.orden = e.target.value;
      else if (e.target.dataset.atr) estado.atr[e.target.dataset.atr] = e.target.value;
      else return;
      estado.mostrar = POR_PAGINA; dibujar();
    });
  }

  /* ---------- Filtrar, ordenar y dibujar ---------- */
  function filtrar(){
    const terms = Util.norm(estado.q).split(" ").filter(Boolean);
    let l = r.productos.filter(p =>
      (!estado.lista || p.lista === estado.lista) &&
      Object.entries(estado.atr).every(([k, v]) => !v || p.filtros[k] === v) &&
      (!terms.length || (hay => terms.every(t => hay.includes(t)))(Util.norm([p.nombre, p.descripcion, p.listaNombre, ...p.tarjeta.map(a => a.valor), ...Object.values(p.filtros)].join(" ")))));
    const pr = p => p.desde === null ? Infinity : p.desde;
    if (estado.orden === "nombre") l = [...l].sort((a, b) => Modelo.cmp(Util.norm(a.nombre), Util.norm(b.nombre)));
    if (estado.orden === "precio-menor") l = [...l].sort((a, b) => pr(a) - pr(b));
    if (estado.orden === "precio-mayor") l = [...l].sort((a, b) => (b.desde ?? -1) - (a.desde ?? -1));
    return l;
  }
  function guardarEnDireccion(){
    const u = new URLSearchParams({ id });
    if (estado.lista) u.set("lista", estado.lista);
    if (estado.q) u.set("q", estado.q);
    if (estado.orden) u.set("orden", estado.orden);
    Object.entries(estado.atr).forEach(([k, v]) => { if (v) u.set("f-" + k, v); });
    history.replaceState(null, "", "categoria.html?" + u.toString());
  }
  function dibujar(){
    const l = filtrar(), visibles = l.slice(0, estado.mostrar);
    const activos = !!(estado.lista || estado.q || Object.values(estado.atr).some(Boolean));
    $("#resumenFiltros").innerHTML = `<span>${activos ? `${Util.plural(l.length, "producto")} de ${r.productos.length}` : Util.plural(r.productos.length, "producto")}</span>${activos ? `<button type="button" class="enlace" id="limpiar">Quitar filtros</button>` : ""}`;
    grid.innerHTML = visibles.length
      ? visibles.map((p, i) => Tarjetas.producto(p, { contexto: "categoria", i })).join("")
      : activos ? Tarjetas.vacio({ icono: "buscar", titulo: "No hay productos con esos filtros", texto: "Quita algún filtro o busca con otra palabra." })
                : Tarjetas.vacio({ icono: "caja", titulo: "Esta categoría todavía no tiene productos", texto: "Vuelve pronto o revisa otras categorías.", accion: { href: "catalogo.html", txt: "Ver catálogo" } });
    $("#masResultados").hidden = l.length <= estado.mostrar;
    $("#btnMas").textContent = `Mostrar más productos (${l.length - visibles.length} restantes)`;
    Visual.marcarCargadas(grid);
    guardarEnDireccion();
  }
  $("#resumenFiltros").addEventListener("click", e => {
    if (e.target.id !== "limpiar") return;
    estado.lista = ""; estado.q = ""; Object.keys(estado.atr).forEach(k => estado.atr[k] = "");
    $$("[data-lista]").forEach(x => x.setAttribute("aria-pressed", String(!x.dataset.lista)));
    $$("#filtros select[data-atr]").forEach(s => s.value = "");
    const q = $("#qCategoria"); if (q) q.value = "";
    dibujar();
  });
  $("#btnMas").addEventListener("click", () => { estado.mostrar += POR_PAGINA; dibujar(); });
  dibujar();

  /* ---------- Enlace a la lista de precios de esta categoría ---------- */
  if (r.listas.length){
    const e = $("#enlacePrecios");
    e.hidden = false;
    e.innerHTML = `<div><h2 style="font-size:var(--t-xl)">Precios de ${esc(cat.nombre)}</h2><p>Compara todas las presentaciones en una sola tabla.</p></div><a class="btn secundario" href="precios.html?categoria=${encodeURIComponent(cat.id)}">${Visual.icono("lista")}Ver lista de precios</a>`;
  }
})();
