/* ============================================================================
   FOTOS DEL PANEL  ·  js/admin/fotos.js
   ----------------------------------------------------------------------------
   1. SUBIR: Fotos.caja({...}) dibuja un recuadro para tocar o arrastrar una
      imagen. Fotos.activar(raiz, { idCaja: ruta => … }) recibe la ruta ya
      guardada. Antes de subirla, la foto se reduce (1200 px, 1600 el fondo)
      y se convierte a WebP para que la tienda cargue rápido.
   2. AJUSTAR: Fotos.ajustador({...}) — zoom, girar, mover y encaje por
      sección (tarjeta, página del producto, miniaturas o portada). La vista
      previa tiene la misma forma que el lugar real; se puede arrastrar la
      foto y usar la rueda del mouse para acercar.

   Depende de: utilidades, modelo, imagenes (Visual), almacen
   ============================================================================ */
"use strict";

window.Fotos = (() => {
  const I = n => Visual.icono(n);

  /* ---------- Reducir y subir ---------- */
  async function procesar(file, lado){
    if (!/^image\//.test(file.type)) throw new Error("Ese archivo no es una imagen. Usa JPG, PNG o WebP.");
    if (file.size > 25e6) throw new Error("La imagen pesa más de 25 MB. Usa una más ligera.");
    let src, w, h;
    try { src = await createImageBitmap(file); w = src.width; h = src.height; }
    catch(e){
      src = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("No se pudo leer la imagen.")); i.src = URL.createObjectURL(file); });
      w = src.naturalWidth; h = src.naturalHeight;
    }
    const k = Math.min(1, lado / Math.max(w, h));
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
    let blob = await new Promise(r => c.toBlob(r, "image/webp", Almacen.modo === "local" ? .8 : .86));
    if (!blob || blob.type !== "image/webp") blob = await new Promise(r => c.toBlob(r, "image/png"));
    if (!blob) throw new Error("No se pudo procesar la imagen.");
    return blob;
  }
  async function subir(file, nombre, destino){
    const blob = await procesar(file, Almacen.ladoMaximo(destino));
    return Almacen.subirImagen(blob, nombre || destino || "foto");
  }

  /* ---------- Recuadro para subir ----------
     o = { id, ruta, vista (html de la vista previa), texto, redonda, nombre, destino } */
  function caja(o){
    return `<div class="subir" data-subir="${esc(o.id)}" data-nombre="${esc(o.nombre || "")}" data-destino="${esc(o.destino || "")}" tabindex="0" role="button" aria-label="${o.ruta ? "Cambiar" : "Subir"} imagen">
      <div class="vista marco-foto${o.redonda ? " redonda" : ""}">${o.vista || (o.ruta ? Visual.foto(o.ruta, { alt: "" }) : I("imagen"))}</div>
      <div><b>${o.ruta ? "Cambiar imagen" : (o.texto || "Subir imagen")}</b><span class="ayuda">Toca para elegir o arrastra una imagen aquí. JPG, PNG o WebP.</span><span class="ayuda" data-estado-subir></span></div>
    </div>`;
  }
  let selector = null, pendiente = null;
  function activar(raiz, manejadores){
    if (!selector){
      selector = document.createElement("input");
      selector.type = "file"; selector.accept = "image/*"; selector.hidden = true;
      document.body.appendChild(selector);
      selector.addEventListener("change", () => { const f = selector.files && selector.files[0]; if (f && pendiente) recibir(f, pendiente.el, pendiente.fn); });
    }
    const buscar = e => { const el = e.target.closest("[data-subir]"); return el && raiz.contains(el) && manejadores[el.dataset.subir] ? el : null; };
    raiz.addEventListener("click", e => { const el = buscar(e); if (!el) return; pendiente = { el, fn: manejadores[el.dataset.subir] }; selector.value = ""; selector.click(); });
    raiz.addEventListener("keydown", e => { const el = buscar(e); if (el && (e.key === "Enter" || e.key === " ")){ e.preventDefault(); el.click(); } });
    raiz.addEventListener("dragover", e => { const el = buscar(e); if (el){ e.preventDefault(); el.classList.add("encima"); } });
    raiz.addEventListener("dragleave", e => { const el = buscar(e); if (el && !el.contains(e.relatedTarget)) el.classList.remove("encima"); });
    raiz.addEventListener("drop", e => {
      const el = buscar(e); if (!el) return;
      e.preventDefault(); el.classList.remove("encima");
      const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) recibir(f, el, manejadores[el.dataset.subir]);
    });
  }
  async function recibir(file, el, fn){
    const estado = el.querySelector("[data-estado-subir]");
    el.classList.add("ocupado"); if (estado) estado.textContent = "Procesando imagen…";
    try { const ruta = await subir(file, el.dataset.nombre, el.dataset.destino); fn(ruta); Admin.marcarSucio(true); }
    catch(e){ Util.toast(e.message || "No se pudo usar esa imagen.", "error"); if (estado) estado.textContent = e.message; }
    finally { if (el.isConnected) el.classList.remove("ocupado"); }
  }

  /* ---------- Ajuste por sección ---------- */
  const SECCIONES_PRODUCTO = [
    { id: "tarjeta", nombre: "Tarjeta", ayuda: "Catálogo, categorías, destacados y relacionados (forma 16:10)." },
    { id: "detalle", nombre: "Página del producto", ayuda: "Foto grande de la página del producto (cuadrada)." },
    { id: "miniatura", nombre: "Miniaturas", ayuda: "Buscador, cinta, listas de precio y pedido (forma 3:2)." }
  ];
  const SECCION_PORTADA = [{ id: "portada", nombre: "Portada", ayuda: "Círculo grande del inicio." }];

  /* o = { contenedor, ruta, secciones, valores: { seccion: ajuste }, alCambiar(valores) }
     Para la portada, "valores" es { portada: ajuste }. */
  function ajustador(o){
    let sec = o.secciones[0].id, abierto = false, drag = null;
    const val = s => Modelo.normAjuste(o.valores[s]);
    function poner(s, a){
      a = Modelo.ajusteONulo(a);
      if (a) o.valores[s] = a; else delete o.valores[s];
      o.alCambiar(o.valores); Admin.marcarSucio(true);
    }
    const control = (k, t, min, max, paso, v, u) => `<label class="rango" for="aj_${k}"><span class="arriba">${t}<output id="ajo_${k}">${v}${u}</output></span><input type="range" id="aj_${k}" data-aj="${k}" min="${min}" max="${max}" step="${paso}" value="${v}"></label>`;
    function dibujar(){
      const c = o.contenedor;
      if (!o.ruta){ c.innerHTML = ""; return; }
      const info = o.secciones.find(s => s.id === sec), a = val(sec);
      const n = o.secciones.filter(s => !Modelo.ajusteVacio(val(s.id))).length;
      c.innerHTML = `<details class="ajuste"${abierto ? " open" : ""}>
        <summary>Ajustar cómo se ve la foto${o.secciones.length > 1 ? " en cada lugar" : ""} <span class="ayuda">(opcional)</span>${n ? `<span class="insignia">${n} con ajuste</span>` : ""}</summary>
        <div>
          ${o.secciones.length > 1 ? `<div class="aj-pestanas" role="tablist">${o.secciones.map(s => `<button type="button" role="tab" data-ajsec="${s.id}" aria-selected="${s.id === sec}" class="${Modelo.ajusteVacio(val(s.id)) ? "" : "tiene"}">${s.nombre}</button>`).join("")}</div>` : ""}
          <p class="ayuda">${info.ayuda} Arrastra la foto para moverla; con la rueda del mouse la acercas.</p>
          <div class="aj-escenario"><div class="pv pv-${sec} sec-${sec}" id="ajVista">${Visual.foto(o.ruta, { alt: "", ajuste: a })}</div></div>
          <div class="aj-controles">
            ${control("z", "Zoom", 50, 300, 1, Math.round(a.z * 100), "%")}${control("r", "Girar", -180, 180, 1, a.r, "°")}
            ${control("x", "Mover a los lados", -60, 60, .5, a.x, "%")}${control("y", "Mover arriba o abajo", -60, 60, .5, a.y, "%")}
            ${Admin.campo({ etiqueta: "Encaje", tipo: "select", valor: a.fit, extra: 'data-aj="fit"', opciones: [["", `Automático (${Visual.encajeGeneral() === "contain" ? "foto completa" : "llenar"})`], ["cover", "Llenar el recuadro"], ["contain", "Foto completa (PNG sin fondo)"]] })}
          </div>
          <div class="acciones">
            <button class="btn chico suave" type="button" data-ajacc="restablecer">Restablecer ${esc(info.nombre.toLowerCase())}</button>
            ${o.secciones.length > 1 ? `<button class="btn chico suave" type="button" data-ajacc="copiar">Usar este ajuste en todos los lugares</button>` : ""}
          </div>
        </div></details>`;
      Visual.marcarCargadas(c);
    }
    function aplicar(a){
      poner(sec, a);
      const cur = val(sec);
      $$("#ajVista .adj", o.contenedor).forEach(el => Visual.aplicarAjuste(el, cur));
      const vs = { z: Math.round(cur.z * 100), r: cur.r, x: cur.x, y: cur.y }, u = { z: "%", r: "°", x: "%", y: "%" };
      for (const k in vs){ const i = $("#aj_" + k, o.contenedor), out = $("#ajo_" + k, o.contenedor); if (i && document.activeElement !== i) i.value = vs[k]; if (out) out.textContent = vs[k] + u[k]; }
    }
    const c = o.contenedor;
    c.addEventListener("toggle", e => { if (e.target.classList.contains("ajuste")) abierto = e.target.open; }, true);
    c.addEventListener("input", e => {
      const k = e.target.dataset.aj; if (!k) return;
      e.stopPropagation();
      const a = val(sec);
      if (k === "fit") a.fit = e.target.value; else if (k === "z") a.z = +e.target.value / 100; else a[k] = +e.target.value;
      aplicar(a);
    });
    c.addEventListener("change", e => { if (e.target.dataset.aj) e.stopPropagation(); });
    c.addEventListener("click", e => {
      const b = e.target.closest("[data-ajsec],[data-ajacc]"); if (!b) return;
      if (b.dataset.ajsec){ sec = b.dataset.ajsec; dibujar(); return; }
      if (b.dataset.ajacc === "restablecer"){ poner(sec, {}); dibujar(); }
      if (b.dataset.ajacc === "copiar"){ const a = val(sec); o.secciones.forEach(s => poner(s.id, a)); dibujar(); Util.toast("Ajuste copiado a todos los lugares."); }
    });
    c.addEventListener("wheel", e => {
      if (!e.target.closest("#ajVista")) return;
      e.preventDefault();
      const a = val(sec); a.z = Util.clamp(a.z * (e.deltaY < 0 ? 1.06 : 1 / 1.06), 0.5, 3); aplicar(a);
    }, { passive: false });
    c.addEventListener("pointerdown", e => {
      const pv = e.target.closest("#ajVista"); if (!pv) return;
      e.preventDefault();
      const a = val(sec);
      drag = { x0: e.clientX, y0: e.clientY, ax: a.x, ay: a.y, w: pv.clientWidth, h: pv.clientHeight, id: e.pointerId, pv };
      pv.setPointerCapture(e.pointerId); pv.classList.add("arrastrando");
    });
    c.addEventListener("pointermove", e => {
      if (!drag || e.pointerId !== drag.id) return;
      const a = val(sec); a.x = drag.ax + (e.clientX - drag.x0) / drag.w * 100; a.y = drag.ay + (e.clientY - drag.y0) / drag.h * 100; aplicar(a);
    });
    const fin = e => { if (drag && e.pointerId === drag.id){ drag.pv.classList.remove("arrastrando"); drag = null; } };
    c.addEventListener("pointerup", fin); c.addEventListener("pointercancel", fin);
    dibujar();
    return { dibujar, cambiarFoto(r){ o.ruta = r; dibujar(); } };
  }

  return { procesar, subir, caja, activar, ajustador, SECCIONES_PRODUCTO, SECCION_PORTADA };
})();
