<?php
/* ============================================================================
   MODELO (validación y migración)  ·  api/lib/modelo.php
   ----------------------------------------------------------------------------
   Revisa y limpia TODO lo que llega del panel antes de guardarlo. Es la copia
   del lado del servidor de js/core/modelo.js (mismas reglas y límites). La
   forma completa del catálogo está explicada en ese archivo.

   · norm_sitio / norm_contenido / norm_categoria / norm_lista / norm_producto
       → reciben un arreglo del panel y regresan uno limpio y seguro.
   · catalogo_normalizar($c)  → catálogo completo (acepta la versión 1 vieja).
   · migrar_v1($c)            → convierte líneas/grupos/frijoles a la versión 2.
   · normalizar_busqueda($s)  → texto sin acentos en minúsculas (igual que Util.norm).
   · texto_busqueda(...)      → lo que se guarda en productos.busqueda.
   · imagen_incrustada_a_archivo() → fotos "data:image/…" (modo local) → uploads/.

   Si agregas un campo nuevo: agrégalo aquí, en js/core/modelo.js, en la tabla
   (database/esquema-*.sql) y en api/lib/almacen.php (leer y guardar).
   ============================================================================ */

const TIPOS_ATRIBUTO = ['texto', 'numero', 'opcion', 'sino'];
const PATRONES = ['liso', 'manchas', 'vetas', 'bicolor'];
const ICONOS = ['grano', 'herramienta', 'canasta', 'limpieza', 'caja', 'hoja', 'botella', 'bolsa', 'etiqueta', 'estrella'];
const ICONOS_VENTAJA = ['hoja', 'lupa', 'caja', 'camion', 'estrella', 'escudo', 'reloj', 'corazon', 'etiqueta', 'grano'];
const SECCIONES_FOTO = ['tarjeta', 'detalle', 'miniatura'];

/* ---------- Validadores pequeños ---------- */
function corta(string $s, int $max): string { return function_exists('mb_substr') ? mb_substr($s, 0, $max) : substr($s, 0, $max); }
function texto($v, int $max): string {
  if (is_array($v) || is_object($v)) return '';
  $s = preg_replace('/[\x00-\x1F\x7F]/u', ' ', (string) $v);
  return corta(trim((string) $s), $max);
}
function texto_largo($v, int $max): string {
  if (is_array($v) || is_object($v)) return '';
  $s = str_replace(["\r\n", "\r"], "\n", (string) $v);
  $s = preg_replace('/[\x00-\x09\x0B-\x1F\x7F]/u', ' ', $s);
  return corta(trim((string) $s), $max);
}
function booleano($v, bool $def): bool {
  if (is_bool($v)) return $v;
  if ($v === 1 || $v === '1') return true;
  if ($v === 0 || $v === '0') return false;
  return $def;
}
function entero($v, int $def = 0): int { return is_numeric($v) ? (int) round((float) $v) : $def; }
/* Precio entre 0 y 100,000,000 con 2 decimales (igual que Util.precio en JS). */
function precio($v): float { $n = is_numeric($v) ? round((float) $v, 2) : 0; return max(0, min(100000000, $n)); }
function entero_o_nulo($v): ?int { return ($v === '' || $v === null || !is_numeric($v)) ? null : (int) max(0, min(1000000000, round((float) $v))); }
/* Número para JSON: 350.0 → 350 (así la respuesta es igual a la del navegador). */
function num($v) { $f = (float) $v; return $f == floor($f) && abs($f) < 1e15 ? (int) $f : $f; }
function color($v, string $d): string { return preg_match('/^#[0-9a-f]{6}$/i', (string) $v) ? strtolower((string) $v) : $d; }
function id_ok($v): bool { return is_string($v) && preg_match('/^[\w-]{1,40}$/', $v) === 1; }
function id_nuevo(string $pref): string { return $pref . '-' . substr(base_convert(bin2hex(random_bytes(5)), 16, 36), 0, 6); }
/* Id limpio y único dentro de $usados (se agrega a $usados). */
function id_unico($v, string $pref, array &$usados): string {
  $id = id_ok($v) ? $v : '';
  if ($id === '' || isset($usados[$id])) do { $id = id_nuevo($pref); } while (isset($usados[$id]));
  $usados[$id] = true;
  return $id;
}
/* Id legible y libre para algo NUEVO: "Martillo Truper" → "martillo-truper", o "martillo-truper-2" si ya existe. */
function id_libre(string $base, string $pref, array $usados): string {
  $base = slug($base) ?: $pref;
  $id = $base; $n = 2;
  while (isset($usados[$id])) { $id = substr($base, 0, 36) . '-' . $n++; }
  return $id;
}

/* Quita acentos y pasa a minúsculas: "Cocción Ñ" → "coccion n". Igual que Util.norm (JS). */
function normalizar_busqueda($s): string {
  $s = (string) $s;
  if (class_exists('Normalizer')) {
    $s = Normalizer::normalize($s, Normalizer::FORM_D);
    $s = preg_replace('/\p{Mn}+/u', '', $s);
  } else {
    $s = strtr($s, ['á'=>'a','é'=>'e','í'=>'i','ó'=>'o','ú'=>'u','ü'=>'u','ñ'=>'n','à'=>'a','è'=>'e','ì'=>'i','ò'=>'o','ù'=>'u','â'=>'a','ê'=>'e','î'=>'i','ô'=>'o','û'=>'u','ä'=>'a','ë'=>'e','ï'=>'i','ö'=>'o','ç'=>'c','ã'=>'a','õ'=>'o',
      'Á'=>'A','É'=>'E','Í'=>'I','Ó'=>'O','Ú'=>'U','Ü'=>'U','Ñ'=>'N','À'=>'A','È'=>'E','Ì'=>'I','Ò'=>'O','Ù'=>'U','Â'=>'A','Ê'=>'E','Î'=>'I','Ô'=>'O','Û'=>'U','Ä'=>'A','Ë'=>'E','Ï'=>'I','Ö'=>'O','Ç'=>'C','Ã'=>'A','Õ'=>'O']);
  }
  $s = function_exists('mb_strtolower') ? mb_strtolower($s, 'UTF-8') : strtolower($s);
  return trim(preg_replace('/\s+/u', ' ', $s));
}
/* "Flor de mayo" → "flor-de-mayo" (máximo 40 caracteres). */
function slug($s, int $max = 40): string {
  $s = preg_replace('/[^a-z0-9]+/', '-', normalizar_busqueda($s));
  return rtrim(substr(trim($s, '-'), 0, $max), '-');
}
/* Nombre de archivo seguro para fotos. */
function nombre_archivo($v): string { return substr(slug($v, 30), 0, 30) ?: 'foto'; }

/* Rutas de imagen permitidas (relativas, https o incrustadas "data:"). */
function ruta_imagen($v): string {
  $v = trim(is_string($v) ? $v : '');
  if ($v === '') return '';
  if (preg_match('#^https?://[^\s"\'()<>\\\\]+$#i', $v)) return substr($v, 0, 500);
  if (preg_match('#^[\w\-. /]+$#', $v) && strpos($v, '..') === false && $v[0] !== '/') return substr($v, 0, 255);
  return '';
}
/* Fotos incrustadas ("data:image/…;base64,…", modo local) → archivo en uploads/.
   El nombre lleva una huella del contenido: la misma foto no se duplica. */
function imagen_incrustada_a_archivo($v, string $nombre): string {
  $v = is_string($v) ? $v : '';
  if (strncmp($v, 'data:image/', 11) !== 0) return $v;
  if (!preg_match('#^data:image/[a-z+.-]+;base64,([A-Za-z0-9+/=\s]+)$#i', $v, $m)) return '';
  $cfg = config()['subidas'];
  $bin = base64_decode(preg_replace('/\s+/', '', $m[1]), true);
  if ($bin === false || strlen($bin) > $cfg['max_mb'] * 1024 * 1024) return '';
  $info = @getimagesizefromstring($bin);
  $tipos = ['image/webp' => 'webp', 'image/png' => 'png', 'image/jpeg' => 'jpg', 'image/gif' => 'gif'];
  if (!$info || !isset($tipos[$info['mime']])) return '';
  $archivo = nombre_archivo($nombre) . '-' . substr(sha1($bin), 0, 10) . '.' . $tipos[$info['mime']];
  if (!is_dir($cfg['carpeta'])) @mkdir($cfg['carpeta'], 0775, true);
  $destino = $cfg['carpeta'] . '/' . $archivo;
  if (!is_file($destino) && @file_put_contents($destino, $bin) === false) return '';
  return $cfg['ruta_publica'] . '/' . $archivo;
}
function imagen($v, string $nombre): string { return ruta_imagen(imagen_incrustada_a_archivo($v, $nombre)); }

/* Ajuste de foto: null si no hay ajuste. */
function ajuste($a): ?array {
  if (!is_array($a)) return null;
  $n = function ($k, $d) use ($a) { return isset($a[$k]) && is_numeric($a[$k]) ? (float) $a[$k] : $d; };
  $r = [
    'z' => num(round(max(0.5, min(3, $n('z', 1))), 2)),
    'x' => num(round(max(-60, min(60, $n('x', 0))), 1)),
    'y' => num(round(max(-60, min(60, $n('y', 0))), 1)),
    'r' => (int) round(max(-180, min(180, $n('r', 0)))),
    'fit' => in_array($a['fit'] ?? '', ['cover', 'contain'], true) ? $a['fit'] : '',
  ];
  return ($r['z'] == 1 && $r['x'] == 0 && $r['y'] == 0 && $r['r'] == 0 && $r['fit'] === '') ? null : $r;
}
/* Arreglo asociativo a partir de un arreglo u objeto (json_decode puede dar cualquiera de los dos). */
function arr($v): array { return is_array($v) ? $v : (is_object($v) ? (array) $v : []); }
function lista_de($v): array { return is_array($v) ? array_values($v) : []; }

/* ================================================================
   NORMALIZAR
   ================================================================ */
function norm_sitio($s): array {
  $s = arr($s);
  $o = [
    'nombre' => texto($s['nombre'] ?? '', 60) ?: 'Lujoso',
    'colorPrincipal' => preg_match('/^#[0-9a-f]{6}$/i', $s['colorPrincipal'] ?? '') ? $s['colorPrincipal'] : '#d9ab3f',
    'colorFondo' => preg_match('/^#[0-9a-f]{6}$/i', $s['colorFondo'] ?? '') ? $s['colorFondo'] : '#0d2f1c',
    'lema' => texto($s['lema'] ?? '', 120),
    'portada' => imagen($s['portada'] ?? '', 'portada'),
    'fondo' => imagen($s['fondo'] ?? '', 'fondo'),
    'fondoModo' => in_array($s['fondoModo'] ?? '', ['mosaico', 'cubrir'], true) ? $s['fondoModo'] : '',
    'ajuste' => in_array($s['ajuste'] ?? '', ['cover', 'contain'], true) ? $s['ajuste'] : '',
    'animarFondo' => booleano($s['animarFondo'] ?? null, true),
  ];
  $pa = ajuste($s['portadaAjuste'] ?? null);
  if ($pa) $o['portadaAjuste'] = $pa;
  return $o;
}

function norm_contenido($c): array {
  $c = arr($c);
  $ini = arr($c['inicio'] ?? null); $nos = arr($c['nosotros'] ?? null); $con = arr($c['contacto'] ?? null);
  $objetos = function ($v, int $max) { return array_values(array_filter(array_slice(lista_de($v), 0, $max), 'is_array')); };
  $promos = [];
  foreach ($objetos($c['promociones'] ?? [], 12) as $p) {
    $en = arr($p['enlace'] ?? null);
    $x = [
      'id' => id_ok($p['id'] ?? null) ? $p['id'] : id_nuevo('promo'),
      'titulo' => texto($p['titulo'] ?? '', 80), 'texto' => texto_largo($p['texto'] ?? '', 300), 'etiqueta' => texto($p['etiqueta'] ?? '', 30),
      'imagen' => imagen($p['imagen'] ?? '', 'promo'), 'activa' => booleano($p['activa'] ?? null, true),
      'enlace' => ['tipo' => in_array($en['tipo'] ?? '', ['categoria', 'producto', 'url', 'precios'], true) ? $en['tipo'] : '', 'valor' => texto($en['valor'] ?? '', 300)],
    ];
    if ($x['titulo'] !== '') $promos[] = $x;
  }
  $ventajas = [];
  foreach ($objetos($c['ventajas'] ?? [], 8) as $v) {
    $x = ['icono' => in_array($v['icono'] ?? '', ICONOS_VENTAJA, true) ? $v['icono'] : 'estrella', 'titulo' => texto($v['titulo'] ?? '', 60), 'texto' => texto_largo($v['texto'] ?? '', 240)];
    if ($x['titulo'] !== '') $ventajas[] = $x;
  }
  $pasos = [];
  foreach ($objetos($nos['pasos'] ?? [], 8) as $p) { $x = ['titulo' => texto($p['titulo'] ?? '', 60), 'texto' => texto_largo($p['texto'] ?? '', 240)]; if ($x['titulo'] !== '') $pasos[] = $x; }
  $parrafos = array_values(array_filter(array_map(function ($p) { return texto_largo($p, 800); }, array_slice(lista_de($nos['parrafos'] ?? []), 0, 6)), 'strlen'));
  $preguntas = [];
  foreach ($objetos($c['preguntas'] ?? [], 30) as $p) { $x = ['pregunta' => texto($p['pregunta'] ?? '', 200), 'respuesta' => texto_largo($p['respuesta'] ?? '', 1200)]; if ($x['pregunta'] !== '') $preguntas[] = $x; }
  return [
    'inicio' => ['saludo' => texto($ini['saludo'] ?? '', 120), 'titulo' => texto($ini['titulo'] ?? '', 160), 'texto' => texto_largo($ini['texto'] ?? '', 600),
                 'botonPrincipal' => texto($ini['botonPrincipal'] ?? '', 40), 'botonSecundario' => texto($ini['botonSecundario'] ?? '', 40)],
    'promociones' => $promos,
    'ventajas' => $ventajas,
    'nosotros' => ['titulo' => texto($nos['titulo'] ?? '', 120), 'parrafos' => $parrafos, 'pasos' => $pasos],
    'preguntas' => $preguntas,
    'contacto' => ['titulo' => texto($con['titulo'] ?? '', 120), 'mensaje' => texto($con['mensaje'] ?? '', 200), 'whatsapp' => texto($con['whatsapp'] ?? '', 30),
                   'correo' => texto($con['correo'] ?? '', 120), 'horario' => texto($con['horario'] ?? '', 120), 'direccion' => texto($con['direccion'] ?? '', 200)],
    'avisoPrecios' => texto($c['avisoPrecios'] ?? '', 200),
    'pie' => texto($c['pie'] ?? '', 200),
  ];
}

function norm_atributos($lista): array {
  $usados = []; $out = [];
  foreach (array_slice(lista_de($lista), 0, 30) as $a) {
    if (!is_array($a) || texto($a['nombre'] ?? '', 40) === '') continue;
    $tipo = in_array($a['tipo'] ?? '', TIPOS_ATRIBUTO, true) ? $a['tipo'] : 'texto';
    $idb = (is_string($a['id'] ?? null) && preg_match('/^[\w-]{1,30}$/', $a['id'])) ? $a['id'] : slug($a['nombre'], 30);
    $o = ['id' => id_unico($idb, 'atr', $usados), 'nombre' => texto($a['nombre'], 40), 'tipo' => $tipo,
          'filtro' => booleano($a['filtro'] ?? null, false), 'tarjeta' => booleano($a['tarjeta'] ?? null, false)];
    if ($tipo === 'opcion') {
      $ops = is_array($a['opciones'] ?? null) ? $a['opciones'] : explode(',', (string) ($a['opciones'] ?? ''));
      $o['opciones'] = array_slice(array_values(array_unique(array_filter(array_map(function ($x) { return texto($x, 40); }, $ops), 'strlen'))), 0, 30);
    }
    if ($tipo === 'numero') $o['unidad'] = texto($a['unidad'] ?? '', 12);
    $out[] = $o;
  }
  return $out;
}

function norm_categoria($c, array &$usados): array {
  $c = arr($c);
  $nombre = texto($c['nombre'] ?? '', 80) ?: 'Sin nombre';
  return [
    'id' => id_unico(id_ok($c['id'] ?? null) ? $c['id'] : slug($nombre), 'cat', $usados),
    'nombre' => $nombre, 'descripcion' => texto_largo($c['descripcion'] ?? '', 500), 'imagen' => imagen($c['imagen'] ?? '', $nombre),
    'icono' => in_array($c['icono'] ?? '', ICONOS, true) ? $c['icono'] : 'caja',
    'activa' => booleano($c['activa'] ?? null, true), 'orden' => entero($c['orden'] ?? 0),
    'respaldo' => ($c['respaldo'] ?? '') === 'grano' ? 'grano' : 'inicial',
    'etiquetaLista' => texto($c['etiquetaLista'] ?? '', 30) ?: 'Lista',
    'info' => texto_largo($c['info'] ?? '', 1000),
    'atributos' => norm_atributos($c['atributos'] ?? []),
  ];
}

/* $catIds: [id => true] de categorías que existen. $usadosGrupo: ids de grupo ya usados por OTRAS listas. */
function norm_lista($l, array $catIds, array &$usadosGrupo, array &$usados): array {
  $l = arr($l);
  $idsP = []; $pres = [];
  foreach (array_slice(lista_de($l['presentaciones'] ?? []), 0, 20) as $p) {
    if (!is_array($p)) continue;
    $pid = (string) ($p['id'] ?? '');
    if (!preg_match('/^[\w.-]{1,30}$/', $pid)) $pid = id_nuevo('p');
    while (isset($idsP[$pid])) $pid = id_nuevo('p');
    $idsP[$pid] = true;
    $cant = is_numeric($p['cantidad'] ?? null) ? round((float) $p['cantidad'], 3) : 0;
    $x = ['id' => $pid, 'cantidad' => num(max(0, min(1000000000, $cant))), 'nombre' => texto($p['nombre'] ?? '', 40)];
    if ($x['cantidad'] > 0 || $x['nombre'] !== '') $pres[] = $x;
  }
  $grupos = [];
  foreach (array_slice(lista_de($l['grupos'] ?? []), 0, 30) as $g) {
    if (!is_array($g)) continue;
    $precios = [];
    $gp = arr($g['precios'] ?? null);
    foreach ($pres as $p) $precios[$p['id']] = num(precio($gp[$p['id']] ?? 0));
    $grupos[] = ['id' => id_unico($g['id'] ?? null, 'g', $usadosGrupo), 'nombre' => texto($g['nombre'] ?? '', 40), 'precios' => (object) $precios];
  }
  return [
    'id' => id_unico($l['id'] ?? null, 'lista', $usados),
    'categoria' => isset($catIds[$l['categoria'] ?? '']) ? $l['categoria'] : '',
    'nombre' => texto($l['nombre'] ?? '', 80) ?: 'Sin nombre', 'etiqueta' => texto($l['etiqueta'] ?? '', 80),
    'descripcion' => texto_largo($l['descripcion'] ?? '', 500), 'unidad' => texto($l['unidad'] ?? '', 12), 'orden' => entero($l['orden'] ?? 0),
    'presentaciones' => $pres, 'grupos' => $grupos,
  ];
}

/* $ctx = ['categorias' => [id => categoría normalizada], 'grupos' => [idGrupo => ['lista' => id, 'categoria' => id]]] */
function norm_producto($p, array $ctx, array &$usados): array {
  $p = arr($p);
  $cat = $ctx['categorias'][$p['categoria'] ?? ''] ?? null;
  $nombre = texto($p['nombre'] ?? '', 120);
  $o = [
    'id' => id_unico(id_ok($p['id'] ?? null) ? $p['id'] : slug($nombre), 'prod', $usados),
    'categoria' => $cat ? $cat['id'] : '', 'nombre' => $nombre, 'descripcion' => texto_largo($p['descripcion'] ?? '', 2000),
    'imagen' => imagen($p['imagen'] ?? '', $nombre),
    'galeria' => array_slice(array_values(array_filter(array_map(function ($g) use ($nombre) { return imagen($g, $nombre); }, lista_de($p['galeria'] ?? [])), 'strlen')), 0, 12),
    'orden' => entero($p['orden'] ?? 0),
    'activo' => booleano($p['activo'] ?? null, true), 'destacado' => booleano($p['destacado'] ?? null, false), 'disponible' => booleano($p['disponible'] ?? null, true),
    'lista' => '', 'grupo' => '', 'variantes' => [], 'atributos' => [], 'extras' => [], 'dibujo' => null,
  ];
  $g = $ctx['grupos'][$p['grupo'] ?? ''] ?? null;
  if ($g && $g['categoria'] === $o['categoria']) { $o['lista'] = $g['lista']; $o['grupo'] = $p['grupo']; }
  else {
    $ids = [];
    foreach (array_slice(lista_de($p['variantes'] ?? []), 0, 50) as $v) {
      if (!is_array($v) || texto($v['nombre'] ?? '', 80) === '') continue;
      $vid = (string) ($v['id'] ?? '');
      if (!preg_match('/^[\w.-]{1,30}$/', $vid)) $vid = id_nuevo('v');
      while (isset($ids[$vid])) $vid = id_nuevo('v');
      $ids[$vid] = true;
      $o['variantes'][] = ['id' => $vid, 'nombre' => texto($v['nombre'], 80), 'precio' => num(precio($v['precio'] ?? 0)), 'existencia' => entero_o_nulo($v['existencia'] ?? null)];
    }
  }
  $vals = arr($p['atributos'] ?? null);
  foreach ($cat ? $cat['atributos'] : [] as $a) {
    if (!array_key_exists($a['id'], $vals)) continue;
    $v = $vals[$a['id']];
    if ($v === null || $v === '') continue;
    if ($a['tipo'] === 'numero') { if (is_numeric($v)) $o['atributos'][$a['id']] = num($v); }
    elseif ($a['tipo'] === 'sino') $o['atributos'][$a['id']] = booleano($v, false);
    else { $s = $a['tipo'] === 'opcion' ? texto($v, 80) : texto_largo($v, 300); if ($s !== '') $o['atributos'][$a['id']] = $s; }
  }
  $o['atributos'] = (object) $o['atributos'];
  foreach (array_slice(lista_de($p['extras'] ?? []), 0, 30) as $e) {
    if (!is_array($e)) continue;
    $x = ['nombre' => texto($e['nombre'] ?? '', 40), 'valor' => texto_largo($e['valor'] ?? '', 300)];
    if ($x['nombre'] !== '' && $x['valor'] !== '') $o['extras'][] = $x;
  }
  if (is_array($p['dibujo'] ?? null)) {
    $d = $p['dibujo'];
    $o['dibujo'] = ['pat' => in_array($d['pat'] ?? '', PATRONES, true) ? $d['pat'] : 'liso', 'c1' => color($d['c1'] ?? '', '#b98a55'), 'c2' => color($d['c2'] ?? '', '#e2c08e'), 'c3' => color($d['c3'] ?? '', '#4a2a16')];
  }
  $aj = [];
  foreach (SECCIONES_FOTO as $s) { $v = ajuste($p['ajustes'][$s] ?? null); if ($v) $aj[$s] = $v; }
  if ($aj) $o['ajustes'] = $aj;
  return $o;
}

/* Contexto para validar productos a partir de categorías y listas ya normalizadas. */
function contexto_de(array $categorias, array $listas): array {
  $ctx = ['categorias' => [], 'grupos' => []];
  foreach ($categorias as $c) $ctx['categorias'][$c['id']] = $c;
  foreach ($listas as $l) foreach ($l['grupos'] as $g) $ctx['grupos'][$g['id']] = ['lista' => $l['id'], 'categoria' => $l['categoria']];
  return $ctx;
}

/* Catálogo completo limpio. Acepta la versión 1 (se migra). */
function catalogo_normalizar($c): array {
  if (!is_array($c)) throw new InvalidArgumentException('El catálogo no tiene un formato válido.');
  if (!is_array($c['categorias'] ?? null) && is_array($c['sections'] ?? null)) $c = migrar_v1($c);
  $usados = []; $categorias = [];
  foreach (array_slice(lista_de($c['categorias'] ?? []), 0, 200) as $x) $categorias[] = norm_categoria($x, $usados);
  $catIds = array_fill_keys(array_column($categorias, 'id'), true);
  $usadosL = []; $usadosG = []; $listas = [];
  foreach (array_slice(lista_de($c['listas'] ?? []), 0, 500) as $l) { $n = norm_lista($l, $catIds, $usadosG, $usadosL); if ($n['categoria'] !== '') $listas[] = $n; }
  $ctx = contexto_de($categorias, $listas);
  $usadosP = []; $productos = [];
  foreach (array_slice(lista_de($c['productos'] ?? []), 0, 20000) as $p) { $n = norm_producto($p, $ctx, $usadosP); if ($n['nombre'] !== '' && $n['categoria'] !== '') $productos[] = $n; }
  return ['version' => 2, 'sitio' => norm_sitio($c['sitio'] ?? null), 'contenido' => norm_contenido($c['contenido'] ?? null),
          'categorias' => $categorias, 'listas' => $listas, 'productos' => $productos];
}

/* ================================================================
   MIGRACIÓN versión 1 → 2 (misma lógica que Modelo.migrarV1 en JS)
   ================================================================ */
function migrar_v1(array $v): array {
  $site = arr($v['site'] ?? null);
  $cat = [
    'id' => 'frijoles', 'nombre' => 'Frijoles', 'icono' => 'grano', 'activa' => true, 'orden' => 0,
    'descripcion' => 'Frijol mexicano seleccionado, por línea de precio. Consulta el origen y el precio por peso de cada variedad.',
    'respaldo' => 'grano', 'etiquetaLista' => 'Línea', 'info' => '',
    'atributos' => [
      ['id' => 'origen', 'nombre' => 'Origen', 'tipo' => 'texto', 'tarjeta' => true, 'filtro' => false],
      ['id' => 'tamano', 'nombre' => 'Tamaño', 'tipo' => 'opcion', 'opciones' => ['Chico', 'Mediano', 'Grande'], 'filtro' => true, 'tarjeta' => false],
      ['id' => 'coccion', 'nombre' => 'Cocción', 'tipo' => 'texto', 'filtro' => false, 'tarjeta' => false],
      ['id' => 'uso', 'nombre' => 'Ideal para', 'tipo' => 'texto', 'filtro' => false, 'tarjeta' => false],
    ],
  ];
  $listas = []; $productos = []; $orden = 0;
  foreach (lista_de($v['sections'] ?? []) as $si => $s) {
    if (!is_array($s)) continue;
    $pesos = is_array($s['weights'] ?? null) && $s['weights'] ? array_values($s['weights']) : [14, 28, 112, 224];
    $grupos = [];
    foreach (lista_de($s['groups'] ?? []) as $g) {
      $pr = [];
      foreach ($pesos as $i => $w) $pr[(string) $w] = precio($g['prices'][$i] ?? 0);
      $grupos[] = ['id' => $g['id'] ?? '', 'nombre' => '', 'precios' => $pr];
      foreach (lista_de($g['beans'] ?? []) as $b) {
        $productos[] = [
          'id' => $b['id'] ?? '', 'categoria' => 'frijoles', 'nombre' => $b['name'] ?? '', 'descripcion' => $b['desc'] ?? '', 'imagen' => $b['img'] ?? '', 'galeria' => [],
          'orden' => $orden++, 'activo' => true, 'destacado' => false, 'disponible' => true, 'lista' => $s['id'] ?? '', 'grupo' => $g['id'] ?? '', 'variantes' => [],
          'atributos' => ['origen' => $b['origin'] ?? '', 'tamano' => $b['size'] ?? '', 'coccion' => $b['cook'] ?? '', 'uso' => $b['use'] ?? ''],
          'extras' => [], 'dibujo' => ['pat' => $b['pat'] ?? 'liso', 'c1' => $b['c1'] ?? '', 'c2' => $b['c2'] ?? '', 'c3' => $b['c3'] ?? ''], 'ajustes' => $b['ajustes'] ?? null,
        ];
      }
    }
    $listas[] = [
      'id' => $s['id'] ?? '', 'categoria' => 'frijoles', 'nombre' => $s['name'] ?? '', 'etiqueta' => $s['tag'] ?? '', 'descripcion' => $s['desc'] ?? '', 'unidad' => 'g', 'orden' => $si,
      'presentaciones' => array_map(function ($w) { return ['id' => (string) $w, 'cantidad' => (float) $w, 'nombre' => '']; }, $pesos),
      'grupos' => $grupos,
    ];
  }
  return [
    'version' => 2,
    'sitio' => ['nombre' => 'Lujoso', 'lema' => 'Frijol mexicano seleccionado', 'portada' => $site['portada'] ?? '', 'portadaAjuste' => $site['portadaAjuste'] ?? null,
                'fondo' => $site['fondo'] ?? '', 'fondoModo' => $site['fondoModo'] ?? '', 'ajuste' => $site['ajuste'] ?? '', 'animarFondo' => true],
    'contenido' => $v['contenido'] ?? null,
    'categorias' => [$cat], 'listas' => $listas, 'productos' => $productos,
  ];
}

/* ================================================================
   TEXTO DE BÚSQUEDA (columna productos.busqueda)
   Igual que Modelo.textoBusqueda (JS): nombre, categoría, lista, etiqueta,
   descripción, valores de atributos, extras y nombres de variantes.
   ================================================================ */
function valor_atributo(array $a, $v): string {
  if ($a['tipo'] === 'sino') return $v ? 'Sí' : 'No';
  if ($a['tipo'] === 'numero') return (string) num($v) . (($a['unidad'] ?? '') !== '' ? ' ' . $a['unidad'] : '');
  return (string) $v;
}
/* Atributos con valor → [['id','nombre','valor']]. */
function atributos_de(?array $cat, array $p, bool $soloTarjeta = false): array {
  if (!$cat) return [];
  $vals = (array) $p['atributos']; $out = [];
  foreach ($cat['atributos'] as $a) {
    if ($soloTarjeta && empty($a['tarjeta'])) continue;
    if (!array_key_exists($a['id'], $vals) || $vals[$a['id']] === '') continue;
    $out[] = ['id' => $a['id'], 'nombre' => $a['nombre'], 'valor' => valor_atributo($a, $vals[$a['id']])];
  }
  return $out;
}
function texto_busqueda(array $p, ?array $cat, ?array $lista): string {
  $partes = [$p['nombre'], $cat['nombre'] ?? '', $lista['nombre'] ?? '', $lista['etiqueta'] ?? '', $p['descripcion']];
  foreach (atributos_de($cat, $p) as $a) $partes[] = $a['valor'];
  foreach ($p['extras'] as $e) $partes[] = $e['nombre'] . ' ' . $e['valor'];
  foreach ($p['variantes'] as $v) $partes[] = $v['nombre'];
  return normalizar_busqueda(implode(' ', array_filter($partes, function ($x) { return $x !== '' && $x !== null; })));
}
