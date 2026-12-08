"use strict";
(async () => {
  Layout.iniciar("");
  Layout.titulo("Mi cuenta");
  const root = $("#perfil");
  const boton = (txt, id) =>
    `<button class="btn suave" type="button" id="${id}">${txt}</button>`;
  try {
    const s = await Sesion.actual();
    if (!s) {
      root.innerHTML =
        '<div class="caja"><h2>Invitado</h2><p>Consulta productos y prepara tu pedido sin registrarte.</p><div class="acciones"><a class="btn primario" href="cuenta.html">Iniciar sesión</a><a class="btn suave" href="cuenta.html?tab=registro">Crear cuenta</a><a class="btn suave" href="carrito.html">Mi pedido</a></div></div>';
      return;
    }
    const c = await Cliente.preparar();
    const b = await Datos.categorias();
    Layout.usarBase(b.base);
    root.innerHTML = `<div class="perfil"><section class="caja"><div class="quien"><span class="avatar">${esc((c.nombre || s.u)[0])}</span><div><h2>${esc(c.nombre)}</h2><p>${s.r === "admin" ? "Administrador" : "Cliente"} · ${esc(c.email || s.u)}</p></div></div><div class="acciones">${s.r === "admin" ? '<a class="btn primario" href="admin/index.html">Panel de administración</a>' : ""}<a class="btn suave" href="carrito.html">Mi pedido</a>${boton("Cerrar sesión", "salir")}</div></section>
 <form class="caja" id="formPerfil"><h2>Datos de contacto y entrega</h2><div class="campo"><label for="pNombre">Nombre</label><input id="pNombre" required maxlength="80" autocomplete="name" value="${esc(c.nombre)}"></div><div class="campo"><label for="pTelefono">Teléfono (opcional)</label><input id="pTelefono" type="tel" autocomplete="tel" maxlength="30" value="${esc(c.telefono)}"></div><div class="campo"><label for="pDireccion">Dirección (opcional)</label><textarea id="pDireccion" maxlength="500" autocomplete="street-address">${esc(c.direccion)}</textarea></div><p class="error-campo" role="alert"></p><button class="btn primario">Guardar mis datos</button></form>
 <form class="caja" id="formClave"><h2>Cambiar contraseña</h2><div class="campo"><label for="cActual">Contraseña actual</label><input id="cActual" type="password" required autocomplete="current-password"></div><div class="campo"><label for="cNueva">Contraseña nueva</label><input id="cNueva" type="password" required minlength="8" maxlength="72" autocomplete="new-password"></div><div class="campo"><label for="cNueva2">Confirmar contraseña</label><input id="cNueva2" type="password" required autocomplete="new-password"></div><p class="error-campo" role="alert"></p><button class="btn primario">Guardar contraseña</button></form></div>
 <section class="caja seccion-cuenta"><h2>Mis favoritos</h2><div class="rejilla" id="favoritos"></div></section>
 <section class="caja seccion-cuenta"><h2>Mis pedidos</h2><p>Abrir WhatsApp no confirma el pedido. El negocio confirma su estado.</p><div id="misPedidos"></div><div class="acciones">${boton("Anteriores", "pedAnterior")}${boton("Siguientes", "pedSiguiente")}</div></section>
 <section class="caja seccion-cuenta"><h2>Promociones disponibles</h2><div id="misPromociones"></div></section>`;
    async function form(id, fn) {
      const f = $(id);
      f.onsubmit = async (e) => {
        e.preventDefault();
        const btn = f.querySelector("button"),
          err = f.querySelector("[role=alert]");
        btn.disabled = true;
        err.textContent = "";
        try {
          await fn();
          Util.toast("Cambios guardados.", "ok");
        } catch (x) {
          err.textContent = x.message;
        } finally {
          btn.disabled = false;
        }
      };
    }
    form("#formPerfil", async () => {
      const r = await Cliente.post({
        accion: "perfil",
        nombre: $("#pNombre").value,
        telefono: $("#pTelefono").value,
        direccion: $("#pDireccion").value,
      });
      Cliente.actualizar(r.cuenta);
      Sesion.refrescar({ ...s, n: r.cuenta.nombre });
    });
    form("#formClave", async () => {
      if ($("#cNueva").value !== $("#cNueva2").value)
        throw new Error("Las contraseñas no coinciden.");
      await Sesion.cambiarClave($("#cActual").value, $("#cNueva").value);
      $("#formClave").reset();
    });
    $("#salir").onclick = async () => {
      try {
        await Sesion.salir();
        location.href = "index.html";
      } catch (e) {
        Util.toast(e.message, "error");
      }
    };
    async function favoritos() {
      const ids = Cliente.cuenta.favoritos;
      const { productos } = await Datos.varios(ids);
      $("#favoritos").innerHTML = productos.length
        ? productos
            .map(
              (p) =>
                `<div>${Tarjetas.producto(p)}<button class="btn chico suave" data-quitar-fav="${esc(p.id)}">Quitar de favoritos</button></div>`,
            )
            .join("")
        : "<p>Todavía no guardas productos favoritos.</p>";
      Visual.marcarCargadas();
    }
    $("#favoritos").onclick = async (e) => {
      const b = e.target.closest("[data-quitar-fav]");
      if (!b) return;
      try {
        await Cliente.favorito(b.dataset.quitarFav, false);
        await favoritos();
      } catch (x) {
        Util.toast(x.message, "error");
      }
    };
    let pagina = 0;
    const estados = {
      generado: "Generado",
      pendiente: "Pendiente de confirmación",
      confirmado: "Confirmado",
      preparacion: "En preparación",
      completado: "Completado",
      cancelado: "Cancelado",
    };
    async function pedidos() {
      const { pedidos } = await Almacen.api(
        "api/cliente.php?accion=pedidos&pagina=" + pagina,
      );
      $("#pedAnterior").disabled = !pagina;
      $("#pedSiguiente").disabled = pedidos.length < 25;
      $("#misPedidos").innerHTML =
        pedidos
          .map(
            (p) =>
              `<article class="pedido-cuenta"><h3>Pedido #${esc(p.id.slice(0, 8).toUpperCase())}</h3><p>${esc(new Date(p.creado).toLocaleString("es-MX"))} · ${esc(estados[p.estado])}</p><ul>${p.items.map((x) => `<li>${x.cantidad} × ${esc(x.nombre)} (${esc(x.varianteNombre)}) — ${Util.dinero((x.precio_centavos * x.cantidad) / 100)}</li>`).join("")}</ul><b>Total: ${Util.dinero(p.total_centavos / 100)}</b><p>${esc(p.nota)}</p><button class="btn suave" data-repetir="${esc(p.id)}">Repetir con precios actuales</button></article>`,
          )
          .join("") || "<p>Aún no hay pedidos en esta página.</p>";
    }
    $("#pedAnterior").onclick = () => {
      pagina = Math.max(0, pagina - 1);
      pedidos().catch((e) => Util.toast(e.message, "error"));
    };
    $("#pedSiguiente").onclick = () => {
      pagina++;
      pedidos().catch((e) => Util.toast(e.message, "error"));
    };
    $("#misPedidos").onclick = async (e) => {
      const b = e.target.closest("[data-repetir]");
      if (!b) return;
      b.disabled = true;
      try {
        await Cliente.repetir(b.dataset.repetir);
      } catch (x) {
        Util.toast(x.message, "error");
        b.disabled = false;
      }
    };
    await Promise.all([favoritos(), pedidos()]);
    const promos = (await Datos.inicio()).base.contenido.promociones.filter(
      (p) => Modelo.promocionVigente(p),
    );
    $("#misPromociones").innerHTML =
      promos
        .map((p) => `<p><b>${esc(p.titulo)}</b> ${esc(p.texto)}</p>`)
        .join("") || "<p>No hay promociones activas en este momento.</p>";
  } catch (e) {
    root.innerHTML = Tarjetas.error(e.message);
  }
})();
