const assert = require("node:assert/strict"),
  crypto = require("crypto"),
  fs = require("fs"),
  path = require("path");
const cliente = require("./api-cliente");
module.exports = async function suite(base, password, sql) {
  const admin = cliente(base),
    guest = cliente(base);
  let r = await admin.login("Admin", password);
  assert.equal(r.status, 200);
  await guest.pedir("api/auth.php");
  const post = (a, file, data) =>
    a.pedir("api/" + file + ".php", { json: data });
  const catalogo = async () =>
    (await admin.pedir("api/catalogo.php?accion=todo")).j.catalogo;
  const inicial = await catalogo();
  r = await post(admin, "perfiles", {
    accion: "importar",
    nombre: "Inválido",
    perfil: { schemaVersion: 99, catalogo: inicial },
  });
  assert.equal(r.status, 400);
  assert.deepEqual(await catalogo(), inicial);
  const peligro = structuredClone(inicial);
  peligro.sitio.logo = "javascript:alert(1)";
  r = await post(admin, "perfiles", {
    accion: "importar",
    nombre: "Inválido",
    perfil: { schemaVersion: 1, catalogo: peligro },
  });
  assert.equal(r.status, 400);
  assert.deepEqual(await catalogo(), inicial);

  const categoria = inicial.categorias[0];
  assert.ok(categoria);
  const p = {
    id: "test-integracion",
    categoria: categoria.id,
    nombre: "Producto de integración",
    activo: true,
    disponible: true,
    destacado: true,
    variantes: [
      { id: "pieza", nombre: "Pieza", precio: 123.45, existencia: 10 },
    ],
  };
  r = await post(admin, "admin", {
    accion: "guardar_producto",
    producto: p,
    nuevo: true,
  });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  p.id = r.j.id;
  const email = "prueba-" + crypto.randomUUID().slice(0, 8) + "@example.test",
    clave = "PruebaSegura123!";
  const customer = cliente(base);
  await customer.pedir("api/auth.php");
  r = await post(customer, "auth", {
    accion: "registrar",
    nombre: "Cliente de prueba",
    correo: email,
    contrasena: clave,
    rol: "admin",
  });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.equal(r.j.usuario.r, "cliente");
  const uid = r.j.usuario.id;
  r = await customer.pedir("api/pedidos.php");
  assert.equal(r.status, 403);
  r = await post(customer, "admin", { accion: "eliminar_producto", id: p.id });
  assert.equal(r.status, 403);
  r = await post(customer, "cliente", {
    accion: "perfil",
    nombre: "Nombre actualizado",
    telefono: "7771234567",
    direccion: "Dirección de prueba",
  });
  assert.equal(r.j.cuenta.direccion, "Dirección de prueba");
  r = await post(customer, "cliente", {
    accion: "favorito",
    id: p.id,
    guardar: true,
  });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.deepEqual(r.j.favoritos, [p.id]);
  const merge = crypto.randomUUID(),
    items = [{ id: p.id, variante: "pieza", cantidad: 2 }];
  r = await post(customer, "cliente", {
    accion: "fusionar",
    merge_id: merge,
    items,
  });
  assert.equal(r.j.cuenta.carrito[0].cantidad, 2);
  r = await post(customer, "cliente", {
    accion: "fusionar",
    merge_id: merge,
    items,
  });
  assert.equal(
    r.j.cuenta.carrito[0].cantidad,
    2,
    "La fusión debe ser idempotente",
  );
  const otro = cliente(base);
  await otro.login(email, clave);
  r = await otro.pedir("api/cliente.php");
  assert.equal(r.j.cuenta.carrito[0].cantidad, 2);
  assert.equal(r.j.cuenta.favoritos[0], p.id);
  r = await post(otro, "cliente", {
    accion: "carrito",
    revision: -1,
    items: [],
  });
  assert.equal(r.status, 409);
  const orderInput = {
    accion: "pedido",
    clave: crypto.randomUUID(),
    items,
    nombre: "Nombre actualizado",
    nota: "Prueba",
  };
  const orders = await Promise.all([
    post(customer, "cliente", orderInput),
    post(customer, "cliente", orderInput),
  ]);
  orders.forEach((x) => assert.equal(x.status, 200, JSON.stringify(x.j)));
  assert.equal(orders[0].j.pedido.id, orders[1].j.pedido.id);
  const pedido = orders[0].j.pedido;
  assert.equal(pedido.total_centavos, 24690);
  assert.equal(pedido.estado, "generado");
  r = await customer.pedir("api/cliente.php?accion=pedidos");
  assert.ok(r.j.pedidos.some((x) => x.id === pedido.id));
  r = await post(guest, "cliente", {
    ...orderInput,
    clave: crypto.randomUUID(),
    nombre: "Invitado",
  });
  assert.equal(r.status, 200);
  assert.equal(r.j.pedido.user_id, null);
  r = await guest.pedir("api/cliente.php?accion=pedidos");
  assert.equal(r.status, 401);
  r = await post(admin, "pedidos", { id: pedido.id, estado: "confirmado" });
  assert.equal(r.status, 200);
  r = await admin.pedir("api/pedidos.php");
  assert.ok(
    r.j.estadisticas.estados.some(
      (x) => x.estado === "confirmado" && x.total === 1,
    ),
  );
  const c = await catalogo();
  c.contenido.promociones.push({
    id: "promo-prueba",
    titulo: "Prueba descuento",
    productos: [p.id],
    activa: true,
    descuentoTipo: "porcentaje",
    descuento: 10,
    inicio: "2020-01-01T00:00",
    fin: "2099-12-31T23:59",
    prioridad: 2,
  });
  r = await post(admin, "admin", {
    accion: "guardar_contenido",
    contenido: c.contenido,
  });
  assert.equal(r.status, 200);
  r = await post(guest, "cliente", { accion: "cotizar", items });
  assert.equal(r.j.total_centavos, 22222);
  c.contenido.promociones.find((p) => p.id === "promo-prueba").descuento = 100;
  assert.equal(
    (
      await post(admin, "admin", {
        accion: "guardar_contenido",
        contenido: c.contenido,
      })
    ).status,
    200,
  );
  r = await post(guest, "cliente", {
    accion: "pedido",
    clave: crypto.randomUUID(),
    items,
    nombre: "Promoción gratuita",
  });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.equal(r.j.pedido.total_centavos, 0);
  c.contenido.promociones.find((p) => p.id === "promo-prueba").descuento = 10;
  assert.equal(
    (
      await post(admin, "admin", {
        accion: "guardar_contenido",
        contenido: c.contenido,
      })
    ).status,
    200,
  );
  r = await post(guest, "cliente", {
    accion: "pedido",
    clave: crypto.randomUUID(),
    items: [{ id: p.id, variante: "pieza", cantidad: 11 }],
    nombre: "Sin stock",
  });
  assert.equal(r.status, 409);

  const draft = await admin.pedir("api/diseno.php");
  const dc = structuredClone(draft.j.publicado);
  dc.sitio.nombre = "Tienda borrador";
  r = await post(admin, "diseno", {
    accion: "guardar",
    catalogo: dc,
    revision: draft.j.revision,
  });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  r = await guest.pedir("api/catalogo.php?accion=inicio");
  assert.notEqual(r.j.respuesta.base.sitio.nombre, "Tienda borrador");
  r = await admin.pedir("api/catalogo.php?accion=inicio&preview=1");
  assert.equal(r.j.respuesta.base.sitio.nombre, "Tienda borrador");
  r = await customer.pedir("api/catalogo.php?accion=inicio&preview=1");
  assert.equal(r.status, 403);
  r = await post(admin, "diseno", { accion: "publicar" });
  assert.equal(r.status, 200);
  r = await guest.pedir("api/catalogo.php?accion=inicio");
  assert.equal(r.j.respuesta.base.sitio.nombre, "Tienda borrador");
  r = await post(admin, "perfiles", {
    accion: "guardar",
    nombre: "Configuración prueba",
  });
  assert.equal(r.status, 200);
  let e = (await admin.pedir("api/perfiles.php")).j.estado;
  const perfil = e.perfiles.find((x) => x.nombre === "Configuración prueba");
  assert.ok(perfil);
  let pc = (
    await admin.pedir("api/catalogo.php?accion=todo&perfil=" + perfil.id)
  ).j.catalogo;
  const pp = pc.productos.find((x) => x.id === p.id);
  pp.nombre = "Producto privado del perfil";
  r = await admin.pedir("api/admin.php?perfil=" + perfil.id, {
    json: { accion: "guardar_producto", producto: pp, nuevo: false },
  });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.equal(
    (await catalogo()).productos.find((x) => x.id === p.id).nombre,
    p.nombre,
  );
  r = await admin.pedir("api/admin.php?perfil=" + perfil.id, {
    json: {
      accion: "lote",
      ids: [p.id],
      operacion: "agotado",
      confirmado: true,
    },
  });
  assert.equal(r.status, 200);
  pc = (await admin.pedir("api/catalogo.php?accion=todo&perfil=" + perfil.id)).j
    .catalogo;
  assert.equal(pc.productos.find((x) => x.id === p.id).disponible, false);
  r = await admin.pedir("api/admin.php?perfil=" + perfil.id, {
    json: {
      accion: "guardar_categoria",
      categoria: { nombre: "Destino privado", activa: true, atributos: [] },
      nueva: true,
    },
  });
  assert.equal(r.status, 200);
  const destino = r.j.id;
  r = await admin.pedir("api/admin.php?perfil=" + perfil.id, {
    json: { accion: "mover_categoria", id: categoria.id, destino },
  });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.ok(
    r.j.catalogo.productos
      .find((x) => x.id === p.id)
      .variantes.some((x) => x.precio === 123.45),
  );

  r = await post(admin, "perfiles", {
    accion: "aplicar",
    id: "factory",
    revision: e.revision,
    confirmado: true,
    palabra: "RESTAURAR",
  });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  r = await customer.pedir("api/cliente.php?accion=pedidos");
  assert.equal(
    r.j.pedidos[0].items[0].nombre,
    p.nombre,
    "La restauración conserva el histórico",
  );
  r = await post(customer, "cliente", { accion: "repetir", id: pedido.id });
  assert.equal(r.status, 200);
  assert.equal(r.j.problemas.length, 1);
  // Recuperación de un token conocido, sin enviar correos reales durante las pruebas.
  const token = crypto.randomBytes(32).toString("hex"),
    hash = crypto.createHash("sha256").update(token).digest("hex");
  await sql(
    `INSERT INTO password_resets VALUES('${hash}','${uid}',${Date.now() + 60000},0)`,
  );
  r = await post(guest, "auth", {
    accion: "restablecer",
    token,
    nueva: "ClaveNueva123!",
  });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  r = await post(guest, "auth", {
    accion: "restablecer",
    token,
    nueva: "ClaveOtra123!",
  });
  assert.equal(r.status, 400);
  r = await otro.pedir("api/auth.php");
  assert.equal(r.j.usuario, null);
  r = await customer.login(email, "ClaveNueva123!");
  assert.equal(r.status, 200);
  const csrf = await fetch(base + "api/admin.php", {
    method: "POST",
    headers: { cookie: admin.cookie, "content-type": "application/json" },
    body: '{"accion":"importar"}',
  });
  assert.equal(csrf.status, 403);
  // ZIP portable de una imagen real y rechazo de rutas maliciosas.
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==",
    "base64",
  );
  const form = new FormData();
  form.append("imagen", new Blob([png], { type: "image/png" }), "p.png");
  let response = await fetch(base + "api/subir.php", {
    method: "POST",
    headers: { cookie: admin.cookie, "x-csrf": admin.csrf },
    body: form,
  });
  r = await response.json();
  assert.equal(r.ok, true, JSON.stringify(r));
  const imagen = r.ruta;
  const zipCat = await catalogo();
  zipCat.sitio.logo = imagen;
  r = await post(admin, "admin", {
    accion: "guardar_sitio",
    sitio: zipCat.sitio,
  });
  assert.equal(r.status, 200);
  await post(admin, "perfiles", { accion: "guardar", nombre: "ZIP prueba" });
  e = (await admin.pedir("api/perfiles.php")).j.estado;
  const zipProfile = e.perfiles.find((x) => x.nombre === "ZIP prueba");
  response = await fetch(base + "api/archivo.php?id=" + zipProfile.id, {
    headers: { cookie: admin.cookie },
  });
  if (response.status === 200) {
    const zip = new Uint8Array(await response.arrayBuffer());
    response = await fetch(base + "api/archivo.php", {
      method: "POST",
      headers: { cookie: admin.cookie, "x-csrf": admin.csrf },
      body: zip,
    });
    assert.equal(response.status, 200);
  } else {
    assert.equal(response.status, 400);
    const msg = await response.json();
    assert.match(msg.error, /navegador|32 MB/);
  }
  const { zipSync, strToU8 } = require("fflate");
  const mal = zipSync({ "../api/malo.php": strToU8("<?php echo 1;") });
  response = await fetch(base + "api/archivo.php", {
    method: "POST",
    headers: { cookie: admin.cookie, "x-csrf": admin.csrf },
    body: mal,
  });
  assert.equal(response.status, 400);
  for (const file of [
    "database/lujoso.sqlite",
    ".git/config",
    "cloudflare/worker.mjs",
    ".dev.vars",
    "wrangler.jsonc",
  ]) {
    response = await fetch(base + file);
    assert.equal(response.status, 404, file);
  }
  // Devuelve datos que la prueba de navegador usa en el mismo entorno aislado.
  console.log(
    "OK API: correo, roles, perfil, favoritos, carrito entre sesiones, fusión, idempotencia, pedidos, promociones, borradores, restauración, recuperación, CSRF y ZIP.",
  );
  return { email, clave: "ClaveNueva123!", admin, password, perfil };
};
