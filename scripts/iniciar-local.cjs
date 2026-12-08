const { spawn, spawnSync } = require("child_process");
const net = require("net");
const port = 8000,
  base = "http://localhost:" + port + "/";
function abrir() {
  if (process.env.LUJOSO_NO_BROWSER === "1") return;
  if (process.platform === "win32")
    spawn("cmd.exe", ["/d", "/c", "start", "", base], {
      stdio: "ignore",
      windowsHide: true,
    });
  else
    spawn(process.platform === "darwin" ? "open" : "xdg-open", [base], {
      stdio: "ignore",
    });
}
async function ocupado() {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.once("error", () => resolve(true));
    s.listen(port, "127.0.0.1", () => s.close(() => resolve(false)));
  });
}
(async () => {
  if (await ocupado()) {
    let esLujoso = false;
    try {
      const r = await fetch(base + "api/auth.php", {
        signal: AbortSignal.timeout(2000),
      });
      esLujoso = (await r.json()).app === "lujoso";
    } catch {}
    if (!esLujoso)
      throw new Error("El puerto 8000 está ocupado por otra aplicación.");
    console.log("Lujoso ya está corriendo en " + base);
    abrir();
    return;
  }
  const p = spawn(
    process.execPath,
    [
      "node_modules/wrangler/bin/wrangler.js",
      "dev",
      "--local",
      "--var",
      "LOCAL_AUTH:true",
      "--port",
      String(port),
    ],
    { stdio: "inherit", windowsHide: true },
  );
  const terminar = () => {
    if (process.platform === "win32")
      spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
      });
    else p.kill("SIGTERM");
  };
  process.once("SIGINT", terminar);
  process.once("SIGTERM", terminar);
  let exited = false;
  p.on("exit", (code) => {
    exited = true;
    process.exitCode = code || 0;
  });
  try {
    let listo = false;
    for (let n = 0; n < 150; n++) {
      if (exited) throw new Error("No se pudo iniciar el servidor.");
      await new Promise((r) => setTimeout(r, 200));
      try {
        const r = await fetch(base + "api/auth.php", {
          signal: AbortSignal.timeout(1000),
        });
        if (r.ok) {
          listo = true;
          break;
        }
      } catch {}
    }
    if (!listo) throw new Error("El servidor no respondió a tiempo.");
    console.log("Lujoso listo: " + base);
    abrir();
  } catch (e) {
    terminar();
    throw e;
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
