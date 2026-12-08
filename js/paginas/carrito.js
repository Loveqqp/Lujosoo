/* ============================================================================
   MI PEDIDO  ·  js/paginas/carrito.js   (carrito.html)
   ----------------------------------------------------------------------------
   1. Lee el pedido guardado en el navegador (Pedido.renglones()).
   2. Pide los precios ACTUALES de esos productos (Datos.varios) para no enviar
      precios viejos; si un producto ya no existe se marca y no cuenta.
   3. Permite cambiar cantidades, quitar productos y enviar el pedido por
      WhatsApp o correo (o copiar el texto).
   ============================================================================ */
"use strict";

(async () => {
  await Cliente.preparar().catch(e=>Util.toast(e.message,"error"));
  Layout.iniciar("");
  Layout.titulo("Mi pedido");
  const cont = $("#pedido");
  let actuales = new Map(), base = null, usuario = null, consultaOk = false;   // consultaOk: se pudieron pedir los precios actuales

  cont.innerHTML = `<div class="esqueleto" style="height:120px"></div>`;
  const ids = [...new Set(Pedido.renglones().map(r => r.id))];
  try {
    const [r, u] = await Promise.all([Datos.varios(ids), Sesion.actual()]);
    usuario = u;
    r.productos.forEach(p => actuales.set(p.id, p));
    consultaOk = true;
  } catch(e){ console.warn(e); }
  Datos.categorias().then(b => { base = b.base; Layout.usarBase(b.base); dibujar(); }).catch(() => {});

  /* Renglones con precio y nombre actuales. estado: "ok" | "sin-producto" | "sin-variante" | "agotado" */
  function renglones(){
    return Pedido.renglones().map(r => {
      const p = actuales.get(r.id);
      if (!p) return Object.assign({}, r, { estado: consultaOk ? "sin-producto" : "ok" });
      const v = r.variante ? p.variantes.find(x => x.id === r.variante) : null;
      if (r.variante && !v) return Object.assign({}, r, { estado: "sin-variante", nombre: p.nombre });
      return Object.assign({}, r, { nombre: p.nombre, varianteNombre: v ? v.nombre : r.varianteNombre, precio: v ? v.precio : (p.desde || 0), precioConfirmado:!!v&&(v.precio>0||v.promocion),
        imagen: p.imagen, dibujo: p.dibujo, respaldo: p.respaldo, ajustes: p.ajustes, estado: !p.disponible || (v && v.existencia === 0) ? "agotado" : "ok" });
    });
  }

  function dibujar(){
    const l = renglones();
    if (!l.length){
      cont.innerHTML = Tarjetas.vacio({ icono: "bolsa", titulo: "Tu pedido está vacío", texto: "Entra a un producto y toca “Agregar a mi pedido”.", accion: { href: "catalogo.html", txt: "Ver catálogo" } });
      return;
    }
    const validos = l.filter(r => r.estado === "ok");
    const total = validos.reduce((a, r) => a + (r.precio || 0) * r.cantidad, 0);
    const sinPrecio = validos.some(r => !r.precio&&!r.precioConfirmado);
    const con = base ? base.contenido.contacto : {};
    const avisos = { "sin-producto": "Este producto ya no está disponible.", "sin-variante": "Esta presentación ya no existe. Quítala y elige otra.", "agotado": "Agotado por ahora." };
    const nombreGuardado = cont.querySelector("#pNombre") ? cont.querySelector("#pNombre").value : (usuario ? (usuario.n || usuario.u) : "");
    const notaGuardada = cont.querySelector("#pNota") ? cont.querySelector("#pNota").value : "";
    cont.innerHTML = `<div class="pedido">
      <h2 class="sr-only">Productos del pedido</h2><ul class="renglones">${l.map(r => {
        const k = Pedido.clave(r);
        return `<li class="renglon">
          <a class="marco-foto sec-miniatura" href="${Tarjetas.url.producto(r.id)}" tabindex="-1" aria-hidden="true">${Visual.producto({ id: r.id, nombre: r.nombre, imagen: r.imagen, dibujo: r.dibujo, respaldo: r.respaldo, ajustes: r.ajustes }, "miniatura", { alt: "" })}</a>
          <div><h3><a href="${Tarjetas.url.producto(r.id)}">${esc(r.nombre)}</a></h3>
            <p class="detalle">${r.varianteNombre ? esc(r.varianteNombre) + " · " : ""}${r.precio || r.precioConfirmado ? Util.dinero(r.precio) + " c/u" : "Precio a consultar"}</p>
            ${r.estado !== "ok" ? `<p class="error-campo">${avisos[r.estado]}</p>` : ""}</div>
          <div class="controles">
            <div class="cantidad" role="group" aria-label="Cantidad de ${esc(r.nombre)}"><button type="button" data-menos="${esc(k)}" aria-label="Menos">${Visual.icono("menos")}</button><input type="number" min="1" max="999" value="${r.cantidad}" data-cant="${esc(k)}" aria-label="Cantidad"><button type="button" data-mas="${esc(k)}" aria-label="Más">${Visual.icono("mas")}</button></div>
            <span class="subtotal num">${r.estado === "ok" && (r.precio || r.precioConfirmado) ? Util.dinero(r.precio * r.cantidad) : ""}</span>
            <button class="btn chico peligro" type="button" data-quitar="${esc(k)}">${Visual.icono("basura")}Quitar</button>
          </div></li>`;
      }).join("")}</ul>
      <aside class="resumen-pedido" aria-labelledby="tResumen">
        <h2 id="tResumen" style="font-size:var(--t-xl)">Resumen</h2>
        <div class="total"><span>Total aproximado</span><b class="num">${Util.dinero(total)}</b></div>
        ${sinPrecio ? `<p class="ayuda">Algunos productos no tienen precio publicado; te lo confirmamos al responder.</p>` : ""}
        <div class="campo"><label for="pNombre">Tu nombre</label><input id="pNombre" autocomplete="name" value="${esc(nombreGuardado)}"></div>
        <div class="campo"><label for="pNota">Comentarios (opcional)</label><textarea id="pNota" rows="3" placeholder="Dirección, horario de entrega…">${esc(notaGuardada)}</textarea></div>
        ${con.whatsapp ? `<a class="btn primario grande" id="enviarWhats" target="_blank" rel="noopener" href="#">${Visual.icono("whatsapp")}Enviar por WhatsApp</a>` : ""}
        ${con.correo ? `<a class="btn secundario" id="enviarCorreo" href="#">${Visual.icono("correo")}Enviar por correo</a>` : ""}
        <button class="btn suave" type="button" id="copiarPedido">${Visual.icono("copiar")}Copiar el pedido</button>
        <button class="btn chico peligro" type="button" id="vaciar">Vaciar pedido</button>
        <p class="ayuda">Aún no cobramos en línea. Al recibir tu mensaje te confirmamos disponibilidad, total y entrega.</p>
      </aside></div>`;
    actualizarEnlaces();
    Visual.marcarCargadas(cont);
  }
  function texto(){
    const validos = renglones().filter(r => r.estado === "ok");
    return Pedido.mensaje(validos, { tienda: base ? base.sitio.nombre : "", nombre: ($("#pNombre") || {}).value || "", nota: ($("#pNota") || {}).value || "" });
  }
  function actualizarEnlaces(){
    const t = texto(), con = base ? base.contenido.contacto : {};
    const w = $("#enviarWhats"); if (w) w.href = Pedido.whatsapp(con.whatsapp, t);
    const c = $("#enviarCorreo"); if (c) c.href = Pedido.correo(con.correo, t);
  }

  cont.addEventListener("input", e => {
    if (e.target.id === "pNombre" || e.target.id === "pNota") actualizarEnlaces();
  });
  cont.addEventListener("change", e => {
    const k = e.target.dataset.cant; if (k === undefined) return;
    Pedido.cambiar(k, +e.target.value); dibujar();
  });
  cont.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    const renglon = k => Pedido.renglones().find(r => Pedido.clave(r) === k);
    if (b.dataset.mas){ const r = renglon(b.dataset.mas); if (r) Pedido.cambiar(b.dataset.mas, r.cantidad + 1); dibujar(); }
    else if (b.dataset.menos){ const r = renglon(b.dataset.menos); if (r) Pedido.cambiar(b.dataset.menos, r.cantidad - 1); dibujar(); }
    else if (b.dataset.quitar){ Pedido.quitar(b.dataset.quitar); dibujar(); Util.toast("Producto quitado del pedido."); }
    else if (b.id === "vaciar") Util.confirmar(b, "¿Vaciar todo? Toca otra vez", () => { Pedido.vaciar(); dibujar(); });
    else if (b.id === "copiarPedido") navigator.clipboard.writeText(texto()).then(() => Util.toast("Pedido copiado. Pégalo en tu mensaje.", "ok"), () => Util.toast("No se pudo copiar en este navegador.", "error"));
  });
  cont.addEventListener("click",async e=>{
    const link=e.target.closest("#enviarWhats,#enviarCorreo");if(!link)return;e.preventDefault();if(link.dataset.ocupado)return;
    link.dataset.ocupado="1";link.setAttribute("aria-busy","true");
    const ventana=link.id==="enviarWhats"?window.open("about:blank","_blank"):null;
    try{
      await Cliente.sincronizar();
      const items=Pedido.renglones().map(x=>({id:x.id,variante:x.variante||"",cantidad:x.cantidad}));
      const firma=JSON.stringify({items,nombre:$("#pNombre").value,nota:$("#pNota").value});
      let ref=Util.guardado.leer("lujoso-envio-pedido");if(!ref||ref.firma!==firma){ref={firma,clave:crypto.randomUUID()};Util.guardado.escribir("lujoso-envio-pedido",ref);}
      const {pedido}=await Cliente.post({accion:"pedido",clave:ref.clave,items,nombre:$("#pNombre").value,nota:$("#pNota").value});
      const rows=pedido.items.map(x=>({...x,precio:x.precio_centavos/100,precioConfirmado:true}));
      const mensaje="Pedido #"+pedido.id.slice(0,8).toUpperCase()+"\n\n"+Pedido.mensaje(rows,{tienda:base.sitio.nombre,nombre:pedido.nombre,nota:pedido.nota});
      const url=link.id==="enviarWhats"?Pedido.whatsapp(base.contenido.contacto.whatsapp,mensaje):Pedido.correo(base.contenido.contacto.correo,mensaje);
      if(ventana){ventana.opener=null;ventana.location.href=url;}else location.href=url;
      Util.toast("Pedido guardado. El negocio debe confirmar la disponibilidad.","ok");
    }catch(x){ventana?.close();Util.toast(x.message,"error");}finally{delete link.dataset.ocupado;link.removeAttribute("aria-busy");}
  });
  dibujar();
})();
