<?php
/* ============================================================================
   CUENTAS  ·  api/auth.php
   ----------------------------------------------------------------------------
   GET  → usuario con sesión abierta (o null) y el token CSRF.
   POST {accion:"entrar",    usuario, contrasena}          → inicia sesión
   POST {accion:"registrar", nombre, usuario, contrasena}  → crea cuenta de cliente
   POST {accion:"salir"}                                   → cierra sesión
   POST {accion:"cambiar_clave", actual, nueva}           → cambia la contraseña propia

   Las contraseñas se guardan cifradas con password_hash (bcrypt); nunca en
   texto normal. Los usuarios no distinguen mayúsculas (Admin = admin).
   ============================================================================ */
require_once __DIR__ . '/lib/http.php';

/* Datos del usuario que se guardan en la sesión y se envían a la página. */
function publico(array $u): array { return ['id' => (int) $u['id'], 'u' => $u['usuario'], 'n' => $u['nombre'], 'r' => $u['rol']]; }

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
  // La página también usa esta respuesta para saber que hay servidor (modo "servidor")
  responder(['ok' => true, 'usuario' => usuario_actual(), 'registro' => (bool) config()['permitir_registro']]);
}

exigir_post();
$in = entrada();
$accion = $in['accion'] ?? '';

if ($accion === 'entrar') {
  $usuario = trim((string) ($in['usuario'] ?? ''));
  $clave = (string) ($in['contrasena'] ?? '');
  if ($usuario === '' || $clave === '') error_json('Escribe tu usuario y tu contraseña.');
  $pdo = bd();
  $key = 'intentos-' . hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|' . strtolower($usuario));
  $lim = json_decode(ajuste_leer($pdo, $key) ?: '', true) ?: ['n'=>0,'hasta'=>time()+900];
  if ($lim['hasta'] < time()) $lim = ['n'=>0,'hasta'=>time()+900];
  if ($lim['n'] >= 10) error_json('Demasiados intentos. Espera 15 minutos.',429);
  $lim['n']++; ajuste_escribir($pdo, $key, json_encode($lim));
  $st = bd()->prepare('SELECT * FROM usuarios WHERE LOWER(usuario) = LOWER(?)');
  $st->execute([$usuario]);
  $u = $st->fetch();
  if (!$u || !password_verify($clave, $u['clave_hash'])) {
    usleep(400000);                       // frena intentos repetidos
    error_json('Usuario o contraseña incorrectos.', 401);
  }
  if (password_needs_rehash($u['clave_hash'], PASSWORD_DEFAULT)) {
    bd()->prepare('UPDATE usuarios SET clave_hash = ? WHERE id = ?')->execute([password_hash($clave, PASSWORD_DEFAULT), $u['id']]);
  }
  $pdo->prepare('DELETE FROM ajustes_sitio WHERE clave = ?')->execute([$key]);
  session_regenerate_id(true);
  $_SESSION['usuario'] = publico($u);
  // "ci" = el administrador sigue usando la contraseña inicial de api/config.php (el panel le pide cambiarla)
  $_SESSION['usuario']['ci'] = $u['rol'] === 'admin' && hash_equals((string) config()['admin_inicial']['contrasena'], $clave);
  responder(['ok' => true, 'usuario' => $_SESSION['usuario']]);
}

if ($accion === 'registrar') {
  if (!config()['permitir_registro']) error_json('El registro de cuentas está desactivado.', 403);
  $nombre = texto($in['nombre'] ?? '', 80);
  $usuario = trim((string) ($in['usuario'] ?? ''));
  $clave = (string) ($in['contrasena'] ?? '');
  if ($nombre === '') error_json('Escribe tu nombre.');
  if (!preg_match('/^[A-Za-z0-9_.-]{3,20}$/', $usuario)) error_json('El usuario debe tener de 3 a 20 letras o números, sin espacios.');
  if (strlen($clave) < 8) error_json('La contraseña debe tener al menos 8 caracteres.');
  $st = bd()->prepare('SELECT COUNT(*) FROM usuarios WHERE LOWER(usuario) = LOWER(?)');
  $st->execute([$usuario]);
  if ($st->fetchColumn()) error_json('Ese usuario ya existe. Elige otro.', 409);
  bd()->prepare('INSERT INTO usuarios (usuario, nombre, clave_hash, rol, creado) VALUES (?, ?, ?, ?, ?)')
      ->execute([$usuario, $nombre, password_hash($clave, PASSWORD_DEFAULT), 'cliente', date('c')]);
  $st = bd()->prepare('SELECT * FROM usuarios WHERE LOWER(usuario) = LOWER(?)');
  $st->execute([$usuario]);
  session_regenerate_id(true);
  $_SESSION['usuario'] = publico($st->fetch());
  responder(['ok' => true, 'usuario' => $_SESSION['usuario']]);
}

if ($accion === 'cambiar_clave') {
  $u = usuario_actual();
  if (!$u) error_json('Inicia sesión para cambiar tu contraseña.', 401);
  $nueva = (string) ($in['nueva'] ?? '');
  if (strlen($nueva) < 8) error_json('La contraseña nueva debe tener al menos 8 caracteres.');
  $st = bd()->prepare('SELECT * FROM usuarios WHERE id = ?');
  $st->execute([$u['id']]);
  $fila = $st->fetch();
  if (!$fila || !password_verify((string) ($in['actual'] ?? ''), $fila['clave_hash'])) { usleep(400000); error_json('La contraseña actual no es correcta.', 401); }
  bd()->prepare('UPDATE usuarios SET clave_hash = ? WHERE id = ?')->execute([password_hash($nueva, PASSWORD_DEFAULT), $fila['id']]);
  session_regenerate_id(true);
  $_SESSION['usuario']['ci'] = $fila['rol'] === 'admin' && hash_equals((string) config()['admin_inicial']['contrasena'], $nueva);
  responder(['ok' => true, 'usuario' => $_SESSION['usuario']]);
}

if ($accion === 'salir') {
  $_SESSION = [];
  session_regenerate_id(true);
  $_SESSION['csrf'] = bin2hex(random_bytes(16));
  responder(['ok' => true, 'usuario' => null]);
}

error_json('Acción no reconocida.');
