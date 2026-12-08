/* ============================================================================
   PANEL · RESPALDO  ·  js/admin/respaldo.js   (#respaldo)
   ----------------------------------------------------------------------------
   · Descargar catálogo → archivo catalogo-inicial.js con TODO (categorías,
     listas, productos, textos y apariencia). Sirve de respaldo y para llevar
     los cambios del modo local a XAMPP u hosting.
   · Importar catálogo  → carga ese archivo (también acepta el formato viejo,
     versión 1) y REEMPLAZA el catálogo actual.
   · Modo local: volver al catálogo del archivo js/catalogo-inicial.js.
   ============================================================================ */
"use strict";

(() => {
  const I = n => Visual.icono(n);
  function dibujar(t){
    const modo = Almacen.modo;
    t.innerHTML = `<div class="adm-cabeza"><div><h1>Respaldo</h1><p>${esc(Almacen.TEXTO_MODO[modo])}</p></div></div>
      <div class="editor">
        <section class="bloque"><h2>Descargar catálogo</h2>
          <p class="ayuda-bloque">Baja un archivo con todo el catálogo. Guárdalo como respaldo o úsalo para llevar tus cambios a otra computadora u hosting.</p>
          <div class="acciones"><button class="btn primario" type="button" id="descargar">${I("respaldo")}Descargar catálogo</button></div>
          ${modo === "servidor" ? `<p class="ayuda">En XAMPP u hosting, cada vez que guardas también se actualiza solo el archivo <b>js/catalogo-inicial.js</b> y las fotos quedan en <b>uploads/</b>: copiar la carpeta completa lleva todo.</p>` : ""}
        </section>
        <section class="bloque"><h2>Importar catálogo</h2>
          <p class="ayuda-bloque">Carga un archivo descargado antes (también los del formato anterior). <b>Reemplaza todo el catálogo actual</b>, así que descarga un respaldo primero.</p>
          <div class="acciones"><button class="btn suave" type="button" id="elegirImportar">${I("respaldo")}Elegir archivo…</button><span class="ayuda" id="archivoImportar"></span></div>
          <div class="acciones" id="confirmarImportar" hidden><button class="btn peligro" type="button" id="importar">Reemplazar el catálogo</button></div>
        </section>
        ${modo === "local" ? `<section class="bloque"><h2>Volver al catálogo del archivo</h2>
          <p class="ayuda-bloque">Borra lo guardado en este navegador y vuelve a mostrar el catálogo de js/catalogo-inicial.js.</p>
          <div class="acciones"><button class="btn peligro" type="button" id="olvidar">Borrar cambios de este navegador</button></div></section>` : ""}
      </div>`;
    let pendiente = null;
    const selector = document.createElement("input");
    selector.type = "file"; selector.accept = ".js,.json,application/json,text/javascript"; selector.hidden = true;
    t.appendChild(selector);
    selector.addEventListener("change", () => {
      const f = selector.files && selector.files[0]; if (!f) return;
      const fr = new FileReader();
      fr.onload = () => {
        try {
          let txt = String(fr.result);
          const p = txt.indexOf("CATALOGO_INICIAL");
          if (p >= 0) txt = txt.slice(txt.indexOf("{", p), txt.lastIndexOf("}") + 1);
          const crudo = JSON.parse(txt);
          if (!crudo || typeof crudo !== "object" || !(Array.isArray(crudo.productos) || Array.isArray(crudo.sections))) throw new Error();
          const vista = Modelo.normalizar(Util.clone(crudo));
          pendiente = crudo;
          $("#archivoImportar").textContent = `${f.name}: ${Util.plural(vista.categorias.length, "categoría")}, ${Util.plural(vista.productos.length, "producto")}${crudo.sections ? " (formato anterior, se convierte solo)" : ""}.`;
          $("#confirmarImportar").hidden = false;
        } catch(e){ pendiente = null; $("#confirmarImportar").hidden = true; $("#archivoImportar").textContent = "Ese archivo no es un catálogo de Lujoso válido."; }
      };
      fr.readAsText(f);
    });
    t.addEventListener("click", async e => {
      if (e.target.closest("#descargar")) Almacen.descargar(Admin.cat);
      if (e.target.closest("#elegirImportar")){ selector.value = ""; selector.click(); }
      const imp = e.target.closest("#importar");
      if (imp && pendiente) Util.confirmar(imp, "¿Seguro? Toca otra vez", async () => { if (await Admin.guardar("importar", { catalogo: pendiente }, imp)){ pendiente = null; Admin.mostrar(); } });
      const ol = e.target.closest("#olvidar");
      if (ol) Util.confirmar(ol, "¿Borrar? Toca otra vez", () => { Almacen.olvidarLocal(); location.reload(); });
    });
  }
  Admin.vista("respaldo", { titulo: "Respaldo", icono: "respaldo", orden: 60, dibujar });
})();
