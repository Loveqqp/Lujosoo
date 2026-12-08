/* ============================================================================
   PANEL · PRODUCTOS  ·  js/admin/productos.js   (#productos)
   ----------------------------------------------------------------------------
   Lista:  #productos?categoria=…&estado=…&q=…
           Buscar, filtrar, marcar destacados (estrella), ordenar dentro de
           una categoría (↑ ↓), editar, duplicar y ver en la tienda.
   Editor: #productos/nuevo?categoria=…  ·  #productos/editar/{id}  ·  #productos/duplicar/{id}

   CÓMO AGREGAR UN PRODUCTO: Productos → "Agregar producto" → nombre y
   categoría → foto → precio → características → "Crear producto".

   PRECIO de un producto (elige una forma):
     · "De una lista de precios": el producto toma los precios de una columna
       (grupo) de una lista de su categoría. Todos los de la misma columna
       cuestan lo mismo. Así funcionan los frijoles.
     · "Precio propio": el producto tiene sus variantes, cada una con su
       precio y (opcional) su existencia: "16 oz — $189.50 — quedan 4".
   CARACTERÍSTICAS: los campos salen de la categoría (Panel → Categorías).
   Los EXTRAS son datos libres solo de este producto (Garantía: 1 año).
   ============================================================================ */
"use strict";

(() => {
  const I = n => Visual.icono(n);
  const POR_PAGINA = 50;
  const ESTADOS = [["", "Todos"], ["visibles", "Visibles"], ["ocultos", "Ocultos"], ["destacados", "Destacados"], ["agotados", "Agotados"], ["sin-precio", "Sin precio"], ["sin-foto", "Sin foto"]];
  const PATRONES = [["liso", "Liso"], ["manchas", "Con manchas"], ["vetas", "Con vetas"], ["bicolor", "Bicolor"]];

  /* ================= LISTA ================= */
  function lista(t, r){
    let c = Admin.cat;   // se reemplaza después de cada guardado
    const f = { categoria: r.q.get("categoria") || "", estado: r.q.get("estado") || "", q: r.q.get("q") || "", pagina: Math.max(1, +r.q.get("pagina") || 1) };
    const cats = [...c.categorias].sort(Modelo.porOrden);
    const catDe = id => c.categorias.find(x => x.id === id);
    t.innerHTML = `<div class="adm-cabeza"><div><h1>Productos</h1><p>Toca un producto para editar su foto, precio y características. La estrella lo muestra en la portada.</p></div>
      <a class="btn primario" href="admin/index.html#productos/nuevo${f.categoria ? "?categoria=" + encodeURIComponent(f.categoria) : ""}">${I("mas")}Agregar producto</a></div>
      <div class="adm-herramientas" id="filtrosProd">
        ${Admin.campo({ etiqueta: "Buscar", tipo: "search", valor: f.q, id: "fq", clase: "ancho", placeholder: "Nombre, característica, id…" })}
        ${Admin.campo({ etiqueta: "Categoría", tipo: "select", valor: f.categoria, id: "fcat", opciones: [["", "Todas"], ...cats.map(x => [x.id, x.nombre])] })}
        ${Admin.campo({ etiqueta: "Mostrar", tipo: "select", valor: f.estado, id: "festado", opciones: ESTADOS })}
      </div>
      <div id="tablaProd"></div>`;

    function filtrados(){
      const terms = Util.norm(f.q).split(" ").filter(Boolean);
      return c.productos.filter(p => {
        if (f.categoria && p.categoria !== f.categoria) return false;
        if (terms.length){ const hay = Modelo.textoBusqueda(c, p) + " " + p.id; if (!terms.every(x => hay.includes(x))) return false; }
        switch (f.estado){
          case "visibles": return Modelo.visible(c, p);
          case "ocultos": return !Modelo.visible(c, p);
          case "destacados": return p.destacado;
          case "agotados": return !p.disponible || (p.variantes.length && p.variantes.every(v => v.existencia === 0));
          case "sin-precio": return Modelo.desde(c, p) === null;
          case "sin-foto": return !Visual.fotoDe(p);
        }
        return true;
      }).sort((a, b) => ((catDe(a.categoria) || {}).orden - (catDe(b.categoria) || {}).orden) || Modelo.cmp(a.categoria, b.categoria) || Modelo.porOrden(a, b));
    }
    function dibujar(){
      const l = filtrados(), paginas = Math.max(1, Math.ceil(l.length / POR_PAGINA));
      f.pagina = Math.min(f.pagina, paginas);
      const vis = l.slice((f.pagina - 1) * POR_PAGINA, f.pagina * POR_PAGINA);
      const ordenable = f.categoria && !f.q && !f.estado;
      $("#tablaProd").innerHTML = vis.length ? `<p class="ayuda" style="margin-bottom:8px">${Util.plural(l.length, "producto")}${ordenable ? " · usa ↑ ↓ para cambiar el orden en la tienda" : f.categoria ? "" : " · elige una categoría para cambiar el orden"}</p>
        <div class="tabla-desliza-adm"><table class="tabla-adm apilar">
        <thead><tr><th>Foto</th><th>Producto</th><th>Categoría</th><th>Precio</th><th>Estado</th><th title="Destacado">★</th><th class="der">Acciones</th></tr></thead>
        <tbody>${vis.map((p, i) => {
          const d = Modelo.desde(c, p), cat = catDe(p.categoria), l2 = p.lista && c.listas.find(x => x.id === p.lista);
          const estados = [!p.activo ? `<span class="etiqueta-estado neutro">Oculto</span>` : "", cat && !cat.activa ? `<span class="etiqueta-estado neutro">Categoría oculta</span>` : "", !p.disponible ? `<span class="etiqueta-estado no">Agotado</span>` : ""].join(" ") || `<span class="etiqueta-estado si">Visible</span>`;
          const idx = (f.pagina - 1) * POR_PAGINA + i;
          return `<tr class="${Modelo.visible(c, p) ? "" : "oculta"}">
            <td class="c-foto">${Visual.miniatura(Object.assign({}, p, { respaldo: cat ? cat.respaldo : "inicial" }))}</td>
            <td class="nombre"><a href="admin/index.html#productos/editar/${encodeURIComponent(p.id)}" style="text-decoration:none"><b>${esc(p.nombre)}</b></a><small>${esc(p.id)}${l2 ? " · " + esc(l2.nombre) : ""}</small></td>
            <td>${esc(cat ? cat.nombre : "—")}</td>
            <td class="num">${d === null ? `<span class="etiqueta-estado no">Sin precio</span>` : "desde " + Util.dinero(d)}</td>
            <td>${estados}</td>
            <td><button class="estrella" type="button" data-destacar="${esc(p.id)}" aria-pressed="${p.destacado}" aria-label="${p.destacado ? "Quitar de destacados" : "Marcar como destacado"}">${I("estrella")}</button></td>
            <td class="acc-td"><div class="acc">
              ${ordenable ? `<button class="btn icono chico suave" type="button" data-orden="-1" data-i="${idx}" aria-label="Subir"${idx === 0 ? " disabled" : ""}>${I("arriba")}</button><button class="btn icono chico suave" type="button" data-orden="1" data-i="${idx}" aria-label="Bajar"${idx === l.length - 1 ? " disabled" : ""}>${I("abajo")}</button>` : ""}
              <a class="btn chico suave" href="admin/index.html#productos/editar/${encodeURIComponent(p.id)}">${I("editar")}Editar</a>
              <a class="btn chico suave" href="admin/index.html#productos/duplicar/${encodeURIComponent(p.id)}">${I("copiar")}Duplicar</a>
              <a class="btn icono chico suave" href="producto.html?id=${encodeURIComponent(p.id)}" target="_blank" rel="noopener" aria-label="Ver en la tienda">${I("ojo")}</a>
            </div></td></tr>`;
        }).join("")}</tbody></table></div>
        ${paginas > 1 ? `<div class="paginacion"><button class="btn chico suave" type="button" data-pagina="${f.pagina - 1}"${f.pagina === 1 ? " disabled" : ""}>Anterior</button><span>Página ${f.pagina} de ${paginas}</span><button class="btn chico suave" type="button" data-pagina="${f.pagina + 1}"${f.pagina === paginas ? " disabled" : ""}>Siguiente</button></div>` : ""}`
        : Tarjetas.vacio({ icono: "caja", titulo: c.productos.length ? "No hay productos con esos filtros" : "Todavía no hay productos", texto: c.productos.length ? "Cambia la búsqueda o los filtros." : "Agrega el primero.", accion: c.productos.length ? null : { href: "admin/index.html#productos/nuevo", txt: "Agregar producto" } });
      Visual.marcarCargadas(t);
      // Guardar filtros en la dirección sin volver a dibujar la vista
      const u = new URLSearchParams(); if (f.categoria) u.set("categoria", f.categoria); if (f.estado) u.set("estado", f.estado); if (f.q) u.set("q", f.q); if (f.pagina > 1) u.set("pagina", f.pagina);
      history.replaceState(null, "", "admin/index.html#productos" + (u.toString() ? "?" + u : ""));
      return l;
    }
    let actual = dibujar();
    $("#filtrosProd").addEventListener("input", Util.debounce(e => { if (e.target.id === "fq"){ f.q = e.target.value.trim(); f.pagina = 1; actual = dibujar(); } }, 200));
    $("#filtrosProd").addEventListener("change", e => {
      if (e.target.id === "fcat") f.categoria = e.target.value; else if (e.target.id === "festado") f.estado = e.target.value; else return;
      f.pagina = 1; actual = dibujar();
    });
    let ocupado = false;   // un guardado a la vez (estrella u orden), así no se usa una lista vieja
    t.addEventListener("click", async e => {
      if (ocupado) return;
      const pg = e.target.closest("[data-pagina]"); if (pg){ f.pagina = +pg.dataset.pagina; actual = dibujar(); window.scrollTo(0, 0); return; }
      const st = e.target.closest("[data-destacar]");
      if (st){
        const p = Util.clone(c.productos.find(x => x.id === st.dataset.destacar)); p.destacado = !p.destacado;
        ocupado = true;
        try { if (await Admin.guardar("guardar_producto", { producto: p }, st)){ c = Admin.cat; actual = dibujar(); } } finally { ocupado = false; }
        return;
      }
      const o = e.target.closest("[data-orden]");
      if (o){
        const ids = actual.map(p => p.id), i = +o.dataset.i, j = i + +o.dataset.orden;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        ocupado = true;
        try { if (await Admin.guardar("ordenar_productos", { ids }, o)){ c = Admin.cat; actual = dibujar(); } } finally { ocupado = false; }
      }
    });
  }

  /* ================= EDITOR ================= */
  function editor(t, modo, id, q){
    const c = Admin.cat;
    const original = id ? c.productos.find(p => p.id === id) : null;
    if (id && !original){ t.innerHTML = Tarjetas.vacio({ icono: "alerta", titulo: "Ese producto ya no existe", accion: { href: "admin/index.html#productos", txt: "Volver a productos" } }); return; }
    if (!c.categorias.length){ t.innerHTML = Tarjetas.vacio({ icono: "etiqueta", titulo: "Primero crea una categoría", texto: "Todo producto pertenece a una categoría (Frijoles, Herramientas…).", accion: { href: "admin/index.html#categorias/nueva", txt: "Nueva categoría" } }); return; }
    const nuevo = modo !== "editar";
    const catInicial = (q.get("categoria") && c.categorias.some(x => x.id === q.get("categoria"))) ? q.get("categoria") : [...c.categorias].sort(Modelo.porOrden)[0].id;
    const b = original ? Util.clone(original) : { nombre: "", categoria: catInicial, descripcion: "", imagen: "", galeria: [], activo: true, destacado: false, disponible: true, lista: "", grupo: "", variantes: [], atributos: {}, extras: [], dibujo: null };
    if (modo === "duplicar"){ b.nombre = "Copia de " + b.nombre; b.id = ""; b.destacado = false; b.orden = 0; }
    b.ajustes = b.ajustes || {};
    // El ajustador guarda en ESTE objeto: para borrar ajustes se vacía, nunca se reemplaza
    const vaciar = o => Object.keys(o).forEach(k => delete o[k]);
    const cat = () => c.categorias.find(x => x.id === b.categoria);
    const listasCat = () => c.listas.filter(l => l.categoria === b.categoria).sort(Modelo.porOrden);
    let modoPrecio = b.grupo ? "lista" : (b.variantes.length || !listasCat().length ? "propio" : "lista");
    if (modoPrecio === "lista" && !b.grupo){ const l = listasCat()[0]; if (l && l.grupos[0]){ b.lista = l.id; b.grupo = l.grupos[0].id; } }
    if (modoPrecio === "propio" && !b.variantes.length) b.variantes.push({ nombre: "", precio: "", existencia: "" });

    /* ---------- Secciones que cambian al cambiar la categoría ---------- */
    function precioHTML(){
      const ls = listasCat();
      if (!ls.length && modoPrecio === "lista") modoPrecio = "propio";
      const l = ls.find(x => x.id === b.lista) || ls[0];
      const opcionesGrupo = l ? l.grupos.map((g, i) => {
        const nombres = c.productos.filter(p => p.grupo === g.id && p.id !== b.id).map(p => p.nombre);
        const precios = l.presentaciones.map(p => Modelo.etiquetaPresentacion(p, l.unidad) + " " + Util.dinero(g.precios[p.id] || 0)).join(" · ");
        return [g.id, `${g.nombre || "Precio " + Modelo.letra(i)}: ${precios}${nombres.length ? " — con " + nombres.slice(0, 3).join(", ") + (nombres.length > 3 ? "…" : "") : ""}`];
      }) : [];
      return `<div class="opciones-radio">
          <label class="opcion-tarjeta${ls.length ? "" : " deshabilitada"}"><b><input type="radio" name="modoPrecio" value="lista"${modoPrecio === "lista" ? " checked" : ""}${ls.length ? "" : " disabled"}>De una lista de precios</b><span>${ls.length ? `Cuesta lo mismo que los demás de su columna. Ideal cuando varios productos comparten precio.` : `Esta categoría todavía no tiene listas. <a href="admin/index.html#precios/${encodeURIComponent(b.categoria)}">Crear una</a>.`}</span></label>
          <label class="opcion-tarjeta"><b><input type="radio" name="modoPrecio" value="propio"${modoPrecio === "propio" ? " checked" : ""}>Precio propio</b><span>Una o varias variantes (tamaño, color, modelo…), cada una con su precio y existencia.</span></label>
        </div>
        ${modoPrecio === "lista" && l ? `<div class="fila-campos">
            ${Admin.campo({ etiqueta: cat().etiquetaLista, tipo: "select", id: "selLista", valor: l.id, opciones: ls.map(x => [x.id, x.nombre]) })}
            ${l.grupos.length ? Admin.campo({ etiqueta: "Columna de precio", tipo: "select", id: "selGrupo", valor: b.grupo, opciones: opcionesGrupo }) : `<p class="aviso error">${I("alerta")}Esta lista no tiene columnas de precio. <a href="admin/index.html#precios/${encodeURIComponent(b.categoria)}?lista=${encodeURIComponent(l.id)}">Agrégalas en Precios</a>.</p>`}
          </div>
          <p class="ayuda">Para cambiar los precios de la columna ve a <a href="admin/index.html#precios/${encodeURIComponent(b.categoria)}?lista=${encodeURIComponent(l.id)}">Precios → ${esc(l.nombre)}</a> (cambia para todos los productos de esa columna).</p>` : ""}
        ${modoPrecio === "propio" ? `<div class="filas">${b.variantes.map((v, i) => `<div class="fila variante-adm">
            ${Admin.campo({ etiqueta: "Variante", c: `variantes.${i}.nombre`, valor: v.nombre, placeholder: "Ej. 1 kg, Rojo, 16 oz, Pieza" })}
            ${Admin.campo({ etiqueta: "Precio", tipo: "number", c: `variantes.${i}.precio`, valor: v.precio, min: 0, paso: "0.01", dinero: true })}
            ${Admin.campo({ etiqueta: "Existencia", tipo: "number", c: `variantes.${i}.existencia`, valor: v.existencia ?? "", min: 0, paso: 1, placeholder: "Sin control" })}
            ${Admin.accionesFila("variantes", i, b.variantes.length, { quitar: "Quitar variante" })}</div>`).join("")}</div>
          ${Admin.botonAgregar("variante", "Agregar variante", b.variantes.length, 50)}
          <p class="ayuda">Deja “Existencia” vacía si no llevas control. Con 0 se muestra “Agotado”.</p>` : ""}`;
    }
    function caracteristicasHTML(){
      const k = cat();
      const campos = k.atributos.map(a => {
        const v = b.atributos[a.id];
        if (a.tipo === "sino") return Admin.campo({ etiqueta: a.nombre, tipo: "checkbox", c: `atributos.${a.id}`, valor: !!v });
        if (a.tipo === "numero") return Admin.campo({ etiqueta: a.nombre + (a.unidad ? ` (${a.unidad})` : ""), tipo: "number", c: `atributos.${a.id}`, valor: v ?? "" });
        if (a.tipo === "opcion") return Admin.campo({ etiqueta: a.nombre, tipo: "select", c: `atributos.${a.id}`, valor: v ?? "", opciones: [["", "—"], ...[...new Set([...(a.opciones || []), ...(v && !(a.opciones || []).includes(v) ? [v] : [])])].map(o => [o, o])] });
        return Admin.campo({ etiqueta: a.nombre, c: `atributos.${a.id}`, valor: v ?? "" });
      }).join("");
      return `${k.atributos.length ? `<div class="fila-campos">${campos}</div>` : `<p class="ayuda">La categoría ${esc(k.nombre)} no tiene características. Puedes agregarlas en <a href="admin/index.html#categorias/editar/${encodeURIComponent(k.id)}">Categorías</a>.</p>`}
        <h3>Extras de este producto</h3>
        <p class="ayuda" style="margin-top:-10px">Datos que solo tiene este producto (Garantía, Contenido de la caja, Recomendación…).</p>
        <div class="filas">${b.extras.map((x, i) => `<div class="fila extra">${Admin.campo({ etiqueta: "Nombre", c: `extras.${i}.nombre`, valor: x.nombre, placeholder: "Ej. Garantía" })}${Admin.campo({ etiqueta: "Valor", c: `extras.${i}.valor`, valor: x.valor, placeholder: "Ej. 1 año" })}${Admin.accionesFila("extras", i, b.extras.length, { quitar: "Quitar extra" })}</div>`).join("")}</div>
        ${Admin.botonAgregar("extra", "Agregar extra", b.extras.length, 30)}`;
    }
    function dibujoHTML(){
      const k = cat();
      if (k.respaldo !== "grano") return "";
      const d = b.dibujo || { pat: "liso", c1: "#b98a55", c2: "#e2c08e", c3: "#4a2a16" };
      if (!b.dibujo) b.dibujo = d;
      return `<section class="bloque"><h2>Dibujo cuando no hay foto</h2><p class="ayuda-bloque">Esta categoría dibuja granos con los colores de cada producto si no tiene foto.</p>
        <div class="dibujo-vista" id="vistaDibujo">${Visual.racimoSVG({ id: b.id || b.nombre || "nuevo", dibujo: d }, 5)}</div>
        ${Admin.campo({ etiqueta: "Aspecto del grano", tipo: "select", c: "dibujo.pat", valor: d.pat, opciones: PATRONES })}
        <div class="colores"><label class="campo"><span class="ayuda">Base</span><input type="color" data-c="dibujo.c1" value="${esc(d.c1)}"></label><label class="campo"><span class="ayuda">Brillo</span><input type="color" data-c="dibujo.c2" value="${esc(d.c2)}"></label><label class="campo"><span class="ayuda">Manchas</span><input type="color" data-c="dibujo.c3" value="${esc(d.c3)}"></label></div>
      </section>`;
    }
    function galeriaHTML(){
      return `<div class="galeria-adm">${b.galeria.map((g, i) => `<div class="item"><div class="marco-foto">${Visual.foto(g, { alt: "" })}</div><div class="acc">
          <button class="btn icono chico suave" type="button" data-fila="subir" data-lista="galeria" data-i="${i}" aria-label="Mover a la izquierda"${i === 0 ? " disabled" : ""}>${I("atras")}</button>
          <button class="btn icono chico suave" type="button" data-fila="bajar" data-lista="galeria" data-i="${i}" aria-label="Mover a la derecha"${i === b.galeria.length - 1 ? " disabled" : ""}>${I("flecha")}</button>
          <button class="btn icono chico peligro" type="button" data-fila="quitar" data-lista="galeria" data-i="${i}" aria-label="Quitar foto">${I("basura")}</button></div></div>`).join("")}</div>
        ${b.galeria.length < 12 ? Fotos.caja({ id: "galeria", nombre: b.nombre || "producto", destino: "producto", texto: "Agregar foto a la galería" }) : `<p class="ayuda">Máximo 12 fotos.</p>`}`;
    }
    const vistaPrincipal = () => Visual.producto(Object.assign({}, b, { id: b.id || "nuevo", respaldo: cat().respaldo }), "tarjeta", { alt: "" });

    t.innerHTML = `<a class="adm-volver" href="admin/index.html#productos">${I("atras")}Productos</a>
      <div class="adm-cabeza"><div><h1>${modo === "nuevo" ? "Nuevo producto" : modo === "duplicar" ? "Duplicar producto" : esc(original.nombre)}</h1>
        ${modo === "editar" ? `<p>Dirección: <a href="producto.html?id=${encodeURIComponent(id)}" target="_blank" rel="noopener">producto.html?id=${esc(id)}</a></p>` : `<p>La dirección del producto se crea con su nombre al guardarlo.</p>`}</div></div>
      <form class="editor" id="formProducto" novalidate>
        <section class="bloque"><h2>Datos</h2>
          <div class="fila-campos">${Admin.campo({ etiqueta: "Nombre", c: "nombre", valor: b.nombre, requerido: true, placeholder: "Ej. Martillo de uña 16 oz" })}
            ${Admin.campo({ etiqueta: "Categoría", tipo: "select", c: "categoria", valor: b.categoria, opciones: [...c.categorias].sort(Modelo.porOrden).map(x => [x.id, x.nombre + (x.activa ? "" : " (oculta)")]) })}</div>
          ${Admin.campo({ etiqueta: "Descripción", tipo: "textarea", c: "descripcion", valor: b.descripcion, filas: 4, placeholder: "Qué es, para qué sirve, qué lo hace especial." })}
          <div class="fila-campos">
            ${Admin.campo({ etiqueta: "Mostrar en la tienda", tipo: "checkbox", c: "activo", valor: b.activo })}
            ${Admin.campo({ etiqueta: "Disponible (hay existencia)", tipo: "checkbox", c: "disponible", valor: b.disponible })}
            ${Admin.campo({ etiqueta: "Destacado en la portada", tipo: "checkbox", c: "destacado", valor: b.destacado })}
          </div>
        </section>
        <section class="bloque"><h2>Fotos</h2>
          <div id="fotoPrincipal">${Fotos.caja({ id: "principal", ruta: b.imagen, vista: vistaPrincipal(), nombre: b.nombre || "producto", destino: "producto", texto: "Subir foto principal" })}</div>
          <div id="quitarFotoCaja">${b.imagen ? `<button class="btn chico peligro" type="button" id="quitarFoto">${I("basura")}Quitar foto principal</button>` : ""}</div>
          <div id="ajusteFoto"></div>
          <h3>Galería (opcional)</h3>
          <div class="pila" id="galeria">${galeriaHTML()}</div>
        </section>
        <section class="bloque"><h2>Precio</h2><div class="pila" id="precio">${precioHTML()}</div></section>
        <section class="bloque"><h2>Características</h2><div class="pila" id="caracteristicas">${caracteristicasHTML()}</div></section>
        <div id="dibujo">${dibujoHTML()}</div>
        ${Admin.barraGuardar({ texto: nuevo ? "Crear producto" : "Guardar producto", eliminar: nuevo ? "" : "Eliminar producto" })}
      </form>`;
    const form = $("#formProducto");
    const refrescar = (sel, fn) => { $(sel).innerHTML = fn(); Visual.marcarCargadas($(sel)); };
    const aj = Fotos.ajustador({ contenedor: $("#ajusteFoto"), ruta: Visual.fotoDe(b), secciones: Fotos.SECCIONES_PRODUCTO, valores: b.ajustes, alCambiar(){ refrescar("#fotoPrincipal", () => Fotos.caja({ id: "principal", ruta: b.imagen, vista: vistaPrincipal(), nombre: b.nombre || "producto", destino: "producto" })); } });

    Admin.enlazar(form, b, ruta => {
      if (ruta === "categoria"){
        const ls = listasCat();
        if (!ls.some(l => l.id === b.lista)){ b.lista = ""; b.grupo = ""; }
        if (modoPrecio === "lista" && !b.grupo && ls[0] && ls[0].grupos[0]){ b.lista = ls[0].id; b.grupo = ls[0].grupos[0].id; }
        if (!ls.length){ modoPrecio = "propio"; b.lista = ""; b.grupo = ""; if (!b.variantes.length) b.variantes.push({ nombre: "", precio: "", existencia: "" }); }
        refrescar("#precio", precioHTML); refrescar("#caracteristicas", caracteristicasHTML); refrescar("#dibujo", dibujoHTML);
        refrescar("#fotoPrincipal", () => Fotos.caja({ id: "principal", ruta: b.imagen, vista: vistaPrincipal(), nombre: b.nombre || "producto", destino: "producto" }));
      }
      if (/^dibujo\./.test(ruta)){ const v = $("#vistaDibujo"); if (v) v.innerHTML = Visual.racimoSVG({ id: b.id || b.nombre || "nuevo", dibujo: b.dibujo }, 5); }
    });
    // Precio: modo, lista y columna (no usan data-c porque cambian varias cosas a la vez)
    form.addEventListener("change", e => {
      if (e.target.name === "modoPrecio"){
        modoPrecio = e.target.value; Admin.marcarSucio(true);
        if (modoPrecio === "propio"){ b.lista = ""; b.grupo = ""; if (!b.variantes.length) b.variantes.push({ nombre: "", precio: "", existencia: "" }); }
        else { const l = listasCat()[0]; b.lista = l ? l.id : ""; b.grupo = l && l.grupos[0] ? l.grupos[0].id : ""; }
        refrescar("#precio", precioHTML);
      }
      if (e.target.id === "selLista"){ const l = listasCat().find(x => x.id === e.target.value); b.lista = l.id; b.grupo = l.grupos[0] ? l.grupos[0].id : ""; Admin.marcarSucio(true); refrescar("#precio", precioHTML); }
      if (e.target.id === "selGrupo"){ b.grupo = e.target.value; Admin.marcarSucio(true); }
    });
    Fotos.activar(form, {
      principal: r => { b.imagen = r; vaciar(b.ajustes); aj.cambiarFoto(r); refrescar("#fotoPrincipal", () => Fotos.caja({ id: "principal", ruta: b.imagen, vista: vistaPrincipal(), nombre: b.nombre || "producto", destino: "producto" })); $("#quitarFotoCaja").innerHTML = `<button class="btn chico peligro" type="button" id="quitarFoto">${I("basura")}Quitar foto principal</button>`; },
      galeria: r => { b.galeria.push(r); refrescar("#galeria", galeriaHTML); }
    });
    form.addEventListener("click", async e => {
      const f = e.target.closest("[data-fila]");
      if (f && Admin.moverFila(b, f)){
        const l = f.dataset.lista;
        if (l === "variantes") refrescar("#precio", precioHTML); else if (l === "extras") refrescar("#caracteristicas", caracteristicasHTML); else if (l === "galeria") refrescar("#galeria", galeriaHTML);
        return;
      }
      const ag = e.target.closest("[data-agregar]");
      if (ag){
        Admin.marcarSucio(true);
        if (ag.dataset.agregar === "variante"){ b.variantes.push({ nombre: "", precio: "", existencia: "" }); refrescar("#precio", precioHTML); $$("#precio .fila").pop().querySelector("input").focus(); }
        if (ag.dataset.agregar === "extra"){ b.extras.push({ nombre: "", valor: "" }); refrescar("#caracteristicas", caracteristicasHTML); $$("#caracteristicas .fila").pop().querySelector("input").focus(); }
        return;
      }
      if (e.target.closest("#quitarFoto")){ b.imagen = ""; vaciar(b.ajustes); Admin.marcarSucio(true); aj.cambiarFoto(Visual.fotoDe(b)); $("#quitarFotoCaja").innerHTML = ""; refrescar("#fotoPrincipal", () => Fotos.caja({ id: "principal", ruta: "", vista: vistaPrincipal(), nombre: b.nombre || "producto", destino: "producto", texto: "Subir foto principal" })); return; }
      const a = e.target.closest("[data-accion]"); if (!a) return;
      if (a.dataset.accion === "cancelar") Admin.ir("productos");
      if (a.dataset.accion === "eliminar") Util.confirmar(a, "¿Eliminar? Toca otra vez", async () => { if (await Admin.guardar("eliminar_producto", { id }, a)) Admin.ir("productos?categoria=" + encodeURIComponent(b.categoria)); });
      if (a.dataset.accion === "guardar"){
        if (!String(b.nombre).trim()){ Admin.errorForm("Escribe el nombre del producto."); $("[data-c=nombre]", form).focus(); return; }
        const p = Util.clone(b);
        if (modoPrecio === "propio"){
          p.lista = ""; p.grupo = "";
          p.variantes = p.variantes.filter(v => String(v.nombre).trim() || v.precio !== "");
          if (p.variantes.some(v => !String(v.nombre).trim())){ Admin.errorForm("Cada variante con precio necesita un nombre (por ejemplo “Pieza” o “1 kg”)."); return; }
        } else {
          p.variantes = [];
          if (!p.grupo){ Admin.errorForm("Elige la columna de precio o cambia a “Precio propio”."); return; }
        }
        if (cat().respaldo !== "grano" && !original?.dibujo) p.dibujo = null;
        const r = await Admin.guardar("guardar_producto", { producto: p, nuevo }, a);
        if (r){ if (nuevo) Admin.ir(`productos/editar/${encodeURIComponent(r.id)}`); else Admin.mostrar(); }
      }
    });
  }

  Admin.vista("productos", {
    titulo: "Productos", icono: "caja", orden: 20,
    dibujar(t, r){
      if (r[0] === "nuevo") editor(t, "nuevo", "", r.q);
      else if (r[0] === "editar" || r[0] === "duplicar") editor(t, r[0], r[1], r.q);
      else lista(t, r);
    }
  });
})();
