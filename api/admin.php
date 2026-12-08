<?php
/* ============================================================================
   PANEL DE ADMINISTRADOR (guardar)  ·  api/admin.php   (POST, solo administrador)
   ----------------------------------------------------------------------------
   Cuerpo JSON: { accion, ...datos }. Cada acción guarda UNA cosa (no todo el
   catálogo), así es rápido aunque haya miles de productos.

     guardar_categoria  { categoria, nueva: bool }
     eliminar_categoria { id }            → error si todavía tiene productos
     ordenar_categorias { ids: [...] }
     guardar_lista      { lista, nueva: bool }
     eliminar_lista     { id }            → sus productos quedan "sin precio"
     guardar_producto   { producto, nuevo: bool }
     eliminar_producto  { id }
     ordenar_productos  { ids: [...] }
     guardar_contenido  { contenido }
     guardar_sitio      { sitio }
     importar           { catalogo }      → reemplaza TODO (acepta la versión 1)

   Respuesta: { ok, mensaje, id?, catalogo } — "catalogo" es el catálogo
   completo ya guardado, para que el panel quede igual a la base de datos.

   Después de cada acción:
     1. se borran de uploads/ las fotos que ya no se usan;
     2. se reescribe js/catalogo-inicial.js (config: sincronizar_codigo).
   ============================================================================ */
require_once __DIR__ . '/lib/http.php';

exigir_admin();
$in = entrada();
$accion = (string) ($in['accion'] ?? '');
$pdo = bd();
if (isset($in['id']) && !id_ok($in['id'])) error_json('Ese elemento no existe. Recarga el panel.', 404);
$anterior = catalogo_cargar($pdo);
$id = null;
$mensaje = 'Guardado. Tus clientes ya ven los cambios.';

switch ($accion) {
  case 'guardar_categoria': $id = categoria_guardar($pdo, $in['categoria'] ?? null, !empty($in['nueva'])); break;
  case 'eliminar_categoria': categoria_eliminar($pdo, (string) ($in['id'] ?? '')); $mensaje = 'Categoría eliminada.'; break;
  case 'ordenar_categorias': ordenar($pdo, 'categorias', $in['ids'] ?? []); $mensaje = 'Orden guardado.'; break;
  case 'guardar_lista': $id = lista_guardar($pdo, $in['lista'] ?? null, !empty($in['nueva'])); break;
  case 'eliminar_lista': lista_eliminar($pdo, (string) ($in['id'] ?? '')); $mensaje = 'Lista de precios eliminada.'; break;
  case 'guardar_producto': $id = producto_guardar($pdo, $in['producto'] ?? null, !empty($in['nuevo'])); break;
  case 'eliminar_producto': producto_eliminar($pdo, (string) ($in['id'] ?? '')); $mensaje = 'Producto eliminado.'; break;
  case 'ordenar_productos': ordenar($pdo, 'productos', $in['ids'] ?? []); $mensaje = 'Orden guardado.'; break;
  case 'guardar_contenido': contenido_guardar($pdo, $in['contenido'] ?? null); break;
  case 'guardar_sitio': sitio_guardar($pdo, $in['sitio'] ?? null); break;
  case 'importar':
    if (!is_array($in['catalogo'] ?? null)) error_json('No se recibió el catálogo.');
    catalogo_reemplazar($pdo, $in['catalogo']);
    $mensaje = 'Catálogo importado y guardado.';
    break;
  default: error_json('Acción no reconocida.');
}

$nuevo = catalogo_cargar($pdo);
// Al importar no se borran fotos al instante: si el archivo importado era un error, un respaldo
// anterior puede volver a usarlas. Las que queden sin usar se borran solas después (ver subidas_limpiar).
subidas_limpiar($nuevo, $accion === 'importar' ? null : $anterior);
catalogo_escribir_codigo($nuevo);
responder(['ok' => true, 'mensaje' => $mensaje, 'id' => $id, 'catalogo' => $nuevo]);
