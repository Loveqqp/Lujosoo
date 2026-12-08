export async function leerLimitado(req, max) {
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > max)
    throw Object.assign(
      new Error("El archivo o formulario supera el tamaño permitido."),
      { status: 413 },
    );
  if (!req.body) return new Uint8Array();
  const r = req.body.getReader(),
    chunks = [];
  let n = 0;
  while (true) {
    const x = await r.read();
    if (x.done) break;
    n += x.value.length;
    if (n > max) {
      await r.cancel();
      throw Object.assign(
        new Error("El archivo o formulario supera el tamaño permitido."),
        { status: 413 },
      );
    }
    chunks.push(x.value);
  }
  const out = new Uint8Array(n);
  let i = 0;
  for (const x of chunks) {
    out.set(x, i);
    i += x.length;
  }
  return out;
}
