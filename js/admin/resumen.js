/* ============================================================================
   PANEL · RESUMEN  ·  js/admin/resumen.js   (admin/index.html#resumen)
   ----------------------------------------------------------------------------
   Primera pantalla del panel: cuántos productos y categorías hay, qué falta
   por arreglar (productos sin precio o sin foto, categorías vacías) y
   accesos rápidos a lo más común.
   ============================================================================ */
"use strict";

Admin.vista("resumen", {
  titulo: "Resumen", icono: "casa", orden: 0,
  dibujar(t){
    const c = Admin.cat, I = n => Visual.icono(n);
    const visibles = c.productos.filter(p => Modelo.visible(c, p)).length;
    const sinPrecio = c.productos.filter(p => Modelo.desde(c, p) === null);
    const sinFoto = c.productos.filter(p => !Visual.fotoDe(p));
    const vacias = c.categorias.filter(x => !c.productos.some(p => p.categoria === x.id));
    const destacados = c.productos.filter(p => p.destacado).length;
    const pendientes = [
      ...sinPrecio.slice(0, 8).map(p => `<li>${I("alerta")} <a href="admin/index.html#productos/editar/${encodeURIComponent(p.id)}">${esc(p.nombre)}</a> no tiene precio (se muestra “Precio a consultar”).</li>`),
      ...(sinPrecio.length > 8 ? [`<li>…y ${sinPrecio.length - 8} más sin precio.</li>`] : []),
      ...vacias.map(x => `<li>${I("alerta")} La categoría <a href="admin/index.html#categorias/editar/${encodeURIComponent(x.id)}">${esc(x.nombre)}</a> no tiene productos todavía.</li>`),
      ...(!destacados && c.productos.length ? [`<li>${I("estrella")} No has marcado productos destacados: la portada muestra los primeros del catálogo. <a href="admin/index.html#productos">Marcar destacados</a></li>`] : [])
    ];
    t.innerHTML = `<div class="adm-cabeza"><div><h1>Hola, ${esc((Admin.usuario.n || Admin.usuario.u).split(" ")[0])}</h1><p>${esc(Almacen.TEXTO_MODO[Almacen.modo])}</p></div>
        <a class="btn suave" href="index.html" target="_blank" rel="noopener">${I("tienda")}Ver la tienda</a></div>
      <div class="tarjetas-resumen">
        <a class="tarjeta-resumen" href="admin/index.html#productos"><b class="num">${c.productos.length}</b><span>productos (${visibles} visibles)</span></a>
        <a class="tarjeta-resumen" href="admin/index.html#categorias"><b class="num">${c.categorias.length}</b><span>categorías</span></a>
        <a class="tarjeta-resumen" href="admin/index.html#precios"><b class="num">${c.listas.length}</b><span>listas de precio</span></a>
        <a class="tarjeta-resumen" href="admin/index.html#productos?estado=destacados"><b class="num">${destacados}</b><span>destacados</span></a>
        <a class="tarjeta-resumen" href="admin/index.html#productos?estado=sin-foto"><b class="num">${sinFoto.length}</b><span>sin foto</span></a>
      </div>
      <div class="editor">
        ${Admin.usuario.ci ? `<div class="aviso error">${I("alerta")}<div><b>Todavía usas la contraseña inicial.</b> Cualquiera que la conozca podría entrar al panel. <a href="perfil.html">Cámbiala en Mi cuenta</a>.</div></div>` : ""}
        <section class="bloque"><h2>¿Qué quieres hacer?</h2>
          <div class="accesos">
            <a class="btn primario" href="admin/index.html#productos/nuevo">${I("mas")}Agregar un producto</a>
            <a class="btn suave" href="admin/index.html#precios">${I("lista")}Cambiar precios</a>
            <a class="btn suave" href="admin/index.html#categorias/nueva">${I("etiqueta")}Crear una categoría</a>
            <a class="btn suave" href="admin/index.html#contenido">${I("texto")}Cambiar textos y promociones</a>
            <a class="btn suave" href="admin/index.html#apariencia">${I("imagen")}Cambiar portada y fondo</a>
            <a class="btn suave" href="admin/index.html#respaldo">${I("respaldo")}Descargar un respaldo</a>
          </div>
        </section>
        ${pendientes.length ? `<section class="bloque"><h2>Pendientes</h2><ul class="pendientes">${pendientes.join("")}</ul></section>` : ""}
        ${Almacen.modo === "local" ? `<div class="aviso">${I("alerta")}<div><b>Estás sin servidor.</b> Lo que guardes solo queda en este navegador. Para que lo vean tus clientes, abre la tienda con XAMPP (http://localhost/lujoso/) o descarga el catálogo en <a href="admin/index.html#respaldo">Respaldo</a>.</div></div>` : ""}
      </div>`;
    Almacen.api("api/pedidos.php").then(r=>{const e=r.estadisticas;const cont=document.createElement("section");cont.className="bloque";cont.innerHTML=`<h2>Actividad real de la tienda</h2><p>${e.clientes} clientes · ${e.pedidos} pedidos generados · ${e.promociones} promociones activas · ${e.disponibles} productos disponibles</p><p>${e.estados.map(x=>esc(x.estado)+": "+x.total).join(" · ")||"Sin pedidos"}</p>`;t.append(cont);}).catch(e=>Util.toast(e.message,"error"));
  }
});
