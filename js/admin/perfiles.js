"use strict";
(() => {
  const mods = [
    ["apariencia", "Apariencia"],
    ["catalogo", "Productos y categorías"],
    ["promociones", "Promociones"],
    ["negocio", "Textos y contacto"],
  ];
  const fecha = (p) =>
    p.fecha === "Original"
      ? "Original"
      : new Date(p.fecha).toLocaleString("es-MX");
  const descargar = (p) => {
    const b = new Blob([JSON.stringify(p, null, 2)], {
        type: "application/json",
      }),
      a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = Util.slug(p.nombre) + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  async function dibujar(t) {
    t.innerHTML =
      '<h1>Perfiles y respaldos</h1><p role="status">Cargando tus configuraciones…</p>';
    try {
      if (Almacen.modo !== "servidor")
        throw new Error(
          "Inicia el servidor para guardar perfiles y respaldos.",
        );
      const { estado: e } = await Almacen.api("api/perfiles.php");
      const card = (p) =>
        `<article class="perfil-config"><div class="perfil-mini" style="--muestra:${esc(/^#[0-9a-f]{6}$/i.test(p.catalogo.sitio.colorPrincipal || "") ? p.catalogo.sitio.colorPrincipal : "#d9ab3f")}"><div><b>${esc(p.catalogo.sitio.nombre)}</b><i></i><i></i><i></i></div></div><div class="perfil-info"><h3>${esc(p.nombre)}</h3><p>${p.protegido ? "♙ Configuración protegida" : e.activo === p.id ? "● Configuración activa" : "◇ Perfil guardado"}</p><small>${esc(fecha(p))} · ${p.catalogo.productos.length} productos · ${p.catalogo.contenido.promociones.length} promociones</small><p>${esc(p.descripcion || "")}</p><div class="acciones"><button class="btn suave chico" data-aplicar="${esc(p.id)}">Aplicar perfil</button><details><summary aria-label="Opciones de ${esc(p.nombre)}">•••</summary><div class="acciones"><button class="btn chico suave" data-exportar="${esc(p.id)}">Exportar JSON</button><button class="btn chico suave" data-zip="${esc(p.id)}">Descargar ZIP</button><button class="btn chico suave" data-duplicar="${esc(p.id)}">Duplicar</button>${!p.protegido ? `<a class="btn chico suave" href="admin/index.html#diseno?perfil=${encodeURIComponent(p.id)}">Editar contenido y diseño</a><button class="btn chico suave" data-catalogo-perfil="${esc(p.id)}">Editar productos y categorías</button><button class="btn chico suave" data-editar="${esc(p.id)}">Editar</button><button class="btn chico peligro" data-eliminar="${esc(p.id)}">Eliminar</button>` : ""}</div></details></div></div></article>`;
      t.innerHTML = `<div class="adm-cabeza"><div><h1>Perfiles y respaldos</h1><p>Administra las configuraciones de tu tienda</p></div></div><div class="bloque perfiles-panel"><div class="perfiles-herramientas"><button class="btn suave" id="nuevoPerfil">Guardar configuración</button><button class="btn suave" id="importarPerfil">Importar JSON</button><button class="btn suave" id="importarZipPerfil">Importar ZIP portable</button></div><div class="perfil-titulo"><h2>Mis perfiles</h2><span>${e.perfiles.length} configuraciones</span></div><div class="perfiles-grid">${e.perfiles.map(card).join("")}</div><details class="historial-perfiles"><summary>◴ Historial de respaldos <span>Recupera configuraciones anteriores</span></summary>${e.respaldos.length ? e.respaldos.map((p) => `<div class="perfil-titulo"><span>${esc(p.nombre)} · ${esc(fecha(p))}</span><button class="btn chico suave" data-aplicar="${esc(p.id)}">Restaurar</button><button class="btn chico suave" data-exportar="${esc(p.id)}">JSON</button></div>`).join("") : "<p>Aquí aparecerán los respaldos automáticos.</p>"}</details><button class="btn peligro" data-aplicar="factory">Restaurar de fábrica</button><details class="historial-perfiles"><summary>Actividad reciente</summary>${e.historial.map((x) => `<p>${esc(new Date(x.fecha).toLocaleString("es-MX"))} · ${esc(x.autor)} · ${esc(x.accion)} ${esc(x.nombre)}</p>`).join("")}</details></div>`;
      const todos = [...e.perfiles, ...e.respaldos];
      async function enviar(d) {
        await Almacen.api("api/perfiles.php", { json: d });
        Admin.cat = await Almacen.catalogoAdmin();
        Visual.usarSitio(Admin.cat.sitio);
        Admin.marcarSucio(false);
        await dibujar(t);
        Util.toast("Configuración guardada.", "ok");
      }
      function dialogo(titulo, html, accion) {
        const d = document.createElement("dialog");
        d.className = "perfil-dialogo";
        d.innerHTML = `<form><h2>${esc(titulo)}</h2>${html}<p role="alert" class="error-campo"></p><div class="acciones"><button class="btn primario" type="submit">Confirmar</button><button class="btn suave" type="button" data-cancelar>Cancelar</button></div></form>`;
        document.body.append(d);
        d.showModal();
        d.querySelector("[data-cancelar]").onclick = () => d.close();
        d.addEventListener("close", () => d.remove());
        d.querySelector("form").onsubmit = async (ev) => {
          ev.preventDefault();
          const b = d.querySelector("[type=submit]");
          b.disabled = true;
          try {
            await accion(new FormData(ev.target));
            d.close();
          } catch (x) {
            d.querySelector("[role=alert]").textContent = x.message;
          } finally {
            b.disabled = false;
          }
        };
      }
      const camposMods = (seleccion = mods.map((x) => x[0])) =>
        `<fieldset><legend>Módulos</legend>${mods.map(([k, n]) => `<label class="perfil-check"><input type="checkbox" name="modulos" value="${k}" ${seleccion.includes(k) ? "checked" : ""}>${n}</label>`).join("")}</fieldset>`;
      const guardar = (p, accion = "guardar") =>
        dialogo(
          accion === "editar" ? "Editar perfil" : "Guardar configuración",
          `<div class="campo"><label>Nombre<input name="nombre" required maxlength="80" value="${esc(p?.nombre || "")}"></label></div><div class="campo"><label>Descripción<textarea name="descripcion" maxlength="300">${esc(p?.descripcion || "")}</textarea></label></div>${camposMods(p?.modulos)}`,
          (f) =>
            enviar({
              accion,
              id: p?.id,
              nombre: f.get("nombre"),
              descripcion: f.get("descripcion"),
              modulos: f.getAll("modulos"),
            }),
        );
      t.onclick = async (ev) => {
        try {
          const b = ev.target.closest("button");
          if (!b) return;
          if (b.dataset.catalogoPerfil) {
            sessionStorage.setItem(
              "lujoso-perfil-edicion",
              b.dataset.catalogoPerfil,
            );
            location.href = "admin/index.html#productos";
            location.reload();
            return;
          }
          if (b.id === "nuevoPerfil") return guardar();
          if (b.dataset.zip) {
            b.disabled = true;
            try {
              await ArchivosLujoso.exportar(
                todos.find((p) => p.id === b.dataset.zip),
              );
            } finally {
              b.disabled = false;
            }
            return;
          }
          if (b.id === "importarZipPerfil") {
            const input = document.createElement("input");
            input.type = "file";
            input.accept = ".zip,application/zip";
            input.onchange = async () => {
              try {
                const file = input.files[0];
                if (!file) return;
                if (file.size > 20 * 1024 * 1024)
                  throw new Error("El ZIP supera 20 MB.");
                await ArchivosLujoso.importar(file);
                await dibujar(t);
                Util.toast(
                  "Perfil importado. Revisa su contenido antes de aplicarlo.",
                  "ok",
                );
              } catch (x) {
                Util.toast(x.message, "error");
              }
            };
            input.click();
            return;
          }

          if (b.id === "importarPerfil")
            return dialogo(
              "Importar JSON",
              `<p>Máximo 2 MB. Los archivos se validan antes de guardarse como perfil.</p><div class="campo"><label>Archivo JSON<input type="file" accept=".json,application/json" id="perfilArchivo"></label></div><div class="campo"><label>O pega el JSON<textarea name="json" rows="8"></textarea></label></div><div class="campo"><label>Nombre del perfil<input name="nombre" required maxlength="80"></label></div>${camposMods()}`,
              async (f) => {
                let txt = f.get("json");
                const file = document.querySelector("#perfilArchivo").files[0];
                if (file) {
                  if (file.size > 2097152)
                    throw new Error("El archivo supera 2 MB.");
                  txt = await file.text();
                }
                if (new Blob([txt]).size > 2097152)
                  throw new Error("El JSON supera 2 MB.");
                let perfil;
                try {
                  perfil = JSON.parse(txt);
                } catch {
                  throw new Error("El JSON no es válido.");
                }
                await enviar({
                  accion: "importar",
                  nombre: f.get("nombre"),
                  modulos: f.getAll("modulos"),
                  perfil,
                });
              },
            );
          const id =
              b.dataset.aplicar ||
              b.dataset.exportar ||
              b.dataset.duplicar ||
              b.dataset.editar ||
              b.dataset.eliminar,
            p = todos.find((x) => x.id === id);
          if (!p) return;
          if (b.dataset.exportar)
            return dialogo(
              "Exportar configuración",
              camposMods(p.modulos),
              (f) => {
                const modulos = f.getAll("modulos");
                if (!modulos.length)
                  throw new Error("Selecciona al menos un módulo.");
                const c = Util.clone(p.catalogo);
                if (!modulos.includes("catalogo")) {
                  c.productos = [];
                  c.categorias = [];
                  c.listas = [];
                }
                if (!modulos.includes("apariencia")) c.sitio = {};
                if (!modulos.includes("negocio"))
                  c.contenido = { promociones: c.contenido.promociones };
                if (!modulos.includes("promociones"))
                  c.contenido.promociones = [];
                descargar({ ...p, modulos, catalogo: c });
              },
            );
          if (b.dataset.duplicar)
            return guardar({ ...p, nombre: p.nombre + " (copia)" }, "duplicar");
          if (b.dataset.editar) return guardar(p, "editar");
          if (b.dataset.eliminar)
            return dialogo(
              "Eliminar perfil",
              `<p>¿Eliminar ${esc(p.nombre)}? La tienda activa conservará su configuración.</p>`,
              () => enviar({ accion: "eliminar", id }),
            );
          if (b.dataset.aplicar) {
            const c = Admin.cat,
              pc = p.catalogo;
            const cuentas = ["categorias", "productos", "listas"]
              .map((k) => {
                const ids = new Set(c[k].map((x) => x.id)),
                  nuevos = new Set(pc[k].map((x) => x.id));
                return `<li>${k}: ${pc[k].filter((x) => !ids.has(x.id)).length} nuevos, ${pc[k].filter((x) => ids.has(x.id)).length} coincidentes, ${c[k].filter((x) => !nuevos.has(x.id)).length} se eliminarían al reemplazar.</li>`;
              })
              .join("");
            return dialogo(
              "Aplicar " + p.nombre,
              `<p>Se creará un respaldo automático. Las cuentas y los pedidos se conservan.</p><ul>${cuentas}<li>${pc.contenido.promociones.length} promociones en el perfil.</li></ul>${camposMods(p.modulos)}<div class="campo"><label>Modalidad<select name="modo"><option value="reemplazar">Reemplazar módulos seleccionados</option><option value="combinar">Combinar sin eliminar productos actuales</option></select></label></div><div class="campo"><label>Identificadores coincidentes<select name="conflictos"><option value="perfil">Usar datos del perfil</option><option value="actual">Conservar datos actuales del catálogo</option></select></label></div>${id === "factory" ? '<div class="campo"><label>Escribe RESTAURAR<input name="palabra" required pattern="RESTAURAR"></label></div>' : ""}`,
              (f) =>
                enviar({
                  accion: "aplicar",
                  id,
                  fecha: p.fecha,
                  revision: e.revision,
                  confirmado: true,
                  modo: f.get("modo"),
                  conflictos: f.get("conflictos"),
                  modulos: f.getAll("modulos"),
                  palabra: f.get("palabra"),
                }),
            );
          }
        } catch (x) {
          Util.toast(x.message, "error");
        }
      };
    } catch (x) {
      t.innerHTML = `<h1>Perfiles y respaldos</h1><p role="alert">${esc(x.message)}</p>`;
    }
  }
  Admin.vista("perfiles", {
    titulo: "Perfiles y respaldos",
    icono: "respaldo",
    orden: 59,
    dibujar,
  });
})();
