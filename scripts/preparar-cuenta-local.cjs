const fs = require("fs"),
  path = require("path"),
  { spawnSync } = require("child_process"),
  crypto = require("crypto");
const root = path.resolve(__dirname, "..");
process.chdir(root);
const wrangler = (args) => {
  const r = spawnSync(
    process.execPath,
    ["node_modules/wrangler/bin/wrangler.js", ...args],
    { encoding: "utf8", windowsHide: true },
  );
  if (r.status) throw new Error(r.stderr || r.stdout);
  return r.stdout;
};
const quote = (s) => "'" + String(s).replaceAll("'", "''") + "'";
(async () => {
  const marker = JSON.parse(
    wrangler([
      "d1",
      "execute",
      "DB",
      "--local",
      "--command",
      "SELECT id FROM store_settings WHERE id='migracion-php-usuarios'",
      "--json",
    ]),
  );
  const db = path.join(root, "database", "lujoso.sqlite"),
    php = fs.existsSync("C:/xampp/php/php.exe")
      ? "C:/xampp/php/php.exe"
      : "php";
  if (!marker[0]?.results?.length && fs.existsSync(db)) {
    const r = spawnSync(
      php,
      [
        "-r",
        "require 'api/lib/bd.php'; echo json_encode(bd()->query('SELECT * FROM usuarios')->fetchAll());",
      ],
      { encoding: "utf8", windowsHide: true },
    );
    if (r.status !== 0)
      throw new Error(
        "No se pudieron leer las cuentas existentes de PHP. Se conservó la base anterior.",
      );
    const users = JSON.parse(r.stdout),
      statements = users.map(
        (u) =>
          `INSERT OR IGNORE INTO users(id,usuario,nombre,clave_hash,rol,creado) VALUES(${quote("php-" + u.id)},${quote(u.usuario)},${quote(u.nombre)},${quote(u.clave_hash)},${quote(u.rol)},${quote(u.creado)});`,
      );
    statements.push(
      "INSERT OR IGNORE INTO store_settings(id,value) VALUES('migracion-php-usuarios','true');",
    );
    fs.mkdirSync(".runtime", { recursive: true });
    const file = path.join(
      root,
      ".runtime",
      "migrar-" + crypto.randomUUID() + ".sql",
    );
    try {
      fs.writeFileSync(file, statements.join("\n"));
      wrangler(["d1", "execute", "DB", "--local", "--file", file]);
    } finally {
      fs.rmSync(file, { force: true });
    }
    console.log("Cuentas PHP conservadas en la instalación local de Workers.");
  }
  const admins = JSON.parse(
    wrangler([
      "d1",
      "execute",
      "DB",
      "--local",
      "--command",
      "SELECT COUNT(*) AS n FROM users WHERE rol='admin'",
      "--json",
    ]),
  );
  if (admins[0]?.results?.[0]?.n > 0) {
    console.log("Cuenta administrativa local disponible.");
    return;
  }
  const r = spawnSync(process.execPath, ["scripts/crear-admin.cjs"], {
    stdio: "inherit",
    windowsHide: true,
  });
  if (r.status) throw new Error("No se creó el administrador.");
  try {
    wrangler([
      "d1",
      "execute",
      "DB",
      "--local",
      "--file",
      ".wrangler/admin.sql",
    ]);
  } finally {
    fs.rmSync(".wrangler/admin.sql", { force: true });
  }
  console.log("Administrador local creado.");
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
