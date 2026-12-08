"use strict";
(() => {
  const estados = [
    ["generado", "Generado"],
    ["pendiente", "Pendiente de confirmación"],
    ["confirmado", "Confirmado"],
    ["preparacion", "En preparación"],
    ["completado", "Completado"],
    ["cancelado", "Cancelado"],
  ];
  async function dibujar(t) {
    let pagina = 0,
      estado = "",
      q = "";
    t.innerHTML = "<h1>Pedidos</h1><p>Abriendo historial…</p>";
    async function cargar() {
      try {
        const r = await Almacen.api(
          "api/pedidos.php?" + new URLSearchParams({ pagina, estado, q }),
        );
        t.innerHTML = `<div class="adm-cabeza"><div><h1>Pedidos</h1><p>Un pedido generado todavía no representa una venta.</p></div></div><div class="tarjetas-resumen"><div class="tarjeta-resumen"><b>${r.estadisticas.pedidos}</b><span>Pedidos generados</span></div><div class="tarjeta-resumen"><b>${r.estadisticas.clientes}</b><span>Clientes registrados</span></div>${r.estadisticas.estados.map((x) => `<div class="tarjeta-resumen"><b>${x.total}</b><span>${esc(estados.find((s) => s[0] === x.estado)?.[1])}</span></div>`).join("")}</div><div class="adm-herramientas"><label>Buscar por nombre o pedido<input id="pedidoBuscar" type="search" value="${esc(q)}"></label><label>Estado<select id="pedidoEstado"><option value="">Todos</option>${estados.map(([k, n]) => `<option value="${k}" ${k === estado ? "selected" : ""}>${n}</option>`).join("")}</select></label></div><div id="pedidosLista">${r.pedidos.map((p) => `<article class="bloque pedido-cuenta"><div class="perfil-titulo"><h2>#${esc(p.id.slice(0, 8).toUpperCase())}</h2><span>${esc(new Date(p.creado).toLocaleString("es-MX"))}</span></div><p><b>${esc(p.nombre)}</b> · ${p.user_id ? "Cliente registrado" : "Invitado"}</p><ul>${p.items.map((x) => `<li>${x.cantidad} × ${esc(x.nombre)} (${esc(x.varianteNombre)}) — ${Util.dinero((x.precio_centavos * x.cantidad) / 100)}</li>`).join("")}</ul><p>Total: <b>${Util.dinero(p.total_centavos / 100)}</b></p><p>${esc(p.nota)}</p><label>Estado<select data-estado-pedido="${esc(p.id)}">${estados.map(([k, n]) => `<option value="${k}" ${k === p.estado ? "selected" : ""}>${n}</option>`).join("")}</select></label></article>`).join("") || "<p>No hay pedidos que coincidan.</p>"}</div><div class="acciones"><button class="btn suave" id="pedPrev" ${pagina ? "" : "disabled"}>Anteriores</button><span>Página ${pagina + 1}</span><button class="btn suave" id="pedNext" ${r.pedidos.length === 25 ? "" : "disabled"}>Siguientes</button></div><section class="bloque"><h2>Productos más solicitados en pedidos confirmados</h2>${r.estadisticas.masSolicitados.map((x) => `<p>${esc(x.nombre)} — ${x.cantidad} piezas</p>`).join("") || "<p>Aún no hay pedidos confirmados.</p>"}</section>`;
        $("#pedPrev").onclick = () => {
          pagina--;
          cargar();
        };
        $("#pedNext").onclick = () => {
          pagina++;
          cargar();
        };
        $("#pedidoEstado").onchange = (e) => {
          estado = e.target.value;
          pagina = 0;
          cargar();
        };
        $("#pedidoBuscar").onchange = (e) => {
          q = e.target.value;
          pagina = 0;
          cargar();
        };
      } catch (e) {
        t.innerHTML = Tarjetas.error(e.message);
      }
    }
    t.onchange = async (e) => {
      if (!e.target.dataset.estadoPedido) return;
      const id = e.target.dataset.estadoPedido,
        estado = e.target.value;
      if (
        !confirm(
          "¿Cambiar el pedido a " +
            estados.find((x) => x[0] === estado)[1] +
            "?",
        )
      ) {
        await cargar();
        return;
      }
      e.target.disabled = true;
      try {
        await Almacen.api("api/pedidos.php", { json: { id, estado } });
        Util.toast("Estado actualizado.", "ok");
        await cargar();
      } catch (x) {
        Util.toast(x.message, "error");
        e.target.disabled = false;
      }
    };
    await cargar();
  }
  Admin.vista("pedidos", {
    titulo: "Pedidos",
    icono: "bolsa",
    orden: 15,
    dibujar,
  });
})();
