/* ============================================================================
   PANEL · CONTENIDO  ·  js/admin/contenido.js   (#contenido)
   ----------------------------------------------------------------------------
   Todos los textos de la tienda que antes estaban escritos en index.html:
   portada, promociones, ventajas, "nosotros", preguntas frecuentes, contacto,
   aviso de precios y pie de página. Se guardan juntos con "Guardar textos".

   Los PRODUCTOS DESTACADOS se eligen aquí o con la estrella en Productos
   (eso se guarda al instante porque es un dato del producto).
   ============================================================================ */
"use strict";

(() => {
  const I = n => Visual.icono(n);
  const ICONOS = [["hoja", "Hoja"], ["lupa", "Lupa"], ["caja", "Caja"], ["camion", "Camión"], ["estrella", "Estrella"], ["escudo", "Escudo"], ["reloj", "Reloj"], ["corazon", "Corazón"], ["etiqueta", "Etiqueta"], ["grano", "Grano"]];
  const ENLACES = [["", "Sin enlace"], ["categoria", "A una categoría"], ["producto", "A un producto"], ["precios", "A la lista de precios"], ["url", "A otra dirección"]];

  function dibujar(t){
    const c = Admin.cat, b = Util.clone(c.contenido);
    const cats = [...c.categorias].sort(Modelo.porOrden);

    function destacadosHTML(){
      const d = Admin.cat.productos.filter(p => p.destacado).sort(Modelo.porOrden);
      const resto = Admin.cat.productos.filter(p => !p.destacado).sort((a, b2) => Modelo.cmp(Util.norm(a.nombre), Util.norm(b2.nombre)));
      return `<ul class="lista-mini">${d.map(p => `<li>${Visual.miniatura(p)}<span>${esc(p.nombre)}</span><button class="btn chico suave" type="button" data-quitar-dest="${esc(p.id)}">Quitar</button></li>`).join("") || `<li class="ayuda" style="display:block">No hay destacados: la portada muestra los primeros productos del catálogo.</li>`}</ul>
        ${resto.length ? `<div class="filtros-fila">${Admin.campo({ etiqueta: "Agregar destacado", tipo: "select", id: "nuevoDest", opciones: [["", "Elige un producto…"], ...resto.map(p => [p.id, p.nombre])] })}<button class="btn suave" type="button" id="agregarDest">${I("estrella")}Destacar</button></div>` : ""}`;
    }
    function promosHTML(){
      return `<div class="filas">${b.promociones.map((p, i) => {
        const tipo = p.enlace.tipo;
        const valor = tipo === "categoria" ? Admin.campo({ etiqueta: "Categoría", tipo: "select", c: `promociones.${i}.enlace.valor`, valor: p.enlace.valor, opciones: [["", "Elige…"], ...cats.map(x => [x.id, x.nombre])] })
          : tipo === "producto" ? Admin.campo({ etiqueta: "Producto", tipo: "select", c: `promociones.${i}.enlace.valor`, valor: p.enlace.valor, opciones: [["", "Elige…"], ...c.productos.slice().sort(Modelo.porOrden).map(x => [x.id, x.nombre])] })
          : tipo === "precios" ? Admin.campo({ etiqueta: "Lista de precios de", tipo: "select", c: `promociones.${i}.enlace.valor`, valor: p.enlace.valor, opciones: [["", "Todas las categorías"], ...cats.map(x => [x.id, x.nombre])] })
          : tipo === "url" ? Admin.campo({ etiqueta: "Dirección", c: `promociones.${i}.enlace.valor`, valor: p.enlace.valor, placeholder: "https://… o catalogo.html" }) : "";
        return `<div class="fila promo">
          <div class="fila-campos">${Admin.campo({ etiqueta: "Título", c: `promociones.${i}.titulo`, valor: p.titulo, placeholder: "Ej. 10% en la línea Exterior" })}${Admin.campo({ etiqueta: "Etiqueta", c: `promociones.${i}.etiqueta`, valor: p.etiqueta, placeholder: "-10%, 2×1, Nuevo" })}</div>
          ${Admin.campo({ etiqueta: "Texto", c: `promociones.${i}.texto`, valor: p.texto, placeholder: "Detalles o vigencia" })}
          <div class="fila-campos">${Admin.campo({ etiqueta: "Al tocarla lleva…", tipo: "select", c: `promociones.${i}.enlace.tipo`, valor: tipo, opciones: ENLACES })}${valor}</div>
          <div class="fila-campos" style="align-items:center">${Fotos.caja({ id: "promo" + i, ruta: p.imagen, nombre: "promo", destino: "promo", texto: "Imagen (opcional)" })}
            <div class="acciones">${p.imagen ? `<button class="btn chico peligro" type="button" data-quitar-img="${i}">Quitar imagen</button>` : ""}${Admin.campo({ etiqueta: "Mostrar en la portada", tipo: "checkbox", c: `promociones.${i}.activa`, valor: p.activa })}</div></div>
          ${Admin.accionesFila("promociones", i, b.promociones.length, { quitar: "Quitar promoción" })}
        </div>`;
      }).join("") || `<p class="ayuda">No hay promociones. La sección no se muestra en la portada.</p>`}</div>
      ${Admin.botonAgregar("promo", "Agregar promoción", b.promociones.length, 12)}`;
    }
    const ventajasHTML = () => `<div class="filas">${b.ventajas.map((v, i) => `<div class="fila ventaja">${Admin.campo({ etiqueta: "Ícono", tipo: "select", c: `ventajas.${i}.icono`, valor: v.icono, opciones: ICONOS })}${Admin.campo({ etiqueta: "Título", c: `ventajas.${i}.titulo`, valor: v.titulo })}${Admin.campo({ etiqueta: "Texto", c: `ventajas.${i}.texto`, valor: v.texto })}${Admin.accionesFila("ventajas", i, b.ventajas.length)}</div>`).join("")}</div>
      ${Admin.botonAgregar("ventaja", "Agregar ventaja", b.ventajas.length, 8)}`;
    const pasosHTML = () => `<div class="filas">${b.nosotros.pasos.map((p, i) => `<div class="fila paso"><div class="fila-campos">${Admin.campo({ etiqueta: `Paso ${i + 1}`, c: `nosotros.pasos.${i}.titulo`, valor: p.titulo })}${Admin.campo({ etiqueta: "Texto", c: `nosotros.pasos.${i}.texto`, valor: p.texto })}</div>${Admin.accionesFila("nosotros.pasos", i, b.nosotros.pasos.length)}</div>`).join("")}</div>
      ${Admin.botonAgregar("paso", "Agregar paso", b.nosotros.pasos.length, 8)}`;
    const preguntasHTML = () => `<div class="filas">${b.preguntas.map((p, i) => `<div class="fila pregunta"><div style="display:grid;gap:10px">${Admin.campo({ etiqueta: "Pregunta", c: `preguntas.${i}.pregunta`, valor: p.pregunta })}${Admin.campo({ etiqueta: "Respuesta", tipo: "textarea", c: `preguntas.${i}.respuesta`, valor: p.respuesta, filas: 2 })}</div>${Admin.accionesFila("preguntas", i, b.preguntas.length)}</div>`).join("")}</div>
      ${Admin.botonAgregar("pregunta", "Agregar pregunta", b.preguntas.length, 30)}`;

    t.innerHTML = `<div class="adm-cabeza"><div><h1>Contenido</h1><p>Los textos de la tienda. Nada de esto requiere tocar código.</p></div>
      <a class="btn suave" href="index.html" target="_blank" rel="noopener">${I("ojo")}Ver la portada</a></div>
      <div class="editor">
        <section class="bloque"><h2>Productos destacados</h2><p class="ayuda-bloque">Aparecen en la portada (hasta 8, en el orden del catálogo). Esto se guarda al instante.</p><div id="destacados">${destacadosHTML()}</div></section>
      </div>
      <form class="editor" id="formContenido" novalidate style="margin-top:18px">
        <section class="bloque"><h2>Portada</h2>
          ${Admin.campo({ etiqueta: "Texto pequeño arriba del título", c: "inicio.saludo", valor: b.inicio.saludo })}
          ${Admin.campo({ etiqueta: "Título", c: "inicio.titulo", valor: b.inicio.titulo, ayuda: "Lo que escribas entre *asteriscos* se muestra en dorado." })}
          ${Admin.campo({ etiqueta: "Texto", tipo: "textarea", c: "inicio.texto", valor: b.inicio.texto, filas: 3, ayuda: "Puedes usar {productos}, {categorias} y {listas}: se cambian por el número real." })}
          <div class="fila-campos">${Admin.campo({ etiqueta: "Botón principal (va al catálogo)", c: "inicio.botonPrincipal", valor: b.inicio.botonPrincipal })}${Admin.campo({ etiqueta: "Botón secundario (va a precios)", c: "inicio.botonSecundario", valor: b.inicio.botonSecundario })}</div>
        </section>
        <section class="bloque"><h2>Promociones</h2><p class="ayuda-bloque">Tarjetas llamativas en la portada. Puedes apagarlas sin borrarlas.</p><div id="promos">${promosHTML()}</div></section>
        <section class="bloque"><h2>Ventajas</h2><p class="ayuda-bloque">“Por qué elegirnos”: de 3 a 4 funciona mejor.</p><div id="ventajas">${ventajasHTML()}</div></section>
        <section class="bloque"><h2>Nosotros</h2>
          ${Admin.campo({ etiqueta: "Título", c: "nosotros.titulo", valor: b.nosotros.titulo })}
          ${Admin.campo({ etiqueta: "Texto", tipo: "textarea", id: "parrafos", valor: b.nosotros.parrafos.join("\n\n"), filas: 6, ayuda: "Deja una línea en blanco para separar párrafos." })}
          <h3>Pasos (cómo trabajamos)</h3><div id="pasos">${pasosHTML()}</div>
        </section>
        <section class="bloque"><h2>Preguntas frecuentes</h2><div id="preguntas">${preguntasHTML()}</div></section>
        <section class="bloque"><h2>Contacto</h2>
          <div class="fila-campos">${Admin.campo({ etiqueta: "Título", c: "contacto.titulo", valor: b.contacto.titulo })}${Admin.campo({ etiqueta: "Mensaje", c: "contacto.mensaje", valor: b.contacto.mensaje })}</div>
          <div class="fila-campos">${Admin.campo({ etiqueta: "WhatsApp", tipo: "tel", c: "contacto.whatsapp", valor: b.contacto.whatsapp, ayuda: "A 10 dígitos (México) o con lada internacional. Se usa para enviar los pedidos." })}${Admin.campo({ etiqueta: "Correo", tipo: "email", c: "contacto.correo", valor: b.contacto.correo })}</div>
          <div class="fila-campos">${Admin.campo({ etiqueta: "Horario", c: "contacto.horario", valor: b.contacto.horario })}${Admin.campo({ etiqueta: "Dirección (opcional)", c: "contacto.direccion", valor: b.contacto.direccion })}</div>
        </section>
        <section class="bloque"><h2>Otros textos</h2>
          ${Admin.campo({ etiqueta: "Aviso de la lista de precios", c: "avisoPrecios", valor: b.avisoPrecios })}
          ${Admin.campo({ etiqueta: "Pie de página", c: "pie", valor: b.pie })}
        </section>
        ${Admin.barraGuardar({ texto: "Guardar textos" })}
      </form>`;

    const form = $("#formContenido");
    const refrescar = (sel, fn) => { $(sel).innerHTML = fn(); Visual.marcarCargadas($(sel)); };
    Admin.enlazar(form, b, ruta => { if (/^promociones\.\d+\.enlace\.tipo$/.test(ruta)){ const i = +ruta.split(".")[1]; b.promociones[i].enlace.valor = ""; refrescar("#promos", promosHTML); } });
    $("#parrafos").addEventListener("input", e => { b.nosotros.parrafos = e.target.value.split(/\n\s*\n/).map(x => x.trim()).filter(Boolean); Admin.marcarSucio(true); });
    const subidas = {};
    const activarFotos = () => { b.promociones.forEach((p, i) => { subidas["promo" + i] = r => { b.promociones[i].imagen = r; refrescar("#promos", promosHTML); }; }); };
    activarFotos(); Fotos.activar(form, subidas);
    form.addEventListener("click", e => {
      const f = e.target.closest("[data-fila]");
      if (f && Admin.moverFila(b, f)){
        const l = f.dataset.lista;
        if (l === "promociones"){ refrescar("#promos", promosHTML); activarFotos(); } else if (l === "ventajas") refrescar("#ventajas", ventajasHTML); else if (l === "preguntas") refrescar("#preguntas", preguntasHTML); else refrescar("#pasos", pasosHTML);
        return;
      }
      const qi = e.target.closest("[data-quitar-img]");
      if (qi){ b.promociones[+qi.dataset.quitarImg].imagen = ""; Admin.marcarSucio(true); refrescar("#promos", promosHTML); return; }
      const ag = e.target.closest("[data-agregar]");
      if (ag){
        Admin.marcarSucio(true);
        const k = ag.dataset.agregar;
        if (k === "promo"){ b.promociones.push({ id: Util.uid("promo"), titulo: "", texto: "", etiqueta: "", imagen: "", activa: true, enlace: { tipo: "", valor: "" } }); refrescar("#promos", promosHTML); activarFotos(); }
        if (k === "ventaja"){ b.ventajas.push({ icono: "estrella", titulo: "", texto: "" }); refrescar("#ventajas", ventajasHTML); }
        if (k === "paso"){ b.nosotros.pasos.push({ titulo: "", texto: "" }); refrescar("#pasos", pasosHTML); }
        if (k === "pregunta"){ b.preguntas.push({ pregunta: "", respuesta: "" }); refrescar("#preguntas", preguntasHTML); }
        // el botón se volvió a dibujar: se busca la fila nueva en su sección
        const ultima = $$(".fila", $({ promo: "#promos", ventaja: "#ventajas", paso: "#pasos", pregunta: "#preguntas" }[k])).pop();
        if (ultima){ const i = ultima.querySelector("input,textarea"); if (i) i.focus(); }
        return;
      }
      const a = e.target.closest("[data-accion]"); if (!a) return;
      if (a.dataset.accion === "cancelar"){ Admin.marcarSucio(false); Admin.mostrar(); }
      if (a.dataset.accion === "guardar"){
        if (b.promociones.some(p => !String(p.titulo).trim())){ Admin.errorForm("Cada promoción necesita un título (o quítala)."); return; }
        Admin.guardar("guardar_contenido", { contenido: b }, a);
      }
    });
    // Destacados (se guardan al instante)
    $("#destacados").addEventListener("click", async e => {
      const q = e.target.closest("[data-quitar-dest]"), ag = e.target.closest("#agregarDest");
      let id = q ? q.dataset.quitarDest : ag ? $("#nuevoDest").value : "";
      if (!id) return;
      const p = Util.clone(Admin.cat.productos.find(x => x.id === id)); p.destacado = !q;
      const sucio = Admin.sucio;
      if (await Admin.guardar("guardar_producto", { producto: p }, q || ag)){ refrescar("#destacados", destacadosHTML); if (sucio) Admin.marcarSucio(true); }
    });
  }

  Admin.vista("contenido", { titulo: "Contenido", icono: "texto", orden: 40, dibujar });
})();
