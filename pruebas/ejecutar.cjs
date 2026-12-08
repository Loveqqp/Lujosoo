const { spawn, spawnSync } = require("child_process"),
  fs = require("fs"),
  path = require("path"),
  crypto = require("crypto");
const raiz = path.resolve(__dirname, "..");
process.chdir(raiz);
let configPath;
const run = (args) =>
  new Promise((resolve, reject) => {
    const p = spawn(
      process.execPath,
      [
        "node_modules/wrangler/bin/wrangler.js",
        ...args,
        ...(configPath ? ["--config", configPath] : []),
      ],
      { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
    );
    let out = "";
    p.stdout.on("data", (b) => (out += b));
    p.stderr.on("data", (b) => (out += b));
    p.on("exit", (code) => (code ? reject(new Error(out)) : resolve(out)));
  });
(async () => {
  const state = path.join(raiz, ".runtime", "test-" + crypto.randomUUID());
  fs.mkdirSync(state, { recursive: true });
  let server;
  try {
    const proyecto = path.join(state, "proyecto");
    fs.mkdirSync(proyecto, { recursive: true });
    fs.cpSync("cloudflare", path.join(proyecto, "cloudflare"), {
      recursive: true,
    });
    fs.cpSync("dist", path.join(proyecto, "dist"), { recursive: true });
    const config = JSON.parse(fs.readFileSync("wrangler.jsonc", "utf8"));
    config.main = path.join(proyecto, "cloudflare/worker.mjs");
    config.assets.directory = path.join(proyecto, "dist");
    config.d1_databases[0].migrations_dir = path.join(
      proyecto,
      "cloudflare/migrations",
    );
    config.vars = { REGISTRO: "true" };
    config.observability = { enabled: false };
    configPath = path.join(proyecto, "wrangler.json");
    fs.writeFileSync(configPath, JSON.stringify(config));
    await run([
      "d1",
      "migrations",
      "apply",
      "DB",
      "--local",
      "--persist-to",
      state,
    ]);
    const { hashPassword } = await import("../cloudflare/password.mjs");
    const password = "Test-" + crypto.randomBytes(16).toString("hex"),
      hash = await hashPassword(password);
    const adminSql = path.join(state, "admin.sql");
    fs.writeFileSync(
      adminSql,
      `INSERT INTO users(id,usuario,nombre,clave_hash,rol,creado) VALUES('test-admin','Admin','Admin','${hash}','admin','${new Date().toISOString()}');`,
    );
    await run([
      "d1",
      "execute",
      "DB",
      "--local",
      "--persist-to",
      state,
      "--file",
      adminSql,
    ]);
    const port = 19000 + Math.floor(Math.random() * 5000),
      base = `http://127.0.0.1:${port}/`;
    server = spawn(
      process.execPath,
      [
        "node_modules/wrangler/bin/wrangler.js",
        "dev",
        "--local",
        "--var",
        "LOCAL_AUTH:true",
        "--port",
        String(port),
        "--persist-to",
        state,
        "--config",
        configPath,
      ],
      { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
    );
    let logs = "";
    server.stdout.on("data", (b) => (logs += b));
    server.stderr.on("data", (b) => (logs += b));
    let listo = false;
    for (let n = 0; n < 100; n++) {
      await new Promise((r) => setTimeout(r, 300));
      try {
        if ((await fetch(base + "api/auth.php")).ok) {
          listo = true;
          break;
        }
      } catch {}
    }
    if (!listo) throw new Error(logs);
    const sql = (q) =>
      run([
        "d1",
        "execute",
        "DB",
        "--local",
        "--persist-to",
        state,
        "--command",
        q,
      ]);
    let data;
    try {
      data = await require("./integral.cjs")(base, password, sql);
    } catch (e) {
      console.error(logs.slice(-8000));
      throw e;
    }
    if (!process.argv.includes("--sin-navegador"))
      await require("./navegador.cjs")(base, data);
    console.log(
      "Pruebas completas aprobadas. No se modificó la base de datos de la tienda.",
    );
  } finally {
    if (server) {
      if (process.platform === "win32")
        spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], {
          windowsHide: true,
          stdio: "ignore",
        });
      else server.kill();
    }
    if (path.dirname(state) === path.join(raiz, ".runtime")) {
      try {
        fs.rmSync(state, { recursive: true, force: true });
      } catch {}
    }
  }
})().catch((e) => {
  console.error(e.stack);
  process.exitCode = 1;
});
