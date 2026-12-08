/* ============================================================================
   MI CUENTA  ·  js/paginas/perfil.js   (perfil.html)
   ----------------------------------------------------------------------------
   Datos del usuario, cambio de contraseña, accesos rápidos y cerrar sesión.
   Sin sesión abierta manda a cuenta.html.
   ============================================================================ */
"use strict";

(async () => {
  Layout.iniciar("");
  Layout.titulo("Mi cuenta");
  const s = await Sesion.actual();
  if (!s){ location.replace("cuenta.html?volver=perfil.html"); return; }
  Datos.categorias().then(r => Layout.usarBase(r.base)).catch(() => {});
  const admin = Sesion.esAdmin(s), nombre = s.n || s.u;
  const piezas = Pedido.piezas();

  $("#perfil").innerHTML = `<div class="perfil">
    <div class="caja">
      <div class="quien"><span class="avatar${admin ? " admin" : ""}">${esc(nombre.charAt(0).toUpperCase())}</span><div><h2>${esc(nombre)}</h2><p class="apagado">@${esc(s.u)} · ${admin ? "Administrador" : "Cliente"}</p></div></div>
      <div class="acciones">
        ${admin ? `<a class="btn primario" href="admin/index.html">${Visual.icono("panel")}Panel de administración</a>` : ""}
        <a class="btn suave" href="carrito.html">${Visual.icono("bolsa")}Mi pedido${piezas ? ` (${piezas})` : ""}</a>
        <button class="btn peligro" type="button" id="salir">${Visual.icono("salir")}Cerrar sesión</button>
      </div>
      ${Almacen.modo !== "servidor" ? `<div class="aviso">${Visual.icono("alerta")}<p>Estás en modo sin servidor: esta cuenta es de prueba y solo existe en este navegador.</p></div>` : ""}
    </div>
    <form class="caja" id="formClave" novalidate>
      <h2>Cambiar contraseña</h2>
      <div class="campo"><label for="cActual">Contraseña actual</label><div class="clave"><input id="cActual" type="password" autocomplete="current-password" required><button type="button" data-ver="cActual">Mostrar</button></div></div>
      <div class="campo"><label for="cNueva">Contraseña nueva</label><div class="clave"><input id="cNueva" type="password" autocomplete="new-password" required aria-describedby="cAyuda"><button type="button" data-ver="cNueva">Mostrar</button></div><p class="ayuda" id="cAyuda">Mínimo 6 caracteres.</p></div>
      <div class="campo"><label for="cNueva2">Confirmar contraseña nueva</label><input id="cNueva2" type="password" autocomplete="new-password" required></div>
      <p class="error-campo" id="cError" role="alert"></p>
      <div><button class="btn primario" type="submit">Guardar contraseña</button></div>
    </form>
  </div>`;

  document.addEventListener("click", async e => {
    const v = e.target.closest("[data-ver]");
    if (v){ const i = document.getElementById(v.dataset.ver), ver = i.type === "password"; i.type = ver ? "text" : "password"; v.textContent = ver ? "Ocultar" : "Mostrar"; }
    if (e.target.closest("#salir")){ await Sesion.salir(); location.href = "index.html"; }
  });
  $("#formClave").addEventListener("submit", async e => {
    e.preventDefault();
    const form = e.currentTarget, err = $("#cError"), btn = form.querySelector("[type=submit]");
    err.textContent = "";
    if ($("#cNueva").value !== $("#cNueva2").value){ err.textContent = "Las contraseñas nuevas no coinciden."; return; }
    btn.classList.add("cargando"); btn.disabled = true;
    try {
      await Sesion.cambiarClave($("#cActual").value, $("#cNueva").value);
      form.reset();
      Util.toast("Contraseña cambiada.", "ok");
    } catch(x){ err.textContent = x.message; }
    finally { btn.classList.remove("cargando"); btn.disabled = false; }
  });
})();
