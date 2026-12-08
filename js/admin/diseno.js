"use strict";
(() => {
  const secciones = [
    "portada",
    "cinta",
    "categorias",
    "promociones",
    "destacados",
    "ventajas",
    "nosotros",
    "preguntas",
    "contacto",
  ];
  async function dibujar(t, ruta) {
    const perfilId = ruta?.q.get("perfil") || "",
      endpoint =
        "api/diseno.php" +
        (perfilId ? "?perfil=" + encodeURIComponent(perfilId) : "");
    t.innerHTML = "<h1>Diseño de la tienda</h1><p>Cargando…</p>";
    try {
      const r = await Almacen.api(endpoint);
      let revision = r.revision;
      const c = Util.clone(r.borrador?.catalogo || r.publicado);
      let cambios = false;
      c.sitio.secciones = [
        ...(c.sitio.secciones || []),
        ...secciones
          .filter((id) => !c.sitio.secciones?.some((s) => s.id === id))
          .map((id) => ({ id, visible: true })),
      ];
      const campo = (label, ruta, tipo = "text") => {
        const valor = ruta.split(".").reduce((a, k) => a?.[k], c) ?? "";
        return `<div class="campo"><label>${esc(label)}<${tipo === "textarea" ? "textarea" : "input"} data-diseno="${esc(ruta)}" ${tipo === "textarea" ? 'rows="3"' : `type="${tipo}" value="${esc(valor)}"`} ${tipo === "color" ? "" : 'maxlength="800"'}>${tipo === "textarea" ? esc(valor) + "</textarea>" : ""}</label></div>`;
      };
      t.innerHTML = `<div class="adm-cabeza"><div><h1>Diseño de la tienda</h1><p>El borrador solo lo puede ver el administrador.</p></div></div><div class="acciones"><button class="btn primario" id="guardarDiseno">Guardar borrador</button><button class="btn secundario" id="publicarDiseno">Publicar cambios</button><button class="btn suave" id="descartarDiseno">Descartar cambios</button><button class="btn suave" id="restaurarPublicado">Restaurar configuración publicada</button></div><p role="status" id="estadoDiseno">${r.borrador ? "Borrador guardado el " + esc(new Date(r.borrador.fecha).toLocaleString("es-MX")) : "Editando a partir de la tienda publicada"}</p><div class="acciones diseno-pestanas"><button class="btn suave" id="panelEditarDiseno">Editar</button><button class="btn suave" id="panelVerDiseno">Vista previa</button></div><div class="editor-diseno" data-vista="edicion"><form id="opcionesDiseno" class="bloque"><h2>Identidad y colores</h2>${campo("Nombre de la tienda", "sitio.nombre")}${campo("Lema", "sitio.lema")}${campo("Botones y acentos", "sitio.colorPrincipal", "color")}${campo("Fondo", "sitio.colorFondo", "color")}${campo("Texto", "sitio.colorTexto", "color")}${campo("Superficies", "sitio.colorSuperficie", "color")}
   <label>Estilo predefinido<select id="estiloDiseno"><option value="">Personalizado</option><option value="original">Original</option><option value="noche">Noche</option><option value="claro">Claro</option><option value="navidad">Navidad</option><option value="madres">Día de las Madres</option></select></label>
   <h2>Imágenes</h2>${["logo", "portada", "fondo"].map((k) => `<div class="campo"><label>${k}<input type="file" accept="image/png,image/jpeg,image/webp" data-imagen-diseno="${k}"></label><button class="btn chico suave" type="button" data-quitar-diseno="${k}">Quitar ${k}</button><span data-ruta-diseno="${k}">${esc(c.sitio[k])}</span></div>`).join("")}
   <h2>Portada</h2>${campo("Saludo", "contenido.inicio.saludo")}${campo("Encabezado", "contenido.inicio.titulo")}${campo("Bienvenida", "contenido.inicio.texto", "textarea")}${campo("Botón principal", "contenido.inicio.botonPrincipal")}${campo("Botón secundario", "contenido.inicio.botonSecundario")}
   <h2>Orden y visibilidad</h2><div id="ordenSecciones"></div><h2>Contacto</h2>${campo("Título de contacto", "contenido.contacto.titulo")}${campo("Mensaje", "contenido.contacto.mensaje", "textarea")}${campo("WhatsApp", "contenido.contacto.whatsapp", "tel")}${campo("Correo", "contenido.contacto.correo", "email")}${campo("Horario", "contenido.contacto.horario")}${campo("Dirección", "contenido.contacto.direccion", "textarea")}${campo("Facebook (URL)", "contenido.contacto.facebook", "url")}${campo("Instagram (URL)", "contenido.contacto.instagram", "url")}${campo("Pie de página", "contenido.pie", "textarea")}<p>Los productos destacados y promociones se administran en sus secciones del panel.</p></form>
   <section class="vista-diseno"><div class="acciones"><button class="btn suave" id="previewDesktop">Computadora</button><button class="btn suave" id="previewMovil">Teléfono</button><button class="btn suave" id="actualizarPreview">Actualizar vista previa</button></div><iframe title="Vista previa del borrador" id="previewDiseno" src="index.html?vistaPrevia=1"></iframe></section></div>`;
      if (perfilId) {
        t.querySelector("h1").textContent = "Editar diseño del perfil";
        $("#publicarDiseno").textContent = "Guardar en perfil";
        $("#previewDiseno").src =
          "index.html?vistaPrevia=1&perfil=" + encodeURIComponent(perfilId);
      }
      const orden = () => {
        $("#ordenSecciones").innerHTML = c.sitio.secciones
          .map(
            (s, i) =>
              `<div class="orden-seccion"><label><input type="checkbox" data-visible-seccion="${i}" ${s.visible ? "checked" : ""}>${esc(s.id)}</label><button class="btn chico suave" type="button" data-orden-seccion="${i}" data-delta="-1" aria-label="Subir ${esc(s.id)}">↑</button><button class="btn chico suave" type="button" data-orden-seccion="${i}" data-delta="1" aria-label="Bajar ${esc(s.id)}">↓</button></div>`,
          )
          .join("");
      };
      orden();
      const marcar = () => {
        cambios = true;
        Admin.marcarSucio(true);
        $("#estadoDiseno").textContent = "Cambios sin guardar en el borrador";
      };
      $("#opcionesDiseno").onsubmit = (e) => e.preventDefault();
      $("#opcionesDiseno").oninput = (e) => {
        const k = e.target.dataset.diseno;
        if (!k) return;
        const partes = k.split(".");
        let o = c;
        while (partes.length > 1) o = o[partes.shift()];
        o[partes[0]] = e.target.value;
        marcar();
      };
      t.onchange = async (e) => {
        try {
          const k = e.target.dataset.imagenDiseno;
          if (k) {
            const f = e.target.files[0];
            if (!f) return;
            if (f.size > 25 * 1024 * 1024)
              throw new Error("La imagen supera 25 MB.");
            const ruta = await Fotos.subir(f, k, k);
            c.sitio[k] = ruta;
            t.querySelector(`[data-ruta-diseno="${k}"]`).textContent = ruta;
            marcar();
          }
          if (e.target.dataset.visibleSeccion !== undefined) {
            c.sitio.secciones[+e.target.dataset.visibleSeccion].visible =
              e.target.checked;
            marcar();
          }
        } catch (x) {
          Util.toast(x.message, "error");
        }
      };
      const refrescar = () => {
        $("#previewDiseno").src =
          "index.html?vistaPrevia=1&perfil=" +
          encodeURIComponent(perfilId) +
          "&t=" +
          Date.now();
      };
      const guardar = async () => {
        const x = await Almacen.api(endpoint, {
          json: { accion: "guardar", revision, catalogo: c },
        });
        revision = x.revision;
        cambios = false;
        Admin.marcarSucio(false);
        $("#estadoDiseno").textContent =
          "Borrador guardado. Todavía no es visible para clientes.";
        refrescar();
      };
      const confirmar = (texto) => window.confirm(texto);
      t.onclick = async (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        try {
          if (b.dataset.ordenSeccion !== undefined) {
            const a = +b.dataset.ordenSeccion,
              z = a + +b.dataset.delta;
            if (z < 0 || z >= c.sitio.secciones.length) return;
            [c.sitio.secciones[a], c.sitio.secciones[z]] = [
              c.sitio.secciones[z],
              c.sitio.secciones[a],
            ];
            orden();
            marcar();
            return;
          }
          if (b.dataset.quitarDiseno) {
            c.sitio[b.dataset.quitarDiseno] = "";
            t.querySelector(
              `[data-ruta-diseno="${b.dataset.quitarDiseno}"]`,
            ).textContent = "";
            marcar();
            return;
          }
          if (b.id === "panelEditarDiseno" || b.id === "panelVerDiseno") {
            t.querySelector(".editor-diseno").dataset.vista =
              b.id === "panelEditarDiseno" ? "edicion" : "preview";
            return;
          }
          if (b.id === "previewMovil") {
            $("#previewDiseno").style.width = "390px";
            return;
          }
          if (b.id === "previewDesktop") {
            $("#previewDiseno").style.width = "100%";
            return;
          }
          if (["guardarDiseno", "actualizarPreview"].includes(b.id)) {
            b.disabled = true;
            await guardar();
          }
          if (
            b.id === "publicarDiseno" &&
            confirmar(
              perfilId
                ? "¿Guardar los cambios dentro de este perfil? La tienda publicada no cambiará."
                : "¿Publicar estos cambios para todos los clientes? Se guardará un respaldo de la configuración actual.",
            )
          ) {
            b.disabled = true;
            if (cambios || revision < 0) await guardar();
            await Almacen.api(endpoint, {
              json: { accion: perfilId ? "guardar_perfil" : "publicar" },
            });
            Admin.cat = await Almacen.catalogoAdmin();
            Admin.marcarSucio(false);
            Util.toast(
              perfilId ? "Perfil actualizado." : "Diseño publicado.",
              "ok",
            );
            await dibujar(t, ruta);
          }
          if (
            ["descartarDiseno", "restaurarPublicado"].includes(b.id) &&
            confirmar(
              "¿Descartar el borrador y recuperar la configuración publicada?",
            )
          ) {
            await Almacen.api(endpoint, { json: { accion: "descartar" } });
            Admin.marcarSucio(false);
            await dibujar(t, ruta);
          }
        } catch (x) {
          Util.toast(x.message, "error");
        } finally {
          b.disabled = false;
        }
      };
      $("#estiloDiseno").onchange = (e) => {
        const paletas = {
          original: ["#d9ab3f", "#0d2f1c", "#f1ead8", "#10301f"],
          noche: ["#d7bb77", "#10121a", "#eeeef4", "#1c2030"],
          claro: ["#8c641f", "#f3eee3", "#172b20", "#ffffff"],
          navidad: ["#e9b55b", "#152a20", "#fff5df", "#532727"],
          madres: ["#d594b7", "#2c1a28", "#fff0f7", "#47263e"],
        };
        const p = paletas[e.target.value];
        if (!p) return;
        [
          "colorPrincipal",
          "colorFondo",
          "colorTexto",
          "colorSuperficie",
        ].forEach((k, i) => {
          c.sitio[k] = p[i];
          t.querySelector(`[data-diseno="sitio.${k}"]`).value = p[i];
        });
        marcar();
      };
    } catch (e) {
      t.innerHTML = Tarjetas.error(e.message);
    }
  }
  Admin.vista("diseno", {
    titulo: "Diseño de la tienda",
    icono: "imagen",
    orden: 49,
    dibujar,
  });
})();
