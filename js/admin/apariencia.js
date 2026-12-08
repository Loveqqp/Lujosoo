/* ============================================================================
   PANEL · APARIENCIA  ·  js/admin/apariencia.js   (#apariencia)
   ----------------------------------------------------------------------------
   Nombre y lema de la tienda, imagen de portada (con su ajuste), fondo de la
   página, cómo se acomodan las fotos y si el fondo se mueve.
   ============================================================================ */
"use strict";

(() => {
  const I = n => Visual.icono(n);
  function dibujar(t){
    const b = Util.clone(Admin.cat.sitio);
    b.ajustes = { portada: b.portadaAjuste };
    const ruta = k => Modelo.ruta(b[k]) || Modelo.ruta((window.IMAGENES || {})[k]);
    const cajaPortada = () => Fotos.caja({ id: "portada", ruta: ruta("portada"), redonda: true, vista: ruta("portada") ? `<span class="sec-portada" style="display:block;width:100%;height:100%">${Visual.foto(ruta("portada"), { alt: "", ajuste: b.ajustes.portada })}</span>` : "", nombre: "portada", destino: "portada", texto: "Subir imagen de portada" });
    const cajaFondo = () => Fotos.caja({ id: "fondo", ruta: ruta("fondo"), nombre: "fondo", destino: "fondo", texto: "Subir fondo" });
    t.innerHTML = `<div class="adm-cabeza"><div><h1>Apariencia</h1><p>La imagen de portada, el fondo y el nombre de la tienda.</p></div></div>
      <form class="editor" id="formSitio" novalidate>
        <section class="bloque"><h2>Colores</h2><div class="fila-campos">${Admin.campo({etiqueta:"Color de botones y acentos",c:"colorPrincipal",tipo:"color",valor:b.colorPrincipal||"#d9ab3f"})}${Admin.campo({etiqueta:"Color de fondo",c:"colorFondo",tipo:"color",valor:b.colorFondo||"#0d2f1c"})}</div></section>
        <section class="bloque"><h2>Tienda</h2>
          <div class="fila-campos">${Admin.campo({ etiqueta: "Nombre de la tienda", c: "nombre", valor: b.nombre })}${Admin.campo({ etiqueta: "Lema", c: "lema", valor: b.lema, placeholder: "Una frase corta" })}</div>
        </section>
        <section class="bloque"><h2>Imagen de portada</h2><p class="ayuda-bloque">Se muestra en el círculo grande del inicio. Sin imagen, se dibujan los productos.</p>
          <div id="cajaPortada">${cajaPortada()}</div>
          <div id="quitarPortada">${b.portada ? `<button class="btn chico peligro" type="button" data-quitar="portada">${I("basura")}Quitar imagen subida</button>` : ""}</div>
          <div id="ajustePortada"></div>
        </section>
        <section class="bloque"><h2>Fondo de la página</h2>
          <div id="cajaFondo">${cajaFondo()}</div>
          <div id="quitarFondo">${b.fondo ? `<button class="btn chico peligro" type="button" data-quitar="fondo">${I("basura")}Quitar fondo subido</button>` : ""}</div>
          <div class="fila-campos">
            ${Admin.campo({ etiqueta: "Cómo se muestra", tipo: "select", c: "fondoModo", valor: (b.fondoModo || (window.IMAGENES || {}).fondoModo) === "cubrir" ? "cubrir" : "mosaico", opciones: [["mosaico", "Mosaico (se repite)"], ["cubrir", "Una sola imagen grande"]] })}
            ${Admin.campo({ etiqueta: "Encaje general de las fotos", tipo: "select", c: "ajuste", valor: Visual.encajeGeneral(), opciones: [["cover", "Llenar el recuadro"], ["contain", "Foto completa (PNG sin fondo)"]] })}
          </div>
          ${Admin.campo({ etiqueta: "Mover el fondo lentamente", tipo: "checkbox", c: "animarFondo", valor: b.animarFondo !== false, ayuda: "Apágalo si la página se siente lenta en computadoras viejas." })}
        </section>
        ${Admin.barraGuardar({ texto: "Guardar apariencia" })}
      </form>`;
    const form = $("#formSitio");
    const aj = Fotos.ajustador({ contenedor: $("#ajustePortada"), ruta: ruta("portada"), secciones: Fotos.SECCION_PORTADA, valores: b.ajustes, alCambiar(v){ b.portadaAjuste = v.portada; $("#cajaPortada").innerHTML = cajaPortada(); Visual.marcarCargadas(form); } });
    Admin.enlazar(form, b);
    Fotos.activar(form, {
      portada: r => { b.portada = r; delete b.ajustes.portada; delete b.portadaAjuste; aj.cambiarFoto(r); $("#cajaPortada").innerHTML = cajaPortada(); $("#quitarPortada").innerHTML = `<button class="btn chico peligro" type="button" data-quitar="portada">${I("basura")}Quitar imagen subida</button>`; Visual.marcarCargadas(form); },
      fondo: r => { b.fondo = r; $("#cajaFondo").innerHTML = cajaFondo(); $("#quitarFondo").innerHTML = `<button class="btn chico peligro" type="button" data-quitar="fondo">${I("basura")}Quitar fondo subido</button>`; Visual.marcarCargadas(form); }
    });
    form.addEventListener("click", async e => {
      const q = e.target.closest("[data-quitar]");
      if (q){
        b[q.dataset.quitar] = ""; Admin.marcarSucio(true); q.remove();
        if (q.dataset.quitar === "portada"){ delete b.ajustes.portada; delete b.portadaAjuste; aj.cambiarFoto(ruta("portada")); $("#cajaPortada").innerHTML = cajaPortada(); }
        else $("#cajaFondo").innerHTML = cajaFondo();
        Visual.marcarCargadas(form); return;
      }
      const a = e.target.closest("[data-accion]"); if (!a) return;
      if (a.dataset.accion === "cancelar"){ Admin.marcarSucio(false); Admin.mostrar(); }
      if (a.dataset.accion === "guardar"){
        const s = Util.clone(b); delete s.ajustes;
        if (await Admin.guardar("guardar_sitio", { sitio: s }, a)) Visual.usarSitio(Admin.cat.sitio);
      }
    });
  }
  Admin.vista("apariencia", { titulo: "Apariencia", icono: "imagen", orden: 50, dibujar });
})();
