<?php
/* ============================================================================
   ALMACÉN (leer y guardar en la base de datos)  ·  api/lib/almacen.php
   ----------------------------------------------------------------------------
   LEER
   · catalogo_cargar($pdo)        → catálogo COMPLETO (panel, respaldo y
                                     js/catalogo-inicial.js). Incluye ocultos.
   · categorias_todas / listas_todas / productos_de_filas → piezas que usan
                                     las consultas públicas (api/lib/consultas.php).
   GUARDAR (cada una valida con api/lib/modelo.php y usa una transacción)
   · categoria_guardar / categoria_eliminar
   · lista_guardar / lista_eliminar
   · producto_guardar / producto_eliminar
   · ordenar($pdo, 'categorias'|'productos', [ids])
   · sitio_guardar / contenido_guardar
   · catalogo_reemplazar($pdo, $catalogo)   → importar un catálogo entero
   DESPUÉS DE GUARDAR (los llama api/admin.php)
   · subidas_limpiar()             → borra de uploads/ las fotos que ya no se usan
   · catalogo_escribir_codigo()    → reescribe js/catalogo-inicial.js

   Los campos JSON (atributos, extras, galería, dibujo, ajustes) se guardan
   como texto para funcionar igual en MySQL, MariaDB y SQLite.
   ============================================================================ */

function jenc($v): string { return json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); }
function jdec($v, $def = null) { if ($v === null || $v === '') return $def; $d = json_decode((string) $v, true); return $d === null ? $def : $d; }
function ahora(): string { return date('c'); }
/* Placeholders "?, ?, ?" para IN (...). */
function marcas(array $xs): string { return implode(',', array_fill(0, max(1, count($xs)), '?')); }

/* ================================================================
   LEER
   ================================================================ */
function sitio_de_bd(PDO $pdo): array { return norm_sitio(jdec(ajuste_leer($pdo, 'sitio'), [])); }
function contenido_de_bd(PDO $pdo): array { return norm_contenido(jdec(ajuste_leer($pdo, 'contenido'), [])); }

function fila_categoria(array $r): array {
  return ['id' => $r['id'], 'nombre' => $r['nombre'], 'descripcion' => (string) $r['descripcion'], 'imagen' => (string) $r['imagen'], 'icono' => $r['icono'],
          'activa' => (bool) $r['activa'], 'orden' => (int) $r['orden'], 'respaldo' => $r['respaldo'], 'etiquetaLista' => $r['etiqueta_lista'],
          'info' => (string) $r['info'], 'atributos' => jdec($r['atributos'], [])];
}
/* [id => categoría] de todas las categorías (son pocas). */
function categorias_todas(PDO $pdo): array {
  $out = [];
  foreach ($pdo->query('SELECT * FROM categorias') as $r) $out[$r['id']] = fila_categoria($r);
  return $out;
}

/* [id => lista con presentaciones y grupos (con precios)]. $categoria limita a una categoría. */
function listas_todas(PDO $pdo, ?string $categoria = null): array {
  $w = $categoria !== null ? ' WHERE categoria_id = ?' : '';
  $st = $pdo->prepare('SELECT * FROM listas_precio' . $w); $st->execute($categoria !== null ? [$categoria] : []);
  $listas = [];
  foreach ($st as $r) $listas[$r['id']] = ['id' => $r['id'], 'categoria' => $r['categoria_id'], 'nombre' => $r['nombre'], 'etiqueta' => (string) $r['etiqueta'],
    'descripcion' => (string) $r['descripcion'], 'unidad' => (string) $r['unidad'], 'orden' => (int) $r['orden'], 'presentaciones' => [], 'grupos' => []];
  if (!$listas) return [];
  $ids = array_keys($listas); $in = marcas($ids);
  $st = $pdo->prepare("SELECT * FROM lista_presentaciones WHERE lista_id IN ($in) ORDER BY lista_id, orden"); $st->execute($ids);
  foreach ($st as $r) $listas[$r['lista_id']]['presentaciones'][] = ['id' => $r['id'], 'cantidad' => num($r['cantidad']), 'nombre' => (string) $r['nombre']];
  $grupos = [];
  $st = $pdo->prepare("SELECT * FROM grupos_precio WHERE lista_id IN ($in) ORDER BY lista_id, orden"); $st->execute($ids);
  foreach ($st as $r) $grupos[$r['id']] = ['lista' => $r['lista_id'], 'g' => ['id' => $r['id'], 'nombre' => (string) $r['nombre'], 'precios' => []]];
  if ($grupos) {
    $gids = array_keys($grupos);
    $st = $pdo->prepare('SELECT * FROM precios_grupo WHERE grupo_id IN (' . marcas($gids) . ')'); $st->execute($gids);
    foreach ($st as $r) $grupos[$r['grupo_id']]['g']['precios'][$r['presentacion_id']] = num($r['precio']);
  }
  foreach ($grupos as $x) {
    // precios en el orden de las presentaciones, 0 si falta
    $l = &$listas[$x['lista']]; $pr = [];
    foreach ($l['presentaciones'] as $p) $pr[$p['id']] = $x['g']['precios'][$p['id']] ?? 0;
    $x['g']['precios'] = (object) $pr;
    $l['grupos'][] = $x['g'];
    unset($l);
  }
  return $listas;
}

/* Convierte filas de "productos" en productos completos (con variantes). */
function productos_de_filas(PDO $pdo, array $filas): array {
  if (!$filas) return [];
  $sinGrupo = array_values(array_map(function ($f) { return $f['id']; }, array_filter($filas, function ($f) { return !$f['grupo_id']; })));
  $vars = [];
  if ($sinGrupo) {
    $st = $pdo->prepare('SELECT * FROM producto_variantes WHERE producto_id IN (' . marcas($sinGrupo) . ') ORDER BY producto_id, orden');
    $st->execute($sinGrupo);
    foreach ($st as $v) $vars[$v['producto_id']][] = ['id' => $v['id'], 'nombre' => $v['nombre'], 'precio' => num($v['precio']), 'existencia' => $v['existencia'] === null ? null : (int) $v['existencia']];
  }
  $out = [];
  foreach ($filas as $f) {
    $p = ['id' => $f['id'], 'categoria' => $f['categoria_id'], 'nombre' => $f['nombre'], 'descripcion' => (string) $f['descripcion'], 'imagen' => (string) $f['imagen'],
          'galeria' => jdec($f['galeria'], []), 'orden' => (int) $f['orden'], 'activo' => (bool) $f['activo'], 'destacado' => (bool) $f['destacado'], 'disponible' => (bool) $f['disponible'],
          'lista' => (string) $f['lista_id'], 'grupo' => (string) $f['grupo_id'], 'variantes' => $vars[$f['id']] ?? [],
          'atributos' => (object) jdec($f['atributos'], []), 'extras' => jdec($f['extras'], []), 'dibujo' => jdec($f['dibujo'], null)];
    $aj = jdec($f['ajustes_imagen'], null);
    if ($aj) $p['ajustes'] = $aj;
    $out[] = $p;
  }
  return $out;
}

/* Catálogo completo (versión 2), con la misma forma que js/catalogo-inicial.js. */
function catalogo_cargar(?PDO $pdo = null): array {
  $pdo = $pdo ?: bd();
  $cats = array_values(categorias_todas($pdo));
  usort($cats, 'cmp_orden');
  $listas = array_values(listas_todas($pdo));
  usort($listas, function ($a, $b) { return ($a['orden'] <=> $b['orden']) ?: strcmp($a['id'], $b['id']); });
  $productos = productos_de_filas($pdo, $pdo->query('SELECT * FROM productos ORDER BY orden, id')->fetchAll());
  return catalogo_normalizar(['sitio' => sitio_de_bd($pdo), 'contenido' => contenido_de_bd($pdo), 'categorias' => $cats, 'listas' => $listas, 'productos' => $productos]);
}

/* Orden: campo "orden", luego nombre sin acentos, luego id (igual que Modelo.porOrden en JS). */
function cmp_orden(array $a, array $b): int {
  return ($a['orden'] <=> $b['orden']) ?: (strcmp(normalizar_busqueda($a['nombre']), normalizar_busqueda($b['nombre'])) ?: strcmp($a['id'], $b['id']));
}

/* ================================================================
   GUARDAR
   ================================================================ */
function en_transaccion(PDO $pdo, callable $fn) {
  $pdo->beginTransaction();
  try { $r = $fn(); $pdo->commit(); return $r; }
  catch (Throwable $e) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $e; }
}
function ids_de(PDO $pdo, string $tabla, string $excepto = ''): array {
  $u = [];
  foreach ($pdo->query("SELECT id FROM $tabla")->fetchAll(PDO::FETCH_COLUMN) as $id) if ($id !== $excepto) $u[$id] = true;
  return $u;
}
function existe(PDO $pdo, string $tabla, string $id): bool {
  $st = $pdo->prepare("SELECT COUNT(*) FROM $tabla WHERE id = ?"); $st->execute([$id]); return (bool) $st->fetchColumn();
}

function sitio_guardar(PDO $pdo, $s): void { ajuste_escribir($pdo, 'sitio', jenc(norm_sitio($s))); }
function contenido_guardar(PDO $pdo, $c): void { ajuste_escribir($pdo, 'contenido', jenc(norm_contenido($c))); }

function categoria_insertar(PDO $pdo, array $c): void {
  $pdo->prepare('INSERT INTO categorias (id, nombre, descripcion, imagen, icono, activa, orden, respaldo, etiqueta_lista, info, atributos) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      ->execute([$c['id'], $c['nombre'], $c['descripcion'], $c['imagen'], $c['icono'], (int) $c['activa'], $c['orden'], $c['respaldo'], $c['etiquetaLista'], $c['info'], jenc($c['atributos'])]);
}
/* Crea ($nueva = true) o actualiza una categoría. Regresa su id. */
function categoria_guardar(PDO $pdo, $datos, bool $nueva): string {
  return en_transaccion($pdo, function () use ($pdo, $datos, $nueva) {
    $datos = arr($datos);
    $id = (string) ($datos['id'] ?? '');
    if ($nueva) {
      $datos['id'] = id_libre((string) ($datos['nombre'] ?? ''), 'categoria', ids_de($pdo, 'categorias'));
      if (!isset($datos['orden'])) $datos['orden'] = (int) $pdo->query('SELECT COALESCE(MAX(orden), -1) + 1 FROM categorias')->fetchColumn();
    } elseif (!id_ok($id) || !existe($pdo, 'categorias', $id)) throw new ErrorUsuario('Esa categoría ya no existe. Recarga el panel.');
    $usados = ids_de($pdo, 'categorias', $nueva ? '' : $id);
    $c = norm_categoria($datos, $usados);
    if ($nueva) categoria_insertar($pdo, $c);
    else $pdo->prepare('UPDATE categorias SET nombre = ?, descripcion = ?, imagen = ?, icono = ?, activa = ?, orden = ?, respaldo = ?, etiqueta_lista = ?, info = ?, atributos = ? WHERE id = ?')
             ->execute([$c['nombre'], $c['descripcion'], $c['imagen'], $c['icono'], (int) $c['activa'], $c['orden'], $c['respaldo'], $c['etiquetaLista'], $c['info'], jenc($c['atributos']), $c['id']]);
    busqueda_actualizar($pdo, 'categoria_id = ?', [$c['id']]);
    return $c['id'];
  });
}
function categoria_eliminar(PDO $pdo, string $id): void {
  $st = $pdo->prepare('SELECT COUNT(*) FROM productos WHERE categoria_id = ?'); $st->execute([$id]);
  $n = (int) $st->fetchColumn();
  if ($n) throw new ErrorUsuario("Esta categoría tiene $n " . ($n === 1 ? 'producto' : 'productos') . '. Muévelos a otra categoría o elimínalos primero.');
  en_transaccion($pdo, function () use ($pdo, $id) {
    $pdo->prepare('DELETE FROM listas_precio WHERE categoria_id = ?')->execute([$id]);   // borra sus presentaciones, grupos y precios
    $pdo->prepare('DELETE FROM categorias WHERE id = ?')->execute([$id]);
  });
}

function lista_insertar_partes(PDO $pdo, array $l): void {
  $iP = $pdo->prepare('INSERT INTO lista_presentaciones (lista_id, id, cantidad, nombre, orden) VALUES (?, ?, ?, ?, ?)');
  foreach ($l['presentaciones'] as $i => $p) $iP->execute([$l['id'], $p['id'], $p['cantidad'], $p['nombre'], $i]);
  $iG = $pdo->prepare('INSERT INTO grupos_precio (id, lista_id, nombre, orden) VALUES (?, ?, ?, ?)');
  $iPr = $pdo->prepare('INSERT INTO precios_grupo (grupo_id, presentacion_id, precio) VALUES (?, ?, ?)');
  foreach ($l['grupos'] as $i => $g) {
    $iG->execute([$g['id'], $l['id'], $g['nombre'], $i]);
    foreach ((array) $g['precios'] as $pid => $pr) $iPr->execute([$g['id'], (string) $pid, $pr]);
  }
}
/* Crea o actualiza una lista de precios completa (presentaciones, grupos y precios).
   Los productos que estaban en un grupo que ya no existe quedan "sin precio". */
function lista_guardar(PDO $pdo, $datos, bool $nueva): string {
  return en_transaccion($pdo, function () use ($pdo, $datos, $nueva) {
    $datos = arr($datos);
    $id = (string) ($datos['id'] ?? '');
    $catIds = ids_de($pdo, 'categorias');
    if ($nueva) {
      $datos['id'] = id_libre((string) ($datos['nombre'] ?? ''), 'lista', ids_de($pdo, 'listas_precio'));
      if (!isset($datos['orden'])) { $st = $pdo->prepare('SELECT COALESCE(MAX(orden), -1) + 1 FROM listas_precio WHERE categoria_id = ?'); $st->execute([(string) ($datos['categoria'] ?? '')]); $datos['orden'] = (int) $st->fetchColumn(); }
    } else {
      if (!id_ok($id)) throw new ErrorUsuario('Esa lista de precios ya no existe. Recarga el panel.');
      $st = $pdo->prepare('SELECT categoria_id FROM listas_precio WHERE id = ?'); $st->execute([$id]);
      $cat = $st->fetchColumn();
      if ($cat === false) throw new ErrorUsuario('Esa lista de precios ya no existe. Recarga el panel.');
      $datos['categoria'] = $cat;   // una lista no cambia de categoría
    }
    $usados = ids_de($pdo, 'listas_precio', $nueva ? '' : $id);
    $st = $pdo->prepare('SELECT id FROM grupos_precio WHERE lista_id <> ?'); $st->execute([$nueva ? '' : $id]);
    $usadosG = array_fill_keys($st->fetchAll(PDO::FETCH_COLUMN), true);
    $l = norm_lista($datos, $catIds, $usadosG, $usados);
    if ($l['categoria'] === '') throw new ErrorUsuario('Elige una categoría que exista para la lista de precios.');
    if ($nueva) $pdo->prepare('INSERT INTO listas_precio (id, categoria_id, nombre, etiqueta, descripcion, unidad, orden) VALUES (?, ?, ?, ?, ?, ?, ?)')
                    ->execute([$l['id'], $l['categoria'], $l['nombre'], $l['etiqueta'], $l['descripcion'], $l['unidad'], $l['orden']]);
    else {
      $pdo->prepare('UPDATE listas_precio SET nombre = ?, etiqueta = ?, descripcion = ?, unidad = ?, orden = ? WHERE id = ?')
          ->execute([$l['nombre'], $l['etiqueta'], $l['descripcion'], $l['unidad'], $l['orden'], $l['id']]);
      $pdo->prepare('DELETE FROM grupos_precio WHERE lista_id = ?')->execute([$l['id']]);          // y sus precios
      $pdo->prepare('DELETE FROM lista_presentaciones WHERE lista_id = ?')->execute([$l['id']]);
    }
    lista_insertar_partes($pdo, $l);
    // Productos cuya columna ya no existe: quedan "sin precio" (y se actualiza su texto de búsqueda)
    $gids = array_column($l['grupos'], 'id');
    $cond = 'lista_id = ?' . ($gids ? ' AND grupo_id NOT IN (' . marcas($gids) . ')' : '');
    $st = $pdo->prepare("SELECT id FROM productos WHERE $cond"); $st->execute(array_merge([$l['id']], $gids));
    $huerfanos = $st->fetchAll(PDO::FETCH_COLUMN);
    $pdo->prepare("UPDATE productos SET lista_id = NULL, grupo_id = NULL WHERE $cond")->execute(array_merge([$l['id']], $gids));
    busqueda_actualizar($pdo, 'lista_id = ?', [$l['id']]);
    if ($huerfanos) busqueda_actualizar($pdo, 'id IN (' . marcas($huerfanos) . ')', $huerfanos);
    return $l['id'];
  });
}
function lista_eliminar(PDO $pdo, string $id): void {
  en_transaccion($pdo, function () use ($pdo, $id) {
    $st = $pdo->prepare('SELECT id FROM productos WHERE lista_id = ?'); $st->execute([$id]);
    $afectados = $st->fetchAll(PDO::FETCH_COLUMN);
    $pdo->prepare('UPDATE productos SET lista_id = NULL, grupo_id = NULL WHERE lista_id = ?')->execute([$id]);
    $pdo->prepare('DELETE FROM listas_precio WHERE id = ?')->execute([$id]);
    // quedaron "sin precio": su texto de búsqueda ya no lleva el nombre de la lista
    if ($afectados) busqueda_actualizar($pdo, 'id IN (' . marcas($afectados) . ')', $afectados);
  });
}

/* Contexto para validar productos: categorías y a qué lista/categoría pertenece cada grupo. */
function contexto_bd(PDO $pdo): array {
  $ctx = ['categorias' => categorias_todas($pdo), 'grupos' => []];
  foreach ($pdo->query('SELECT g.id, g.lista_id, l.categoria_id FROM grupos_precio g JOIN listas_precio l ON l.id = g.lista_id') as $r)
    $ctx['grupos'][$r['id']] = ['lista' => $r['lista_id'], 'categoria' => $r['categoria_id']];
  return $ctx;
}
function producto_insertar(PDO $pdo, array $p, string $busqueda): void {
  $pdo->prepare('INSERT INTO productos (id, categoria_id, nombre, descripcion, imagen, galeria, activo, destacado, disponible, orden, lista_id, grupo_id, atributos, extras, dibujo, ajustes_imagen, busqueda, creado, actualizado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      ->execute([$p['id'], $p['categoria'], $p['nombre'], $p['descripcion'], $p['imagen'], jenc($p['galeria']), (int) $p['activo'], (int) $p['destacado'], (int) $p['disponible'], $p['orden'],
                 $p['lista'] ?: null, $p['grupo'] ?: null, jenc($p['atributos']), jenc($p['extras']), $p['dibujo'] ? jenc($p['dibujo']) : null,
                 isset($p['ajustes']) ? jenc($p['ajustes']) : null, $busqueda, ahora(), ahora()]);
  variantes_insertar($pdo, $p);
}
function variantes_insertar(PDO $pdo, array $p): void {
  $iV = $pdo->prepare('INSERT INTO producto_variantes (producto_id, id, nombre, precio, existencia, orden) VALUES (?, ?, ?, ?, ?, ?)');
  foreach ($p['variantes'] as $i => $v) $iV->execute([$p['id'], $v['id'], $v['nombre'], $v['precio'], $v['existencia'], $i]);
}
function busqueda_de(PDO $pdo, array $p, array $cats): string {
  $lista = null;
  if ($p['lista'] !== '') { $ls = listas_todas($pdo, $p['categoria']); $lista = $ls[$p['lista']] ?? null; }
  return texto_busqueda($p, $cats[$p['categoria']] ?? null, $lista);
}
/* Crea o actualiza un producto. Regresa su id. */
function producto_guardar(PDO $pdo, $datos, bool $nuevo): string {
  return en_transaccion($pdo, function () use ($pdo, $datos, $nuevo) {
    $datos = arr($datos);
    $id = (string) ($datos['id'] ?? '');
    if ($nuevo) {
      $datos['id'] = id_libre((string) ($datos['nombre'] ?? ''), 'producto', ids_de($pdo, 'productos'));
      if (empty($datos['orden'])) $datos['orden'] = (int) $pdo->query('SELECT COALESCE(MAX(orden), -1) + 1 FROM productos')->fetchColumn();
    } elseif (!id_ok($id) || !existe($pdo, 'productos', $id)) throw new ErrorUsuario('Ese producto ya no existe. Recarga el panel.');
    $ctx = contexto_bd($pdo);
    $usados = ids_de($pdo, 'productos', $nuevo ? '' : $id);
    $p = norm_producto($datos, $ctx, $usados);
    if ($p['nombre'] === '') throw new ErrorUsuario('Escribe el nombre del producto.');
    if ($p['categoria'] === '') throw new ErrorUsuario('Elige una categoría para el producto.');
    $busq = busqueda_de($pdo, $p, $ctx['categorias']);
    if ($nuevo) producto_insertar($pdo, $p, $busq);
    else {
      $pdo->prepare('UPDATE productos SET categoria_id = ?, nombre = ?, descripcion = ?, imagen = ?, galeria = ?, activo = ?, destacado = ?, disponible = ?, orden = ?, lista_id = ?, grupo_id = ?, atributos = ?, extras = ?, dibujo = ?, ajustes_imagen = ?, busqueda = ?, actualizado = ? WHERE id = ?')
          ->execute([$p['categoria'], $p['nombre'], $p['descripcion'], $p['imagen'], jenc($p['galeria']), (int) $p['activo'], (int) $p['destacado'], (int) $p['disponible'], $p['orden'],
                     $p['lista'] ?: null, $p['grupo'] ?: null, jenc($p['atributos']), jenc($p['extras']), $p['dibujo'] ? jenc($p['dibujo']) : null,
                     isset($p['ajustes']) ? jenc($p['ajustes']) : null, $busq, ahora(), $p['id']]);
      $pdo->prepare('DELETE FROM producto_variantes WHERE producto_id = ?')->execute([$p['id']]);
      variantes_insertar($pdo, $p);
    }
    return $p['id'];
  });
}
function producto_eliminar(PDO $pdo, string $id): void { $pdo->prepare('DELETE FROM productos WHERE id = ?')->execute([$id]); }

/* Cambia el orden: ids en el orden deseado (posición = nuevo "orden"). */
function ordenar(PDO $pdo, string $tabla, $ids): void {
  if (!in_array($tabla, ['categorias', 'productos'], true)) return;
  en_transaccion($pdo, function () use ($pdo, $tabla, $ids) {
    $st = $pdo->prepare("UPDATE $tabla SET orden = ? WHERE id = ?");
    foreach (array_slice(lista_de($ids), 0, 5000) as $i => $id) if (id_ok($id)) $st->execute([$i, $id]);
  });
}

/* Vuelve a calcular productos.busqueda (cuando cambia el nombre de su categoría, lista o atributos). */
function busqueda_actualizar(PDO $pdo, string $where, array $params): void {
  $st = $pdo->prepare("SELECT * FROM productos WHERE $where"); $st->execute($params);
  $productos = productos_de_filas($pdo, $st->fetchAll());
  if (!$productos) return;
  $cats = categorias_todas($pdo); $listas = listas_todas($pdo);
  $up = $pdo->prepare('UPDATE productos SET busqueda = ? WHERE id = ?');
  foreach ($productos as $p) $up->execute([texto_busqueda($p, $cats[$p['categoria']] ?? null, $listas[$p['lista']] ?? null), $p['id']]);
}

/* Reemplaza TODO el catálogo (importar un archivo o la primera carga). */
function catalogo_reemplazar(PDO $pdo, array $c): void {
  $c = catalogo_normalizar($c);
  en_transaccion($pdo, function () use ($pdo, $c) {
    foreach (['producto_variantes', 'productos', 'precios_grupo', 'grupos_precio', 'lista_presentaciones', 'listas_precio', 'categorias'] as $t) $pdo->exec("DELETE FROM $t");
    ajuste_escribir($pdo, 'sitio', jenc($c['sitio']));
    ajuste_escribir($pdo, 'contenido', jenc($c['contenido']));
    $cats = [];
    foreach ($c['categorias'] as $x) { categoria_insertar($pdo, $x); $cats[$x['id']] = $x; }
    $listas = [];
    foreach ($c['listas'] as $l) {
      $pdo->prepare('INSERT INTO listas_precio (id, categoria_id, nombre, etiqueta, descripcion, unidad, orden) VALUES (?, ?, ?, ?, ?, ?, ?)')
          ->execute([$l['id'], $l['categoria'], $l['nombre'], $l['etiqueta'], $l['descripcion'], $l['unidad'], $l['orden']]);
      lista_insertar_partes($pdo, $l);
      $listas[$l['id']] = $l;
    }
    foreach ($c['productos'] as $p) producto_insertar($pdo, $p, texto_busqueda($p, $cats[$p['categoria']] ?? null, $listas[$p['lista']] ?? null));
  });
}

/* ================================================================
   FOTOS SIN USAR Y SINCRONIZACIÓN DEL CÓDIGO
   ================================================================ */
/* Nombres de archivo de uploads/ que usa un catálogo. */
function subidas_usadas(array $c): array {
  $c = json_decode(json_encode($c), true);
  $pub = config()['subidas']['ruta_publica'] . '/';
  $u = [];
  $add = function ($p) use (&$u, $pub) { if (is_string($p) && strpos($p, $pub) === 0) $u[basename($p)] = true; };
  $add($c['sitio']['portada'] ?? ''); $add($c['sitio']['fondo'] ?? '');
  foreach ($c['categorias'] ?? [] as $x) $add($x['imagen'] ?? '');
  foreach ($c['contenido']['promociones'] ?? [] as $x) $add($x['imagen'] ?? '');
  foreach ($c['productos'] ?? [] as $p) { $add($p['imagen'] ?? ''); foreach ($p['galeria'] ?? [] as $g) $add($g); }
  return $u;
}
/* Borra de uploads/ las fotos que ya no se usan:
   · las que usaba el catálogo anterior y se quitaron → al instante;
   · fotos sueltas (subidas y nunca guardadas, o de un catálogo reemplazado al importar)
     → cuando tienen más de 24 horas (así no se borra una foto de un editor que sigue abierto). */
function subidas_limpiar(array $nuevo, ?array $anterior = null): void {
  $cfg = config()['subidas'];
  $usadas = subidas_usadas($nuevo);
  $antes = $anterior ? subidas_usadas($anterior) : [];
  foreach (glob($cfg['carpeta'] . '/*') ?: [] as $f) {
    $n = basename($f);
    if (!preg_match('/\.(webp|png|jpe?g|gif)$/i', $n) || isset($usadas[$n])) continue;
    if (isset($antes[$n]) || @filemtime($f) < time() - 86400) @unlink($f);
  }
}

/* Reescribe js/catalogo-inicial.js con el catálogo guardado (si 'sincronizar_codigo' está activo).
   Así, al copiar la carpeta a otra computadora, los cambios viajan con ella. */
function catalogo_escribir_codigo(array $c): bool {
  $cfg = config();
  if (empty($cfg['sincronizar_codigo'])) return false;
  $archivo = $cfg['catalogo_inicial'];
  $txt = "/* ============================================================================\n"
       . "   CATÁLOGO  ·  js/catalogo-inicial.js   (formato versión 2)\n"
       . "   ----------------------------------------------------------------------------\n"
       . "   Se genera SOLO cada vez que el administrador guarda en modo servidor\n"
       . "   (último guardado: " . date('Y-m-d H:i:s') . ").\n"
       . "   · Con una base de datos nueva (otra computadora u hosting) se usa para llenarla.\n"
       . "   · Sin servidor (doble clic en index.html) es el catálogo que se muestra.\n"
       . "   · Las fotos que aparecen como \"uploads/…\" están en la carpeta uploads/.\n"
       . "   La forma de cada parte está explicada en js/core/modelo.js.\n"
       . "   ============================================================================ */\n"
       . "window.CATALOGO_INICIAL = "
       . json_encode($c, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)
       . ";\n";
  $tmp = $archivo . '.' . bin2hex(random_bytes(4)) . '.tmp';   // nombre único: dos guardados a la vez no se pisan
  if (@file_put_contents($tmp, $txt, LOCK_EX) === false) { error_log('[Lujoso] No se pudo escribir ' . $archivo); return false; }
  if (!@rename($tmp, $archivo)) {
    $ok = @copy($tmp, $archivo); @unlink($tmp);   // en algunos Windows rename() no reemplaza
    if (!$ok) error_log('[Lujoso] No se pudo reemplazar ' . $archivo);
    return $ok;
  }
  return true;
}
