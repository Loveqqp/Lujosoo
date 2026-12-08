import { Modelo as M } from "./modelo.mjs";
const estados = [
  "generado",
  "pendiente",
  "confirmado",
  "preparacion",
  "completado",
  "cancelado",
];
const uuid = () => crypto.randomUUID(),
  fecha = () => new Date().toISOString();
const fail = (m, status = 400) => {
  throw Object.assign(new Error(m), { status });
};
const text = (v, n) =>
  String(v ?? "")
    .trim()
    .slice(0, n);
const one = (db, q, ...v) =>
  db
    .prepare(q)
    .bind(...v)
    .first();
const all = async (db, q, ...v) =>
  (
    await db
      .prepare(q)
      .bind(...v)
      .all()
  ).results;
export function limpiarCarrito(rows) {
  if (!Array.isArray(rows) || rows.length > 100)
    fail("El pedido admite hasta 100 productos.");
  const mapa = new Map();
  for (const x of rows) {
    if (
      !x ||
      typeof x.id !== "string" ||
      x.id.length > 40 ||
      typeof x.variante !== "string" ||
      x.variante.length > 40 ||
      !Number.isInteger(x.cantidad) ||
      x.cantidad < 1 ||
      x.cantidad > 999
    )
      fail("Revisa los productos y cantidades.");
    const key = x.id + "|" + x.variante;
    const previo = mapa.get(key);
    mapa.set(key, {
      id: x.id,
      variante: x.variante,
      cantidad: Math.min(999, (previo?.cantidad || 0) + x.cantidad),
    });
  }
  return [...mapa.values()];
}
export function cotizar(c, rows) {
  const items = [],
    problemas = [];
  for (const r of limpiarCarrito(rows)) {
    const p = c.productos.find((p) => p.id === r.id);
    if (!p || !M.visible(c, p) || !p.disponible) {
      problemas.push({ id: r.id, mensaje: "Producto no disponible." });
      continue;
    }
    const v = M.variantesDe(c, p).find((v) => v.id === r.variante);
    if (
      !v ||
      (v.precio <= 0 && !v.promocion) ||
      v.existencia === 0 ||
      (v.existencia !== null &&
        v.existencia !== undefined &&
        v.existencia < r.cantidad)
    ) {
      problemas.push({
        id: r.id,
        mensaje: "Revisa presentación, precio o existencias.",
      });
      continue;
    }
    items.push({
      ...r,
      nombre: p.nombre,
      varianteNombre: v.nombre,
      precio_centavos: Math.round(v.precio * 100),
    });
  }
  return {
    items,
    problemas,
    total_centavos: items.reduce(
      (a, x) => a + x.precio_centavos * x.cantidad,
      0,
    ),
  };
}
async function cuenta(db, u) {
  await db
    .prepare("INSERT OR IGNORE INTO customer_accounts(user_id) VALUES(?)")
    .bind(u.id)
    .run();
  const r = await one(
    db,
    "SELECT * FROM customer_accounts WHERE user_id=?",
    u.id,
  );
  return {
    nombre: u.nombre,
    email: u.email || "",
    telefono: r.telefono,
    direccion: r.direccion,
    carrito: JSON.parse(r.carrito),
    favoritos: (
      await all(
        db,
        "SELECT producto_id FROM favorites WHERE user_id=? ORDER BY creado DESC",
        u.id,
      )
    ).map((x) => x.producto_id),
    revision: r.revision,
  };
}
async function guardarCarrito(db, u, actual, rows, mergeId) {
  const nuevo = limpiarCarrito(rows),
    stm = [];
  if (
    mergeId &&
    (await one(
      db,
      "SELECT merge_id FROM cart_merges WHERE user_id=? AND merge_id=?",
      u.id,
      mergeId,
    ))
  )
    return cuenta(db, u);
  stm.push(
    db
      .prepare(
        "INSERT INTO write_guard(expected) SELECT 1 WHERE (SELECT revision FROM customer_accounts WHERE user_id=?) != ?",
      )
      .bind(u.id, actual.revision),
  );
  stm.push(
    db
      .prepare(
        "UPDATE customer_accounts SET carrito=?,revision=revision+1 WHERE user_id=?",
      )
      .bind(JSON.stringify(nuevo), u.id),
  );
  if (mergeId)
    stm.push(
      db.prepare("INSERT INTO cart_merges VALUES(?,?)").bind(u.id, mergeId),
    );
  try {
    await db.batch(stm);
  } catch {
    fail(
      "El carrito cambió en otro dispositivo. Actualiza e intenta de nuevo.",
      409,
    );
  }
  return cuenta(db, u);
}
async function verPedido(db, p) {
  p.items = await all(
    db,
    "SELECT producto_id AS id,variante_id AS variante,nombre,variante AS varianteNombre,cantidad,precio_centavos FROM order_items WHERE order_id=? ORDER BY posicion",
    p.id,
  );
  return p;
}
export async function comercio({ req, env, s, input, c }) {
  const db = env.DB,
    u = s.user,
    url = new URL(req.url),
    get = req.method === "GET",
    i = input || {};
  const identificado = () => {
    if (!u) fail("Inicia sesión para acceder a tu cuenta.", 401);
  };
  if (get) {
    identificado();
    if (url.searchParams.get("accion") === "pedidos")
      return {
        pedidos: await Promise.all(
          (
            await all(
              db,
              "SELECT * FROM orders WHERE user_id=? ORDER BY creado DESC LIMIT 25 OFFSET ?",
              u.id,
              Math.max(0, Number(url.searchParams.get("pagina") || 0)) * 25,
            )
          ).map((p) => verPedido(db, p)),
        ),
      };
    return { cuenta: await cuenta(db, u) };
  }
  if (i.accion === "cotizar") return cotizar(c, i.items);
  if (i.accion === "pedido") {
    if (!/^[\w-]{16,80}$/.test(i.clave || ""))
      fail("Identificador del pedido inválido.");
    const owner = u?.id || s.id;
    const previo = await one(
      db,
      "SELECT * FROM orders WHERE owner=? AND idempotency=?",
      owner,
      i.clave,
    );
    if (previo) return { pedido: await verPedido(db, previo) };
    const quote = cotizar(c, i.items);
    if (!quote.items.length || quote.problemas.length)
      fail(
        "El pedido cambió. Revisa disponibilidad y precios antes de enviarlo.",
        409,
      );
    const id = uuid(),
      nombre = text(i.nombre || u?.nombre, 80),
      nota = text(i.nota, 1000),
      creado = fecha();
    if (!nombre) fail("Escribe el nombre de quien recibe el pedido.");
    const stm = [
      db
        .prepare("INSERT INTO orders VALUES(?,?,?,?,?,?,'generado',?,?,?)")
        .bind(
          id,
          owner,
          u?.id || null,
          i.clave,
          nombre,
          nota,
          quote.total_centavos,
          creado,
          creado,
        ),
    ];
    quote.items.forEach((x, n) =>
      stm.push(
        db
          .prepare("INSERT INTO order_items VALUES(?,?,?,?,?,?,?,?)")
          .bind(
            id,
            n,
            x.id,
            x.variante,
            x.nombre,
            x.varianteNombre,
            x.cantidad,
            x.precio_centavos,
          ),
      ),
    );
    try {
      await db.batch(stm);
    } catch (e) {
      const p = await one(
        db,
        "SELECT * FROM orders WHERE owner=? AND idempotency=?",
        owner,
        i.clave,
      );
      if (p) return { pedido: await verPedido(db, p) };
      throw e;
    }
    return {
      pedido: await verPedido(
        db,
        await one(db, "SELECT * FROM orders WHERE id=?", id),
      ),
    };
  }
  identificado();
  const a = await cuenta(db, u);
  if (i.accion === "perfil") {
    const nombre = text(i.nombre, 80),
      telefono = text(i.telefono, 30),
      direccion = text(i.direccion, 500);
    if (!nombre) fail("Escribe tu nombre.");
    await db.batch([
      db.prepare("UPDATE users SET nombre=? WHERE id=?").bind(nombre, u.id),
      db
        .prepare(
          "UPDATE customer_accounts SET telefono=?,direccion=? WHERE user_id=?",
        )
        .bind(telefono, direccion, u.id),
    ]);
    u.nombre = nombre;
    return { cuenta: await cuenta(db, u) };
  }
  if (i.accion === "favorito") {
    if (i.guardar && !c.productos.some((p) => p.id === i.id && M.visible(c, p)))
      fail("Este producto ya no está disponible.", 404);
    const list = new Set(a.favoritos);
    i.guardar ? list.add(i.id) : list.delete(i.id);
    if (list.size > 500) fail("Puedes guardar hasta 500 favoritos.");
    if (i.guardar)
      await db
        .prepare("INSERT OR IGNORE INTO favorites VALUES(?,?,?)")
        .bind(u.id, i.id, fecha())
        .run();
    else
      await db
        .prepare("DELETE FROM favorites WHERE user_id=? AND producto_id=?")
        .bind(u.id, i.id)
        .run();
    return { favoritos: (await cuenta(db, u)).favoritos };
  }
  if (i.accion === "fusionar") {
    if (!/^[\w-]{16,80}$/.test(i.merge_id || ""))
      fail("Identificador de carrito inválido.");
    return {
      cuenta: await guardarCarrito(
        db,
        u,
        a,
        [...a.carrito, ...limpiarCarrito(i.items)],
        i.merge_id,
      ),
    };
  }
  if (i.accion === "carrito") {
    if (i.revision !== a.revision)
      fail("El carrito cambió. Actualiza la página.", 409);
    return { cuenta: await guardarCarrito(db, u, a, i.items) };
  }
  if (i.accion === "repetir") {
    const p = await one(
      db,
      "SELECT * FROM orders WHERE id=? AND user_id=?",
      i.id,
      u.id,
    );
    if (!p) fail("Pedido no encontrado.", 404);
    const rows = await all(
      db,
      "SELECT producto_id AS id,variante_id AS variante,cantidad FROM order_items WHERE order_id=?",
      i.id,
    );
    const quote = cotizar(c, rows);
    const nuevos = quote.items.map((x) => ({
      id: x.id,
      variante: x.variante,
      cantidad: x.cantidad,
    }));
    return {
      cuenta: await guardarCarrito(db, u, a, [...a.carrito, ...nuevos]),
      problemas: quote.problemas,
    };
  }
  fail("Operación no reconocida.");
}
export async function pedidosAdmin({ req, env, s, input, c }) {
  if (s.user?.rol !== "admin")
    fail("Solo el administrador puede consultar pedidos.", 403);
  const db = env.DB,
    url = new URL(req.url);
  if (req.method === "GET") {
    const pagina = Math.max(
        0,
        Math.floor(Number(url.searchParams.get("pagina")) || 0),
      ),
      estado = url.searchParams.get("estado") || "",
      busqueda = text(url.searchParams.get("q"), 100);
    if (estado && !estados.includes(estado)) fail("Estado inválido.");
    const ps = await all(
      db,
      "SELECT * FROM orders WHERE (?='' OR estado=?) AND (?='' OR nombre LIKE ? OR id LIKE ?) ORDER BY creado DESC LIMIT 25 OFFSET ?",
      estado,
      estado,
      busqueda,
      "%" + busqueda + "%",
      "%" + busqueda + "%",
      pagina * 25,
    );
    const [n, clientes, counts, top] = await Promise.all([
      one(db, "SELECT COUNT(*) AS total FROM orders"),
      one(db, "SELECT COUNT(*) AS total FROM users WHERE rol='cliente'"),
      all(db, "SELECT estado,COUNT(*) AS total FROM orders GROUP BY estado"),
      all(
        db,
        "SELECT i.producto_id,i.nombre,SUM(i.cantidad) AS cantidad FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.estado IN ('confirmado','preparacion','completado') GROUP BY i.producto_id ORDER BY cantidad DESC LIMIT 5",
      ),
    ]);
    return {
      pedidos: await Promise.all(ps.map((p) => verPedido(db, p))),
      pagina,
      estadisticas: {
        pedidos: n.total,
        clientes: clientes.total,
        estados: counts,
        masSolicitados: top,
        disponibles: c.productos.filter((p) => M.visible(c,p) && p.disponible).length,
        promociones: c.contenido.promociones.filter((p) =>
          M.promocionVigente(p),
        ).length,
      },
    };
  }
  const i = input;
  if (!estados.includes(i.estado)) fail("Estado de pedido inválido.");
  const p = await one(db, "SELECT id FROM orders WHERE id=?", i.id);
  if (!p) fail("Pedido no encontrado.", 404);
  await db.batch([
    db
      .prepare("UPDATE orders SET estado=?,actualizado=? WHERE id=?")
      .bind(i.estado, fecha(), i.id),
    db
      .prepare("INSERT INTO audit_logs VALUES(?,?,?,?,?)")
      .bind(
        uuid(),
        fecha(),
        s.user.usuario,
        "estado_pedido",
        i.id + " → " + i.estado,
      ),
  ]);
  return {};
}
