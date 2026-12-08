<?php
/* ============================================================================
   ESTADO  ·  api/estado.php   (GET)
   ----------------------------------------------------------------------------
   La página lo consulta al abrir para saber si hay servidor PHP.
   También sirve para revisar la instalación: abre en tu navegador
   https://tu-sitio.com/api/estado.php y debe decir "bd": "ok".
   ============================================================================ */
require_once __DIR__ . '/lib/http.php';

$bd = 'ok';
try { bd(); } catch (Throwable $e) { error_log('[Lujoso] ' . $e->getMessage()); $bd = 'error: ' . (config()['bd']['tipo'] === 'mysql' ? 'no se pudo conectar a MySQL. ¿Encendiste MySQL en el panel de XAMPP? Revisa api/config.php' : 'revisa api/config.php y los permisos de la carpeta database/'); }

responder([
  'ok'  => true,
  'app' => 'lujoso',
  'version' => 3,               // 3 = tienda con categorías (catálogo formato 2)
  'bd'  => $bd,
  'tipo_bd' => config()['bd']['tipo'],
  'php' => PHP_VERSION,
]);
