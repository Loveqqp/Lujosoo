/* ============================================================================
   MODELO DEL CATÁLOGO  ·  js/core/modelo.js
   ----------------------------------------------------------------------------
   Define la FORMA de los datos de la tienda y todo lo que sirve para
   trabajar con ellos sin importar de dónde vengan (servidor o navegador).

   Depende de: js/core/utilidades.js

   ── FORMA DEL CATÁLOGO (versión 2) ─────────────────────────────────────────
   {
     version: 2,
     sitio:     { nombre, lema, portada, portadaAjuste, fondo, fondoModo, ajuste, animarFondo },
     contenido: { inicio, promociones[], ventajas[], nosotros, preguntas[], contacto, avisoPrecios, pie },
     categorias: [{
       id, nombre, descripcion, imagen, icono, activa, orden,
       respaldo:      "grano" | "inicial"   → qué dibujar si un producto no tiene foto
       etiquetaLista: "Línea"               → cómo se le dice a una lista de precios aquí
       info:          texto libre que se muestra en la página de la categoría
       atributos: [{ id, nombre, tipo: "texto"|"numero"|"opcion"|"sino",
                     opciones[], unidad, filtro: bool, tarjeta: bool }]
     }],
     listas: [{                               → listas de precio (antes "líneas")
       id, categoria, nombre, etiqueta, descripcion, unidad, orden,
       presentaciones: [{ id, cantidad, nombre }],       → 14g, 1 kg, "Pieza"…
       grupos: [{ id, nombre, precios: { idPresentacion: precio } }]
     }],
     productos: [{
       id, categoria, nombre, descripcion, imagen, galeria[], orden,
       activo, destacado, disponible,
       lista, grupo,                         → precio desde una lista (compartido por grupo)
       variantes: [{ id, nombre, precio, existencia }],  → o precio propio
       atributos: { idAtributo: valor },     → según la categoría
       extras: [{ nombre, valor }],          → características libres del producto
       dibujo: { pat, c1, c2, c3 } | null,   → dibujo de respaldo (granos)
       ajustes: { tarjeta, detalle, miniatura }          → zoom/mover/girar de la foto
     }]
   }

   ── CÓMO SE CALCULA EL PRECIO DE UN PRODUCTO ────────────────────────────────
   1. Si tiene "grupo": sus presentaciones y precios salen de la lista (todos los
      productos del mismo grupo cuestan lo mismo, como los frijoles de hoy).
   2. Si no: se usan sus "variantes" (precio propio por variante).
   3. Si no tiene ninguna: "Precio a consultar".
   Siempre se usa Modelo.variantesDe(); nunca calcules precios por tu cuenta.

   ── IMPORTANTE ──────────────────────────────────────────────────────────────
   · api/lib/modelo.php tiene las MISMAS reglas de validación (es la que manda
     en modo servidor). Si agregas un campo aquí, agrégalo también allá.
   · Modelo.resumen() define la forma de un producto en tarjetas, buscador y
     cinta. api/lib/consultas.php la replica; hay una prueba que compara ambas.
   ============================================================================ */
"use strict";

window.Modelo = (() => {
  const TIPOS_ATRIBUTO = ["texto", "numero", "opcion", "sino"];
  const PATRONES = ["liso", "manchas", "vetas", "bicolor"];
  const ICONOS = ["grano", "herramienta", "canasta", "limpieza", "caja", "hoja", "botella", "bolsa", "etiqueta", "estrella"];
  const SECCIONES_FOTO = ["tarjeta", "detalle", "miniatura"];

  /* ---------- Validadores pequeños ---------- */
  const txt = (v, max) => String(v ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, max);
  const txtLargo = (v, max) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, " ").trim().slice(0, max);
  const bool = (v, def) => typeof v === "boolean" ? v : (v === 1 || v === "1" ? true : v === 0 || v === "0" ? false : def);
  const entero = (v, def = 0) => { const n = Math.round(Number(v)); return isFinite(n) ? n : def; };
  const color = (v, d) => /^#[0-9a-f]{6}$/i.test(v || "") ? String(v).toLowerCase() : d;
  const idOk = v => /^[\w-]{1,40}$/.test(String(v || ""));
  /* Id limpio y único dentro de "usados". Si no sirve, se inventa uno con el prefijo. */
  function idUnico(v, pref, usados){
    let id = idOk(v) ? String(v) : "";
    if (!id || usados.has(id)) id = Util.uid(pref);
    while (usados.has(id)) id = Util.uid(pref);
    usados.add(id); return id;
  }

  /* Rutas de imagen permitidas: relativas (img/…, uploads/…), https://…,
     imágenes incrustadas (modo local) o blob: (fotos recién subidas en claude.ai). */
  function ruta(p){
    p = String(p || "").trim();
    if (!p) return "";
    if (/^blob:/.test(p)) return p;
    if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(p)) return p;
    if (/^https?:\/\/[^\s"'()<>\\]+$/i.test(p)) return p.slice(0, 500);
    if (/^[\w\-. /]+$/.test(p) && !p.includes("..") && !p.startsWith("/")) return p.slice(0, 255);
    return "";
  }

  /* Ajuste de una foto (zoom 0.5–3, mover ±60 %, girar ±180°, encaje). */
  function normAjuste(a){
    a = a || {};
    const n = (v, d) => (typeof v === "number" || typeof v === "string") && v !== "" && isFinite(+v) ? +v : d;
    return {
      z: Math.round(Util.clamp(n(a.z, 1), 0.5, 3) * 100) / 100,
      x: Math.round(Util.clamp(n(a.x, 0), -60, 60) * 10) / 10,
      y: Math.round(Util.clamp(n(a.y, 0), -60, 60) * 10) / 10,
      r: Math.round(Util.clamp(n(a.r, 0), -180, 180)),
      fit: a.fit === "cover" || a.fit === "contain" ? a.fit : ""
    };
  }
  const ajusteVacio = a => a.z === 1 && a.x === 0 && a.y === 0 && a.r === 0 && !a.fit;
  function ajusteONulo(a){ if (!a || typeof a !== "object") return null; const r = normAjuste(a); return ajusteVacio(r) ? null : r; }

  /* ---------- Contenido por defecto (textos de la portada) ----------
     Se usa cuando el catálogo no trae "contenido" (por ejemplo, uno viejo).
     El administrador cambia todo esto en Panel → Contenido. */
  const CONTENIDO_BASE = {
    inicio: {
      saludo: "Frijol mexicano seleccionado",
      titulo: "Frijol de grano entero, *limpio y de cosecha reciente*",
      texto: "Variedades de Zacatecas, Durango, Sinaloa, Oaxaca y más, en {listas} líneas de precio. Consulta cada frijol, su origen y su precio por peso.",
      botonPrincipal: "Ver catálogo",
      botonSecundario: "Ver precios"
    },
    promociones: [],
    ventajas: [
      { icono: "hoja", titulo: "Cosecha reciente", texto: "Grano de la última temporada. Se cuece parejo y más rápido." },
      { icono: "lupa", titulo: "Limpio a mano", texto: "Sin piedras ni grano quebrado. Solo enjuagar y remojar." },
      { icono: "caja", titulo: "Empaque con fecha", texto: "Cada bolsa lleva variedad, peso y fecha de empaque." },
      { icono: "camion", titulo: "Envío a todo México", texto: "Entrega local el mismo día o paquetería de 2 a 5 días." }
    ],
    nosotros: {
      titulo: "Una tienda chica que escoge grano por grano",
      parrafos: [
        "Lujoso empezó comprando directo a productores de temporal. Hoy seguimos igual: cada lote se criba, se limpia a mano y se empaca en bolsas selladas para que llegue sin humedad ni piedras.",
        "Manejamos presentaciones pequeñas para probar una variedad nueva sin comprar un costal, y tamaños grandes para la cocina de todos los días."
      ],
      pasos: [
        { titulo: "Compra directa", texto: "Trabajamos con productores de la misma región cada temporada." },
        { titulo: "Cribado y limpieza", texto: "Quitamos grano quebrado, tierra y piedras antes de empacar." },
        { titulo: "Empaque sellado", texto: "Bolsa con cierre y fecha de empaque." },
        { titulo: "Entrega", texto: "Envío local o paquetería a todo México." }
      ]
    },
    preguntas: [
      { pregunta: "¿Por qué cada línea tiene precios distintos?", respuesta: "Cada línea agrupa productos de calidad y producción parecida. Dentro de una línea, los que aparecen en la misma columna cuestan lo mismo." },
      { pregunta: "¿Puedo comprar desde la página?", respuesta: "Arma tu pedido con el botón “Agregar a mi pedido” y envíalo por WhatsApp o correo. Te confirmamos disponibilidad y entrega." }
    ],
    contacto: { titulo: "¿Te interesa algún producto?", mensaje: "Escríbenos y te decimos disponibilidad y tiempos de entrega.", whatsapp: "55 0000 0000", correo: "pedidos@lujoso.mx", horario: "Lunes a sábado, 9:00 a 19:00", direccion: "" },
    avisoPrecios: "Precios en pesos mexicanos (MXN), IVA incluido.",
    pie: "© 2026 Lujoso · Frijol mexicano seleccionado"
  };
  const ICONOS_VENTAJA = ["hoja", "lupa", "caja", "camion", "estrella", "escudo", "reloj", "corazon", "etiqueta", "grano"];

  /* ================================================================
     NORMALIZAR (dejar cada parte con la forma correcta)
     ================================================================ */
  function normSitio(s){
    s = s && typeof s === "object" ? s : {};
    const o = {
      nombre: txt(s.nombre, 60) || "Lujoso",
      colorPrincipal: /^#[0-9a-f]{6}$/i.test(s.colorPrincipal || "") ? s.colorPrincipal : "#d9ab3f",
      colorTexto: /^#[0-9a-f]{6}$/i.test(s.colorTexto || "") ? s.colorTexto : "#f1ead8",
      colorSuperficie: /^#[0-9a-f]{6}$/i.test(s.colorSuperficie || "") ? s.colorSuperficie : "#10301f",
      logo: ruta(s.logo),
      secciones: Array.isArray(s.secciones) ? s.secciones.filter(x=>["portada","cinta","categorias","promociones","destacados","ventajas","nosotros","preguntas","contacto"].includes(x.id)).map(x=>({id:x.id,visible:x.visible!==false})).slice(0,9) : [],
      colorFondo: /^#[0-9a-f]{6}$/i.test(s.colorFondo || "") ? s.colorFondo : "#0d2f1c",
      lema: txt(s.lema, 120),
      portada: ruta(s.portada), fondo: ruta(s.fondo),
      fondoModo: s.fondoModo === "cubrir" || s.fondoModo === "mosaico" ? s.fondoModo : "",
      ajuste: s.ajuste === "cover" || s.ajuste === "contain" ? s.ajuste : "",
      animarFondo: bool(s.animarFondo, true)
    };
    const pa = ajusteONulo(s.portadaAjuste); if (pa) o.portadaAjuste = pa;
    return o;
  }

  function normContenido(c){
    c = c && typeof c === "object" ? c : {};
    const B = CONTENIDO_BASE, arr = (v, max) => Array.isArray(v) ? v.slice(0, max).filter(x => x && typeof x === "object") : null;
    const ini = c.inicio && typeof c.inicio === "object" ? c.inicio : B.inicio;
    const nos = c.nosotros && typeof c.nosotros === "object" ? c.nosotros : B.nosotros;
    const con = c.contacto && typeof c.contacto === "object" ? c.contacto : B.contacto;
    return {
      inicio: { saludo: txt(ini.saludo, 120), titulo: txt(ini.titulo, 160), texto: txtLargo(ini.texto, 600), botonPrincipal: txt(ini.botonPrincipal, 40), botonSecundario: txt(ini.botonSecundario, 40) },
      promociones: (arr(c.promociones, 100) || B.promociones).map(p => ({
        id: idOk(p.id) ? p.id : Util.uid("promo"), titulo: txt(p.titulo, 80), texto: txtLargo(p.texto, 300), etiqueta: txt(p.etiqueta, 30),
        imagen: ruta(p.imagen), activa: bool(p.activa, true),
        productos: Array.isArray(p.productos) ? [...new Set(p.productos.filter(idOk))].slice(0,500) : [],
        descuentoTipo: ["porcentaje","fijo","precio"].includes(p.descuentoTipo) ? p.descuentoTipo : "",
        descuento: Util.precio(p.descuento),
        inicio: /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(p.inicio||"") ? p.inicio : "",
        fin: /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(p.fin||"") ? p.fin : "",
        prioridad: Math.max(0,Math.min(999,Math.round(Number(p.prioridad)||0))),
        ubicacion: p.ubicacion==="catalogo"?"catalogo":"inicio",
        enlace: { tipo: ["categoria", "producto", "url", "precios"].includes(p.enlace && p.enlace.tipo) ? p.enlace.tipo : "", valor: txt(p.enlace && p.enlace.valor, 300) }
      })).filter(p => p.titulo),
      ventajas: (arr(c.ventajas, 8) || B.ventajas).map(v => ({ icono: ICONOS_VENTAJA.includes(v.icono) ? v.icono : "estrella", titulo: txt(v.titulo, 60), texto: txtLargo(v.texto, 240) })).filter(v => v.titulo),
      nosotros: {
        titulo: txt(nos.titulo, 120),
        parrafos: (Array.isArray(nos.parrafos) ? nos.parrafos : []).slice(0, 6).map(p => txtLargo(p, 800)).filter(Boolean),
        pasos: (Array.isArray(nos.pasos) ? nos.pasos : []).slice(0, 8).filter(p => p && typeof p === "object").map(p => ({ titulo: txt(p.titulo, 60), texto: txtLargo(p.texto, 240) })).filter(p => p.titulo)
      },
      preguntas: (arr(c.preguntas, 30) || B.preguntas).map(p => ({ pregunta: txt(p.pregunta, 200), respuesta: txtLargo(p.respuesta, 1200) })).filter(p => p.pregunta),
      contacto: { titulo: txt(con.titulo, 120), mensaje: txt(con.mensaje, 200), whatsapp: txt(con.whatsapp, 30), correo: txt(con.correo, 120), horario: txt(con.horario, 120), direccion: txt(con.direccion, 200), facebook: /^https:\/\//.test(con.facebook||"")?txt(con.facebook,300):"", instagram: /^https:\/\//.test(con.instagram||"")?txt(con.instagram,300):"" },
      avisoPrecios: txt(c.avisoPrecios ?? B.avisoPrecios, 200),
      pie: txt(c.pie ?? B.pie, 200)
    };
  }

  function normAtributos(lista){
    const usados = new Set();
    return (Array.isArray(lista) ? lista : []).slice(0, 30).filter(a => a && typeof a === "object" && txt(a.nombre, 40)).map(a => {
      const tipo = TIPOS_ATRIBUTO.includes(a.tipo) ? a.tipo : "texto";
      const id = idUnico(/^[\w-]{1,30}$/.test(a.id || "") ? a.id : Util.slug(a.nombre, 30), "atr", usados);
      const o = { id, nombre: txt(a.nombre, 40), tipo, filtro: bool(a.filtro, false), tarjeta: bool(a.tarjeta, false) };
      if (tipo === "opcion") o.opciones = [...new Set((Array.isArray(a.opciones) ? a.opciones : String(a.opciones || "").split(",")).map(x => txt(x, 40)).filter(Boolean))].slice(0, 30);
      if (tipo === "numero") o.unidad = txt(a.unidad, 12);
      return o;
    });
  }

  function normCategoria(c, usados = new Set()){
    c = c && typeof c === "object" ? c : {};
    const nombre = txt(c.nombre, 80) || "Sin nombre";
    return {
      id: idUnico(idOk(c.id) ? c.id : Util.slug(nombre), "cat", usados),
      nombre, descripcion: txtLargo(c.descripcion, 500), imagen: ruta(c.imagen),
      icono: ICONOS.includes(c.icono) ? c.icono : "caja",
      activa: bool(c.activa, true), orden: entero(c.orden),
      respaldo: c.respaldo === "grano" ? "grano" : "inicial",
      etiquetaLista: txt(c.etiquetaLista, 30) || "Lista",
      info: txtLargo(c.info, 1000),
      atributos: normAtributos(c.atributos)
    };
  }

  function normLista(l, catIds, usadosGrupo = new Set(), usados = new Set()){
    l = l && typeof l === "object" ? l : {};
    const idsP = new Set();
    const presentaciones = (Array.isArray(l.presentaciones) ? l.presentaciones : []).slice(0, 20).filter(p => p && typeof p === "object").map(p => ({
      id: (() => { let id = /^[\w.-]{1,30}$/.test(String(p.id ?? "")) ? String(p.id) : Util.uid("p"); while (idsP.has(id)) id = Util.uid("p"); idsP.add(id); return id; })(),
      cantidad: Util.clamp(Math.round(Number(p.cantidad) * 1000) / 1000 || 0, 0, 1e9),
      nombre: txt(p.nombre, 40)
    })).filter(p => p.cantidad > 0 || p.nombre);
    return {
      id: idUnico(l.id, "lista", usados),
      categoria: catIds.has(l.categoria) ? l.categoria : "",
      nombre: txt(l.nombre, 80) || "Sin nombre", etiqueta: txt(l.etiqueta, 80), descripcion: txtLargo(l.descripcion, 500),
      unidad: txt(l.unidad, 12), orden: entero(l.orden),
      presentaciones,
      grupos: (Array.isArray(l.grupos) ? l.grupos : []).slice(0, 30).filter(g => g && typeof g === "object").map(g => {
        const precios = {};
        presentaciones.forEach(p => { precios[p.id] = Util.precio(g.precios && g.precios[p.id]); });
        return { id: idUnico(g.id, "g", usadosGrupo), nombre: txt(g.nombre, 40), precios };
      })
    };
  }

  function normProducto(p, ctx, usados = new Set()){
    p = p && typeof p === "object" ? p : {};
    const cat = ctx.categorias.get(p.categoria) || null;
    const o = {
      id: idUnico(idOk(p.id) ? p.id : Util.slug(p.nombre), "prod", usados),
      categoria: cat ? cat.id : "",
      nombre: txt(p.nombre, 120),
      descripcion: txtLargo(p.descripcion, 2000),
      imagen: ruta(p.imagen),
      galeria: (Array.isArray(p.galeria) ? p.galeria : []).map(ruta).filter(Boolean).slice(0, 12),
      orden: entero(p.orden),
      activo: bool(p.activo, true), destacado: bool(p.destacado, false), disponible: bool(p.disponible, true),
      lista: "", grupo: "", variantes: [], atributos: {}, extras: [], dibujo: null
    };
    // Precio por lista: el grupo debe existir y la lista debe ser de la misma categoría
    const g = ctx.grupos.get(p.grupo);
    if (g && g.lista.categoria === o.categoria){ o.lista = g.lista.id; o.grupo = p.grupo; }
    else {
      const ids = new Set();
      o.variantes = (Array.isArray(p.variantes) ? p.variantes : []).slice(0, 50).filter(v => v && typeof v === "object" && txt(v.nombre, 80)).map(v => ({
        id: (() => { let id = /^[\w.-]{1,30}$/.test(String(v.id ?? "")) ? String(v.id) : Util.uid("v"); while (ids.has(id)) id = Util.uid("v"); ids.add(id); return id; })(),
        nombre: txt(v.nombre, 80), precio: Util.precio(v.precio), existencia: Util.enteroONulo(v.existencia)
      }));
    }
    // Atributos: solo los que define la categoría, con el tipo correcto
    const vals = p.atributos && typeof p.atributos === "object" ? p.atributos : {};
    (cat ? cat.atributos : []).forEach(a => {
      const v = vals[a.id];
      if (v === undefined || v === null || v === "") return;
      if (a.tipo === "numero"){ const n = Number(v); if (isFinite(n)) o.atributos[a.id] = n; }
      else if (a.tipo === "sino") o.atributos[a.id] = bool(v, false);
      else { const s = a.tipo === "opcion" ? txt(v, 80) : txtLargo(v, 300); if (s) o.atributos[a.id] = s; }
    });
    o.extras = (Array.isArray(p.extras) ? p.extras : []).slice(0, 30).filter(e => e && typeof e === "object")
      .map(e => ({ nombre: txt(e.nombre, 40), valor: txtLargo(e.valor, 300) })).filter(e => e.nombre && e.valor);
    if (p.dibujo && typeof p.dibujo === "object"){
      const d = p.dibujo;
      o.dibujo = { pat: PATRONES.includes(d.pat) ? d.pat : "liso", c1: color(d.c1, "#b98a55"), c2: color(d.c2, "#e2c08e"), c3: color(d.c3, "#4a2a16") };
    }
    const aj = {};
    SECCIONES_FOTO.forEach(s => { const a = ajusteONulo(p.ajustes && p.ajustes[s]); if (a) aj[s] = a; });
    if (Object.keys(aj).length) o.ajustes = aj;
    return o;
  }

  /* Deja un catálogo completo con la forma correcta. Acepta la versión 1 (vieja). */
  function normalizar(c){
    if (!c || typeof c !== "object") c = {};
    if (!Array.isArray(c.categorias) && Array.isArray(c.sections)) c = migrarV1(c);
    const usados = new Set();
    const categorias = (Array.isArray(c.categorias) ? c.categorias : []).slice(0, 200).map(x => normCategoria(x, usados));
    const catIds = new Set(categorias.map(x => x.id));
    const usadosL = new Set(), usadosG = new Set();
    const listas = (Array.isArray(c.listas) ? c.listas : []).slice(0, 500).map(l => normLista(l, catIds, usadosG, usadosL)).filter(l => l.categoria);
    const ctx = contexto({ categorias, listas });
    const usadosP = new Set();
    const productos = (Array.isArray(c.productos) ? c.productos : []).slice(0, 20000).map(p => normProducto(p, ctx, usadosP)).filter(p => p.nombre && p.categoria);
    return { version: 2, sitio: normSitio(c.sitio), contenido: normContenido(c.contenido), categorias, listas, productos };
  }

  /* Mapas para buscar rápido: categorías, listas y grupos por id. */
  function contexto(c){
    const categorias = new Map(c.categorias.map(x => [x.id, x]));
    const listas = new Map(), grupos = new Map();
    c.listas.forEach(l => { listas.set(l.id, l); l.grupos.forEach((g, i) => grupos.set(g.id, { g, lista: l, i })); });
    return { categorias, listas, grupos };
  }

  /* ================================================================
     MIGRACIÓN: catálogo versión 1 (líneas → grupos → frijoles) → versión 2
     El mismo proceso existe en api/lib/modelo.php (migrar_v1) para la base
     de datos. Se usa con catálogos viejos guardados en el navegador o
     importados desde un archivo antiguo.
     ================================================================ */
  function migrarV1(v){
    const site = v.site && typeof v.site === "object" ? v.site : {};
    const secciones = Array.isArray(v.sections) ? v.sections : [];
    const cat = {
      id: "frijoles", nombre: "Frijoles", icono: "grano", activa: true, orden: 0,
      descripcion: "Frijol mexicano seleccionado, por línea de precio. Consulta el origen y el precio por peso de cada variedad.",
      respaldo: "grano", etiquetaLista: "Línea", info: "",
      atributos: [
        { id: "origen", nombre: "Origen", tipo: "texto", tarjeta: true, filtro: false },
        { id: "tamano", nombre: "Tamaño", tipo: "opcion", opciones: ["Chico", "Mediano", "Grande"], filtro: true, tarjeta: false },
        { id: "coccion", nombre: "Cocción", tipo: "texto", filtro: false, tarjeta: false },
        { id: "uso", nombre: "Ideal para", tipo: "texto", filtro: false, tarjeta: false }
      ]
    };
    const listas = [], productos = [];
    let orden = 0;
    secciones.forEach((s, si) => {
      const pesos = Array.isArray(s.weights) && s.weights.length ? s.weights : [14, 28, 112, 224];
      listas.push({
        id: s.id, categoria: "frijoles", nombre: s.name, etiqueta: s.tag || "", descripcion: s.desc || "", unidad: "g", orden: si,
        presentaciones: pesos.map(w => ({ id: String(w), cantidad: Number(w), nombre: "" })),
        grupos: (s.groups || []).map(g => ({ id: g.id, nombre: "", precios: Object.fromEntries(pesos.map((w, i) => [String(w), Util.precio((g.prices || [])[i])])) }))
      });
      (s.groups || []).forEach(g => (g.beans || []).forEach(b => {
        productos.push({
          id: b.id, categoria: "frijoles", nombre: b.name, descripcion: b.desc || "", imagen: b.img || "", galeria: [], orden: orden++,
          activo: true, destacado: false, disponible: true, lista: s.id, grupo: g.id, variantes: [],
          atributos: { origen: b.origin || "", tamano: b.size || "", coccion: b.cook || "", uso: b.use || "" },
          extras: [], dibujo: { pat: b.pat, c1: b.c1, c2: b.c2, c3: b.c3 }, ajustes: b.ajustes
        });
      }));
    });
    return {
      version: 2,
      sitio: { nombre: "Lujoso", lema: "Frijol mexicano seleccionado", portada: site.portada, portadaAjuste: site.portadaAjuste, fondo: site.fondo, fondoModo: site.fondoModo, ajuste: site.ajuste, animarFondo: true },
      contenido: v.contenido,
      categorias: [cat], listas, productos
    };
  }

  /* ================================================================
     CONSULTAS SOBRE UN CATÁLOGO YA NORMALIZADO
     ================================================================ */
  const cacheCtx = new WeakMap();
  /* Índice del catálogo (se calcula una vez por catálogo y se reutiliza). */
  function indice(c){
    let x = cacheCtx.get(c);
    if (x) return x;
    x = contexto(c);
    x.productos = new Map(c.productos.map(p => [p.id, p]));
    // Productos visibles por grupo (para "mismo precio que" y columnas de precio)
    x.porGrupo = new Map();
    c.productos.forEach(p => { if (p.grupo && visible(c, p, x)){ if (!x.porGrupo.has(p.grupo)) x.porGrupo.set(p.grupo, []); x.porGrupo.get(p.grupo).push(p); } });
    x.porGrupo.forEach(l => l.sort(porOrden));
    cacheCtx.set(c, x);
    return x;
  }
  /* Un producto se ve en la tienda si él y su categoría están activos. */
  function visible(c, p, x){ const cat = (x || indice(c)).categorias.get(p.categoria); return !!(p.activo && cat && cat.activa); }
  /* Orden de productos/categorías: campo "orden", luego nombre sin acentos, luego id.
     Se compara el texto normalizado (no localeCompare) para que el servidor PHP
     ordene exactamente igual (ver cmp_orden en api/lib/consultas.php). */
  const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  const porOrden = (a, b) => (a.orden - b.orden) || cmp(Util.norm(a.nombre), Util.norm(b.nombre)) || cmp(a.id, b.id);

  const letra = i => String.fromCharCode(65 + i);
  /* "14g", "1 kg", "Pieza"… */
  function etiquetaPresentacion(p, unidad){
    if (p.nombre) return p.nombre;
    const u = unidad || "";
    const n = String(p.cantidad);
    return !u ? n : (u.length <= 2 ? n + u : n + " " + u);
  }

  /* Presentaciones con su precio para un producto.
     → [{ id, nombre, cantidad, precio, existencia, ahorro }]
     ahorro = % que se ahorra por unidad frente a la presentación más chica. */
  function variantesBase(c, p){
    const x = indice(c);
    const gi = p.grupo && x.grupos.get(p.grupo);
    if (gi){
      const l = gi.lista, pres = l.presentaciones;
      const conCant = pres.filter(v => v.cantidad > 0 && (gi.g.precios[v.id] || 0) > 0);
      const base = conCant.length ? conCant.reduce((a, b) => a.cantidad <= b.cantidad ? a : b) : null;
      const porUnidad = base ? gi.g.precios[base.id] / base.cantidad : 0;
      return pres.map(v => {
        const precio = gi.g.precios[v.id] || 0;
        // Se redondea primero a 6 decimales para que JS y todas las versiones de PHP den el mismo entero (52.4999999 → 53)
        const ahorro = base && v.cantidad > base.cantidad && precio > 0 && porUnidad > 0 ? Math.round(Math.round((1 - (precio / v.cantidad) / porUnidad) * 100 * 1e6) / 1e6) : 0;
        return { id: v.id, nombre: etiquetaPresentacion(v, l.unidad), cantidad: v.cantidad, precio, existencia: null, ahorro: ahorro > 0 ? ahorro : 0 };
      });
    }
    return (p.variantes || []).map(v => ({ id: v.id, nombre: v.nombre, cantidad: 0, precio: v.precio, existencia: v.existencia, ahorro: 0 }));
  }
  function promocionVigente(p,ahora=Date.now()){
    return p.activa && (!p.inicio || Date.parse(p.inicio+"-06:00")<=ahora) && (!p.fin || Date.parse(p.fin+"-06:00")>=ahora);
  }
  function variantesDe(c,p){
    const promos=c.contenido.promociones.filter(x=>promocionVigente(x)&&x.productos.includes(p.id));
    return variantesBase(c,p).map(v=>{
      let centavos=Math.round(v.precio*100);
      for(const promo of promos){let nuevo=centavos;
        if(promo.descuentoTipo==="porcentaje")nuevo=Math.round(v.precio*100*(1-Math.min(100,promo.descuento)/100));
        if(promo.descuentoTipo==="fijo")nuevo=Math.max(0,Math.round((v.precio-promo.descuento)*100));
        if(promo.descuentoTipo==="precio")nuevo=Math.round(promo.descuento*100);
        centavos=Math.min(centavos,nuevo);
      }
      return {...v,precio:centavos/100,precioOriginal:v.precio,promocion:centavos<Math.round(v.precio*100)};
    });
  }
  /* Precio más bajo (> 0) del producto, o null si no tiene precio. */
  function desde(c, p){ const ps = variantesDe(c, p).filter(v=>v.precio>0||v.promocion).map(v => v.precio); return ps.length ? Math.min(...ps) : null; }

  /* Nombre de la columna de precio del producto: "Precio B" (solo si su lista
     tiene más de una columna con productos visibles), si no "". */
  function nombreGrupo(c, p){
    const x = indice(c), gi = p.grupo && x.grupos.get(p.grupo);
    if (!gi) return "";
    if (gi.g.nombre) return gi.g.nombre;
    const conProductos = gi.lista.grupos.filter(g => (x.porGrupo.get(g.id) || []).length);
    return conProductos.length > 1 ? "Precio " + letra(Math.max(0, conProductos.indexOf(gi.g))) : "";
  }

  /* Texto de un atributo para mostrar: números con unidad, sí/no. */
  function valorAtributo(a, v){
    if (a.tipo === "sino") return v ? "Sí" : "No";
    if (a.tipo === "numero") return String(v) + (a.unidad ? " " + a.unidad : "");
    return String(v);
  }
  /* Atributos con valor de un producto → [{ id, nombre, valor }]. soloTarjeta: los marcados "tarjeta". */
  function atributosDe(cat, p, soloTarjeta){
    if (!cat) return [];
    return cat.atributos.filter(a => (!soloTarjeta || a.tarjeta) && p.atributos[a.id] !== undefined && p.atributos[a.id] !== "")
      .map(a => ({ id: a.id, nombre: a.nombre, valor: valorAtributo(a, p.atributos[a.id]) }));
  }

  /* Texto donde busca el buscador (mismo criterio que la columna "busqueda" del servidor). */
  function textoBusqueda(c, p){
    const x = indice(c), cat = x.categorias.get(p.categoria), l = p.lista && x.listas.get(p.lista);
    return Util.norm([p.nombre, cat && cat.nombre, l && l.nombre, l && l.etiqueta, p.descripcion,
      ...atributosDe(cat, p).map(a => a.valor), ...p.extras.map(e => e.nombre + " " + e.valor), ...(p.variantes || []).map(v => v.nombre)].filter(Boolean).join(" "));
  }

  /* Forma "resumida" de un producto: la que usan tarjetas, buscador, cinta y relacionados.
     ⚠ api/lib/consultas.php (producto_resumen) debe devolver exactamente lo mismo. */
  function resumen(c, p){
    const x = indice(c), cat = x.categorias.get(p.categoria), l = p.lista ? x.listas.get(p.lista) : null;
    return {
      id: p.id, nombre: p.nombre, descripcion: p.descripcion,
      categoria: p.categoria, categoriaNombre: cat ? cat.nombre : "", respaldo: cat ? cat.respaldo : "inicial",
      imagen: p.imagen, dibujo: p.dibujo, ajustes: p.ajustes || null,
      lista: l ? l.id : "", listaNombre: l ? l.nombre : "", grupo: p.grupo || "", precioNombre: nombreGrupo(c, p),
      desde: desde(c, p), disponible: p.disponible, destacado: p.destacado,
      tarjeta: atributosDe(cat, p, true).map(a => ({ nombre: a.nombre, valor: a.valor }))
    };
  }

  /* ================================================================
     OPERACIONES DEL ADMINISTRADOR (modo local y claude.ai)
     En modo servidor las hace api/admin.php con las mismas reglas.
     Cada una recibe el catálogo, lo modifica y lo regresa normalizado.
     ================================================================ */
  /* Id legible y libre para algo NUEVO: "Martillo Truper" → "martillo-truper" (o "-2", "-3"… si ya existe).
     Mismo criterio que id_libre() en api/lib/modelo.php. */
  function idLibre(nombre, pref, usados){
    const base = Util.slug(nombre) || pref;
    let id = base, n = 2;
    while (usados.has(id)) id = base.slice(0, 36) + "-" + n++;
    return id;
  }
  /* Guarda (crea o reemplaza) un elemento en una colección del catálogo. */
  function upsert(c, col, x, nuevo, pref){
    if (nuevo){
      x.id = idLibre(x.nombre, pref, new Set(c[col].map(o => o.id)));
      if (!x.orden) x.orden = c[col].reduce((m, o) => Math.max(m, o.orden + 1), 0);
      c[col].push(x);
    } else {
      const i = c[col].findIndex(o => o.id === x.id);
      if (i < 0) throw new Error("Ese elemento ya no existe. Recarga el panel.");
      c[col][i] = x;
    }
    return x.id;
  }
  const ops = {
    guardarCategoria(c, cat, nueva){ const id = upsert(c, "categorias", cat, nueva, "categoria"); return { catalogo: normalizar(c), id }; },
    eliminarCategoria(c, id){
      const n = c.productos.filter(p => p.categoria === id).length;
      if (n) throw new Error(`Esta categoría tiene ${Util.plural(n, "producto")}. Muévelos a otra categoría o elimínalos primero.`);
      c.categorias = c.categorias.filter(x => x.id !== id);
      c.listas = c.listas.filter(l => l.categoria !== id);
      return { catalogo: normalizar(c) };
    },
    ordenar(c, col, ids){
      const pos = new Map(ids.map((id, i) => [id, i]));
      c[col].forEach(x => { if (pos.has(x.id)) x.orden = pos.get(x.id); });
      return { catalogo: normalizar(c) };
    },
    /* Al normalizar, los productos cuyo grupo ya no existe quedan sin precio. */
    guardarLista(c, l, nueva){
      if (!nueva){ const vieja = c.listas.find(x => x.id === l.id); if (vieja) l.categoria = vieja.categoria; }
      const id = upsert(c, "listas", l, nueva, "lista"); return { catalogo: normalizar(c), id };
    },
    eliminarLista(c, id){ c.listas = c.listas.filter(l => l.id !== id); return { catalogo: normalizar(c) }; },
    guardarProducto(c, p, nuevo){
      if (!String(p.nombre || "").trim()) throw new Error("Escribe el nombre del producto.");
      if (!c.categorias.some(x => x.id === p.categoria)) throw new Error("Elige una categoría para el producto.");
      const id = upsert(c, "productos", p, nuevo, "producto"); return { catalogo: normalizar(c), id };
    },
    eliminarProducto(c, id){ c.productos = c.productos.filter(p => p.id !== id); return { catalogo: normalizar(c) }; },
    guardarContenido(c, contenido){ c.contenido = contenido; return { catalogo: normalizar(c) }; },
    guardarSitio(c, sitio){ c.sitio = sitio; return { catalogo: normalizar(c) }; },
    importar(c, nuevo){ return { catalogo: normalizar(nuevo) }; }
  };

  return {
    TIPOS_ATRIBUTO, PATRONES, ICONOS, ICONOS_VENTAJA, SECCIONES_FOTO, CONTENIDO_BASE,
    ruta, normAjuste, ajusteONulo, ajusteVacio,
    normalizar, normSitio, normContenido, normCategoria, normLista, normProducto, normAtributos, migrarV1,
    promocionVigente, indice, visible, porOrden, cmp, letra, etiquetaPresentacion, variantesDe, desde, nombreGrupo, valorAtributo, atributosDe, textoBusqueda, resumen,
    idLibre, ops
  };
})();
