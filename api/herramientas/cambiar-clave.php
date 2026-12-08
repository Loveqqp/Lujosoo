<?php
/* ============================================================================
   CAMBIAR CONTRASEÑA  ·  api/herramientas/cambiar-clave.php
   ----------------------------------------------------------------------------
   Se usa desde la terminal (no desde el navegador):

     php api/herramientas/cambiar-clave.php Admin MiNuevaClave

   Cambia la contraseña de cualquier usuario. Si el usuario no existe, lo
   crea como administrador.
   ============================================================================ */
if (PHP_SAPI !== 'cli') { http_response_code(403); exit("Solo desde la terminal.\n"); }
require_once __DIR__ . '/../lib/bd.php';

[$script, $usuario, $clave] = array_pad($argv, 3, null);
if (!$usuario || !$clave) exit("Uso: php api/herramientas/cambiar-clave.php USUARIO NUEVA_CONTRASEÑA\n");
if (strlen($clave) < 6) exit("La contraseña debe tener al menos 6 caracteres.\n");

$hash = password_hash($clave, PASSWORD_DEFAULT);
$st = bd()->prepare('UPDATE usuarios SET clave_hash = ? WHERE LOWER(usuario) = LOWER(?)');
$st->execute([$hash, $usuario]);
if ($st->rowCount()) exit("Listo: se cambió la contraseña de $usuario.\n");

bd()->prepare('INSERT INTO usuarios (usuario, nombre, clave_hash, rol, creado) VALUES (?, ?, ?, ?, ?)')
    ->execute([$usuario, $usuario, $hash, 'admin', date('c')]);
echo "Listo: se creó el administrador $usuario.\n";
