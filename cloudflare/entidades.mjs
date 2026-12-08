import { Modelo as M } from "./modelo.mjs";
// Estas escrituras forman parte del mismo batch que la publicación y su respaldo.
export function guardarEntidades(db, c) {
  const variantes = [],
    imagenes = [],
    relaciones = [];
  const sinPromociones = {
    ...c,
    contenido: { ...c.contenido, promociones: [] },
  };
  for (const p of c.productos) {
    for (const v of M.variantesDe(sinPromociones, p))
      variantes.push({
        product_id: p.id,
        id: v.id,
        nombre: v.nombre,
        precio_centavos: Math.round(v.precio * 100),
        existencia: v.existencia,
      });
    [p.imagen, ...p.galeria]
      .filter(Boolean)
      .forEach((ruta, posicion) =>
        imagenes.push({ product_id: p.id, posicion, ruta }),
      );
  }
  for (const p of c.contenido.promociones)
    for (const id of p.productos)
      relaciones.push({ promotion_id: p.id, product_id: id });
  const secciones = c.sitio.secciones.length
    ? c.sitio.secciones
    : [
        "portada",
        "cinta",
        "categorias",
        "promociones",
        "destacados",
        "ventajas",
        "nosotros",
        "preguntas",
        "contacto",
      ].map((id) => ({ id, visible: true }));
  const q = (sql, data) => db.prepare(sql).bind(JSON.stringify(data));
  return [
    q(
      "INSERT INTO categories SELECT json_extract(value,'$.id'),json_extract(value,'$.nombre'),json_extract(value,'$.activa'),json_extract(value,'$.orden'),value FROM json_each(?) WHERE 1 ON CONFLICT(id) DO UPDATE SET nombre=excluded.nombre,activa=excluded.activa,orden=excluded.orden,value=excluded.value WHERE categories.value!=excluded.value",
      c.categorias,
    ),
    q(
      "INSERT INTO price_lists SELECT json_extract(value,'$.id'),json_extract(value,'$.categoria'),value FROM json_each(?) WHERE 1 ON CONFLICT(id) DO UPDATE SET category_id=excluded.category_id,value=excluded.value WHERE price_lists.value!=excluded.value",
      c.listas,
    ),
    q(
      "INSERT INTO products SELECT json_extract(value,'$.id'),json_extract(value,'$.categoria'),json_extract(value,'$.nombre'),json_extract(value,'$.activo'),json_extract(value,'$.disponible'),json_extract(value,'$.orden'),value FROM json_each(?) WHERE 1 ON CONFLICT(id) DO UPDATE SET category_id=excluded.category_id,nombre=excluded.nombre,activo=excluded.activo,disponible=excluded.disponible,orden=excluded.orden,value=excluded.value WHERE products.value!=excluded.value",
      c.productos,
    ),
    q(
      "INSERT INTO promotions SELECT json_extract(value,'$.id'),json_extract(value,'$.titulo'),json_extract(value,'$.activa'),json_extract(value,'$.inicio'),json_extract(value,'$.fin'),json_extract(value,'$.prioridad'),value FROM json_each(?) WHERE 1 ON CONFLICT(id) DO UPDATE SET titulo=excluded.titulo,activa=excluded.activa,inicio=excluded.inicio,fin=excluded.fin,prioridad=excluded.prioridad,value=excluded.value WHERE promotions.value!=excluded.value",
      c.contenido.promociones,
    ),
    q(
      "DELETE FROM product_variants WHERE NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE json_extract(j.value,'$.product_id')=product_variants.product_id AND json_extract(j.value,'$.id')=product_variants.id)",
      variantes,
    ),
    q(
      "INSERT INTO product_variants SELECT json_extract(value,'$.product_id'),json_extract(value,'$.id'),json_extract(value,'$.nombre'),json_extract(value,'$.precio_centavos'),json_extract(value,'$.existencia') FROM json_each(?) WHERE 1 ON CONFLICT(product_id,id) DO UPDATE SET nombre=excluded.nombre,precio_centavos=excluded.precio_centavos,existencia=excluded.existencia WHERE product_variants.nombre!=excluded.nombre OR product_variants.precio_centavos!=excluded.precio_centavos OR product_variants.existencia IS NOT excluded.existencia",
      variantes,
    ),
    q(
      "DELETE FROM product_images WHERE NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE json_extract(j.value,'$.product_id')=product_images.product_id AND json_extract(j.value,'$.posicion')=product_images.posicion)",
      imagenes,
    ),
    q(
      "INSERT INTO product_images SELECT json_extract(value,'$.product_id'),json_extract(value,'$.posicion'),json_extract(value,'$.ruta') FROM json_each(?) WHERE 1 ON CONFLICT(product_id,posicion) DO UPDATE SET ruta=excluded.ruta WHERE product_images.ruta!=excluded.ruta",
      imagenes,
    ),
    q(
      "DELETE FROM promotion_products WHERE NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE json_extract(j.value,'$.promotion_id')=promotion_products.promotion_id AND json_extract(j.value,'$.product_id')=promotion_products.product_id)",
      relaciones,
    ),
    q(
      "INSERT OR IGNORE INTO promotion_products SELECT json_extract(value,'$.promotion_id'),json_extract(value,'$.product_id') FROM json_each(?)",
      relaciones,
    ),
    q(
      "DELETE FROM products WHERE id NOT IN (SELECT json_extract(value,'$.id') FROM json_each(?))",
      c.productos,
    ),
    q(
      "DELETE FROM price_lists WHERE id NOT IN (SELECT json_extract(value,'$.id') FROM json_each(?))",
      c.listas,
    ),
    q(
      "DELETE FROM categories WHERE id NOT IN (SELECT json_extract(value,'$.id') FROM json_each(?))",
      c.categorias,
    ),
    q(
      "DELETE FROM promotions WHERE id NOT IN (SELECT json_extract(value,'$.id') FROM json_each(?))",
      c.contenido.promociones,
    ),
    q(
      "INSERT INTO store_sections SELECT json_extract(value,'$.id'),CAST(key AS INTEGER),json_extract(value,'$.visible') FROM json_each(?) WHERE 1 ON CONFLICT(id) DO UPDATE SET posicion=excluded.posicion,visible=excluded.visible WHERE store_sections.posicion!=excluded.posicion OR store_sections.visible!=excluded.visible",
      secciones,
    ),
    q(
      "DELETE FROM store_sections WHERE id NOT IN (SELECT json_extract(value,'$.id') FROM json_each(?))",
      secciones,
    ),
  ];
}
