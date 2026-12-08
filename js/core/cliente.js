"use strict";
window.Cliente = (() => {
  let usuario = null,
    cuenta = null,
    inicio = null,
    aplicando = false,
    timer,
    pendiente = false,
    enviando = null,
    base = [];
  const post = (i) => Almacen.api("api/cliente.php", { json: i });
  const simple = (rows) =>
    rows.map((x) => ({
      id: x.id,
      variante: x.variante || "",
      cantidad: x.cantidad,
    }));
  const fijar = (c) => {
    cuenta = c;
    base = simple(c.carrito);
    aplicando = true;
    Pedido.usarCuenta(usuario?.id, c.carrito);
    aplicando = false;
  };
  async function preparar() {
    if (inicio) return inicio;
    inicio = (async () => {
      usuario = await Sesion.actual();
      if (!usuario || (await Almacen.detectar()) !== "servidor") return null;
      const guest = Util.guardado.leer("lujoso-pedido", []);
      let c = (await Almacen.api("api/cliente.php")).cuenta;
      if (guest.length) {
        let id = Util.guardado.leer("lujoso-carrito-invitado-id");
        if (!id) {
          id = crypto.randomUUID();
          Util.guardado.escribir("lujoso-carrito-invitado-id", id);
        }
        c = (
          await post({ accion: "fusionar", merge_id: id, items: simple(guest) })
        ).cuenta;
        Util.guardado.borrar("lujoso-pedido");
        Util.guardado.borrar("lujoso-carrito-invitado-id");
      }
      fijar(c);
      return c;
    })();
    try {
      return await inicio;
    } catch (e) {
      inicio = null;
      throw e;
    }
  }
  async function sincronizar() {
    await preparar();
    if (!cuenta || !pendiente) return;
    if (enviando) {
      await enviando;
      return sincronizar();
    }
    pendiente = false;
    const snapshot = simple(Pedido.renglones()),
      antes = base;
    enviando = (async () => {
      try {
        let c;
        try {
          c = (
            await post({
              accion: "carrito",
              revision: cuenta.revision,
              items: snapshot,
            })
          ).cuenta;
        } catch (e) {
          if (e.status !== 409) throw e;
          const remoto = (await Almacen.api("api/cliente.php")).cuenta;
          const map = new Map(remoto.carrito.map((x) => [Pedido.clave(x), x]));
          const antiguo = new Map(antes.map((x) => [Pedido.clave(x), x]));
          const local = new Map(snapshot.map((x) => [Pedido.clave(x), x]));
          for (const [k, x] of antiguo) if (!local.has(k)) map.delete(k);
          for (const [k, x] of local) {
            const delta = x.cantidad - (antiguo.get(k)?.cantidad || 0);
            if (delta || !map.has(k)) {
              const cantidad = Math.min(
                999,
                Math.max(1, (map.get(k)?.cantidad || 0) + delta),
              );
              map.set(k, { ...x, cantidad });
            }
          }
          c = (
            await post({
              accion: "carrito",
              revision: remoto.revision,
              items: [...map.values()],
            })
          ).cuenta;
        }
        cuenta = c;
        base = simple(c.carrito);
        if (!pendiente) fijar(c);
      } catch (e) {
        pendiente = true;
        Util.toast("No se pudo sincronizar tu carrito. " + e.message, "error");
        throw e;
      }
    })();
    try {
      await enviando;
    } finally {
      enviando = null;
    }
  }
  Pedido.alCambiar(() => {
    if (aplicando || !cuenta) return;
    pendiente = true;
    clearTimeout(timer);
    timer = setTimeout(() => sincronizar().catch(() => {}), 450);
  });
  Sesion.alCambiar((s) => {
    if (usuario?.id === s?.id) return;
    usuario = s;
    cuenta = null;
    inicio = null;
    aplicando = true;
    Pedido.usarCuenta(s?.id);
    aplicando = false;
    if (s) preparar().catch((e) => Util.toast(e.message, "error"));
  });
  async function favorito(id, guardar) {
    await preparar();
    if (!usuario) {
      location.href =
        "cuenta.html?volver=" +
        encodeURIComponent(
          location.pathname.split("/").pop() + location.search,
        );
      return;
    }
    const r = await post({ accion: "favorito", id, guardar });
    cuenta.favoritos = r.favoritos;
    return r.favoritos;
  }
  async function repetir(id) {
    await sincronizar();
    const r = await post({ accion: "repetir", id });
    fijar(r.cuenta);
    if (r.problemas.length)
      Util.toast(
        "Se omitieron productos que ya no están disponibles.",
        "error",
      );
    location.href = "carrito.html";
  }
  return {
    preparar,
    sincronizar,
    favorito,
    repetir,
    post,
    get cuenta() {
      return cuenta;
    },
    actualizar: fijar,
  };
})();
