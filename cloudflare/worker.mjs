import initial from "./initial.mjs";
import { guardarEntidades } from "./entidades.mjs";
import {
  externo,
  entrarExterno,
  registrarExterno,
  recuperarExterno,
} from "./proveedor-auth.mjs";
import { leerLimitado } from "./http.mjs";
import { archivo } from "./archivo.mjs";
import { comercio, pedidosAdmin } from "./comercio.mjs";
import { protegerFormulario, recuperar } from "./acceso.mjs";
import { hashPassword, verifyPassword } from "./password.mjs";
import { Modelo as M, Consultas as Q, Util } from "./modelo.mjs";
import factory from "./factory.mjs";
const uuid = () => crypto.randomUUID(),
  now = () => new Date().toISOString();
const error = (s, status = 400) => {
  throw Object.assign(new Error(s), { status });
};
const publicUser = (u) =>
  u ? { id: u.id, u: u.usuario, n: u.nombre, r: u.rol } : null;
const json = (v, status = 200, headers = {}) =>
  Response.json(
    { app: "lujoso", ...v },
    {
      status,
      headers: {
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        ...headers,
      },
    },
  );
const one = (db, sql, ...v) =>
  db
    .prepare(sql)
    .bind(...v)
    .first();
const limpiar = (db) => [
  db.prepare(
    "DELETE FROM configuration_backups WHERE id NOT IN (SELECT id FROM configuration_backups ORDER BY creado DESC LIMIT 20)",
  ),
  db.prepare(
    "DELETE FROM audit_logs WHERE id NOT IN (SELECT id FROM audit_logs ORDER BY creado DESC LIMIT 100)",
  ),
];
async function session(req, env) {
  const cookie = req.headers.get("cookie") || "",
    id = /(?:^|;\s*)lujoso_session=([a-f0-9-]{36})/.exec(cookie)?.[1];
  if (id) {
    const s = await one(
      env.DB,
      "SELECT * FROM sessions WHERE id=? AND expires>?",
      id,
      Date.now(),
    );
    if (s) {
      s.user = s.user_id
        ? await one(env.DB, "SELECT * FROM users WHERE id=?", s.user_id)
        : null;
      return s;
    }
  }
  const s = {
    id: uuid(),
    csrf: uuid(),
    expires: Date.now() + 86400000,
    user: null,
  };
  await env.DB.prepare("INSERT INTO sessions VALUES(?,NULL,?,?)")
    .bind(s.id, s.csrf, s.expires)
    .run();
  return s;
}
const cookie = (req, s) =>
  `lujoso_session=${s.id}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${Math.max(0, Math.floor((s.expires - Date.now()) / 1000))}${new URL(req.url).protocol === "https:" ? "; Secure" : ""}`;
function admin(s) {
  if (s.user?.rol !== "admin")
    error("Solo el administrador puede hacer esto.", 403);
}
async function body(req, s) {
  if (req.method !== "POST") error("Método no permitido.", 405);
  if (
    req.headers.get("origin") &&
    req.headers.get("origin") !== new URL(req.url).origin
  )
    error("Origen no permitido.", 403);
  if (req.headers.get("x-csrf") !== s.csrf)
    error("La sesión expiró. Recarga la página.", 403);
  const text = new TextDecoder().decode(await leerLimitado(req, 2097152));
  try {
    return JSON.parse(text);
  } catch {
    error("JSON inválido.");
  }
}
async function catalogo(env) {
  const r = await one(
    env.DB,
    "SELECT value,revision FROM store_settings WHERE id='catalogo'",
  );
  return r
    ? { c: M.normalizar(JSON.parse(r.value)), revision: r.revision }
    : { c: M.normalizar(structuredClone(initial)), revision: 0 };
}
const put = (db, id, value) =>
  db
    .prepare(
      "INSERT INTO store_settings(id,value) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value, revision=revision+1",
    )
    .bind(id, JSON.stringify(value));
function validar(p) {
  if (p?.schemaVersion !== 1 || !p.catalogo)
    error("Formato de perfil incompatible. Usa JSON versión 1.");
  const c = p.catalogo;
  for (const k of ["productos", "categorias", "listas"]) {
    if (
      !Array.isArray(c[k]) ||
      c[k].some((x) => !x || typeof x.id !== "string") ||
      new Set(c[k].map((x) => x.id)).size !== c[k].length
    )
      error("Colecciones o identificadores inválidos.");
  }
  const idsValidos = (xs) => xs.every((x) => /^[\w-]{1,40}$/.test(x.id));
  if (
    !idsValidos(c.categorias) ||
    !idsValidos(c.productos) ||
    !idsValidos(c.listas)
  )
    error("Hay identificadores no válidos.");
  if (c.contenido?.promociones?.length > 100)
    error("El límite es de 100 promociones.");
  for (const l of c.listas) {
    if (!Array.isArray(l.grupos) || !Array.isArray(l.presentaciones))
      error("Lista de precios incompleta.");
    if (
      new Set(l.grupos.map((x) => x.id)).size !== l.grupos.length ||
      new Set(l.presentaciones.map((x) => x.id)).size !==
        l.presentaciones.length
    )
      error("La lista contiene identificadores repetidos.");
  }
  for (const p of c.productos) {
    if (p.lista || p.grupo) {
      const l = c.listas.find(
        (x) => x.id === p.lista && x.categoria === p.categoria,
      );
      if (!l || !l.grupos.some((x) => x.id === p.grupo))
        error("La lista o grupo del producto no existe.");
    }
    if (
      p.variantes &&
      new Set(p.variantes.map((x) => x.id)).size !== p.variantes.length
    )
      error("Hay variantes duplicadas.");
  }
  for (const p of c.contenido?.promociones || []) {
    if (
      !Number.isFinite(Number(p.descuento || 0)) ||
      Number(p.descuento) < 0 ||
      (p.descuentoTipo === "porcentaje" && Number(p.descuento) > 100)
    )
      error("El descuento no es válido.");
    if (p.inicio && p.fin && p.inicio > p.fin)
      error("La vigencia de una promoción es inválida.");
    if ((p.productos || []).some((id) => !c.productos.some((p) => p.id === id)))
      error("La promoción hace referencia a un producto inexistente.");
  }
  const imagenes = [
    c.sitio?.logo,
    c.sitio?.portada,
    c.sitio?.fondo,
    ...c.categorias.map((x) => x.imagen),
    ...c.productos.flatMap((x) => [x.imagen, ...(x.galeria || [])]),
    ...(c.contenido?.promociones || []).map((x) => x.imagen),
  ];
  if (imagenes.some((v) => v && (!M.ruta(v) || /^(data|blob):/.test(v))))
    error("Usa imágenes subidas o direcciones HTTPS válidas.");
  const cats = new Set(c.categorias.map((x) => x.id));
  if ([...c.productos, ...c.listas].some((x) => !cats.has(x.categoria)))
    error("Categoría inexistente.");
  return M.normalizar(c);
}
const modules = ["apariencia", "catalogo", "promociones", "negocio"];
function aplicar(c, p, i) {
  c = structuredClone(c);
  const o = validar(p);
  for (const m of p.modulos.filter((x) =>
    (i.modulos || p.modulos).includes(x),
  )) {
    if (m === "apariencia") c.sitio = o.sitio;
    if (m === "negocio")
      c.contenido = { ...o.contenido, promociones: c.contenido.promociones };
    if (m === "promociones") {
      if (i.modo === "combinar") {
        const map = new Map(c.contenido.promociones.map((x) => [x.id, x]));
        for (const x of o.contenido.promociones)
          if (i.conflictos !== "actual" || !map.has(x.id)) map.set(x.id, x);
        c.contenido.promociones = [...map.values()];
      } else c.contenido.promociones = o.contenido.promociones;
    }
    if (m === "catalogo")
      for (const k of ["categorias", "listas", "productos"]) {
        if (i.modo === "combinar") {
          const map = new Map(c[k].map((x) => [x.id, x]));
          for (const x of o[k])
            if (i.conflictos !== "actual" || !map.has(x.id)) map.set(x.id, x);
          c[k] = [...map.values()];
        } else c[k] = o[k];
      }
  }
  return validar({ schemaVersion: 1, catalogo: c });
}
async function perfilesEstado(env) {
  const [ps, bs, hs, active] = await Promise.all([
    env.DB.prepare("SELECT value FROM configuration_profiles").all(),
    env.DB.prepare(
      "SELECT value FROM configuration_backups ORDER BY creado DESC LIMIT 20",
    ).all(),
    env.DB.prepare(
      "SELECT creado AS fecha,autor,accion,nombre FROM audit_logs ORDER BY creado DESC LIMIT 100",
    ).all(),
    one(env.DB, "SELECT value FROM store_settings WHERE id='activo'"),
  ]);
  return {
    perfiles: [
      {
        id: "factory",
        nombre: "Original de fábrica",
        descripcion: "Configuración original protegida",
        schemaVersion: 1,
        catalogo: factory,
        modulos: modules,
        fecha: "Original",
        autor: "Lujoso",
        protegido: true,
      },
      ...ps.results.map((x) => JSON.parse(x.value)),
    ],
    respaldos: bs.results.map((x) => JSON.parse(x.value)),
    historial: hs.results,
    activo: active ? JSON.parse(active.value) : "",
    revision: (await catalogo(env)).revision,
  };
}
async function guardarCatalogo(env, c, revision, statements = []) {
  c = validar({ schemaVersion: 1, catalogo: c });
  // CAS y el trigger abortan todo el batch si otro administrador publicó entretanto.
  const update = env.DB.prepare(
    "UPDATE store_settings SET value=?,revision=revision+1 WHERE id='catalogo' AND revision=?",
  ).bind(JSON.stringify(c), revision);
  await env.DB.batch([
    env.DB.prepare(
      "INSERT OR IGNORE INTO store_settings VALUES('catalogo',?,0)",
    ).bind(JSON.stringify(initial)),
    env.DB.prepare(
      "INSERT INTO write_guard(expected) SELECT ? WHERE (SELECT revision FROM store_settings WHERE id='catalogo') != ?",
    ).bind(revision, revision),
    ...statements,
    ...guardarEntidades(env.DB, c),
    update,
    ...limpiar(env.DB),
  ]);
}
async function api(req, env, s, path, snapshot = null) {
  const u = new URL(req.url),
    get = req.method === "GET";
  const result = (v) => ({ ok: true, csrf: s.csrf, ...v });
  if (path === "auth") {
    if (get)
      return result({
        usuario: publicUser(s.user),
        registro: env.REGISTRO !== "false",
        turnstile: env.TURNSTILE_SITE_KEY || "",
      });
    const i = await body(req, s),
      a = i.accion;
    if (a === "salir") {
      await env.DB.prepare("DELETE FROM sessions WHERE id=?").bind(s.id).run();
      s.expires = 0;
      return result({ usuario: null });
    }
    if (["entrar", "registrar", "recuperar", "restablecer"].includes(a)) {
      await protegerFormulario(req, env, i);
      const ip = req.headers.get("cf-connecting-ip") || "local";
      const bucket = "acceso:" + ip + ":" + Math.floor(Date.now() / 900000);
      await env.DB.prepare(
        "INSERT INTO login_limits VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET intentos=intentos+1",
      )
        .bind(bucket, Date.now() + 900000)
        .run();
      if (
        (
          await one(
            env.DB,
            "SELECT intentos FROM login_limits WHERE id=?",
            bucket,
          )
        ).intentos > 100
      )
        error(
          "Demasiados intentos desde esta conexión. Intenta más tarde.",
          429,
        );
      const key = ip + "|" + String(i.usuario || "").toLowerCase();
      await env.DB.prepare(
        "INSERT INTO login_limits VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET intentos=CASE WHEN expires<? THEN 1 ELSE intentos+1 END,expires=CASE WHEN expires<? THEN excluded.expires ELSE expires END",
      )
        .bind(key, Date.now() + 900000, Date.now(), Date.now())
        .run();
      const lim = await one(
        env.DB,
        "SELECT intentos FROM login_limits WHERE id=?",
        key,
      );
      if (lim.intentos > 10)
        error("Demasiados intentos. Espera 15 minutos.", 429);
      if (a === "recuperar" || a === "restablecer") {
        if (externo(env)) {
          const r = await recuperarExterno(env, i, async (token) => {
            const hash = [
              ...new Uint8Array(
                await crypto.subtle.digest(
                  "SHA-256",
                  new TextEncoder().encode(token),
                ),
              ),
            ]
              .map((x) => x.toString(16).padStart(2, "0"))
              .join("");
            if (
              await one(
                env.DB,
                "SELECT token_hash FROM external_reset_tokens WHERE token_hash=?",
                hash,
              )
            )
              error("El enlace ya se utilizó. Solicita uno nuevo.");
            await env.DB.batch([
              env.DB.prepare(
                "INSERT INTO external_reset_tokens VALUES(?,?)",
              ).bind(hash, Date.now() + 86400000),
              env.DB.prepare(
                "DELETE FROM external_reset_tokens WHERE expires<?",
              ).bind(Date.now()),
            ]);
          });
          if (r.email) {
            const user = await one(
              env.DB,
              "SELECT id FROM users WHERE email=? COLLATE NOCASE",
              r.email,
            );
            if (user)
              await env.DB.prepare("DELETE FROM sessions WHERE user_id=?")
                .bind(user.id)
                .run();
          }
          return result({ mensaje: r.mensaje });
        }
        if (env.LOCAL_AUTH !== "true")
          error("Configura el proveedor de cuentas de la tienda.", 503);
        return result(await recuperar(req, env, i));
      }
      if (!externo(env) && env.LOCAL_AUTH !== "true")
        error(
          "Configura SUPABASE_URL y SUPABASE_ANON_KEY para habilitar las cuentas.",
          503,
        );
      const correo = String(i.correo || "")
        .trim()
        .toLowerCase();
      const name = String(i.usuario || "").trim(),
        pass = String(i.contrasena || "");
      if (pass.length > 72)
        error("La contraseña admite un máximo de 72 caracteres.");
      let user,providerId=null;
      if (a === "registrar") {
        if (env.REGISTRO === "false") error("Registro desactivado.", 403);
        if (
          (!correo && !/^[A-Za-z0-9_.-]{3,20}$/.test(name)) ||
          (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) ||
          correo.length > 254 ||
          !String(i.nombre || "").trim() ||
          pass.length < 8
        )
          error("Revisa nombre, usuario y contraseña (mínimo 8 caracteres).");
        if (
          await one(
            env.DB,
            "SELECT id FROM users WHERE usuario=? OR email=? COLLATE NOCASE",
            name,
            correo || null,
          )
        )
          error("Ese usuario ya existe.", 409);
        if (externo(env)) {
          if (!correo) error("Escribe un correo electrónico.");
          providerId=(await registrarExterno(env, correo, pass, String(i.nombre))).id;
        }
        user = {
          id: uuid(),
          usuario: correo ? "cliente-" + uuid().slice(0, 10) : name,
          email: correo || null,
          nombre: String(i.nombre).trim().slice(0, 80),
          rol: "cliente",
          clave_hash: externo(env)
            ? "external:supabase"
            : await hashPassword(pass),
          creado: now(),
        };
        await env.DB.prepare(
          "INSERT INTO users(id,usuario,nombre,clave_hash,rol,creado,email) VALUES(?,?,?,?,?,?,?)",
        )
          .bind(
            user.id,
            user.usuario,
            user.nombre,
            user.clave_hash,
            user.rol,
            user.creado,
            user.email,
          )
          .run();
      } else {
        user = await one(
          env.DB,
          "SELECT * FROM users WHERE usuario=? OR email=? COLLATE NOCASE",
          name,
          name,
        );
        if (externo(env)) {
          const email =
            user?.email ||
            (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name) ? name : "");
          if (!email) error("Usuario o contraseña incorrectos.", 401);
          const verified = await entrarExterno(env, email, pass);providerId=verified.id;
          const linked=await one(env.DB,'SELECT * FROM users WHERE provider_id=?',providerId);
          if(linked)user=linked;else if(user?.provider_id&&user.provider_id!==providerId)error('La identidad de la cuenta no coincide.',401);
          if (!user) {
            user = {
              id: uuid(),
              usuario: "cliente-" + uuid().slice(0, 10),
              nombre: String(
                verified.user_metadata?.nombre || verified.email,
              ).slice(0, 80),
              email: verified.email,
              rol: "cliente",
              clave_hash: "external:supabase",
              creado: now(),
            };
            await env.DB.prepare(
              "INSERT INTO users(id,usuario,nombre,email,rol,clave_hash,creado) VALUES(?,?,?,?,?,?,?)",
            )
              .bind(
                user.id,
                user.usuario,
                user.nombre,
                user.email,
                user.rol,
                user.clave_hash,
                user.creado,
              )
              .run();
          }
        } else if (!user || !(await verifyPassword(pass, user.clave_hash)))
          error("Usuario o contraseña incorrectos.", 401);
      }
      if(providerId){await env.DB.prepare('UPDATE users SET provider_id=? WHERE id=? AND (provider_id IS NULL OR provider_id=?)').bind(providerId,user.id,providerId).run();}
      if (!externo(env) && user.clave_hash.startsWith("$2"))
        await env.DB.prepare("UPDATE users SET clave_hash=? WHERE id=?")
          .bind(await hashPassword(pass), user.id)
          .run();
      await env.DB.prepare("DELETE FROM login_limits WHERE id=?")
        .bind(key)
        .run();
      const old = s.id;
      s.id = uuid();
      s.csrf = uuid();
      s.expires = Date.now() + 7 * 86400000;
      s.user = user;
      await env.DB.batch([
        env.DB.prepare("DELETE FROM sessions WHERE expires<?").bind(Date.now()),
        env.DB.prepare("DELETE FROM login_limits WHERE expires<?").bind(
          Date.now(),
        ),
        env.DB.prepare("DELETE FROM sessions WHERE id=?").bind(old),
        env.DB.prepare("INSERT INTO sessions VALUES(?,?,?,?)").bind(
          s.id,
          user.id,
          s.csrf,
          s.expires,
        ),
      ]);
      return result({ usuario: publicUser(user) });
    }
    if (a === "cambiar_clave") {
      if (!s.user) error("Inicia sesión.", 401);
      if (String(i.nueva || "").length < 8 || String(i.nueva).length > 72)
        error("Usa entre 8 y 72 caracteres.");
      if (externo(env)) {
        const verified = await entrarExterno(
          env,
          s.user.email,
          String(i.actual || ""),
        );
        const login = await fetch(
          env.SUPABASE_URL + "/auth/v1/token?grant_type=password",
          {
            method: "POST",
            headers: {
              apikey: env.SUPABASE_ANON_KEY,
              "content-type": "application/json",
            },
            body: JSON.stringify({ email: verified.email, password: i.actual }),
          },
        );
        const token = await login.json();
        if (!token.access_token) error("Contraseña actual incorrecta.", 401);
        await recuperarExterno(env, {
          accion: "restablecer",
          access_token: token.access_token,
          nueva: i.nueva,
        });
        await env.DB.prepare("DELETE FROM sessions WHERE user_id=? AND id!=?")
          .bind(s.user.id, s.id)
          .run();
        return result({ usuario: publicUser(s.user) });
      }
      if (env.LOCAL_AUTH !== "true")
        error("Configura el proveedor de cuentas.", 503);
      if (!(await verifyPassword(String(i.actual || ""), s.user.clave_hash)))
        error("Contraseña actual incorrecta.", 401);
      await env.DB.batch([
        env.DB.prepare("UPDATE users SET clave_hash=? WHERE id=?").bind(
          await hashPassword(i.nueva),
          s.user.id,
        ),
        env.DB.prepare("DELETE FROM sessions WHERE user_id=? AND id!=?").bind(
          s.user.id,
          s.id,
        ),
      ]);
      return result({ usuario: publicUser(s.user) });
    }
    error("Acción desconocida.");
  }
  if (path === "diseno") {
    admin(s);
    const actual = await catalogo(env);
    const perfilId = u.searchParams.get("perfil") || "";
    let profileRow = null;
    if (perfilId) {
      profileRow = await one(
        env.DB,
        "SELECT value FROM configuration_profiles WHERE id=?",
        perfilId,
      );
      if (!profileRow) error("Perfil inexistente o protegido.", 404);
      actual.c = M.normalizar(JSON.parse(profileRow.value).catalogo);
    }
    const key = perfilId ? "borrador-" + perfilId : "borrador";
    const row = await one(
      env.DB,
      "SELECT value,revision FROM store_settings WHERE id=?",
      key,
    );
    const draft = row ? JSON.parse(row.value) : null;
    if (get)
      return result({
        borrador: draft,
        revision: row?.revision ?? -1,
        publicado: actual.c,
      });
    const i = await body(req, s);
    if (i.accion === "guardar") {
      const nuevo = {
        catalogo: validar({ schemaVersion: 1, catalogo: i.catalogo }),
        baseRevision: draft?.baseRevision ?? actual.revision,
        basePerfil: draft?.basePerfil ?? profileRow?.value ?? null,
        autor: s.user.usuario,
        fecha: now(),
      };
      if ((i.revision ?? -1) !== (row?.revision ?? -1))
        error("El borrador cambió en otra sesión. Actualiza la vista.", 409);
      const stm = [
        env.DB.prepare(
          "INSERT INTO write_guard(expected) SELECT 1 WHERE COALESCE((SELECT revision FROM store_settings WHERE id=?),-1)!=?",
        ).bind(key, i.revision ?? -1),
        put(env.DB, key, nuevo),
      ];
      await env.DB.batch(stm);
      return result({ revision: (row?.revision ?? -1) + 1 });
    }
    if (i.accion === "descartar") {
      await env.DB.prepare("DELETE FROM store_settings WHERE id=?")
        .bind(key)
        .run();
      return result({});
    }
    if (i.accion === "guardar_perfil") {
      if (!perfilId || !draft) error("Guarda el borrador del perfil primero.");
      if (draft.basePerfil !== profileRow.value)
        error(
          "El perfil cambió en otra sesión. Actualiza antes de guardar.",
          409,
        );
      const p = JSON.parse(profileRow.value);
      p.catalogo = draft.catalogo;
      p.fecha = now();
      p.autor = s.user.usuario;
      await env.DB.batch([
        env.DB.prepare(
          "UPDATE configuration_profiles SET value=? WHERE id=?",
        ).bind(JSON.stringify(p), perfilId),
        env.DB.prepare("DELETE FROM store_settings WHERE id=?").bind(key),
        env.DB.prepare("INSERT INTO audit_logs VALUES(?,?,?,?,?)").bind(
          uuid(),
          now(),
          s.user.usuario,
          "editar_perfil",
          p.nombre,
        ),
      ]);
      return result({});
    }
    if (i.accion === "publicar") {
      if (perfilId) error("Un perfil debe guardarse antes de aplicarlo.");
      if (!draft) error("Guarda un borrador primero.");
      if (draft.baseRevision !== actual.revision)
        error(
          "La tienda cambió después de crear el borrador. Restaura la configuración publicada y vuelve a editar.",
          409,
        );
      const back = {
        id: uuid(),
        nombre: "Antes de publicar diseño",
        fecha: now(),
        autor: s.user.usuario,
        modulos: modules,
        schemaVersion: 1,
        catalogo: actual.c,
      };
      await guardarCatalogo(env, draft.catalogo, actual.revision, [
        env.DB.prepare("INSERT INTO configuration_backups VALUES(?,?,?)").bind(
          back.id,
          JSON.stringify(back),
          back.fecha,
        ),
        env.DB.prepare("DELETE FROM store_settings WHERE id='borrador'"),
        put(env.DB, "activo", ""),
        env.DB.prepare("INSERT INTO audit_logs VALUES(?,?,?,?,?)").bind(
          uuid(),
          now(),
          s.user.usuario,
          "publicar_diseno",
          "Diseño de la tienda",
        ),
      ]);
      return result({});
    }
    error("Operación de diseño desconocida.");
  }
  if (path === "cliente" || path === "pedidos") {
    const input = get ? null : await body(req, s);
    if (input?.accion === "pedido") {
      const bucket =
        "pedido:" +
        (req.headers.get("cf-connecting-ip") || "local") +
        ":" +
        Math.floor(Date.now() / 60000);
      await env.DB.prepare(
        "INSERT INTO login_limits VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET intentos=intentos+1",
      )
        .bind(bucket, Date.now() + 60000)
        .run();
      if (
        (
          await one(
            env.DB,
            "SELECT intentos FROM login_limits WHERE id=?",
            bucket,
          )
        ).intentos > 25
      )
        error("Demasiados pedidos. Intenta nuevamente en un minuto.", 429);
    }
    const { c } = await catalogo(env);
    return result(
      await (path === "cliente" ? comercio : pedidosAdmin)({
        req,
        env,
        s,
        input,
        c,
      }),
    );
  }
  if (path === "catalogo" && get) {
    let { c } = snapshot || (await catalogo(env));
    if (u.searchParams.get("preview") === "1") {
      admin(s);
      const id = u.searchParams.get("perfil") || "";
      const draft = await one(
        env.DB,
        "SELECT value FROM store_settings WHERE id=?",
        id ? "borrador-" + id : "borrador",
      );
      if (draft) c = M.normalizar(JSON.parse(draft.value).catalogo);
      else if (id) {
        const p = await one(
          env.DB,
          "SELECT value FROM configuration_profiles WHERE id=?",
          id,
        );
        if (!p) error("Perfil inexistente.", 404);
        c = M.normalizar(JSON.parse(p.value).catalogo);
      }
    }
    const a = u.searchParams.get("accion") || "inicio",
      id = u.searchParams.get("id");
    if (a === "todo") {
      admin(s);
      const perfil = u.searchParams.get("perfil");
      if (perfil) {
        const row = await one(
          env.DB,
          "SELECT value FROM configuration_profiles WHERE id=?",
          perfil,
        );
        if (!row) error("Perfil protegido o inexistente.", 404);
        return result({
          catalogo: M.normalizar(JSON.parse(row.value).catalogo),
        });
      }
      return result({ catalogo: c });
    }
    let r;
    switch (a) {
      case "inicio":
        r = Q.inicio(c);
        break;
      case "categorias":
        r = Q.categorias(c);
        break;
      case "categoria":
        r = Q.categoria(c, id);
        break;
      case "producto":
        r = Q.producto(c, id);
        break;
      case "precios":
        r = Q.precios(c, u.searchParams.get("categoria") || "");
        break;
      case "varios":
        r = Q.varios(c, (u.searchParams.get("ids") || "").split(","));
        break;
      case "buscar":
        r = Q.buscar(
          c,
          (u.searchParams.get("q") || "").slice(0, 100),
          Number(u.searchParams.get("limite") || 8),
        );
        if (!u.searchParams.get("ligero")) r = { base: Q.base(c), ...r };
        break;
      default:
        error("Acción desconocida.");
    }
    if (!r) error("No disponible.", 404);
    return result({ respuesta: r });
  }
  if (path === "admin") {
    admin(s);
    const i = await body(req, s);
    const base = await catalogo(env);
    const revision = base.revision;
    let c = base.c;
    const perfilId = u.searchParams.get("perfil");
    const perfilRow = perfilId
      ? await one(
          env.DB,
          "SELECT value FROM configuration_profiles WHERE id=?",
          perfilId,
        )
      : null;
    if (perfilId && !perfilRow) error("Perfil protegido o inexistente.", 404);
    if (perfilRow) c = M.normalizar(JSON.parse(perfilRow.value).catalogo);
    const ops = {
      lote: () => {
        if (!Array.isArray(i.ids) || i.ids.length > 500 || !i.ids.length)
          error("Selecciona entre 1 y 500 productos.");
        const ids = new Set(i.ids);
        if (
          !["activar", "ocultar", "agotado", "disponible", "eliminar"].includes(
            i.operacion,
          )
        )
          error("Acción masiva inválida.");
        if (i.operacion === "eliminar") {
          if (!i.confirmado) error("Confirma la eliminación.");
          c.productos = c.productos.filter((p) => !ids.has(p.id));
        } else
          for (const p of c.productos)
            if (ids.has(p.id)) {
              if (i.operacion === "activar") p.activo = true;
              if (i.operacion === "ocultar") p.activo = false;
              if (i.operacion === "agotado") p.disponible = false;
              if (i.operacion === "disponible") p.disponible = true;
            }
        return { catalogo: M.normalizar(c) };
      },
      mover_categoria: () => {
        const origen = c.categorias.find((x) => x.id === i.id),
          destino = c.categorias.find((x) => x.id === i.destino);
        if (!origen || !destino || origen.id === destino.id)
          error("Selecciona una categoría de destino diferente.");
        for (const p of c.productos)
          if (p.categoria === i.id) {
            const sinPromos = {
              ...c,
              contenido: { ...c.contenido, promociones: [] },
            };
            p.variantes = M.variantesDe(sinPromos, p).map((v) => ({
              id: v.id,
              nombre: v.nombre || "Pieza",
              precio: v.precio,
              existencia: v.existencia,
            }));
            p.categoria = i.destino;
            p.lista = "";
            p.grupo = "";
          }
        return M.ops.eliminarCategoria(c, i.id);
      },
      guardar_categoria: () => M.ops.guardarCategoria(c, i.categoria, i.nueva),
      eliminar_categoria: () => M.ops.eliminarCategoria(c, i.id),
      ordenar_categorias: () => M.ops.ordenar(c, "categorias", i.ids),
      guardar_lista: () => M.ops.guardarLista(c, i.lista, i.nueva),
      eliminar_lista: () => M.ops.eliminarLista(c, i.id),
      guardar_producto: () => M.ops.guardarProducto(c, i.producto, i.nuevo),
      eliminar_producto: () => M.ops.eliminarProducto(c, i.id),
      ordenar_productos: () => M.ops.ordenar(c, "productos", i.ids),
      guardar_sitio: () => M.ops.guardarSitio(c, i.sitio),
      guardar_contenido: () => M.ops.guardarContenido(c, i.contenido),
      importar: () => ({
        catalogo: validar({ schemaVersion: 1, catalogo: i.catalogo }),
      }),
    };
    if (!ops[i.accion]) error("Acción desconocida.");
    const backup = {
      id: uuid(),
      nombre: "Antes de " + i.accion,
      fecha: now(),
      autor: s.user.usuario,
      modulos: modules,
      schemaVersion: 1,
      catalogo: structuredClone(c),
    };
    let r;
    try {
      r = ops[i.accion]();
    } catch (e) {
      error(e.message);
    }
    if (["eliminar_producto", "lote"].includes(i.accion))
      r.catalogo.contenido.promociones.forEach((p) => {
        p.productos = p.productos.filter((id) =>
          r.catalogo.productos.some((x) => x.id === id),
        );
      });
    const stm = [
      put(env.DB, "activo", ""),
      env.DB.prepare("INSERT INTO audit_logs VALUES(?,?,?,?,?)").bind(
        uuid(),
        now(),
        s.user.usuario,
        i.accion,
        i.id || "",
      ),
    ];
    if (
      [
        "importar",
        "eliminar_producto",
        "eliminar_categoria",
        "lote",
        "mover_categoria",
      ].includes(i.accion)
    )
      stm.push(
        env.DB.prepare("INSERT INTO configuration_backups VALUES(?,?,?)").bind(
          backup.id,
          JSON.stringify(backup),
          backup.fecha,
        ),
      );
    if (perfilRow) {
      const p = JSON.parse(perfilRow.value);
      p.catalogo = validar({ schemaVersion: 1, catalogo: r.catalogo });
      p.fecha = now();
      p.autor = s.user.usuario;
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO write_guard(expected) SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM configuration_profiles WHERE id=? AND value=?)",
        ).bind(perfilId, perfilRow.value),
        env.DB.prepare(
          "UPDATE configuration_profiles SET value=? WHERE id=?",
        ).bind(JSON.stringify(p), perfilId),
        env.DB.prepare("INSERT INTO audit_logs VALUES(?,?,?,?,?)").bind(
          uuid(),
          now(),
          s.user.usuario,
          "editar_catalogo_perfil",
          p.nombre,
        ),
      ]);
      return result({
        ...r,
        mensaje:
          "Cambios guardados en el perfil. La tienda publicada no cambió.",
      });
    }
    await guardarCatalogo(env, r.catalogo, revision, stm);
    return result({ ...r, mensaje: "Cambios publicados." });
  }
  if (path === "perfiles") {
    admin(s);
    const e = await perfilesEstado(env);
    if (get) return result({ estado: e });
    const i = await body(req, s);
    if (i.accion === "validar") return result({ catalogo: validar(i.perfil) });
    const a = i.accion,
      p = [...e.perfiles, ...e.respaldos].find((x) => x.id === i.id),
      { c, revision } = await catalogo(env);
    const stm = [];
    if (["guardar", "importar", "duplicar"].includes(a)) {
      if (a === "duplicar" && !p) error("Perfil inexistente.");
      const nombre = String(i.nombre || "")
        .trim()
        .slice(0, 80);
      if (!nombre) error("Escribe un nombre.");
      const modulos = (i.modulos || p?.modulos || modules).filter((x) =>
        modules.includes(x),
      );
      if (!modulos.length) error("Selecciona al menos un módulo.");
      const nuevo = {
        id: uuid(),
        nombre,
        descripcion: String(i.descripcion || "").slice(0, 300),
        fecha: now(),
        autor: s.user.usuario,
        schemaVersion: 1,
        modulos,
        catalogo:
          a === "importar"
            ? validar(i.perfil)
            : a === "duplicar"
              ? p.catalogo
              : c,
      };
      stm.push(
        env.DB.prepare("INSERT INTO configuration_profiles VALUES(?,?)").bind(
          nuevo.id,
          JSON.stringify(nuevo),
        ),
      );
    } else if (a === "editar" || a === "eliminar") {
      if (!p || p.id === "factory" || !e.perfiles.some((x) => x.id === p.id))
        error("Perfil protegido o inexistente.");
      if (a === "eliminar")
        stm.push(
          env.DB.prepare("DELETE FROM configuration_profiles WHERE id=?").bind(
            p.id,
          ),
        );
      else {
        p.nombre = String(i.nombre || p.nombre).slice(0, 80);
        p.descripcion = String(i.descripcion || "").slice(0, 300);
        if (i.catalogo)
          p.catalogo = validar({ schemaVersion: 1, catalogo: i.catalogo });
        if (i.modulos) {
          p.modulos = i.modulos.filter((x) => modules.includes(x));
          if (!p.modulos.length) error("Selecciona al menos un módulo.");
        }
        p.autor = s.user.usuario;
        p.fecha = now();
        stm.push(
          env.DB.prepare(
            "UPDATE configuration_profiles SET value=? WHERE id=?",
          ).bind(JSON.stringify(p), p.id),
        );
      }
    } else if (a === "aplicar" || a === "restaurar") {
      if (!p) error("Perfil inexistente.");
      if (i.fecha && i.fecha !== p.fecha)
        error("El perfil cambió. Actualiza antes de aplicarlo.", 409);
      if (
        Array.isArray(i.modulos) &&
        !i.modulos.some((x) => p.modulos.includes(x))
      )
        error("Selecciona un módulo.");
      if (i.revision !== revision)
        error("La tienda cambió. Actualiza la vista.", 409);
      if (!i.confirmado || (p.id === "factory" && i.palabra !== "RESTAURAR"))
        error("Confirma la restauración.");
      const backup = {
        id: uuid(),
        nombre: "Antes de " + p.nombre,
        fecha: now(),
        autor: s.user.usuario,
        schemaVersion: 1,
        modulos: modules,
        catalogo: c,
      };
      stm.push(
        env.DB.prepare("INSERT INTO configuration_backups VALUES(?,?,?)").bind(
          backup.id,
          JSON.stringify(backup),
          backup.fecha,
        ),
        put(env.DB, "activo", p.id),
      );
      const nuevo = aplicar(c, p, i);
      stm.push(
        env.DB.prepare("INSERT INTO audit_logs VALUES(?,?,?,?,?)").bind(
          uuid(),
          now(),
          s.user.usuario,
          a,
          p.nombre,
        ),
      );
      await guardarCatalogo(env, nuevo, revision, stm);
      return result({});
    } else error("Acción desconocida.");
    stm.push(
      env.DB.prepare("INSERT INTO audit_logs VALUES(?,?,?,?,?)").bind(
        uuid(),
        now(),
        s.user.usuario,
        a,
        i.nombre || p?.nombre || "",
      ),
    );
    await env.DB.batch([...stm, ...limpiar(env.DB)]);
    return result({});
  }
  if (path === "subir") {
    admin(s);
    if (req.method !== "POST" || req.headers.get("x-csrf") !== s.csrf)
      error("Sesión inválida.", 403);
    if (!env.MEDIA)
      error("El propietario debe conectar el almacén R2 de imágenes.", 503);
    if (
      req.headers.get("origin") &&
      req.headers.get("origin") !== new URL(req.url).origin
    )
      error("Origen no permitido.", 403);
    const raw = await leerLimitado(req, 9 * 1024 * 1024);
    const formRequest = new Request(req.url, {
      method: "POST",
      headers: { "content-type": req.headers.get("content-type") || "" },
      body: raw,
    });
    const f = (await formRequest.formData()).get("imagen");
    if (!f || f.size > 8 * 1024 * 1024)
      error("Imagen inexistente o mayor de 8 MB.");
    const bytes = new Uint8Array(await f.arrayBuffer());
    let ext;
    if (bytes[0] === 0x89 && bytes[1] === 0x50) ext = "png";
    else if (bytes[0] === 255 && bytes[1] === 216) ext = "jpg";
    else if (String.fromCharCode(...bytes.slice(8, 12)) === "WEBP")
      ext = "webp";
    else error("Usa PNG, JPEG o WebP.");
    const key = uuid() + "." + ext;
    await env.MEDIA.put(key, bytes, {
      httpMetadata: { contentType: "image/" + (ext === "jpg" ? "jpeg" : ext) },
    });
    await env.DB.prepare("INSERT INTO media_assets VALUES(?,?,?,?,?,?)")
      .bind(
        key,
        "uploads/" + key,
        f.type,
        bytes.byteLength,
        now(),
        s.user.usuario,
      )
      .run();
    return result({ ruta: "uploads/" + key });
  }
  error("Ruta no disponible.", 404);
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url),
      path = url.pathname;
    try {
      if (path.startsWith("/api/")) {
        if (!env.DB)
          return json(
            { ok: false, error: "Falta conectar la base de datos D1." },
            503,
          );
        const match =
          /^\/api\/(auth|catalogo|admin|perfiles|subir|cliente|pedidos|diseno|archivo)\.php$/.exec(
            path,
          );
        if (!match) return json({ ok: false, error: "No encontrado." }, 404);
        const publico =
          match[1] === "catalogo" &&
          req.method === "GET" &&
          !["todo"].includes(url.searchParams.get("accion")) &&
          url.searchParams.get("preview") !== "1";
        const s = publico
          ? { user: null, csrf: "", id: null }
          : await session(req, env);
        try {
          if (match[1] === "archivo") {
            admin(s);
            return await archivo(
              req,
              env,
              s,
              await perfilesEstado(env),
              validar,
            );
          }
          if (publico) {
            const version=(await one(env.DB,"SELECT revision FROM store_settings WHERE id='catalogo'"))?.revision||0;
            let key = new Request(
              req.url +
                (url.search ? "&" : "?") +
                "__revision=" +
                version +
                "&__tiempo=" +
                Math.floor(Date.now() / 15000),
            );
            const hit = await caches.default.match(key);
            if(hit)return hit;
            const snapshot=await catalogo(env);
            if(snapshot.revision!==version)key=new Request(req.url+(url.search?'&':'?')+'__revision='+snapshot.revision+'&__tiempo='+Math.floor(Date.now()/15000));
            const data = await api(req, env, s, match[1], snapshot);
            let ttl = 15;
            for (const p of snapshot.c.contenido.promociones)
              for (const d of [p.inicio, p.fin]) {
                if (d) {
                  const secs = Math.floor(
                    (Date.parse(d + "-06:00") - Date.now()) / 1000,
                  );
                  if (secs >= 0) ttl = Math.min(ttl, Math.max(1, secs));
                }
              }
            const response = json(data, 200, {
              "cache-control": "public,max-age=0,s-maxage=" + ttl,
            });
            await caches.default.put(key, response.clone());
            return response;
          }
          const data = await api(req, env, s, match[1]);
          return json(data, 200, { "set-cookie": cookie(req, s) });
        } catch (e) {
          if (!e.status || e.status >= 500) console.error(e.message);
          return json(
            {
              ok: false,
              error: e.status
                ? e.message
                : "No se pudo completar la operación. Actualiza e intenta de nuevo.",
              csrf: s.csrf,
            },
            e.status || 500,
            s.id ? { "set-cookie": cookie(req, s) } : {},
          );
        }
      }
      if (path.startsWith("/uploads/") && env.MEDIA) {
        const f = await env.MEDIA.get(path.slice(9));
        if (f)
          return new Response(f.body, {
            headers: {
              "content-type":
                f.httpMetadata?.contentType || "application/octet-stream",
              "x-content-type-options": "nosniff",
              "cache-control": "public,max-age=86400",
            },
          });
      }
      return env.ASSETS.fetch(req);
    } catch (e) {
      console.error(e);
      return json(
        {
          ok: false,
          error:
            "Servicio no disponible. Revisa la configuración del servidor.",
        },
        503,
      );
    }
  },
};
