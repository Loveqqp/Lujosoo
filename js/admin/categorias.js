/* ============================================================================
   PANEL · CATEGORÍAS  ·  js/admin/categorias.js   (#categorias)
   ----------------------------------------------------------------------------
   Lista:   #categorias                 → ordenar (↑ ↓), mostrar/ocultar, editar, eliminar
   Editor:  #categorias/nueva  ·  #categorias/editar/{id}

   CÓMO AGREGAR UNA CATEGORÍA NUEVA (sin tocar código):
     Panel → Categorías → "Nueva categoría" → nombre, imagen o ícono y sus
     CARACTERÍSTICAS (atributos). Cada característica es un dato que tendrán
     sus productos, por ejemplo para Herramientas: Marca (texto), Material
     (opción: Acero, Madera…), Peso (número, kg), Inalámbrico (sí/no).
       · "Filtro"  → aparece como filtro en la página de la categoría.
       · "Tarjeta" → se ve en la tarjeta del producto (además de su página).
     Luego, en Precios, crea sus listas de precio (o usa precio propio por
     producto) y en Productos agrega los productos.

   Una categoría solo se puede eliminar cuando ya no tiene productos (así no
   se pierde nada por accidente). Para esconderla sin borrarla, desmarca
   "Mostrar en la tienda".
   ============================================================================ */
"use strict";

(() => {
  const I = n => Visual.icono(n);
  const TIPOS = [["texto", "Texto"], ["numero", "Número"], ["opcion", "Opción de una lista"], ["sino", "Sí / No"]];
  const NOMBRES_ICONO = { grano: "Grano", herramienta: "Herramienta", canasta: "Canasta", limpieza: "Limpieza", caja: "Caja", hoja: "Hoja", botella: "Botella", bolsa: "Bolsa", etiqueta: "Etiqueta", estrella: "Estrella" };

  function lista(t){
    const c = Admin.cat;
    const cats = [...c.categorias].sort(Modelo.porOrden);
    const n = id => c.productos.filter(p => p.categoria === id).length;
    t.innerHTML = `<div class="adm-cabeza"><div><h1>Categorías</h1><p>Son los grandes grupos del catálogo (Frijoles, Herramientas…). Cada una tiene sus propias características, listas de precio y productos.</p></div>
      <a class="btn primario" href="admin/index.html#categorias/nueva">${I("mas")}Nueva categoría</a></div>
      ${cats.length ? `<div class="tabla-desliza-adm"><table class="tabla-adm apilar">
        <thead><tr><th>Categoría</th><th>Productos</th><th>En la tienda</th><th class="der">Acciones</th></tr></thead>
        <tbody>${cats.map((x, i) => `<tr class="${x.activa ? "" : "oculta"}">
          <td class="nombre"><div style="display:flex;gap:12px;align-items:center"><span class="thumb" style="width:48px;height:48px;border-radius:12px;color:var(--oro-claro)">${Modelo.ruta(x.imagen) ? Visual.foto(x.imagen, { alt: "" }) : I(x.icono)}</span><span><b>${esc(x.nombre)}</b><small>${esc(x.descripcion.slice(0, 90))}${x.descripcion.length > 90 ? "…" : ""}</small></span></div></td>
          <td><a href="admin/index.html#productos?categoria=${encodeURIComponent(x.id)}">${Util.plural(n(x.id), "producto")}</a></td>
          <td><button class="btn chico ${x.activa ? "suave" : "secundario"}" type="button" data-visible="${esc(x.id)}">${I(x.activa ? "ojo" : "oculto")}${x.activa ? "Visible" : "Oculta"}</button></td>
          <td class="acc-td"><div class="acc">
            <button class="btn icono chico suave" type="button" data-orden="-1" data-id="${esc(x.id)}" aria-label="Subir"${i === 0 ? " disabled" : ""}>${I("arriba")}</button>
            <button class="btn icono chico suave" type="button" data-orden="1" data-id="${esc(x.id)}" aria-label="Bajar"${i === cats.length - 1 ? " disabled" : ""}>${I("abajo")}</button>
            ${n(x.id)&&cats.length>1?`<button class="btn chico suave" data-mover-categoria="${esc(x.id)}">Mover productos y eliminar</button>`:""}<a class="btn chico suave" href="admin/index.html#categorias/editar/${encodeURIComponent(x.id)}">${I("editar")}Editar</a>
            <a class="btn chico suave" href="categoria.html?id=${encodeURIComponent(x.id)}" target="_blank" rel="noopener">${I("ojo")}Ver</a>
          </div></td></tr>`).join("")}</tbody></table></div>`
      : Tarjetas.vacio({ icono: "etiqueta", titulo: "Todavía no hay categorías", texto: "Crea la primera para empezar a agregar productos.", accion: { href: "admin/index.html#categorias/nueva", txt: "Nueva categoría" } })}`;
    let ocupado = false;   // evita guardar dos órdenes a la vez si se toca rápido
    t.onclick = async e => {
      if (ocupado) return;
      const o = e.target.closest("[data-orden]");
      if (o){
        const ids = cats.map(x => x.id), i = ids.indexOf(o.dataset.id), j = i + +o.dataset.orden;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        ocupado = true;
        try { if (await Admin.guardar("ordenar_categorias", { ids }, o)) lista(t); } finally { ocupado = false; }
        return;
      }
      const v = e.target.closest("[data-visible]");
      if (v){
        const x = Util.clone(c.categorias.find(k => k.id === v.dataset.visible)); x.activa = !x.activa;
        ocupado = true;
        try { if (await Admin.guardar("guardar_categoria", { categoria: x }, v)) lista(t); } finally { ocupado = false; }
      }
    };
  }

  function editor(t, id){
    const c = Admin.cat, nueva = !id;
    const original = nueva ? null : c.categorias.find(x => x.id === id);
    if (!nueva && !original){ t.innerHTML = Tarjetas.vacio({ icono: "alerta", titulo: "Esa categoría ya no existe", accion: { href: "admin/index.html#categorias", txt: "Volver a categorías" } }); return; }
    const b = original ? Util.clone(original) : { nombre: "", descripcion: "", imagen: "", icono: "caja", activa: true, respaldo: "inicial", etiquetaLista: "Lista", info: "", atributos: [] };
    const productos = nueva ? 0 : c.productos.filter(p => p.categoria === id).length;

    function atributosHTML(){
      return `<div class="filas">${b.atributos.map((a, i) => `<div class="fila atributo">
          ${Admin.campo({ etiqueta: "Nombre", c: `atributos.${i}.nombre`, valor: a.nombre, placeholder: "Ej. Marca" })}
          ${Admin.campo({ etiqueta: "Tipo", tipo: "select", c: `atributos.${i}.tipo`, valor: a.tipo, opciones: TIPOS })}
          ${a.tipo === "opcion" ? Admin.campo({ etiqueta: "Opciones (separadas por coma)", c: `atributos.${i}.opciones`, valor: Array.isArray(a.opciones) ? a.opciones.join(", ") : (a.opciones || ""), placeholder: "Chico, Mediano, Grande" })
            : a.tipo === "numero" ? Admin.campo({ etiqueta: "Unidad (opcional)", c: `atributos.${i}.unidad`, valor: a.unidad || "", placeholder: "kg, cm, piezas…" }) : "<span></span>"}
          <label class="chk"><input type="checkbox" data-c="atributos.${i}.filtro"${a.filtro ? " checked" : ""}>Filtro</label>
          <label class="chk"><input type="checkbox" data-c="atributos.${i}.tarjeta"${a.tarjeta ? " checked" : ""}>Tarjeta</label>
          ${Admin.accionesFila("atributos", i, b.atributos.length, { quitar: "Quitar característica" })}
        </div>`).join("") || `<p class="ayuda">Esta categoría todavía no tiene características.</p>`}</div>
        ${Admin.botonAgregar("atributo", "Agregar característica", b.atributos.length, 30)}`;
    }

    t.innerHTML = `<a class="adm-volver" href="admin/index.html#categorias">${I("atras")}Categorías</a>
      <div class="adm-cabeza"><div><h1>${nueva ? "Nueva categoría" : esc(original.nombre)}</h1>${nueva ? "" : `<p>Dirección en la tienda: <a href="categoria.html?id=${encodeURIComponent(id)}" target="_blank" rel="noopener">categoria.html?id=${esc(id)}</a> · ${Util.plural(productos, "producto")}</p>`}</div></div>
      <form class="editor" id="formCategoria" novalidate>
        <section class="bloque"><h2>Datos</h2>
          <div class="fila-campos">${Admin.campo({ etiqueta: "Nombre", c: "nombre", valor: b.nombre, requerido: true, placeholder: "Ej. Herramientas" })}
            ${Admin.campo({ etiqueta: "Cómo se llaman sus listas de precio", c: "etiquetaLista", valor: b.etiquetaLista, placeholder: "Línea, Lista, Tabla…", ayuda: "Se usa en filtros y en la lista de precios (“Línea Exterior”)." })}</div>
          ${Admin.campo({ etiqueta: "Descripción", tipo: "textarea", c: "descripcion", valor: b.descripcion, filas: 2, placeholder: "Una o dos frases que expliquen qué hay aquí." })}
          ${Admin.campo({ etiqueta: "Información adicional (opcional)", tipo: "textarea", c: "info", valor: b.info, filas: 2, ayuda: "Se muestra como aviso en la página de la categoría (envíos, garantía, cómo elegir…)." })}
          ${Admin.campo({ etiqueta: "Mostrar en la tienda", tipo: "checkbox", c: "activa", valor: b.activa, ayuda: "Si la ocultas, sus productos tampoco se ven. No se borra nada." })}
        </section>
        <section class="bloque"><h2>Imagen e ícono</h2>
          <p class="ayuda-bloque">La tarjeta de la categoría usa la imagen; si no hay, muestra el ícono.</p>
          <div id="subirCategoria">${Fotos.caja({ id: "imagen", ruta: b.imagen, nombre: b.nombre || "categoria", destino: "categoria" })}</div>
          ${b.imagen ? `<div><button class="btn chico peligro" type="button" id="quitarImagen">${I("basura")}Quitar imagen</button></div>` : ""}
          <fieldset style="border:0;padding:0;margin:0"><legend class="etiqueta" style="margin-bottom:8px">Ícono</legend>
            <div class="elegir-icono">${Modelo.ICONOS.map(ic => `<label title="${NOMBRES_ICONO[ic]}"><input type="radio" name="icono" value="${ic}" data-c="icono"${b.icono === ic ? " checked" : ""}><span class="sr-only">${NOMBRES_ICONO[ic]}</span>${I(ic)}</label>`).join("")}</div></fieldset>
          ${Admin.campo({ etiqueta: "Productos sin foto se muestran con…", tipo: "select", c: "respaldo", valor: b.respaldo, opciones: [["inicial", "La inicial del nombre"], ["grano", "Un dibujo de granos (con colores por producto)"]] })}
        </section>
        <section class="bloque"><h2>Características de sus productos</h2>
          <p class="ayuda-bloque">Los datos que tendrá cada producto de esta categoría (Marca, Material, Tamaño…). Marca <b>Filtro</b> para que los clientes puedan filtrar por ella y <b>Tarjeta</b> para mostrarla en la tarjeta del producto.</p>
          <div id="atributos">${atributosHTML()}</div>
        </section>
        ${Admin.barraGuardar({ texto: nueva ? "Crear categoría" : "Guardar categoría", eliminar: nueva ? "" : "Eliminar categoría" })}
      </form>`;

    const form = $("#formCategoria");
    Admin.enlazar(form, b, ruta => { if (/^atributos\.\d+\.tipo$/.test(ruta)) $("#atributos").innerHTML = atributosHTML(); });
    Fotos.activar(form, { imagen: r => { b.imagen = r; editorRefrescarFoto(); } });
    function editorRefrescarFoto(){ $("#subirCategoria").innerHTML = Fotos.caja({ id: "imagen", ruta: b.imagen, nombre: b.nombre || "categoria", destino: "categoria" }); Visual.marcarCargadas(form); }

    form.addEventListener("click", async e => {
      const f = e.target.closest("[data-fila]");
      if (f && Admin.moverFila(b, f)){ $("#atributos").innerHTML = atributosHTML(); return; }
      if (e.target.closest("[data-agregar=atributo]")){ b.atributos.push({ nombre: "", tipo: "texto", filtro: false, tarjeta: false }); Admin.marcarSucio(true); $("#atributos").innerHTML = atributosHTML(); $$("#atributos .fila").pop().querySelector("input").focus(); return; }
      if (e.target.closest("#quitarImagen")){ b.imagen = ""; Admin.marcarSucio(true); e.target.closest("#quitarImagen").remove(); editorRefrescarFoto(); return; }
      const a = e.target.closest("[data-accion]"); if (!a) return;
      if (a.dataset.accion === "cancelar") Admin.ir("categorias");
      if (a.dataset.accion === "eliminar"){
        if (productos){ Admin.errorForm(`No se puede eliminar: tiene ${Util.plural(productos, "producto")}. Muévelos a otra categoría o elimínalos, o mejor ocúltala.`); return; }
        Util.confirmar(a, "¿Eliminar? Toca otra vez", async () => { if (await Admin.guardar("eliminar_categoria", { id }, a)) Admin.ir("categorias"); });
      }
      if (a.dataset.accion === "guardar"){
        if (!String(b.nombre).trim()){ Admin.errorForm("Escribe el nombre de la categoría."); $("[data-c=nombre]", form).focus(); return; }
        b.atributos.forEach(x => { if (typeof x.opciones === "string") x.opciones = x.opciones.split(",").map(s => s.trim()).filter(Boolean); });
        if (b.atributos.some(x => !String(x.nombre).trim())){ Admin.errorForm("Cada característica necesita un nombre (o quítala)."); return; }
        const r = await Admin.guardar("guardar_categoria", { categoria: b, nueva }, a);
        if (r) Admin.ir(nueva ? `categorias/editar/${encodeURIComponent(r.id)}` : "categorias");
      }
    });
  }

  Admin.vista("categorias", {
    titulo: "Categorías", icono: "etiqueta", orden: 10,
    dibujar(t, r){ if (r[0] === "nueva") editor(t, ""); else if (r[0] === "editar") editor(t, r[1]); else lista(t); }
  });
})();
