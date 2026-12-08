/* ============================================================================
   PRODUCTO  ·  js/paginas/producto.js   (producto.html?id=…)
   ----------------------------------------------------------------------------
   Página individual de CUALQUIER producto (Datos.producto):
   · Galería: foto principal (con su ajuste "detalle") + fotos de la galería.
     Sin foto se muestra el respaldo (granos dibujados o inicial).
   · Precio y presentaciones/variantes: vienen resueltas en "variantes"
     (de la lista de precios o del precio propio del producto) → el cliente
     elige una, la cantidad, y la agrega a "Mi pedido" o pregunta por WhatsApp.
   · Disponibilidad: producto agotado (disponible = false) o variante con
     existencia 0.
   · Características: atributos de la categoría + extras del producto.
   · "También te puede interesar": misma categoría, primero la misma lista.
   ============================================================================ */
"use strict";

(async () => {
  Layout.iniciar("catalogo");
  const id = Util.param("id");
  const cont = $("#productoDetalle");
  let r;
  try { r = id ? await Datos.producto(id) : null; }
  catch(e){ cont.innerHTML = Tarjetas.error(e.message); return; }

  if (!r){
    Layout.titulo("Producto no encontrado");
    $("#migas").lastElementChild.textContent = "No encontrado";
    cont.innerHTML = Tarjetas.vacio({ icono: "buscar", titulo: "Este producto ya no está disponible", texto: "Puede que se haya agotado o cambiado de nombre. Búscalo arriba o revisa el catálogo.", accion: { href: "catalogo.html", txt: "Ver catálogo" } });
    const b = await Datos.categorias().catch(() => null); if (b) Layout.usarBase(b.base);
    return;
  }
  Layout.usarBase(r.base);
  Layout.aviso(r.aviso);
  const p = r.producto, sitio = r.base.sitio, contacto = r.base.contenido.contacto;
  Layout.titulo(p.nombre);
  $("#migas").innerHTML = `<li><a href="index.html">Inicio</a></li><li><a href="catalogo.html">Catálogo</a></li><li><a href="${Tarjetas.url.categoria(p.categoria)}">${esc(p.categoriaNombre)}</a></li><li aria-current="page">${esc(p.nombre)}</li>`;

  /* ---------- Galería ---------- */
  const fotos = [Visual.fotoDe(p), ...p.galeria].filter(Boolean);
  const principal = i => i === 0 || !fotos.length
    ? Visual.producto(p, "detalle", { prioridad: true, alt: `Foto de ${p.nombre}` })
    : Visual.foto(fotos[i], { alt: `Foto ${i + 1} de ${p.nombre}`, prioridad: true });

  /* ---------- Variantes ---------- */
  const vars = p.variantes;
  const conPrecio = vars.filter(v => (v.precio > 0 || v.promocion));
  const agotada = v => !p.disponible || v.existencia === 0;
  let elegida = vars.find(v => !agotada(v) && (v.precio > 0 || v.promocion)) || vars[0] || null;
  const unaSola = vars.length === 1;

  const etiquetas = [
    `<a class="etiqueta-estado neutro" href="${Tarjetas.url.categoria(p.categoria)}" style="text-decoration:none">${esc(p.categoriaNombre)}</a>`,
    p.listaInfo ? `<span class="etiqueta-estado oro">${esc(p.etiquetaLista)} ${esc(p.listaInfo.nombre)}${p.precioNombre ? " · " + esc(p.precioNombre) : ""}</span>` : "",
    p.disponible ? `<span class="etiqueta-estado si">Disponible</span>` : `<span class="etiqueta-estado no">Agotado</span>`
  ].join("");

  const filas = [
    ...p.atributos.map(a => [a.nombre, a.valor]),
    ...p.extras.map(e => [e.nombre, e.valor]),
    ...(p.listaInfo ? [[p.etiquetaLista, p.listaInfo.nombre + (p.listaInfo.etiqueta ? ` (${p.listaInfo.etiqueta})` : "")]] : [])
  ];

  cont.innerHTML = `<article class="producto">
    <div class="galeria">
      <div class="principal marco-foto sec-detalle" id="fotoPrincipal">${principal(0)}</div>
      ${fotos.length > 1 ? `<div class="miniaturas" role="group" aria-label="Fotos">${fotos.map((f, i) => `<button type="button" data-foto="${i}" aria-pressed="${i === 0}" aria-label="Ver foto ${i + 1}">${Visual.foto(f, { alt: "" })}</button>`).join("")}</div>` : ""}
    </div>
    <div class="ficha">
      <div class="etiquetas">${etiquetas}</div>
      <h1>${esc(p.nombre)}</h1><button class="btn suave" type="button" id="favProducto" aria-pressed="false">♡ Guardar favorito</button>
      ${p.descripcion ? `<p class="descripcion">${esc(p.descripcion)}</p>` : ""}
      ${p.mismoPrecio.length ? `<p class="mismo">Mismo precio que: ${p.mismoPrecio.map(o => `<a href="${Tarjetas.url.producto(o.id)}">${esc(o.nombre)}</a>`).join(", ")}</p>` : ""}
      <form class="caja-compra" id="compra">
        <div class="precio-grande num" id="precioElegido" aria-live="polite"></div>
        ${vars.length && !(unaSola && !vars[0].nombre) ? `<fieldset class="variantes"><legend>${p.listaInfo ? "Presentación" : "Elige una opción"}</legend>
          ${vars.map(v => `<label class="variante${agotada(v) ? " agotada" : ""}"><input type="radio" name="variante" value="${esc(v.id)}"${elegida && v.id === elegida.id ? " checked" : ""}${agotada(v) ? " disabled" : ""}>
            <b>${esc(v.nombre)}</b><span class="num">${(v.precio > 0 || v.promocion) ? Util.dinero(v.precio) : "Consultar"}</span>
            ${agotada(v) && p.disponible ? `<small style="color:var(--rojo)">Agotado</small>` : v.ahorro ? `<small>${v.ahorro}% menos por ${esc(p.listaInfo && p.listaInfo.unidad || "unidad")}</small>` : v.existencia > 0 && v.existencia <= 5 ? `<small>Quedan ${v.existencia}</small>` : ""}</label>`).join("")}
        </fieldset>` : ""}
        <div class="fila-compra">
          <div class="cantidad" role="group" aria-label="Cantidad"><button type="button" data-cant="-1" aria-label="Menos">${Visual.icono("menos")}</button><input id="cantidad" type="number" inputmode="numeric" min="1" max="999" value="1" aria-label="Cantidad"><button type="button" data-cant="1" aria-label="Más">${Visual.icono("mas")}</button></div>
          <button class="btn primario grande" type="submit" id="btnAgregar"${p.disponible ? "" : " disabled"}>${Visual.icono("bolsa")}Agregar a mi pedido</button>
        </div>
        <a class="btn secundario" id="btnWhats" target="_blank" rel="noopener" hidden>${Visual.icono("whatsapp")}Preguntar por WhatsApp</a>
        <p class="ayuda">${esc(contacto.mensaje || "Te confirmamos disponibilidad y entrega antes de cobrar.")}</p>
      </form>
      ${filas.length ? `<section class="caracteristicas" aria-labelledby="tCaract"><h2 id="tCaract">Características</h2>
        <table class="tabla-datos"><tbody>${filas.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table></section>` : ""}
    </div>
  </article>`;
  Visual.marcarCargadas(cont);
  const pintarFav=()=>{const activo=Cliente.cuenta?.favoritos.includes(p.id);$("#favProducto").textContent=activo?"♥ En favoritos":"♡ Guardar favorito";$("#favProducto").setAttribute("aria-pressed",String(!!activo));};
  Cliente.preparar().then(pintarFav).catch(()=>{});
  $("#favProducto").onclick=async()=>{try{await Cliente.favorito(p.id,!Cliente.cuenta?.favoritos.includes(p.id));pintarFav();}catch(e){Util.toast(e.message,"error");}};

  /* ---------- Interacción ---------- */
  const cant = $("#cantidad");
  const cantidad = () => Math.max(1, Math.min(999, Math.round(+cant.value) || 1));
  function actualizar(){
    const n = cantidad();
    const pr = elegida && (elegida.precio > 0 || elegida.promocion) ? elegida.precio : null;
    $("#precioElegido").innerHTML = pr !== null
      ? `${Util.dinero(pr * n)}${n > 1 ? `<small>${n} × ${Util.dinero(pr)}</small>` : conPrecio.length > 1 && !elegida ? "<small>desde</small>" : ""}`
      : `<span style="font-size:var(--t-l)">Precio a consultar</span>`;
    const texto = `Hola ${sitio.nombre}, me interesa: ${n} × ${p.nombre}${elegida && elegida.nombre ? ` (${elegida.nombre})` : ""}${pr !== null ? ` — ${Util.dinero(pr * n)}` : ""}. ¿Está disponible?\n${location.href}`;
    const wa = Pedido.whatsapp(contacto.whatsapp, texto), b = $("#btnWhats");
    b.hidden = !wa; if (wa) b.href = wa;
    $("#btnAgregar").disabled = !p.disponible || (elegida && agotada(elegida));
  }
  actualizar();
  cont.addEventListener("change", e => {
    if (e.target.name === "variante"){ elegida = vars.find(v => v.id === e.target.value) || null; actualizar(); }
  });
  cant.addEventListener("input", actualizar);
  cant.addEventListener("change", () => { cant.value = cantidad(); actualizar(); });
  cont.addEventListener("click", e => {
    const b = e.target.closest("[data-cant]");
    if (b){ cant.value = Math.max(1, Math.min(999, cantidad() + +b.dataset.cant)); actualizar(); return; }
    const f = e.target.closest("[data-foto]");
    if (f){
      const i = +f.dataset.foto;
      $("#fotoPrincipal").innerHTML = principal(i);
      $$("[data-foto]").forEach(x => x.setAttribute("aria-pressed", String(x === f)));
      Visual.marcarCargadas($("#fotoPrincipal"));
    }
  });
  $("#compra").addEventListener("submit", e => {
    e.preventDefault();
    if (!p.disponible) return;
    Pedido.agregar(p, elegida, cantidad());
    Util.toast(`Agregado a tu pedido: ${cantidad()} × ${p.nombre}${elegida && elegida.nombre ? " (" + elegida.nombre + ")" : ""}.`, "ok");
  });

  /* ---------- Relacionados ---------- */
  if (r.relacionados.length){
    $("#gridRelacionados").innerHTML = r.relacionados.map((o, i) => Tarjetas.producto(o, { contexto: "categoria", i })).join("");
    $("#verCategoria").href = Tarjetas.url.categoria(p.categoria);
    $("#verCategoria").textContent = `Ver todo en ${p.categoriaNombre}`;
    $("#relacionados").hidden = false;
    Visual.marcarCargadas($("#gridRelacionados"));
  }
})();
