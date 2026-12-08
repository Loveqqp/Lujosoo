<?php
/* ============================================================================
   ROUTER PARA PRUEBAS EN LOCAL  ·  router.php
   ----------------------------------------------------------------------------
   Solo se usa con el servidor integrado de PHP (iniciar-servidor.bat / .sh):
       php -S localhost:8000 router.php
   Bloquea las carpetas privadas igual que los .htaccess en un hosting real.
   En un hosting con Apache este archivo no se usa.
   ============================================================================ */
$ruta = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (preg_match('#^/(database/|pruebas/|api/lib/|api/herramientas/|api/config\.php)#', $ruta) || preg_match('#\.(zip|md)$#i', $ruta)) {
  http_response_code(403);
  exit('Acceso denegado');
}
if (preg_match('#^/uploads/.*\.(php|phtml|phar)$#i', $ruta)) { http_response_code(403); exit; }
return false;   // sirve el archivo pedido normalmente
