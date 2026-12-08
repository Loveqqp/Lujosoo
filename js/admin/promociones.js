"use strict";
(() => {
  async function dibujar(t) {
    const content = Util.clone(Admin.cat.contenido);
    let edit = null;
    function lista() {
      t.innerHTML = `<div class="adm-cabeza"><div><h1>Promociones</h1><p>Vigencia en horario de Morelos. Los descuentos se calculan también al crear el pedido.</p></div><button class="btn primario" id="nuevaPromo">Nueva promoción</button></div><div class="perfiles-grid">${content.promociones.map((p) => `<article class="bloque"><h2>${esc(p.titulo)}</h2><p>${esc(p.texto)}</p><p>${p.activa ? (Modelo.promocionVigente(p) ? "Activa ahora" : "Programada o finalizada") : "Desactivada"}</p><p>${esc(p.inicio || "Sin inicio")} — ${esc(p.fin || "Sin fin")}</p><p>${p.productos.length} productos relacionados</p><button class="btn suave" data-editar-promo="${esc(p.id)}">Editar</button><button class="btn peligro" data-eliminar-promo="${esc(p.id)}">Eliminar</button></article>`).join("") || "<p>No hay promociones.</p>"}</div>`;
    }
    function editor(p) {
      edit = Util.clone(p);
      t.innerHTML = `<h1>${p.titulo ? "Editar promoción" : "Nueva promoción"}</h1><form class="bloque" id="formPromo"><div class="fila-campos">${Admin.campo({ etiqueta: "Nombre", id: "promoTitulo", valor: p.titulo, requerido: true })}${Admin.campo({ etiqueta: "Etiqueta", id: "promoEtiqueta", valor: p.etiqueta })}</div>${Admin.campo({ etiqueta: "Descripción", id: "promoTexto", tipo: "textarea", valor: p.texto })}<div class="fila-campos">${Admin.campo({ etiqueta: "Inicio (Morelos)", id: "promoInicio", tipo: "datetime-local", valor: p.inicio })}${Admin.campo({ etiqueta: "Finalización (Morelos)", id: "promoFin", tipo: "datetime-local", valor: p.fin })}</div><div class="fila-campos">${Admin.campo(
        {
          etiqueta: "Descuento",
          id: "promoTipo",
          tipo: "select",
          valor: p.descuentoTipo,
          opciones: [
            ["", "Solo informativa"],
            ["porcentaje", "Porcentaje"],
            ["fijo", "Cantidad fija MXN"],
            ["precio", "Precio promocional MXN"],
          ],
        },
      )}${Admin.campo({ etiqueta: "Valor", id: "promoValor", tipo: "number", min: 0, max: 1000000, paso: 0.01, valor: p.descuento })}${Admin.campo({ etiqueta: "Prioridad", id: "promoPrioridad", tipo: "number", min: 0, max: 999, valor: p.prioridad })}</div>${Admin.campo(
        {
          etiqueta: "Ubicación",
          id: "promoUbicacion",
          tipo: "select",
          valor: p.ubicacion,
          opciones: [
            ["inicio", "Portada y productos"],
            ["catalogo", "Productos"],
          ],
        },
      )}<label class="casilla"><input type="checkbox" id="promoActiva" ${p.activa ? "checked" : ""}>Activada</label><h2>Productos relacionados</h2><div class="productos-promo">${Admin.cat.productos.map((x) => `<label class="perfil-check"><input type="checkbox" name="promoProducto" value="${esc(x.id)}" ${p.productos.includes(x.id) ? "checked" : ""}>${esc(x.nombre)}</label>`).join("")}</div><div class="campo"><label>Fotografía<input type="file" id="promoFoto" accept="image/png,image/webp,image/jpeg"></label><span id="promoRuta">${esc(p.imagen)}</span></div><button class="btn chico suave" id="promoQuitarFoto" type="button">Quitar imagen</button><p class="error-campo" role="alert"></p><div class="acciones"><button class="btn primario">Guardar promoción</button><button class="btn suave" type="button" id="promoCancelar">Cancelar</button></div></form>`;
      $("#promoQuitarFoto").onclick = () => {
        edit.imagen = "";
        $("#promoRuta").textContent = "";
      };
      $("#promoFoto").onchange = async (e) => {
        try {
          const f = e.target.files[0];
          if (f) {
            edit.imagen = await Fotos.subir(f, "promocion", "promo");
            $("#promoRuta").textContent = edit.imagen;
          }
        } catch (x) {
          Util.toast(x.message, "error");
        }
      };
      $("#promoCancelar").onclick = lista;
      $("#formPromo").onsubmit = async (e) => {
        e.preventDefault();
        const f = e.target,
          btn = f.querySelector("button[type=submit],button.btn.primario");
        btn.disabled = true;
        try {
          const pro = {
            ...edit,
            titulo: $("#promoTitulo").value,
            texto: $("#promoTexto").value,
            etiqueta: $("#promoEtiqueta").value,
            inicio: $("#promoInicio").value,
            fin: $("#promoFin").value,
            descuentoTipo: $("#promoTipo").value,
            descuento: +$("#promoValor").value,
            prioridad: +$("#promoPrioridad").value,
            activa: $("#promoActiva").checked,
            ubicacion: $("#promoUbicacion").value,
            productos: $$("[name=promoProducto]:checked", f).map(
              (x) => x.value,
            ),
          };
          if (!pro.titulo.trim()) throw new Error("Escribe el nombre.");
          if (pro.inicio && pro.fin && pro.inicio > pro.fin)
            throw new Error("La fecha final debe ser posterior al inicio.");
          if (pro.descuentoTipo === "porcentaje" && pro.descuento > 100)
            throw new Error("El porcentaje no puede superar 100.");
          if (pro.descuentoTipo && !pro.productos.length)
            throw new Error("Selecciona los productos del descuento.");
          const i = content.promociones.findIndex((x) => x.id === pro.id);
          if (i < 0) content.promociones.push(pro);
          else content.promociones[i] = pro;
          if (
            await Admin.guardar(
              "guardar_contenido",
              { contenido: content },
              btn,
            )
          )
            lista();
        } catch (x) {
          f.querySelector("[role=alert]").textContent = x.message;
        } finally {
          btn.disabled = false;
        }
      };
    }
    t.onclick = async (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.id === "nuevaPromo")
        return editor({
          id: Util.uid("promo"),
          titulo: "",
          texto: "",
          etiqueta: "",
          imagen: "",
          activa: false,
          productos: [],
          descuentoTipo: "",
          descuento: 0,
          inicio: "",
          fin: "",
          prioridad: 0,
          ubicacion: "inicio",
          enlace: { tipo: "", valor: "" },
        });
      if (b.dataset.editarPromo)
        return editor(
          content.promociones.find((p) => p.id === b.dataset.editarPromo),
        );
      if (b.dataset.eliminarPromo && confirm("¿Eliminar esta promoción?")) {
        content.promociones = content.promociones.filter(
          (p) => p.id !== b.dataset.eliminarPromo,
        );
        if (await Admin.guardar("guardar_contenido", { contenido: content }, b))
          lista();
      }
    };
    lista();
  }
  Admin.vista("promociones", {
    titulo: "Promociones",
    icono: "etiqueta",
    orden: 35,
    dibujar,
  });
})();
