<?php
/* ============================================================================
   BASE DE DATOS  ·  api/lib/bd.php
   ----------------------------------------------------------------------------
   · config()  → lee api/config.php (una sola vez).
   · bd()      → conexión PDO (MySQL o SQLite según api/config.php). La
                 primera vez prepara todo (ver bd_preparar).
   · es_mysql()

   bd_preparar() — lo que pasa la primera vez que se abre la página:
     1. Crea las tablas de la versión 2 (database/esquema-*.sql).
     2. Crea la cuenta de administrador de api/config.php si no hay ninguna.
     3. Llena el catálogo:
        · Si la base tenía datos de la versión 1 (tablas lineas/frijoles),
          los COPIA a las tablas nuevas. Las tablas viejas no se tocan.
        · Si la base es nueva, usa js/catalogo-inicial.js.
     4. Guarda la marca "esquema = 2". Desde entonces sale con una sola consulta.

   Compatible con PHP 7.4 o superior.
   ============================================================================ */
require_once __DIR__ . '/modelo.php';
require_once __DIR__ . '/almacen.php';

const ESQUEMA_VERSION = '2';

function config(): array {
  static $cfg = null;
  if ($cfg === null) $cfg = require __DIR__ . '/../config.php';
  return $cfg;
}
function es_mysql(): bool { return config()['bd']['tipo'] === 'mysql'; }

/* ---------- Conexión ---------- */
function bd(): PDO {
  static $pdo = null;
  if ($pdo) return $pdo;
  $c = config()['bd'];
  $opts = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC];
  if ($c['tipo'] === 'mysql') {
    $m = $c['mysql'];
    $dsn = "mysql:host={$m['host']};port={$m['puerto']};charset=utf8mb4";
    try {
      $pdo = new PDO("$dsn;dbname={$m['base']}", $m['usuario'], $m['contrasena'], $opts);
    } catch (PDOException $e) {
      // 1049 = la base de datos no existe → se crea (XAMPP) y se vuelve a conectar
      if ((int) ($e->errorInfo[1] ?? 0) !== 1049 && strpos($e->getMessage(), '1049') === false) throw $e;
      if (empty($m['crear_base'])) throw $e;
      $tmp = new PDO($dsn, $m['usuario'], $m['contrasena'], $opts);
      $tmp->exec('CREATE DATABASE IF NOT EXISTS `' . str_replace('`', '', $m['base']) . '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
      $tmp = null;
      $pdo = new PDO("$dsn;dbname={$m['base']}", $m['usuario'], $m['contrasena'], $opts);
    }
  } else {
    $dir = dirname($c['sqlite_archivo']);
    if (!is_dir($dir)) mkdir($dir, 0775, true);
    $pdo = new PDO('sqlite:' . $c['sqlite_archivo'], null, null, $opts);
    $pdo->exec('PRAGMA foreign_keys = ON');
    $pdo->exec('PRAGMA journal_mode = WAL');
  }
  bd_preparar($pdo);
  return $pdo;
}

function ajuste_leer(PDO $pdo, string $clave): ?string {
  $st = $pdo->prepare('SELECT valor FROM ajustes_sitio WHERE clave = ?');
  $st->execute([$clave]);
  $v = $st->fetchColumn();
  return $v === false ? null : (string) $v;
}
function ajuste_escribir(PDO $pdo, string $clave, string $valor): void {
  $pdo->prepare('DELETE FROM ajustes_sitio WHERE clave = ?')->execute([$clave]);
  $pdo->prepare('INSERT INTO ajustes_sitio (clave, valor) VALUES (?, ?)')->execute([$clave, $valor]);
}

function bd_preparar(PDO $pdo): void {
  try { if (ajuste_leer($pdo, 'esquema') === ESQUEMA_VERSION) return; }   // RENDIMIENTO: lo normal es salir aquí
  catch (PDOException $e) { /* primera vez: todavía no hay tablas */ }

  // Si llegan dos visitas al mismo tiempo la primera vez, solo una prepara la base
  if (es_mysql()) {
    $pdo->query("SELECT GET_LOCK('lujoso_preparar', 20)")->fetchColumn();
    try { if (ajuste_leer($pdo, 'esquema') === ESQUEMA_VERSION) { $pdo->query("SELECT RELEASE_LOCK('lujoso_preparar')"); return; } }
    catch (PDOException $e) {}
  }
  try { bd_preparar_ahora($pdo); }
  finally { if (es_mysql()) $pdo->query("SELECT RELEASE_LOCK('lujoso_preparar')"); }
}

function bd_preparar_ahora(PDO $pdo): void {
  $archivo = __DIR__ . '/../../database/esquema-' . (es_mysql() ? 'mysql' : 'sqlite') . '.sql';
  $sql = preg_replace('/--[^\n]*/', '', (string) file_get_contents($archivo));
  foreach (array_filter(array_map('trim', explode(';', $sql))) as $sentencia) $pdo->exec($sentencia);

  if (!$pdo->query("SELECT COUNT(*) FROM usuarios WHERE rol = 'admin'")->fetchColumn() && config()['admin_inicial']['contrasena'] !== '') {
    $a = config()['admin_inicial'];
    $pdo->prepare('INSERT INTO usuarios (usuario, nombre, clave_hash, rol, creado) VALUES (?, ?, ?, ?, ?)')
        ->execute([$a['usuario'], $a['nombre'], password_hash($a['contrasena'], PASSWORD_DEFAULT), 'admin', date('c')]);
  }

  // ¿Hay catálogo de la versión 1 en esta base? (la marca "sembrado" la ponía la versión anterior)
  $v1 = ajuste_leer($pdo, 'sembrado') !== null ? catalogo_v1_de_bd($pdo) : null;
  $inicial = catalogo_inicial_archivo();
  if ($v1 !== null) {
    $v2 = migrar_v1($v1);
    // Los textos de la portada no existían en la base: se toman del archivo (si es versión 2)
    if (is_array($inicial) && isset($inicial['contenido'])) $v2['contenido'] = $inicial['contenido'];
    $catalogo = catalogo_normalizar($v2);
  } else {
    $catalogo = catalogo_normalizar($inicial ?: []);
  }
  catalogo_reemplazar($pdo, $catalogo);
  ajuste_escribir($pdo, 'esquema', ESQUEMA_VERSION);
  if (ajuste_leer($pdo, 'sembrado') === null) ajuste_escribir($pdo, 'sembrado', date('c'));
  catalogo_escribir_codigo(catalogo_cargar($pdo));   // deja js/catalogo-inicial.js igual a la base (y en formato 2)
}

/* Lee js/catalogo-inicial.js (JSON después de "window.CATALOGO_INICIAL ="). */
function catalogo_inicial_archivo(): ?array {
  $txt = @file_get_contents(config()['catalogo_inicial']);
  if (!$txt) return null;
  $p = strpos($txt, 'window.CATALOGO_INICIAL');
  if ($p === false) return null;
  $ini = strpos($txt, '{', $p); $fin = strrpos($txt, '}');
  if ($ini === false || $fin === false) return null;
  $j = json_decode(substr($txt, $ini, $fin - $ini + 1), true);
  return is_array($j) ? $j : null;
}

/* Catálogo de la versión 1 leído de las tablas viejas (lineas, grupos, frijoles…).
   null si esas tablas no existen. */
function catalogo_v1_de_bd(PDO $pdo): ?array {
  try {
    $site = [];
    foreach ($pdo->query('SELECT clave, valor FROM ajustes_sitio') as $r) {
      if (in_array($r['clave'], ['portada', 'fondo', 'fondoModo', 'ajuste'], true)) $site[$r['clave']] = $r['valor'];
      if ($r['clave'] === 'portadaAjuste') $site['portadaAjuste'] = json_decode((string) $r['valor'], true);
    }
    $pesos = []; $precios = []; $frijoles = []; $grupos = [];
    foreach ($pdo->query('SELECT linea_id, gramos FROM linea_pesos ORDER BY linea_id, orden') as $r) $pesos[$r['linea_id']][] = (int) $r['gramos'];
    foreach ($pdo->query('SELECT grupo_id, gramos, precio FROM precios') as $r) $precios[$r['grupo_id']][(int) $r['gramos']] = (int) $r['precio'];
    foreach ($pdo->query('SELECT * FROM frijoles ORDER BY grupo_id, orden') as $f) {
      $b = ['id' => $f['id'], 'name' => $f['nombre'], 'img' => (string) $f['imagen'], 'pat' => $f['aspecto'], 'c1' => $f['color_base'], 'c2' => $f['color_brillo'], 'c3' => $f['color_marcas'],
            'origin' => (string) $f['origen'], 'size' => (string) $f['tamano'], 'cook' => (string) $f['coccion'], 'use' => (string) $f['uso'], 'desc' => (string) $f['descripcion']];
      $aj = $f['ajustes_imagen'] ? json_decode($f['ajustes_imagen'], true) : null;
      if ($aj) $b['ajustes'] = $aj;
      $frijoles[$f['grupo_id']][] = $b;
    }
    foreach ($pdo->query('SELECT id, linea_id FROM grupos ORDER BY linea_id, orden') as $g) $grupos[$g['linea_id']][] = $g['id'];
    $sections = [];
    foreach ($pdo->query('SELECT * FROM lineas ORDER BY orden') as $l) {
      $w = $pesos[$l['id']] ?? [];
      $gs = [];
      foreach ($grupos[$l['id']] ?? [] as $gid) {
        $mapa = $precios[$gid] ?? [];
        $gs[] = ['id' => $gid, 'prices' => array_map(function ($x) use ($mapa) { return $mapa[$x] ?? 0; }, $w), 'beans' => $frijoles[$gid] ?? []];
      }
      $sections[] = ['id' => $l['id'], 'name' => $l['nombre'], 'tag' => (string) $l['etiqueta'], 'desc' => (string) $l['descripcion'], 'weights' => $w, 'groups' => $gs];
    }
    return ['site' => $site, 'sections' => $sections];
  } catch (PDOException $e) {
    return null;   // no hay tablas de la versión 1
  }
}
