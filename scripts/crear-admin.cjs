const fs = require("fs"),
  crypto = require("crypto"),
  readline = require("readline");
const question = async (message) => {
  const r = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    return await new Promise((resolve) => r.question(message, resolve));
  } finally {
    r.close();
  }
};
const quote = (s) => "'" + s.replaceAll("'", "''") + "'";
(async () => {
  fs.mkdirSync(".wrangler", { recursive: true });
  let sql;
  if (process.argv.includes("--externo")) {
    const email = (
      await question("Correo del propietario verificado en Supabase: ")
    )
      .trim()
      .toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new Error("Escribe un correo válido.");
    const e = quote(email);
    sql = `UPDATE users SET usuario='admin-anterior-'||substr(id,1,8) WHERE usuario='Admin' AND EXISTS(SELECT 1 FROM users u WHERE lower(u.email)=lower(${e}) AND u.id!=users.id);\nUPDATE users SET email=${e},provider_id=NULL,clave_hash='external:supabase' WHERE usuario='Admin';\nUPDATE users SET usuario='Admin',nombre='Admin',rol='admin',clave_hash='external:supabase' WHERE lower(email)=lower(${e});\nINSERT OR IGNORE INTO users(id,usuario,nombre,email,clave_hash,rol,creado) VALUES(${quote(crypto.randomUUID())},'Admin','Admin',${e},'external:supabase','admin',${quote(new Date().toISOString())});\n`;
  } else {
    let p = process.env.LUJOSO_ADMIN_PASSWORD;
    if (!p) {
      const r = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
      });
      p = await new Promise((resolve) => {
        r.question(
          "Contraseña del administrador local (mínimo 12 caracteres): ",
          resolve,
        );
        r._writeToOutput = () => {};
      });
      r.close();
      console.log();
    }
    if (p.length < 12 || Buffer.byteLength(p) > 72)
      throw new Error("Usa entre 12 y 72 bytes.");
    const { hashPassword } = await import("../cloudflare/password.mjs");
    const hash = await hashPassword(p);
    sql = `INSERT INTO users(id,usuario,nombre,clave_hash,rol,creado) VALUES(${quote(crypto.randomUUID())},'Admin','Admin',${quote(hash)},'admin',${quote(new Date().toISOString())}) ON CONFLICT(usuario) DO UPDATE SET nombre='Admin',clave_hash=excluded.clave_hash,rol='admin';\n`;
  }
  sql +=
    "DELETE FROM sessions WHERE user_id=(SELECT id FROM users WHERE usuario='Admin');\n";
  fs.writeFileSync(".wrangler/admin.sql", sql);
  console.log("Configuración de Admin preparada en .wrangler/admin.sql.");
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
