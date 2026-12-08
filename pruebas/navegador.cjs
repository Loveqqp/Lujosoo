const { chromium } = require("@playwright/test"),
  assert = require("node:assert/strict"),
  fs = require("fs");
module.exports = async (base, data) => {
  let browser;
  const errores = [];
  try {
    const executablePath = [
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    ].find((p) => fs.existsSync(p));
    browser = await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
    });
    const context = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
      }),
      page = await context.newPage();
    page.on("pageerror", (e) =>
      errores.push({ message: e.message, name: e.name, stack: e.stack }),
    );
    page.on("dialog", (d) => d.accept());
    await page.goto(base + "cuenta.html");
    await page.locator("#eUsuario").fill("Admin");
    await page.locator("#eClave").fill(data.password);
    await page.locator("#formEntrar [type=submit]").click();
    await page.waitForURL("**/admin/index.html");
    await page.goto(base + "admin/index.html#diseno");
    await page
      .locator('[data-diseno="sitio.nombre"]')
      .fill("Diseño probado en Chrome");
    await page
      .getByRole("button", { name: "Guardar borrador", exact: true })
      .click();
    await page
      .locator("#estadoDiseno")
      .filter({ hasText: "Borrador guardado" })
      .waitFor();
    const frame = page.frameLocator("#previewDiseno");
    await frame
      .locator("[data-nombre-tienda]")
      .first()
      .filter({ hasText: "Diseño probado en Chrome" })
      .waitFor();
    await page
      .getByRole("button", { name: "Publicar cambios", exact: true })
      .click();
    await page
      .locator("#estadoDiseno")
      .filter({ hasText: "Editando a partir" })
      .waitFor();
    await page.goto(base + "admin/index.html#perfiles");
    await page.getByRole("heading", { name: "Mis perfiles" }).waitFor();
    await page.waitForTimeout(700);
    await page.screenshot({
      path: ".runtime/admin-escritorio.png",
      fullPage: true,
    });
    const zipCard = page
      .locator(".perfil-config")
      .filter({
        has: page.getByRole("heading", { name: "ZIP prueba", exact: true }),
      });
    await zipCard.locator("summary").click();
    const descarga = page.waitForEvent("download");
    await zipCard
      .getByRole("button", { name: "Descargar ZIP", exact: true })
      .click();
    const descargado = await descarga;
    await descargado.saveAs(".runtime/portatil-prueba.zip");
    const selector = page.waitForEvent("filechooser");
    await page
      .getByRole("button", { name: "Importar ZIP portable", exact: true })
      .click();
    await (await selector).setFiles(".runtime/portatil-prueba.zip");
    await page
      .getByRole("status")
      .filter({ hasText: "Perfil importado" })
      .waitFor();

    const card = page.locator(".perfil-config").filter({
      has: page.getByRole("heading", {
        name: "Configuración prueba",
        exact: true,
      }),
    });
    await card.locator("summary").click();
    await card.getByRole("link", { name: "Editar contenido y diseño" }).click();
    await page
      .getByRole("heading", { name: "Editar diseño del perfil" })
      .waitFor();
    await page
      .locator('[data-diseno="sitio.nombre"]')
      .fill("Perfil privado editado");
    await page
      .getByRole("button", { name: "Guardar en perfil", exact: true })
      .click();
    await page
      .locator("#estadoDiseno")
      .filter({ hasText: "Editando a partir" })
      .waitFor();
    await page.goto(base + "admin/index.html#promociones");
    await page
      .getByRole("button", { name: "Nueva promoción", exact: true })
      .click();
    await page.locator("#promoTitulo").fill("Promoción visual");
    await page.locator("#promoTipo").selectOption("porcentaje");
    await page.locator("#promoValor").fill("5");
    await page.locator("[name=promoProducto]").first().check();
    await page.locator("#promoActiva").check();
    await page
      .getByRole("button", { name: "Guardar promoción", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Promoción visual", exact: true })
      .waitFor();
    await page.goto(base + "admin/index.html#pedidos");
    await page.getByRole("heading", { name: "Pedidos", exact: true }).waitFor();
    await page
      .locator("[data-estado-pedido]")
      .first()
      .selectOption("preparacion");
    await page.waitForTimeout(400);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base + "admin/index.html#perfiles");
    await page.getByRole("heading", { name: "Mis perfiles" }).waitFor();
    await page.waitForTimeout(700);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    await page.screenshot({ path: ".runtime/admin-movil.png", fullPage: true });
    // Visita con un invitado nuevo y comprueba la fusión después de registrarse.
    const ctx2 = await browser.newContext({
        viewport: { width: 390, height: 844 },
      }),
      shop = await ctx2.newPage();
    shop.on("pageerror", (e) =>
      errores.push({ message: e.message, name: e.name, stack: e.stack }),
    );
    await shop.goto(base + "perfil.html");
    await shop
      .getByRole("heading", { name: "Invitado", exact: true })
      .waitFor();
    const resp = await shop.request.get(
      base + "api/catalogo.php?accion=inicio",
    );
    const catalog = (await resp.json()).respuesta;
    const producto = catalog.destacados.find(
      (p) => p.disponible && p.desde > 0,
    );
    assert.ok(producto);
    await shop.goto(base + "producto.html?id=" + producto.id);
    await shop.locator("#btnAgregar").click();
    await shop.reload();
    await shop.locator("#btnAgregar").waitFor();
    assert.ok(
      await shop.evaluate(
        () => JSON.parse(localStorage.getItem("lujoso-pedido")).length > 0,
      ),
    );
    await shop.goto(base + "cuenta.html?tab=registro");
    await shop.locator("#rNombre").fill("Cliente Chrome");
    await shop
      .locator("#rUsuario")
      .fill("chrome-" + Date.now() + "@example.test");
    await shop.locator("#rClave").fill("ClienteChrome123!");
    await shop.locator("#rClave2").fill("ClienteChrome123!");
    await shop.locator("#formRegistro [type=submit]").click();
    await shop.waitForURL(/\/perfil(?:\.html)?$/);
    await shop.locator("#formPerfil").waitFor();
    await shop.goto(base + "producto.html?id=" + producto.id);
    await shop.locator("#favProducto").click();
    await shop.locator("#favProducto[aria-pressed=true]").waitFor();
    await shop.goto(base + "perfil.html");
    await shop
      .locator("#favoritos .rejilla,#favoritos .tarjeta,#favoritos button")
      .first()
      .waitFor();
    await shop.goto(base + "carrito.html");
    await shop.locator("#pNombre").fill("Cliente Chrome");
    await shop.evaluate(() => {
      window.open = () => ({
        opener: null,
        location: { href: "" },
        close() {},
      });
    });
    await shop.locator("#enviarWhats").click();
    await shop
      .getByRole("status")
      .filter({ hasText: "Pedido guardado" })
      .waitFor();
    await shop.goto(base + "perfil.html");
    await shop
      .getByRole("button", { name: "Repetir con precios actuales" })
      .first()
      .waitFor();
    assert.equal(
      await shop.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    await shop.screenshot({
      path: ".runtime/cliente-movil.png",
      fullPage: true,
    });
    await shop.emulateMedia({ reducedMotion: "reduce" });
    await shop.goto(base);
    assert.ok(
      parseFloat(
        await shop
          .locator("body")
          .evaluate((e) => getComputedStyle(e).animationDuration),
      ) <= 0.00001,
    );
    assert.deepEqual(errores, []);
    console.log(
      "OK Chrome: editor y vista previa, publicación, edición privada de perfil, promociones, estados, móvil, invitado, registro, fusión, favoritos y WhatsApp sin envío real.",
    );
  } finally {
    await browser?.close();
  }
};
