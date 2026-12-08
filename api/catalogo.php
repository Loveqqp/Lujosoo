<?php
/* ============================================================================
   CATÁLOGO (lecturas)  ·  api/catalogo.php   (GET)
   ----------------------------------------------------------------------------
   Cada página pide solo lo que necesita:

     ?accion=inicio                     portada (categorías, destacados, cinta…)
     ?accion=categorias                 tarjetas de categorías
     ?accion=categoria&id=frijoles      una categoría con sus listas y productos
     ?accion=producto&id=negro          detalle de un producto + relacionados
     ?accion=precios[&categoria=id]     listas de precios
     ?accion=buscar&q=flor&limite=8[&ligero=1]
     ?accion=varios&ids=negro,pinto     productos del pedido (carrito)
     ?accion=todo                       catálogo completo, SOLO administrador

   Respuesta: { ok: true, respuesta: {...} }. Si no existe → 404.
   La forma de cada respuesta está en api/lib/consultas.php.
   Para GUARDAR se usa api/admin.php.
   ============================================================================ */
require_once __DIR__ . '/lib/http.php';
require_once __DIR__ . '/lib/consultas.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') error_json('Para guardar usa api/admin.php.', 405);
$accion = (string) ($_GET['accion'] ?? 'inicio');
$id = (string) ($_GET['id'] ?? '');
if ($id !== '' && !id_ok($id)) $id = '-';   // ids con acentos o espacios no existen: responde 404, no un error de base de datos

switch ($accion) {
  case 'inicio':     $r = consulta_inicio(); break;
  case 'categorias': $r = consulta_categorias(); break;
  case 'categoria':  $r = consulta_categoria($id); break;
  case 'producto':   $r = consulta_producto($id); break;
  case 'precios':    $c = (string) ($_GET['categoria'] ?? ''); $r = consulta_precios(id_ok($c) ? $c : ''); break;
  case 'buscar':     $r = consulta_buscar(texto($_GET['q'] ?? '', 100), (int) ($_GET['limite'] ?? 8), !empty($_GET['ligero'])); break;
  case 'varios':     $r = consulta_varios(explode(',', (string) ($_GET['ids'] ?? ''))); break;
  case 'todo':
    $u = usuario_actual();
    if (!$u || $u['r'] !== 'admin') error_json('Solo el administrador puede ver el catálogo completo.', 403);
    responder(['ok' => true, 'catalogo' => catalogo_cargar()]);
  default: error_json('Acción no reconocida.', 400);
}
if ($r === null) error_json($accion === 'producto' ? 'Ese producto no existe o ya no está disponible.' : 'Esa categoría no existe o está oculta.', 404);
responder(['ok' => true, 'respuesta' => $r]);
