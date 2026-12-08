import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
const MAX = 32 * 1024 * 1024,
  MAXFILE = 8 * 1024 * 1024,
  MAXZIP = 20 * 1024 * 1024;
const fail = (m, status = 400) => {
  throw Object.assign(new Error(m), { status });
};
const hash = async (b) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))]
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("");
const mime = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  avif: "image/avif",
};
function referencias(c) {
  const set = new Set();
  const visit = (v) => {
    if (typeof v === "string" && /^(img|uploads)\//.test(v)) set.add(v);
    else if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === "object") Object.values(v).forEach(visit);
  };
  visit(c);
  return [...set];
}
const segura = (n) =>
  /^(img|uploads)\/[\w\-. /]+\.(png|jpe?g|webp|gif|svg|avif)$/i.test(n) &&
  !n.includes("..") &&
  !n.includes("\\") &&
  !n.split("/").some((x) => !x || x.startsWith("."));
function imagenValida(bytes, ext) {
  if (ext === "png")
    return (
      bytes.length >= 24 &&
      [137, 80, 78, 71, 13, 10, 26, 10].every((x, i) => bytes[i] === x)
    );
  if (ext === "jpg" || ext === "jpeg")
    return (
      bytes[0] === 255 &&
      bytes[1] === 216 &&
      bytes[bytes.length - 2] === 255 &&
      bytes[bytes.length - 1] === 217
    );
  if (ext === "webp")
    return (
      strFromU8(bytes.slice(0, 4)) === "RIFF" &&
      strFromU8(bytes.slice(8, 12)) === "WEBP"
    );
  if (ext === "gif") return /^GIF8[79]a/.test(strFromU8(bytes.slice(0, 6)));
  if (ext === "avif") return strFromU8(bytes.slice(4, 12)) === "ftypavif";
  // SVG propio puede viajar en un ZIP, pero no se acepta como carga ejecutable al importar.
  return false;
}
export async function archivo(req, env, s, estado, validar) {
  if (s.user?.rol !== "admin")
    fail("Solo el administrador puede administrar respaldos.", 403);
  if (req.method === "GET") {
    const id = new URL(req.url).searchParams.get("id"),
      p = [...estado.perfiles, ...estado.respaldos].find((x) => x.id === id);
    if (!p) fail("Perfil no encontrado.", 404);
    const files = { "configuracion.json": strToU8(JSON.stringify(p)) },
      manifest = { schemaVersion: 1, files: [] };
    let total = files["configuracion.json"].length;
    for (const ruta of referencias(p.catalogo)) {
      if (!segura(ruta))
        fail("El perfil contiene una ruta de imagen no portable.");
      let bytes;
      if (ruta.startsWith("uploads/") && env.MEDIA) {
        const obj = await env.MEDIA.get(ruta.slice(8));
        if (obj) bytes = new Uint8Array(await obj.arrayBuffer());
      }
      if (!bytes) {
        const url = new URL("/" + ruta, req.url);
        const r = await env.ASSETS.fetch(new Request(url));
        if (!r.ok) fail("Falta la imagen " + ruta);
        bytes = new Uint8Array(await r.arrayBuffer());
      }
      total += bytes.length;
      if (total > 256 * 1024 || bytes.length > MAXFILE)
        fail("El respaldo supera 32 MB o una imagen supera 8 MB.");
      files[ruta] = bytes;
      manifest.files.push({
        ruta,
        sha256: await hash(bytes),
        bytes: bytes.length,
      });
    }
    if (Object.keys(files).length > 300)
      fail("El respaldo admite hasta 298 imágenes.");
    files["manifiesto.json"] = strToU8(JSON.stringify(manifest));
    const data = zipSync(files, { level: 0 });
    if (data.length > 256 * 1024)
      fail(
        "Descarga este respaldo desde el panel para procesarlo en el navegador.",
      );
    return new Response(data, {
      headers: {
        "content-type": "application/zip",
        "content-disposition": 'attachment; filename="lujoso-perfil.zip"',
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  }
  if (req.method !== "POST" || req.headers.get("x-csrf") !== s.csrf)
    fail("Sesión inválida.", 403);
  if (
    req.headers.get("origin") &&
    req.headers.get("origin") !== new URL(req.url).origin
  )
    fail("Origen no permitido.", 403);
  const chunks = [];
  let size = 0;
  const reader = req.body.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 256 * 1024) {
      await reader.cancel();
      fail(
        "Importa este respaldo desde el panel para procesarlo en el navegador.",
        413,
      );
    }
    chunks.push(value);
  }
  const data = new Uint8Array(size);
  let at = 0;
  for (const x of chunks) {
    data.set(x, at);
    at += x.length;
  }
  let files,
    total = 0,
    count = 0;
  try {
    files = unzipSync(data, {
      filter: (f) => {
        count++;
        if (count > 300 || f.originalSize > 256 * 1024 || f.originalSize < 0)
          throw new Error("Límite del ZIP.");
        total += f.originalSize;
        if (total > 256 * 1024) throw new Error("ZIP demasiado grande.");
        if (
          !["configuracion.json", "manifiesto.json"].includes(f.name) &&
          !segura(f.name)
        )
          throw new Error("Ruta no permitida.");
        return true;
      },
    });
  } catch {
    fail("ZIP inválido: revisa tamaño, rutas y tipos de archivo.");
  }
  let profile, manifest;
  try {
    profile = JSON.parse(strFromU8(files["configuracion.json"]));
    manifest = JSON.parse(strFromU8(files["manifiesto.json"]));
  } catch {
    fail("El ZIP necesita configuración y manifiesto válidos.");
  }
  const c = validar(profile);
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.files))
    fail("Manifiesto incompatible.");
  if (new Set(manifest.files.map((x) => x.ruta)).size !== manifest.files.length)
    fail("El manifiesto contiene rutas duplicadas.");
  if (
    Object.keys(files).some(
      (k) =>
        !["configuracion.json", "manifiesto.json"].includes(k) &&
        !manifest.files.some((x) => x.ruta === k),
    )
  )
    fail("El ZIP contiene archivos no declarados.");
  const prepared = [];
  for (const f of manifest.files) {
    const bytes = files[f.ruta];
    if (
      !bytes ||
      !segura(f.ruta) ||
      bytes.length !== f.bytes ||
      (await hash(bytes)) !== f.sha256
    )
      fail("Una imagen no coincide con el manifiesto.");
    const ext = f.ruta.split(".").pop().toLowerCase();
    if (!imagenValida(bytes, ext))
      fail(
        "La imagen no es válida o su formato no puede importarse. Usa PNG, JPEG, WebP, GIF o AVIF.",
      );
    prepared.push({ bytes, ruta: f.ruta, ext, hash: f.sha256 });
  }
  for (const ruta of referencias(c))
    if (!prepared.some((x) => x.ruta === ruta))
      fail("Falta una imagen que utiliza el perfil.");
  if (prepared.length && !env.MEDIA)
    fail("Conecta R2 para importar las fotografías del ZIP.", 503);
  const changes = new Map();
  for (const f of prepared) {
    const key = f.hash + "." + f.ext;
    await env.MEDIA.put(key, f.bytes, {
      httpMetadata: { contentType: mime[f.ext] },
    });
    changes.set(f.ruta, "uploads/" + key);
  }
  const replace = (v) => {
    if (typeof v === "string") return changes.get(v) || v;
    if (Array.isArray(v)) return v.map(replace);
    if (v && typeof v === "object")
      return Object.fromEntries(
        Object.entries(v).map(([k, x]) => [k, replace(x)]),
      );
    return v;
  };
  const id = crypto.randomUUID(),
    p = {
      id,
      nombre: String(profile.nombre || "Perfil importado").slice(0, 80),
      descripcion: String(profile.descripcion || "").slice(0, 300),
      schemaVersion: 1,
      fecha: new Date().toISOString(),
      autor: s.user.usuario,
      modulos: ["apariencia", "catalogo", "promociones", "negocio"].filter(
        (k) => (profile.modulos || []).includes(k),
      ),
      catalogo: replace(c),
    };
  if (!p.modulos.length) fail("Selecciona un perfil con módulos.");
  await env.DB.batch([
    env.DB.prepare("INSERT INTO configuration_profiles VALUES(?,?)").bind(
      id,
      JSON.stringify(p),
    ),
    env.DB.prepare("INSERT INTO audit_logs VALUES(?,?,?,?,?)").bind(
      crypto.randomUUID(),
      p.fecha,
      s.user.usuario,
      "importar_zip",
      p.nombre,
    ),
  ]);
  return Response.json(
    { ok: true, app: "lujoso", id },
    { headers: { "cache-control": "no-store" } },
  );
}
