/* ============================================================================
   PORTADA  ·  js/paginas/inicio.js   (index.html)
   ----------------------------------------------------------------------------
   Pide Datos.inicio() y llena cada sección de la portada. Las secciones sin
   contenido (sin promociones, sin preguntas…) se ocultan solas.

   Textos del encabezado de la portada (Panel → Contenido → Portada):
     · *texto entre asteriscos* en el título se muestra en dorado.
     · {productos}, {categorias} y {listas} se cambian por el número real
       ({listas} con letra si es de 0 a 10: "seis").
   ============================================================================ */
"use strict";

(async () => {
  Layout.iniciar("inicio");
  $("#gridCategorias").innerHTML = Tarjetas.esqueletos(3, "categoria");
  $("#gridDestacados").innerHTML = Tarjetas.esqueletos(4);

  let r;
  try { r = await Datos.inicio(); }
  catch(e){ $("#gridCategorias").innerHTML = Tarjetas.error(e.message); $("#gridDestacados").innerHTML = ""; return; }
  Layout.usarBase(r.base);
  Layout.titulo("");
  Layout.aviso(r.aviso);
  const { sitio, contenido } = r.base;

  /* ---------- Portada ---------- */
  const PALABRAS = ["cero", "una", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez"];
  const poner = t => String(t || "")
    .replace(/\{productos\}/g, r.cifras.productos).replace(/\{categorias\}/g, r.cifras.categorias)
    .replace(/\{listas\}/g, PALABRAS[r.cifras.listas] || r.cifras.listas);
  const ini = contenido.inicio;
  $("#saludo").textContent = poner(ini.saludo) || sitio.lema;
  $("#titulo").innerHTML = esc(poner(ini.titulo) || sitio.nombre).replace(/\*([^*]+)\*/g, "<em>$1</em>");
  $("#intro").textContent = poner(ini.texto);
  if (ini.botonPrincipal) $("#btnPrincipal").textContent = ini.botonPrincipal;
  if (ini.botonSecundario) $("#btnSecundario").textContent = ini.botonSecundario;
  const cifras = [[r.cifras.productos, r.cifras.productos === 1 ? "producto" : "productos"]];
  if (r.cifras.categorias > 1) cifras.push([r.cifras.categorias, "categorías"]);
  else if (r.cifras.listas) cifras.push([r.cifras.listas, r.cifras.listas === 1 ? "lista de precios" : "listas de precio"]);
  if (r.cifras.rango) cifras.push([r.cifras.rango, "presentaciones"]);
  $("#cifras").innerHTML = cifras.map(([n, t]) => `<div><dt>${t}</dt><dd>${esc(n)}</dd></div>`).join("");

  const portada = Visual.imgSitio("portada");
  const mezcla = () => Visual.mezclaSVG(r.cinta) || `<span class="tc-icono" style="width:100%;height:100%;border:0">${Visual.icono((r.categorias[0] || {}).icono || "tienda")}</span>`;
  $("#arte").innerHTML = portada
    ? `<div class="foto-portada sec-portada">${Visual.foto(portada, { alt: "", ajuste: sitio.portadaAjuste, prioridad: true, respaldo: mezcla })}</div>`
    : mezcla();

  /* ---------- Cinta ---------- */
  if (r.cinta.length){
    const item = (p, oculto) => `<a href="${Tarjetas.url.producto(p.id)}"${oculto ? ' tabindex="-1" aria-hidden="true"' : ""}>${Visual.miniatura(p)}${esc(p.nombre)} <small>${esc(p.listaNombre || p.categoriaNombre)}</small></a>`;
    const pista = $("#cintaPista");
    pista.innerHTML = r.cinta.map(p => item(p, false)).join("") + r.cinta.map(p => item(p, true)).join("");
    pista.style.setProperty("--dur", Math.max(30, r.cinta.length * 3.2) + "s");
    $("#cinta").hidden = false;
  }

  /* ---------- Categorías ---------- */
  $("#gridCategorias").innerHTML = r.categorias.length
    ? r.categorias.map(Tarjetas.categoria).join("")
    : Tarjetas.vacio({ icono: "tienda", titulo: "Todavía no hay categorías", texto: "El administrador puede crearlas en Panel → Categorías." });

  /* ---------- Promociones ---------- */
  function enlacePromo(e){
    if (!e || !e.valor && e.tipo !== "precios") return "";
    if (e.tipo === "categoria") return Tarjetas.url.categoria(e.valor);
    if (e.tipo === "producto") return Tarjetas.url.producto(e.valor);
    if (e.tipo === "precios") return "precios.html" + (e.valor ? "?categoria=" + encodeURIComponent(e.valor) : "");
    if (e.tipo === "url" && /^(https?:\/\/|[\w-]+\.html)/i.test(e.valor)) return e.valor;
    return "";
  }
  if (r.promociones.length){
    $("#listaPromos").innerHTML = r.promociones.map(p => {
      const href = enlacePromo(p.enlace), tag = href ? "a" : "div";
      const img = Modelo.ruta(p.imagen);
      return `<${tag} class="promo"${href ? ` href="${esc(href)}"` : ""}>
        ${img ? `<span class="promo-img">${Visual.foto(img, { alt: "" })}</span>` : `<span class="promo-etiqueta">${esc(p.etiqueta || "%")}</span>`}
        <div><h3>${esc(p.titulo)}</h3>${p.texto ? `<p>${esc(p.texto)}</p>` : ""}${href ? `<span class="ir">Ver promoción ${Visual.icono("flecha")}</span>` : ""}</div>
      </${tag}>`;
    }).join("");
    $("#promociones").hidden = false;
  }

  /* ---------- Destacados ---------- */
  $("#gridDestacados").innerHTML = r.destacados.length
    ? r.destacados.map((p, i) => Tarjetas.producto(p, { i })).join("")
    : Tarjetas.vacio({ icono: "estrella", titulo: "Aún no hay productos", texto: "Cuando se agreguen productos aparecerán aquí." });
  if (!r.destacados.some(p => p.destacado)) $("#tDestacados").textContent = "Algunos de nuestros productos";

  /* ---------- Ventajas, nosotros y preguntas ---------- */
  if (contenido.ventajas.length){
    $("#tVentajas").textContent = `Por qué elegir ${sitio.nombre}`;
    $("#listaVentajas").innerHTML = contenido.ventajas.map(v => `<div>${Visual.icono(v.icono)}<h3>${esc(v.titulo)}</h3><p>${esc(v.texto)}</p></div>`).join("");
    $("#ventajas").hidden = false;
  }
  const nos = contenido.nosotros;
  if (nos.titulo || nos.parrafos.length){
    $("#nosTitulo").textContent = nos.titulo;
    $("#nosCuerpo").innerHTML = nos.parrafos.map(p => `<p>${esc(p)}</p>`).join("");
    $("#nosPasos").innerHTML = nos.pasos.map(p => `<li><div><h3>${esc(p.titulo)}</h3><p>${esc(p.texto)}</p></div></li>`).join("");
    $("#nosPasos").hidden = !nos.pasos.length;
    $("#nosotros").hidden = false;
  }
  if (contenido.preguntas.length){
    $("#listaPreguntas").innerHTML = contenido.preguntas.map((p, i) => `<details${i === 0 ? " open" : ""}><summary>${esc(p.pregunta)}</summary><p>${esc(p.respuesta)}</p></details>`).join("");
    $("#preguntas").hidden = false;
  }

  /* ---------- Contacto ---------- */
  const c = contenido.contacto;
  const wa = Pedido.whatsapp(c.whatsapp, `Hola ${sitio.nombre}, quiero información sobre sus productos.`);
  const fila = (icono, titulo, valor, copiar) => valor ? `<div><dt>${Visual.icono(icono)}${titulo}</dt><dd><span>${esc(valor)}</span>${copiar ? `<button class="btn chico suave" type="button" data-copiar="${esc(valor)}" aria-label="Copiar ${esc(titulo)}">Copiar</button>` : ""}</dd></div>` : "";
  $("#cajaContacto").innerHTML = `<div>
      <h2 id="tContacto">${esc(c.titulo || "Contacto")}</h2>
      ${c.mensaje ? `<p>${esc(c.mensaje)}</p>` : ""}
      <div class="acciones">
        ${wa ? `<a class="btn primario grande" href="${esc(wa)}" target="_blank" rel="noopener">${Visual.icono("whatsapp")}Escribir por WhatsApp</a>` : ""}
        ${c.correo ? `<a class="btn secundario grande" href="mailto:${esc(c.correo)}">${Visual.icono("correo")}Enviar correo</a>` : ""}
      </div>
    </div>
    <dl class="datos-contacto">${fila("whatsapp", "WhatsApp", c.whatsapp, true)}${fila("correo", "Correo", c.correo, true)}${fila("reloj", "Horario", c.horario)}${fila("ubicacion", "Dirección", c.direccion)}</dl>`;
  $("#cajaContacto").addEventListener("click", e => {
    const b = e.target.closest("[data-copiar]"); if (!b) return;
    navigator.clipboard.writeText(b.dataset.copiar).then(() => { b.textContent = "Copiado"; setTimeout(() => b.textContent = "Copiar", 2000); }, () => Util.toast("No se pudo copiar. Selecciona el texto y cópialo a mano."));
  });

  const main=$("#contenido");const seccionPortada=main.querySelector(".portada");if(seccionPortada)seccionPortada.id="portada";
  for(const sec of sitio.secciones||[]){const el=document.getElementById(sec.id);if(el&&el.parentElement===main){if(!sec.visible)el.hidden=true;main.append(el);}}
  Visual.marcarCargadas();
  if (location.hash){ const el = document.getElementById(location.hash.slice(1)); if (el) el.scrollIntoView(); }
})();
