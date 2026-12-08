<?php
// Para la instalación PHP heredada: la raíz pública se prepara desde la terminal.
// El iniciador principal utiliza el emulador local de Cloudflare Workers.
$publico = realpath(__DIR__ . '/.runtime/public');
$ruta = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$archivo = $publico ? realpath($publico . rawurldecode($ruta)) : false;
if (!$archivo || strpos($archivo, $publico . DIRECTORY_SEPARATOR) !== 0 || !is_file($archivo)) {
    http_response_code(404);
    exit('No encontrado');
}
return false;
