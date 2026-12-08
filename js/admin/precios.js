/* ============================================================================
   PANEL · PRECIOS  ·  js/admin/precios.js   (#precios/{categoria}?lista=…)
   ----------------------------------------------------------------------------
   Aquí se editan las LISTAS DE PRECIO de cada categoría (lo que antes eran las
   "líneas" de los frijoles) y los precios propios de los productos.

   Una lista tiene:
     · PRESENTACIONES (filas): cantidad + unidad (14 g, 1 kg) o un nombre
       ("Pieza", "Caja con 12"). Agregar/quitar/ordenar.
     · COLUMNAS de precio (grupos): cada columna tiene un precio por
       presentación. Los productos de la misma columna cuestan lo mismo.
   Al guardar se guarda la lista completa y, si moviste productos de columna,
   también esos productos.

   Si quitas una columna que tiene productos, esos productos quedan "sin
   precio" (el panel lo avisa en Resumen) hasta que les asignes otra.
   ============================================================================ */
"use strict";

(() => {
  const I = n => Visual.icono(n);

  function dibujar(t, r){
    const c = Admin.cat;
    const cats = [...c.categorias].sort(Modelo.porOrden);
    if (!cats.length){ t.innerHTML = Tarjetas.vacio({ icono: "etiqueta", titulo: "Primero crea una categoría", accion: { href: "admin/index.html#categorias/nueva", txt: "Nueva categoría" } }); return; }
    const catId = cats.some(x => x.id === r[0]) ? r[0] : cats[0].id;
    const cat = cats.find(x => x.id === catId);
    const listas = c.listas.filter(l => l.categoria === catId).sort(Modelo.porOrden);
    const pedida = r.q.get("lista");
    const nueva = pedida === "nueva";
    const listaId = nueva ? "" : (listas.some(l => l.id === pedida) ? pedida : (listas[0] && listas[0].id) || "");
    const irA = (cid, lid) => `admin/index.html#precios/${encodeURIComponent(cid)}${lid ? "?lista=" + encodeURIComponent(lid) : ""}`;

    t.innerHTML = `<div class="adm-cabeza"><div><h1>Precios</h1><p>Elige la categoría y la ${esc(cat.etiquetaLista.toLowerCase())} que quieres cambiar. Los cambios se ven en la tienda al guardar.</p></div>
        <div class="acciones"><a class="btn suave" href="precios.html?categoria=${encodeURIComponent(catId)}" target="_blank" rel="noopener">${I("ojo")}Ver en la tienda</a><a class="btn primario" href="${irA(catId, "nueva")}">${I("mas")}Nueva ${esc(cat.etiquetaLista.toLowerCase())}</a></div></div>
      ${cats.length > 1 ? `<div class="pastillas" style="margin-bottom:16px">${cats.map(x => `<a class="pastilla" href="${irA(x.id)}" aria-pressed="${x.id === catId}"${x.id === catId ? ' aria-current="page"' : ""}>${esc(x.nombre)}</a>`).join("")}</div>` : ""}
      ${listas.length ? `<div class="pestanas-lista" style="margin-bottom:16px">${listas.map(l => `<a href="${irA(catId, l.id)}" aria-selected="${l.id === listaId}"${l.id === listaId ? ' aria-current="page"' : ""}><span class="lp-tn">${esc(l.nombre)}</span><span class="lp-ts">${Util.plural(c.productos.filter(p => p.lista === l.id).length, "producto")}</span></a>`).join("")}</div>` : ""}
      <div id="editorLista"></div>
      <div id="preciosPropios" style="margin-top:28px"></div>`;

    // Dos editores en la misma pantalla (la lista y los precios propios): cada uno sabe si el otro
    // tiene cambios, para que guardar uno no borre lo que escribiste en el otro.
    const estado = { listaSucia: false, propios: new Map() };
    if (nueva || listaId) editorLista($("#editorLista"), cat, nueva ? null : listas.find(l => l.id === listaId), irA, estado);
    else $("#editorLista").innerHTML = Tarjetas.vacio({ icono: "lista", titulo: `${cat.nombre} todavía no tiene ${cat.etiquetaLista.toLowerCase()}s de precio`, texto: "Crea una si varios productos comparten precio. Si cada producto tiene su propio precio, ponlo al editar el producto.", accion: { href: irA(catId, "nueva"), txt: `Nueva ${cat.etiquetaLista.toLowerCase()}` } });
    propios($("#preciosPropios"), cat, estado);
  }

  /* ---------- Editor de una lista ---------- */
  function editorLista(cont, cat, original, irA, estado){
    const c = Admin.cat, nueva = !original;
    const l = original ? Util.clone(original) : { categoria: cat.id, nombre: "", etiqueta: "", descripcion: "", unidad: "g", presentaciones: [{ id: Util.uid("p"), cantidad: 1, nombre: "" }], grupos: [{ id: Util.uid("g"), nombre: "", precios: {} }] };
    const movs = {};   // idProducto → nuevo idGrupo ("" = sin precio)
    const grupoDe = p => p.id in movs ? movs[p.id] : p.grupo;
    const productosDe = gid => c.productos.filter(p => p.categoria === cat.id && grupoDe(p) === gid).sort(Modelo.porOrden);
    const sinColumna = () => c.productos.filter(p => p.categoria === cat.id && (p.id in movs ? !movs[p.id] : (p.lista === l.id && !l.grupos.some(g => g.id === p.grupo))));

    function presentacionesHTML(){
      return `<div class="filas">${l.presentaciones.map((p, i) => `<div class="fila presentacion">
          ${Admin.campo({ etiqueta: `Cantidad${l.unidad ? " (" + l.unidad + ")" : ""}`, tipo: "number", c: `presentaciones.${i}.cantidad`, valor: p.cantidad || "", min: 0 })}
          ${Admin.campo({ etiqueta: "Nombre (opcional)", c: `presentaciones.${i}.nombre`, valor: p.nombre, placeholder: Modelo.etiquetaPresentacion({ cantidad: p.cantidad || 0 }, l.unidad) })}
          ${Admin.accionesFila("presentaciones", i, l.presentaciones.length, { quitar: "Quitar presentación" })}</div>`).join("")}</div>
        ${Admin.botonAgregar("presentacion", "Agregar presentación", l.presentaciones.length, 20)}`;
    }
    function gruposHTML(){
      const opciones = [...l.grupos.map((g, i) => [g.id, g.nombre || "Precio " + Modelo.letra(i)]), ["", "Sin precio"]];
      return `<div class="grupos-precio">${l.grupos.map((g, gi) => {
        const ps = productosDe(g.id);
        return `<div class="grupo-precio">
          <div class="gp-cabeza"><b>${esc(g.nombre || "Precio " + Modelo.letra(gi))}</b>
            <button class="btn chico peligro" type="button" data-quitar-grupo="${gi}">${I("basura")}Quitar</button></div>
          ${Admin.campo({ etiqueta: "Nombre de la columna (opcional)", c: `grupos.${gi}.nombre`, valor: g.nombre, placeholder: "Precio " + Modelo.letra(gi) })}
          <div class="precios-grid">${l.presentaciones.map(p => `<label>${esc(Modelo.etiquetaPresentacion(p, l.unidad) || "—")}<span class="con-signo"><input type="number" inputmode="decimal" min="0" step="any" data-precio-g="${gi}" data-precio-p="${esc(p.id)}" value="${g.precios[p.id] || ""}" placeholder="0"></span></label>`).join("")}</div>
          <div><p class="ayuda" style="margin-bottom:6px">${ps.length ? Util.plural(ps.length, "producto") + " en esta columna" : "Sin productos. Asígnalos desde aquí o al editar cada producto."}</p>
          <ul class="lista-mini">${ps.map(p => `<li>${Visual.miniatura(Object.assign({}, p, { respaldo: cat.respaldo }))}<a href="admin/index.html#productos/editar/${encodeURIComponent(p.id)}">${esc(p.nombre)}</a>
            <select data-mover="${esc(p.id)}" aria-label="Mover ${esc(p.nombre)} a otra columna">${opciones.map(([v, txt]) => `<option value="${esc(v)}"${v === g.id ? " selected" : ""}>${esc(v === g.id ? "Aquí" : "Mover a " + txt)}</option>`).join("")}</select></li>`).join("")}</ul></div>
        </div>`;
      }).join("")}</div>
      ${Admin.botonAgregar("grupo", "Agregar columna de precio", l.grupos.length, 30)}
      ${sinColumna().length ? `<div class="aviso error">${I("alerta")}<div><b>${Util.plural(sinColumna().length, "producto")} quedarán sin precio:</b> ${sinColumna().map(p => esc(p.nombre)).join(", ")}. Asígnales una columna antes de guardar o después, al editar cada producto.</div></div>` : ""}`;
    }

    cont.innerHTML = `<form class="editor" id="formLista" novalidate style="max-width:none">
      <section class="bloque"><h2>${nueva ? "Nueva " + esc(cat.etiquetaLista.toLowerCase()) : esc(l.nombre)}</h2>
        <div class="fila-campos">${Admin.campo({ etiqueta: "Nombre", c: "nombre", valor: l.nombre, requerido: true, placeholder: "Ej. Exterior, Mayoreo, Clavos" })}
          ${Admin.campo({ etiqueta: "Etiqueta corta (opcional)", c: "etiqueta", valor: l.etiqueta, placeholder: "Ej. Uso diario" })}
          ${Admin.campo({ etiqueta: "Unidad de las cantidades", c: "unidad", valor: l.unidad, placeholder: "g, kg, ml, piezas…", ayuda: "Se escribe junto a cada cantidad: 14g, 1 kg." })}</div>
        ${Admin.campo({ etiqueta: "Descripción (opcional)", tipo: "textarea", c: "descripcion", valor: l.descripcion, filas: 2 })}
      </section>
      <section class="bloque"><h2>Presentaciones</h2><p class="ayuda-bloque">Las filas de la tabla de precios. Pon una cantidad (14, 28, 1…) o un nombre (“Pieza”, “Caja con 12”).</p>
        <div id="presentaciones">${presentacionesHTML()}</div></section>
      <section class="bloque"><h2>Columnas de precio</h2><p class="ayuda-bloque">Los productos de una misma columna cuestan lo mismo. Escribe el precio de cada presentación (en pesos; admite centavos).</p>
        <div id="grupos">${gruposHTML()}</div></section>
      ${Admin.barraGuardar({ texto: nueva ? "Crear lista" : "Guardar precios", eliminar: nueva ? "" : "Eliminar lista" })}
    </form>`;
    const form = $("#formLista");
    const refrescar = () => { $("#presentaciones").innerHTML = presentacionesHTML(); $("#grupos").innerHTML = gruposHTML(); Visual.marcarCargadas(form); };
    const marcarLista = () => { estado.listaSucia = true; };
    form.addEventListener("input", marcarLista);
    form.addEventListener("change", marcarLista);
    form.addEventListener("click", e => { if (e.target.closest("[data-fila],[data-agregar],[data-quitar-grupo]")) marcarLista(); }, true);
    Admin.enlazar(form, l, (ruta, el, tipo) => {
      // Se actualizan solo las etiquetas afectadas, para no perder el lugar donde estás escribiendo
      if (tipo !== "change") return;
      if (ruta === "unidad") refrescar();
      else if (/^presentaciones\./.test(ruta)){ $("#grupos").innerHTML = gruposHTML(); Visual.marcarCargadas(form); }
      else { const m = ruta.match(/^grupos\.(\d+)\.nombre$/); if (m) $$(".gp-cabeza b", form)[+m[1]].textContent = l.grupos[+m[1]].nombre || "Precio " + Modelo.letra(+m[1]); }
    });
    form.addEventListener("input", e => {
      const el = e.target; if (el.dataset.precioG === undefined) return;
      l.grupos[+el.dataset.precioG].precios[el.dataset.precioP] = Util.precio(el.value);
      Admin.marcarSucio(true);
    });
    form.addEventListener("change", e => {
      const el = e.target; if (!el.dataset.mover) return;
      movs[el.dataset.mover] = el.value; Admin.marcarSucio(true); $("#grupos").innerHTML = gruposHTML(); Visual.marcarCargadas(form);
    });
    form.addEventListener("click", async e => {
      const f = e.target.closest("[data-fila]");
      if (f && Admin.moverFila(l, f)){ refrescar(); return; }
      const ag = e.target.closest("[data-agregar]");
      if (ag){
        Admin.marcarSucio(true);
        if (ag.dataset.agregar === "presentacion"){ const ult = l.presentaciones[l.presentaciones.length - 1]; l.presentaciones.push({ id: Util.uid("p"), cantidad: ult && ult.cantidad ? ult.cantidad * 2 : "", nombre: "" }); }
        if (ag.dataset.agregar === "grupo"){ const ult = l.grupos[l.grupos.length - 1]; l.grupos.push({ id: Util.uid("g"), nombre: "", precios: ult ? Util.clone(ult.precios) : {} }); }
        refrescar(); return;
      }
      const qg = e.target.closest("[data-quitar-grupo]");
      if (qg){
        const gi = +qg.dataset.quitarGrupo, n = productosDe(l.grupos[gi].id).length;
        const gid = l.grupos[gi].id;
        // Los productos que se habían movido a esta columna también quedan "sin precio" (y se avisa)
        const quitar = () => { l.grupos.splice(gi, 1); for (const pid in movs) if (movs[pid] === gid) movs[pid] = ""; Admin.marcarSucio(true); refrescar(); };
        if (n) Util.confirmar(qg, `¿Quitar? ${n} quedan sin precio`, quitar); else quitar();
        return;
      }
      const a = e.target.closest("[data-accion]"); if (!a) return;
      if (a.dataset.accion === "cancelar"){
        if (estado.propios.size && !confirm("También se descartarán los cambios de “Productos con precio propio”. ¿Continuar?")) return;
        Admin.marcarSucio(false); Admin.mostrar();
      }
      if (a.dataset.accion === "eliminar"){
        const n = c.productos.filter(p => p.lista === l.id).length;
        Util.confirmar(a, n ? `¿Eliminar? ${n} quedan sin precio` : "¿Eliminar? Toca otra vez", async () => { if (await Admin.guardar("eliminar_lista", { id: l.id }, a)) Admin.ir(`precios/${encodeURIComponent(cat.id)}`); });
      }
      if (a.dataset.accion === "guardar"){
        if (!String(l.nombre).trim()){ Admin.errorForm("Escribe el nombre de la lista."); return; }
        l.presentaciones = l.presentaciones.filter(p => Number(p.cantidad) > 0 || String(p.nombre).trim());
        if (!l.presentaciones.length){ Admin.errorForm("Agrega al menos una presentación con cantidad o nombre."); refrescar(); return; }
        const r = await Admin.guardar("guardar_lista", { lista: l, nueva }, a);
        if (!r) return;
        // Productos que cambiaron de columna
        const ids = Object.keys(movs).filter(pid => movs[pid] !== (c.productos.find(p => p.id === pid) || {}).grupo);
        for (const pid of ids){
          const p = Util.clone(Admin.cat.productos.find(x => x.id === pid)); if (!p) continue;
          p.grupo = movs[pid]; p.lista = movs[pid] ? r.id : "";
          if (!await Admin.guardar("guardar_producto", { producto: p }, a)) return;
        }
        // Si también cambiaste precios propios abajo, se guardan en el mismo paso (si no, se perderían al redibujar)
        for (const p of estado.propios.values()) if (!await Admin.guardar("guardar_producto", { producto: p }, a)) return;
        estado.propios.clear(); estado.listaSucia = false;
        Admin.ir(`precios/${encodeURIComponent(cat.id)}?lista=${encodeURIComponent(r.id)}`);
        if (!nueva) Admin.mostrar();
      }
    });
  }

  /* ---------- Productos con precio propio de esta categoría ---------- */
  function propios(cont, cat, estado){
    const c = Admin.cat;
    const ps = c.productos.filter(p => p.categoria === cat.id && !p.grupo && p.variantes.length).sort(Modelo.porOrden);
    const sinPrecio = c.productos.filter(p => p.categoria === cat.id && !p.grupo && !p.variantes.length);
    if (!ps.length && !sinPrecio.length){ cont.innerHTML = ""; return; }
    const cambios = estado.propios;   // idProducto → copia editada (compartido con el editor de la lista)
    cont.innerHTML = `<section class="bloque"><h2>Productos con precio propio</h2>
      <p class="ayuda-bloque">Cambia aquí los precios y existencias de varios productos a la vez. Para agregar o quitar variantes, edita el producto.</p>
      ${ps.length ? `<div class="tabla-desliza-adm"><table class="tabla-adm"><thead><tr><th>Producto</th><th>Variante</th><th>Precio</th><th>Existencia</th></tr></thead><tbody>
        ${ps.map(p => p.variantes.map((v, i) => `<tr>${i === 0 ? `<td rowspan="${p.variantes.length}" class="nombre"><a href="admin/index.html#productos/editar/${encodeURIComponent(p.id)}"><b>${esc(p.nombre)}</b></a></td>` : ""}
          <td>${esc(v.nombre)}</td>
          <td><span class="con-signo"><input type="number" inputmode="decimal" min="0" step="any" data-pp="${esc(p.id)}" data-vi="${i}" data-k="precio" value="${v.precio}" aria-label="Precio de ${esc(p.nombre)} ${esc(v.nombre)}" style="max-width:140px"></span></td>
          <td><input type="number" min="0" step="1" data-pp="${esc(p.id)}" data-vi="${i}" data-k="existencia" value="${v.existencia ?? ""}" placeholder="Sin control" aria-label="Existencia de ${esc(p.nombre)} ${esc(v.nombre)}" style="max-width:130px"></td></tr>`).join("")).join("")}
      </tbody></table></div>
      <div class="acciones"><button class="btn primario" type="button" id="guardarPropios" disabled>${I("check")}Guardar precios</button><span class="ayuda" id="nCambios"></span></div>` : ""}
      ${sinPrecio.length ? `<div class="aviso error">${I("alerta")}<div><b>Sin precio:</b> ${sinPrecio.map(p => `<a href="admin/index.html#productos/editar/${encodeURIComponent(p.id)}">${esc(p.nombre)}</a>`).join(", ")}.</div></div>` : ""}
    </section>`;
    cont.addEventListener("input", e => {
      const el = e.target; if (!el.dataset.pp) return;
      const p = cambios.get(el.dataset.pp) || Util.clone(c.productos.find(x => x.id === el.dataset.pp));
      p.variantes[+el.dataset.vi][el.dataset.k] = el.dataset.k === "precio" ? Util.precio(el.value) : Util.enteroONulo(el.value);
      cambios.set(p.id, p);
      $("#guardarPropios").disabled = false; $("#nCambios").textContent = Util.plural(cambios.size, "producto") + " con cambios";
      Admin.marcarSucio(true);
    });
    cont.addEventListener("click", async e => {
      const b = e.target.closest("#guardarPropios"); if (!b) return;
      if (estado.listaSucia){ Util.toast("Primero guarda o cancela los cambios de la lista de arriba; si no, se perderían.", "error"); return; }
      for (const p of cambios.values()) if (!await Admin.guardar("guardar_producto", { producto: p }, b)) return;
      cambios.clear(); Admin.mostrar();
    });
  }

  Admin.vista("precios", { titulo: "Precios", icono: "lista", orden: 30, dibujar });
})();
