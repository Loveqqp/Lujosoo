/* ============================================================================
   MI PEDIDO (carrito)  ·  js/core/pedido.js
   ----------------------------------------------------------------------------
   La tienda todavía no cobra en línea. El carrito sirve para ARMAR un pedido
   y enviarlo por WhatsApp o correo con un mensaje ya escrito. Se guarda en
   este navegador (localStorage), así que no se pierde al cambiar de página.

   Cada renglón: { id, variante, cantidad, nombre, varianteNombre, precio }
   · "precio" y los nombres son una COPIA del momento en que se agregó; la
     página carrito.html vuelve a pedir los precios actuales (Datos.varios)
     antes de enviar, para no mandar precios viejos.

   Pedido.agregar(producto, variante, cantidad)   Pedido.cambiar(clave, cantidad)
   Pedido.quitar(clave)   Pedido.vaciar()   Pedido.renglones()   Pedido.piezas()
   Pedido.mensaje(renglones, { tienda, nombre, nota })   Pedido.whatsapp(numero, texto)
   Pedido.correo(direccion, texto)      Pedido.alCambiar(fn)

   PARA COBRAR EN LÍNEA (futuro): se necesitaría una tabla "pedidos" en la base
   de datos, una acción en la API para crearlos y un proveedor de pagos. Este
   módulo ya junta todo lo necesario (productos, variantes, cantidades).

   Depende de: utilidades.js
   ============================================================================ */
"use strict";

window.Pedido = (() => {
  let CLAVE = "lujoso-pedido";
  const oyentes = [];
  const clave = r => r.id + "|" + (r.variante || "");
  function renglones(){ const l = Util.guardado.leer(CLAVE, []); return Array.isArray(l) ? l.filter(r => r && r.id && r.cantidad > 0) : []; }
  function guardar(l){ Util.guardado.escribir(CLAVE, l); oyentes.forEach(fn => fn(l)); }

  function agregar(p, v, cantidad = 1){
    const l = renglones(), k = p.id + "|" + (v ? v.id : "");
    const r = l.find(x => clave(x) === k);
    cantidad = Math.max(1, Math.min(999, Math.round(cantidad) || 1));
    if (r){ r.cantidad = Math.min(999, r.cantidad + cantidad); r.precio = v ? v.precio : r.precio; }
    else l.push({ id: p.id, variante: v ? v.id : "", cantidad, nombre: p.nombre, varianteNombre: v ? v.nombre : "", precio: v ? v.precio : (p.desde || 0), imagen: p.imagen || "", dibujo: p.dibujo || null, respaldo: p.respaldo || "", ajustes: p.ajustes || null });
    guardar(l);
  }
  function cambiar(k, cantidad){
    const l = renglones(), r = l.find(x => clave(x) === k); if (!r) return;
    r.cantidad = Math.max(1, Math.min(999, Math.round(cantidad) || 1)); guardar(l);
  }
  const quitar = k => guardar(renglones().filter(x => clave(x) !== k));
  const vaciar = () => guardar([]);
  const piezas = () => renglones().reduce((a, r) => a + r.cantidad, 0);

  /* Texto del pedido para WhatsApp o correo.
     o = { tienda, nombre, nota } (todo opcional) */
  function mensaje(l, o = {}){
    const lineas = l.map(r => `• ${r.cantidad} × ${r.nombre}${r.varianteNombre ? " (" + r.varianteNombre + ")" : ""}${r.precio || r.precioConfirmado ? " — " + Util.dinero(r.precio * r.cantidad) : ""}`);
    const total = l.reduce((a, r) => a + (r.precio || 0) * r.cantidad, 0);
    return `Hola ${o.tienda || "Lujoso"}, quiero hacer este pedido:\n\n${lineas.join("\n")}\n\n`
      + (total || l.some(r=>r.precioConfirmado) ? "Total aproximado: " + Util.dinero(total) + "\n" : "")
      + (o.nombre ? "Mi nombre: " + o.nombre + "\n" : "")
      + (o.nota ? "Comentarios: " + o.nota + "\n" : "")
      + "¿Me confirman disponibilidad y entrega? Gracias.";
  }
  /* Enlace de WhatsApp. Un número de 10 dígitos se toma como de México (+52). */
  function whatsapp(numero, texto){
    let n = String(numero || "").replace(/\D/g, "");
    if (n.length === 10) n = "52" + n;
    return n ? `https://wa.me/${n}?text=${encodeURIComponent(texto)}` : "";
  }
  const correo = (dir, texto) => dir ? `mailto:${encodeURIComponent(dir).replace(/%40/g, "@")}?subject=${encodeURIComponent("Pedido")}&body=${encodeURIComponent(texto)}` : "";

  // Otra pestaña cambió el pedido: avisar para actualizar el contador
  addEventListener("storage", e => { if (e.key === CLAVE){ const l = renglones(); oyentes.forEach(fn => fn(l)); } });

  return { usarCuenta: (id,rows)=>{CLAVE=id?"lujoso-pedido-"+id:"lujoso-pedido";if(rows)guardar(rows);else oyentes.forEach(fn=>fn(renglones()));}, reemplazar:guardar, renglones, agregar, cambiar, quitar, vaciar, piezas, clave, mensaje, whatsapp, correo, alCambiar: fn => oyentes.push(fn) };
})();
