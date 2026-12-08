/* ============================================================================
   ENTRAR / CREAR CUENTA  ·  js/paginas/cuenta.js   (cuenta.html)
   ----------------------------------------------------------------------------
   · cuenta.html?tab=registro abre directo "Crear cuenta".
   · Después de entrar vuelve a ?volver=… (solo páginas de esta tienda);
     si no hay, el administrador va al panel y el cliente a su cuenta.
   · Validación en el navegador para avisar rápido; el servidor vuelve a
     validar todo (api/auth.php).
   ============================================================================ */
"use strict";

(async () => {
  Layout.iniciar("");
  Layout.titulo("Entrar");
  // Solo se permite volver a páginas de esta misma tienda (nunca a otro sitio)
  const volver = (v => /^(admin\/)?[\w-]+\.html(\?[^#]*)?$/.test(v) ? v : "")(Util.param("volver"));
  const destino = s => volver || (Sesion.esAdmin(s) ? "admin/index.html" : "perfil.html");

  const yo = await Sesion.actual();
  if (yo){ location.replace(destino(yo)); return; }
  Datos.categorias().then(r => { Layout.usarBase(r.base); }).catch(() => {});
  Datos.inicio().then(r => { $("#arteCuenta").innerHTML = Visual.mezclaSVG(r.cinta, 7); }).catch(() => {});

  const permitido = await Sesion.registroPermitido();
  $("#tabRegistro").hidden = !permitido;
  $("#modoCuenta").textContent = Almacen.modo === "servidor"
    ? "Tus datos se guardan de forma segura en el servidor."
    : "Modo sin servidor: las cuentas son de prueba y se guardan solo en este navegador.";

  function pestana(t){
    if (t === "registro" && !permitido) t = "entrar";
    $("#tabEntrar").setAttribute("aria-selected", String(t === "entrar"));
    $("#tabRegistro").setAttribute("aria-selected", String(t === "registro"));
    $("#formEntrar").hidden = t !== "entrar";
    $("#formRegistro").hidden = t !== "registro";
    $("#eError").textContent = ""; $("#rError").textContent = "";
    Layout.titulo(t === "entrar" ? "Entrar" : "Crear cuenta");
    setTimeout(() => $(t === "entrar" ? "#eUsuario" : "#rNombre").focus(), 30);
  }
  pestana(Util.param("tab") === "registro" ? "registro" : "entrar");
  $("#tabEntrar").addEventListener("click", () => pestana("entrar"));
  $("#tabRegistro").addEventListener("click", () => pestana("registro"));
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-ver]"); if (!b) return;
    const inp = document.getElementById(b.dataset.ver), ver = inp.type === "password";
    inp.type = ver ? "text" : "password"; b.textContent = ver ? "Ocultar" : "Mostrar";
  });

  function fallo(form, errorId, msg){
    $("#" + errorId).textContent = msg;
    form.classList.remove("sacudir"); void form.offsetWidth; form.classList.add("sacudir");
  }
  async function enviar(form, errorId, fn){
    const btn = form.querySelector("[type=submit]");
    btn.classList.add("cargando"); btn.disabled = true;
    try { const s = await fn(); Util.toast(`Hola, ${(s.n || s.u).split(" ")[0]}.`, "ok"); location.href = destino(s); }
    catch(err){ fallo(form, errorId, err.message); btn.classList.remove("cargando"); btn.disabled = false; }
  }
  $("#formEntrar").addEventListener("submit", e => {
    e.preventDefault();
    enviar(e.currentTarget, "eError", () => Sesion.entrar($("#eUsuario").value, $("#eClave").value));
  });
  $("#formRegistro").addEventListener("submit", e => {
    e.preventDefault();
    const f = e.currentTarget;
    if ($("#rClave").value !== $("#rClave2").value) return fallo(f, "rError", "Las contraseñas no coinciden.");
    enviar(f, "rError", () => Sesion.registrar($("#rNombre").value, $("#rUsuario").value, $("#rClave").value));
  });
})();
