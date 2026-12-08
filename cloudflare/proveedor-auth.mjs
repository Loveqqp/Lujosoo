const fail = (message, status = 400) => {
  throw Object.assign(new Error(message), { status });
};
export const externo = (env) =>
  Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY);
async function llamar(env, path, body, token, method = "POST") {
  if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(env.SUPABASE_URL || ""))
    fail("Configura un proveedor de autenticación válido.", 503);
  const r = await fetch(env.SUPABASE_URL + "/auth/v1/" + path, {
    method,
    headers: {
      apikey: env.SUPABASE_ANON_KEY,
      ...(token?{authorization:"Bearer "+token}:{}),
      "content-type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let data;
  try {
    data = await r.json();
  } catch {
    fail("El servicio de cuentas no está disponible.", 503);
  }
  if (!r.ok) {
    if (r.status === 429)
      fail("Demasiados intentos. Espera antes de intentarlo otra vez.", 429);
    fail(
      "No se pudo validar la cuenta. Revisa tus datos y la confirmación de tu correo.",
      401,
    );
  }
  return data;
}
export async function entrarExterno(env, email, password) {
  const data = await llamar(env, "token?grant_type=password", {
    email,
    password,
  });
  const user = await llamar(env, "user", null, data.access_token, "GET");
  if (!user.id || !user.email || !user.email_confirmed_at)
    fail("Confirma tu correo electrónico antes de iniciar sesión.", 403);
  return user;
}
export async function registrarExterno(env, email, password, nombre) {
  const data = await llamar(
    env,
    "signup?redirect_to=" +
      encodeURIComponent(env.APP_ORIGIN.replace(/\/$/, "") + "/cuenta.html"),
    {
      email,
      password,
      data: { nombre },
    },
  );
  if (!data.access_token)
    fail(
      "Revisa tu correo para confirmar la cuenta. Después podrás iniciar sesión.",
      403,
    );
  return entrarExterno(env, email, password);
}
export async function recuperarExterno(env, i, antesDeActualizar) {
  if (i.accion === "restablecer") {
    const password = String(i.nueva || "");
    if (password.length < 8 || password.length > 72)
      fail("Usa una contraseña de 8 a 72 caracteres.");
    const user = await llamar(env, "user", null, i.access_token, "GET");
    if (!user.email_confirmed_at) fail("La cuenta debe estar verificada.", 403);
    if (antesDeActualizar) await antesDeActualizar(i.access_token);
    await llamar(env, "user", { password }, i.access_token, "PUT");
    return {
      email: user.email,
      mensaje: "Contraseña actualizada. Ya puedes iniciar sesión.",
    };
  }
  if (!/^https:\/\//.test(env.APP_ORIGIN || ""))
    fail("Configura la URL pública de la tienda para recuperar cuentas.", 503);
  const email = String(i.correo || "")
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    fail("Escribe un correo válido.");
  await llamar(
    env,
    "recover?redirect_to=" +
      encodeURIComponent(env.APP_ORIGIN.replace(/\/$/, "") + "/cuenta.html"),
    { email },
  );
  return {
    mensaje:
      "Si el correo está registrado, recibirás un enlace para recuperar tu cuenta.",
  };
}
