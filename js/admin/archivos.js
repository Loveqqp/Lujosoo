"use strict";
window.ArchivosLujoso = (() => {
  const MAX = 32 * 1024 * 1024,
    ZIPMAX = 20 * 1024 * 1024;
  const sha = async (bytes) =>
    [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("");
  const modulo = () =>
    import(new URL("js/vendor/fflate.js", document.baseURI).href);
  const rutaSegura = (r) =>
    /^(img|uploads)\/[\w\-. /]+\.(png|jpe?g|webp|gif|avif)$/i.test(r) &&
    !r.includes("..") &&
    !r.split("/").some((x) => !x || x.startsWith("."));
  function rutas(c) {
    return [
      ...new Set(
        [
          c.sitio.logo,
          c.sitio.portada,
          c.sitio.fondo,
          ...c.categorias.map((x) => x.imagen),
          ...c.productos.flatMap((x) => [x.imagen, ...x.galeria]),
          ...c.contenido.promociones.map((x) => x.imagen),
        ].filter(Boolean),
      ),
    ];
  }
  async function exportar(p) {
    const { zipSync, strToU8 } = await modulo();
    const files = { "configuracion.json": strToU8(JSON.stringify(p)) },
      manifest = { schemaVersion: 1, files: [] };
    let total = files["configuracion.json"].length;
    const refs = rutas(p.catalogo);
    if (refs.length > 298)
      throw new Error("El respaldo admite hasta 298 imágenes.");
    for (const r of refs) {
      if (!rutaSegura(r))
        throw new Error(
          "Para el ZIP usa fotografías subidas en la tienda (PNG, JPEG, WebP, GIF o AVIF).",
        );
      const response = await fetch(r, { cache: "no-store" });
      if (!response.ok) throw new Error("No se encontró " + r);
      const bytes = new Uint8Array(await response.arrayBuffer());
      total += bytes.length;
      if (total > MAX || bytes.length > 8 * 1024 * 1024)
        throw new Error("El respaldo supera 32 MB o una imagen supera 8 MB.");
      files[r] = bytes;
      manifest.files.push({
        ruta: r,
        sha256: await sha(bytes),
        bytes: bytes.length,
      });
    }
    files["manifiesto.json"] = strToU8(JSON.stringify(manifest));
    const zip = zipSync(files, { level: 0 });
    if (zip.length > ZIPMAX)
      throw new Error("El ZIP supera 20 MB. Reduce las imágenes del perfil.");
    const url = URL.createObjectURL(
        new Blob([zip], { type: "application/zip" }),
      ),
      a = document.createElement("a");
    a.href = url;
    a.download = Util.slug(p.nombre || "lujoso") + ".zip";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importar(file) {
    if (file.size > ZIPMAX) throw new Error("El ZIP supera 20 MB.");
    const { unzipSync, strFromU8 } = await modulo();
    let total = 0,
      n = 0,
      files;
    try {
      files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
        filter: (f) => {
          n++;
          total += f.originalSize;
          if (
            n > 300 ||
            f.originalSize > 8 * 1024 * 1024 ||
            total > MAX ||
            (!["configuracion.json", "manifiesto.json"].includes(f.name) &&
              !rutaSegura(f.name))
          )
            throw new Error();
          return true;
        },
      });
    } catch {
      throw new Error(
        "El ZIP contiene rutas, formatos o tamaños no permitidos.",
      );
    }
    let p, m;
    try {
      p = JSON.parse(strFromU8(files["configuracion.json"]));
      m = JSON.parse(strFromU8(files["manifiesto.json"]));
    } catch {
      throw new Error("Falta la configuración o el manifiesto del ZIP.");
    }
    if (
      p.schemaVersion !== 1 ||
      !p.catalogo ||
      m.schemaVersion !== 1 ||
      !Array.isArray(m.files)
    )
      throw new Error("Formato de respaldo incompatible.");
    if (files["configuracion.json"].length > 2 * 1024 * 1024)
      throw new Error("La configuración supera 2 MB.");
    if (new Set(m.files.map((x) => x.ruta)).size !== m.files.length)
      throw new Error("Hay rutas duplicadas.");
    if (
      Object.keys(files).some(
        (k) =>
          !["configuracion.json", "manifiesto.json"].includes(k) &&
          !m.files.some((x) => x.ruta === k),
      )
    )
      throw new Error("El ZIP contiene archivos no declarados.");
    const c = (
        await Almacen.api("api/perfiles.php", {
          json: { accion: "validar", perfil: p },
        })
      ).catalogo,
      refs = rutas(c);
    for (const r of refs)
      if (!m.files.some((x) => x.ruta === r))
        throw new Error("El ZIP está incompleto: falta " + r);
    for (const x of m.files) {
      if (
        !rutaSegura(x.ruta) ||
        !files[x.ruta] ||
        files[x.ruta].length !== x.bytes ||
        (await sha(files[x.ruta])) !== x.sha256
      )
        throw new Error("Una imagen no coincide con el manifiesto.");
    }
    // El servidor valida cada foto y genera su nombre; ninguna ruta del ZIP se escribe en el servidor.
    const cambios = new Map(),
      tipos = {
        png: "image/png",
        jpg: "image/jpeg",
        jpeg: "image/jpeg",
        webp: "image/webp",
        gif: "image/gif",
        avif: "image/avif",
      };
    for (const x of m.files) {
      const ext = x.ruta.split(".").pop().toLowerCase(),
        blob = new Blob([files[x.ruta]], { type: tipos[ext] });
      const nueva = await Fotos.subir(blob, "respaldo", "producto");
      cambios.set(x.ruta, nueva);
    }
    const cambiar = (v) =>
      typeof v === "string"
        ? cambios.get(v) || v
        : Array.isArray(v)
          ? v.map(cambiar)
          : v && typeof v === "object"
            ? Object.fromEntries(
                Object.entries(v).map(([k, x]) => [k, cambiar(x)]),
              )
            : v;
    // Guarda un perfil privado; su aplicación exige revisar módulos y confirmar los cambios.
    await Almacen.api("api/perfiles.php", {
      json: {
        accion: "importar",
        nombre: p.nombre || "Perfil importado",
        descripcion: p.descripcion,
        modulos: p.modulos,
        perfil: { schemaVersion: 1, catalogo: cambiar(c) },
      },
    });
  }
  return { exportar, importar };
})();
