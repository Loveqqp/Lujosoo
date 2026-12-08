const fs = require("fs"),
  path = require("path"),
  crypto = require("crypto"),
  { spawnSync } = require("child_process");
process.chdir(path.resolve(__dirname, ".."));
const remote = process.argv.includes("--remote"),
  destino = remote ? "--remote" : "--local";
const run = (args) => {
  const r = spawnSync(
    process.execPath,
    ["node_modules/wrangler/bin/wrangler.js", ...args],
    { windowsHide: true, encoding: "utf8" },
  );
  if (r.status) throw new Error(r.stderr || r.stdout);
  return r.stdout;
};
const consulta = (q) =>
  JSON.parse(run(["d1", "execute", "DB", destino, "--command", q, "--json"]))[0]
    .results;
const quote = (s) => "'" + String(s).replaceAll("'", "''") + "'";
(async () => {
  if (
    consulta("SELECT id FROM store_settings WHERE id='catalogo-relacional-v6'")
      .length
  )
    return;
  const rows = consulta("SELECT value FROM store_settings WHERE id='catalogo'");
  const { Modelo } = await import("../cloudflare/modelo.mjs");
  let c;
  if (rows.length) c = Modelo.normalizar(JSON.parse(rows[0].value));
  else {
    const file = fs.readFileSync("js/catalogo-inicial.js", "utf8"),
      pos = file.indexOf("window.CATALOGO_INICIAL");
    c = Modelo.normalizar(
      JSON.parse(file.slice(file.indexOf("{", pos), file.lastIndexOf("}") + 1)),
    );
  }
  const { guardarEntidades } = await import("../cloudflare/entidades.mjs");
  const db = {
    prepare: (sql) => ({
      bind: (json) => sql.replace("?", () => quote(json)) + ";",
    }),
  };
  const sql = [
    `INSERT OR IGNORE INTO store_settings(id,value,revision) VALUES('catalogo',${quote(JSON.stringify(c))},0);`,
    ...guardarEntidades(db, c),
    "INSERT OR IGNORE INTO store_settings(id,value) VALUES('catalogo-relacional-v6','true');",
  ];
  fs.mkdirSync(".runtime", { recursive: true });
  const file = path.resolve(
    ".runtime",
    "catalogo-" + crypto.randomUUID() + ".sql",
  );
  try {
    fs.writeFileSync(file, sql.join("\n"));
    run(["d1", "execute", "DB", destino, "--file", file]);
  } finally {
    fs.rmSync(file, { force: true });
  }
  console.log(
    "Catálogo y entidades preparados sin modificar cuentas, pedidos ni configuración existente.",
  );
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
