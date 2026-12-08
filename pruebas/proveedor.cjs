const assert = require("node:assert/strict");
(async () => {
  const { entrarExterno, registrarExterno, recuperarExterno } =
    await import("../cloudflare/proveedor-auth.mjs");
  const original = global.fetch,
    env = {
      SUPABASE_URL: "https://auth.example.test",
      SUPABASE_ANON_KEY: "clave-publica-de-prueba",
      APP_ORIGIN: "https://tienda.example.test",
    };
  const requests = [];
  try {
    global.fetch = async (url, options) => {
      requests.push({ url, options });
      if (url.endsWith("/user"))
        return Response.json({
          id: "usuario-verificado",
          email: "cliente@example.test",
          email_confirmed_at: "2026-01-01",
          user_metadata: { nombre: "Cliente" },
        });
      if (url.includes("grant_type"))
        return Response.json({ access_token: "token-de-prueba" });
      if (url.endsWith("/signup"))
        return Response.json({ user: { id: "pendiente" } });
      return Response.json({});
    };
    assert.equal(
      (await entrarExterno(env, "cliente@example.test", "Temporal123!")).id,
      "usuario-verificado",
    );
    assert.equal(
      requests[1].options.headers.authorization,
      "Bearer token-de-prueba",
    );
    await assert.rejects(
      () =>
        registrarExterno(
          env,
          "cliente@example.test",
          "Temporal123!",
          "Cliente",
        ),
      /Revisa tu correo/,
    );
    let invocado = false;
    await recuperarExterno(
      env,
      {
        accion: "restablecer",
        access_token: "token-de-prueba",
        nueva: "Temporal456!",
      },
      async () => {
        invocado = true;
      },
    );
    assert.equal(invocado, true);
    global.fetch = async () =>
      Response.json({ id: "sin-verificar", email: "cliente@example.test" });
    await assert.rejects(
      () => entrarExterno(env, "cliente@example.test", "Temporal123!"),
      /Confirma tu correo/,
    );
    await assert.rejects(
      () =>
        entrarExterno(
          { ...env, SUPABASE_URL: "http://inseguro.test" },
          "cliente@example.test",
          "x",
        ),
      /válido/,
    );
    console.log(
      "OK: contrato del proveedor HTTPS, correo verificado, recuperación y rechazo de configuración insegura (sin servicios reales).",
    );
  } finally {
    global.fetch = original;
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
