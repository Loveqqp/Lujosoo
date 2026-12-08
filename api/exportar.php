<?php
/* ============================================================================
   EXPORTAR CATÁLOGO  ·  api/exportar.php   (GET, solo administrador)
   ----------------------------------------------------------------------------
   Descarga el catálogo guardado en la base de datos como catalogo-inicial.js
   (formato versión 2). Normalmente no lo necesitas: al guardar, el servidor ya
   reescribe js/catalogo-inicial.js solo. Sirve como respaldo manual:
       http://localhost/lujoso/api/exportar.php   (con sesión de Admin abierta)
   El panel tiene el mismo botón en Respaldo → "Descargar catálogo".
   ============================================================================ */
require_once __DIR__ . '/lib/http.php';

$u = usuario_actual();
if (!$u || $u['r'] !== 'admin') error_json('Solo el administrador puede descargar el catálogo. Inicia sesión como administrador.', 403);

$json = json_encode(catalogo_cargar(), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
header('Content-Type: text/javascript; charset=utf-8');
header('Content-Disposition: attachment; filename="catalogo-inicial.js"');
echo "/* Catálogo exportado desde Lujoso el " . date('Y-m-d H:i:s') . ".\n"
   . "   Reemplaza con este archivo js/catalogo-inicial.js o cárgalo con \"Importar catálogo\". */\n"
   . "window.CATALOGO_INICIAL = " . $json . ";\n";
