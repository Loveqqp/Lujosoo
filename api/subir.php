<?php
/* ============================================================================
   SUBIR FOTO  ·  api/subir.php   (POST, solo administrador)
   ----------------------------------------------------------------------------
   Recibe el campo "imagen" (la página ya la reduce y la convierte a WebP) y
   "nombre" (para nombrar el archivo). La guarda en uploads/ con un nombre
   único y responde { ruta: "uploads/nombre-a1b2c3d4.webp" }.

   Seguridad: revisa que de verdad sea una imagen (tipo real del archivo, no
   solo la extensión), limita el tamaño y nunca usa el nombre original.
   ============================================================================ */
require_once __DIR__ . '/lib/http.php';

exigir_admin();
$cfg = config()['subidas'];
$f = $_FILES['imagen'] ?? null;
if (!$f || !is_array($f) || ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
  $err = $f['error'] ?? UPLOAD_ERR_NO_FILE;
  error_json($err === UPLOAD_ERR_INI_SIZE || $err === UPLOAD_ERR_FORM_SIZE ? 'La foto pesa demasiado para este servidor.' : 'No se recibió la foto.');
}
if ($f['size'] > $cfg['max_mb'] * 1024 * 1024) error_json("La foto pesa más de {$cfg['max_mb']} MB.");

$tipos = ['image/webp' => 'webp', 'image/png' => 'png', 'image/jpeg' => 'jpg', 'image/gif' => 'gif'];
$mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
if (!isset($tipos[$mime]) || @getimagesize($f['tmp_name']) === false) error_json('El archivo no es una imagen válida (usa JPG, PNG, WebP o GIF).');

$nombre = nombre_archivo($_POST['nombre'] ?? 'foto') . '-' . bin2hex(random_bytes(4)) . '.' . $tipos[$mime];

if (!is_dir($cfg['carpeta']) && !mkdir($cfg['carpeta'], 0775, true)) error_json('No existe la carpeta uploads/ y no se pudo crear.', 500);
if (!move_uploaded_file($f['tmp_name'], $cfg['carpeta'] . '/' . $nombre)) error_json('No se pudo guardar la foto. Revisa que la carpeta uploads/ tenga permiso de escritura.', 500);

$publico = __DIR__ . '/../.runtime/public/uploads';
if (PHP_SAPI === 'cli-server' && is_dir($publico) && !copy($cfg['carpeta'] . '/' . $nombre, $publico . '/' . $nombre)) error_json('No se pudo publicar la imagen.',500);
responder(['ok' => true, 'ruta' => $cfg['ruta_publica'] . '/' . $nombre]);
