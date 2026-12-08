"use strict";
(() => {
  function dibujar(t) {
    t.innerHTML = `<h1>Acciones masivas</h1><section class="bloque"><label>Buscar productos<input type="search" id="loteBuscar"></label><label class="perfil-check"><input type="checkbox" id="loteTodos">Seleccionar resultados visibles</label><div class="productos-promo" id="loteProductos"></div><label>Acción<select id="loteOperacion"><option value="activar">Mostrar</option><option value="ocultar">Ocultar</option><option value="agotado">Marcar como agotados</option><option value="disponible">Marcar como disponibles</option><option value="eliminar">Eliminar</option></select></label><button class="btn primario" id="loteAplicar">Aplicar a seleccionados</button><p id="loteEstado" role="status"></p></section>`;
    const selected = new Set();
    const lista = () => {
      $("#loteProductos").innerHTML = Admin.cat.productos
        .filter((p) =>
          Util.norm(p.nombre).includes(Util.norm($("#loteBuscar").value)),
        )
        .slice(0, 500)
        .map(
          (p) =>
            `<label class="perfil-check"><input type="checkbox" data-lote-id="${esc(p.id)}" ${selected.has(p.id) ? "checked" : ""}>${esc(p.nombre)}</label>`,
        )
        .join("");
    };
    lista();
    $("#loteBuscar").oninput = lista;
    $("#loteProductos").onchange = (e) => {
      const id = e.target.dataset.loteId;
      if (!id) return;
      e.target.checked ? selected.add(id) : selected.delete(id);
      $("#loteEstado").textContent = selected.size + " seleccionados";
    };
    $("#loteTodos").onchange = (e) => {
      $$("[data-lote-id]", t).forEach((x) => {
        x.checked = e.target.checked;
        x.checked
          ? selected.add(x.dataset.loteId)
          : selected.delete(x.dataset.loteId);
      });
    };
    $("#loteAplicar").onclick = async (e) => {
      if (!selected.size) return Util.toast("Selecciona productos.", "error");
      const operacion = $("#loteOperacion").value;
      if (
        !confirm(
          `¿Aplicar «${operacion}» a ${selected.size} productos? Se guardará un respaldo.`,
        )
      )
        return;
      if (
        await Admin.guardar(
          "lote",
          { ids: [...selected], operacion, confirmado: true },
          e.target,
        )
      )
        dibujar(t);
    };
  }
  Admin.vista("lote", {
    titulo: "Acciones masivas",
    icono: "caja",
    orden: 29,
    dibujar,
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mover-categoria]");
    if (!b) return;
    const id = b.dataset.moverCategoria,
      d = document.createElement("dialog");
    d.className = "perfil-dialogo";
    d.innerHTML = `<form><h2>Mover productos y eliminar categoría</h2><p>Los productos conservarán sus datos. Las listas de precio y atributos de la categoría anterior se desvinculan; revisa los precios después del traslado. Se generará un respaldo.</p><label>Categoría de destino<select name="destino">${Admin.cat.categorias
      .filter((x) => x.id !== id)
      .map((x) => `<option value="${esc(x.id)}">${esc(x.nombre)}</option>`)
      .join(
        "",
      )}</select></label><div class="acciones"><button class="btn peligro">Mover y eliminar</button><button type="button" class="btn suave" id="cancelMover">Cancelar</button></div><p role="alert"></p></form>`;
    document.body.append(d);
    d.showModal();
    d.onclose = () => d.remove();
    d.querySelector("#cancelMover").onclick = () => d.close();
    d.querySelector("form").onsubmit = async (ev) => {
      ev.preventDefault();
      if (
        await Admin.guardar(
          "mover_categoria",
          { id, destino: new FormData(ev.target).get("destino") },
          d.querySelector("button"),
        )
      ) {
        d.close();
        Admin.mostrar();
      }
    };
  });
})();
