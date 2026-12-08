<?php
/* ============================================================================
   UTILIDADES WEB  ·  api/lib/http.php
   ----------------------------------------------------------------------------
   Lo incluyen todos los archivos de api/. Se encarga de:
   · Responder siempre en JSON:        responder([...], código)
   · Leer el JSON que envía la página: entrada()
   · Sesión segura (cookie httponly) y token CSRF contra envíos falsos.
     La sesión se abre SOLO cuando hace falta (sesion()): las lecturas públicas
     del catálogo no la abren, así no se bloquean entre sí y responden rápido.
   · Permisos:                         exigir_post(), exigir_admin()

   Toda respuesta lleva "app":"lujoso": así la página sabe que hay servidor.
   ============================================================================ */
declare(strict_types=1);

require_once __DIR__ . '/bd.php';

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

/* Abre la sesión (una sola vez por petición) y crea el token CSRF si no existe. */
function sesion(): void {
  if (session_status() === PHP_SESSION_ACTIVE) return;
  // Cada instalación tiene su propia cookie (http://localhost/lujoso y /lujoso-pruebas no comparten sesión)
  $raiz = rtrim(str_replace('\\', '/', dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/api/x.php'))), '/') . '/';
  session_name('lujoso_' . substr(md5(__DIR__), 0, 8));
  session_set_cookie_params([
    'lifetime' => 604800,
    'path'     => $raiz,
    'httponly' => true,
    'samesite' => 'Lax',
    'secure'   => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
  ]);
  ini_set('session.gc_maxlifetime', '604800');
  ini_set('session.use_strict_mode', '1');
  session_start();
  if (isset($_SESSION['vence']) && $_SESSION['vence'] < time()) $_SESSION = [];
  if (!isset($_SESSION['vence'])) $_SESSION['vence'] = time() + 604800;
  if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
}

/* Envía la respuesta en JSON y termina. Si hay sesión abierta, incluye el token CSRF vigente. */
function responder(array $datos, int $codigo = 200): void {
  http_response_code($codigo);
  $datos['app'] = 'lujoso';
  if (session_status() === PHP_SESSION_ACTIVE) $datos['csrf'] = $_SESSION['csrf'] ?? '';
  echo json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}
function error_json(string $mensaje, int $codigo = 400): void { responder(['ok' => false, 'error' => $mensaje], $codigo); }

/* Cuerpo JSON de la petición. */
function entrada(): array {
  $raw = (string) file_get_contents('php://input', false, null, 0, 2097153);
  if (strlen($raw) > 2097152) error_json('El JSON supera 2 MB.',413);
  $j = json_decode($raw, true);
  return is_array($j) ? $j : [];
}

function usuario_actual(): ?array { sesion(); return $_SESSION['usuario'] ?? null; }

/* Toda petición que cambia algo debe ser POST y traer el token CSRF en la cabecera X-CSRF. */
function exigir_post(): void {
  sesion();
  if ($_SERVER['REQUEST_METHOD'] !== 'POST') error_json('Método no permitido.', 405);
  $t = $_SERVER['HTTP_X_CSRF'] ?? '';
  if (!is_string($t) || !hash_equals($_SESSION['csrf'], $t)) error_json('La sesión expiró. Recarga la página e intenta de nuevo.', 403);
}
function exigir_admin(): void {
  exigir_post();
  $u = usuario_actual();
  if (!$u || $u['r'] !== 'admin') error_json('Solo el administrador puede hacer esto. Inicia sesión como administrador.', 403);
}

/* Errores de validación con mensaje para el usuario (se responden con código 400). */
class ErrorUsuario extends RuntimeException {}

/* Si algo falla sin control, responde con un mensaje claro y deja el detalle en el registro del servidor. */
set_exception_handler(function (Throwable $e) {
  if ($e instanceof ErrorUsuario || $e instanceof InvalidArgumentException) responder(['ok' => false, 'error' => $e->getMessage()], 400);
  error_log('[Lujoso] ' . $e->getMessage() . ' en ' . $e->getFile() . ':' . $e->getLine());
  // Error de CONEXIÓN (MySQL apagado, acceso denegado, base inexistente…) o cualquier otro error de la base
  $conexion = $e instanceof PDOException && preg_match('/SQLSTATE\[HY000\] \[\d+\]|\[(1044|1045|1049|2002|2003|2006)\]|could not find driver|unable to open database/i', $e->getMessage());
  $msg = $conexion ? 'No se pudo conectar con la base de datos. ¿Está encendido MySQL en XAMPP? Revisa api/config.php.'
       : ($e instanceof PDOException ? 'La base de datos no pudo completar la operación. El detalle quedó en el registro de errores de PHP.' : 'Ocurrió un error en el servidor.');
  responder(['ok' => false, 'error' => $msg], 500);
});
