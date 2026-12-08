import { hashPassword } from "./password.mjs";
const fail = (m, status = 400) => {
  throw Object.assign(new Error(m), { status });
};
const sha = async (s) =>
  [
    ...new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)),
    ),
  ]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
export async function protegerFormulario(req, env, i) {
  if (!env.TURNSTILE_SECRET && !env.TURNSTILE_SITE_KEY) return;
  if (!env.TURNSTILE_SECRET || !env.TURNSTILE_SITE_KEY)
    fail("La protección del formulario no está configurada.", 503);
  const r = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      body: new URLSearchParams({
        secret: env.TURNSTILE_SECRET,
        response: String(i.turnstile || ""),
        remoteip: req.headers.get("cf-connecting-ip") || "",
      }),
    },
  );
  const v = await r.json();
  if (!v.success)
    fail("Completa nuevamente la verificación de seguridad.", 403);
}
export async function recuperar(req, env, i) {
  const mensaje =
    "Si el correo está registrado, recibirás un enlace para recuperar tu cuenta.";
  if (i.accion === "restablecer") {
    const nueva = String(i.nueva || "");
    if (nueva.length < 8 || new TextEncoder().encode(nueva).length > 72)
      fail("Usa una contraseña de 8 a 72 caracteres.");
    if (!/^[a-f0-9]{64}$/.test(i.token || ""))
      fail("El enlace no es válido. Solicita uno nuevo.");
    const token = await sha(i.token),
      r = await env.DB.prepare(
        "SELECT * FROM password_resets WHERE token_hash=? AND usado=0 AND expires>?",
      )
        .bind(token, Date.now())
        .first();
    if (!r) fail("El enlace venció o ya se utilizó. Solicita otro.");
    const hash = await hashPassword(nueva);
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO write_guard(expected) SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM password_resets WHERE token_hash=? AND usado=0 AND expires>?)",
      ).bind(token, Date.now()),
      env.DB.prepare("UPDATE password_resets SET usado=1 WHERE user_id=?").bind(
        r.user_id,
      ),
      env.DB.prepare("UPDATE users SET clave_hash=? WHERE id=?").bind(
        hash,
        r.user_id,
      ),
      env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(r.user_id),
    ]);
    return { mensaje: "Contraseña actualizada. Ya puedes iniciar sesión." };
  }
  if (!env.MAIL_API_KEY || !env.MAIL_FROM || !env.APP_ORIGIN)
    fail(
      "La recuperación por correo requiere que el propietario configure el servicio de envío.",
      503,
    );
  const correo = String(i.correo || "")
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo))
    fail("Escribe un correo válido.");
  const user = await env.DB.prepare(
    "SELECT id FROM users WHERE email=? COLLATE NOCASE",
  )
    .bind(correo)
    .first();
  if (user) {
    const token = [...crypto.getRandomValues(new Uint8Array(32))]
        .map((v) => v.toString(16).padStart(2, "0"))
        .join(""),
      hash = await sha(token);
    const enlace = new URL(
      "cuenta.html",
      env.APP_ORIGIN.replace(/\/$/, "") + "/",
    );
    enlace.searchParams.set("token", token);
    await env.DB.batch([
      env.DB.prepare(
        "DELETE FROM password_resets WHERE user_id=? OR expires<?",
      ).bind(user.id, Date.now()),
      env.DB.prepare("INSERT INTO password_resets VALUES(?,?,?,0)").bind(
        hash,
        user.id,
        Date.now() + 1800000,
      ),
    ]);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: "Bearer " + env.MAIL_API_KEY,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [correo],
        subject: "Recupera tu cuenta de Lujoso",
        text:
          "Para cambiar tu contraseña abre este enlace dentro de 30 minutos:\n" +
          enlace.href +
          "\nSi no lo solicitaste, ignora este mensaje.",
      }),
    });
    if (!response.ok) {
      await env.DB.prepare("DELETE FROM password_resets WHERE token_hash=?")
        .bind(hash)
        .run();
      fail("No se pudo enviar el correo. Intenta más tarde.", 503);
    }
  }
  return { mensaje };
}
