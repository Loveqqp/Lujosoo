<?php
/* ============================================================================
   CONSULTAS PÚBLICAS  ·  api/lib/consultas.php
   ----------------------------------------------------------------------------
   Responde lo que necesita cada página de la tienda, trayendo de MySQL solo
   lo necesario (no el catálogo entero). Así la tienda sigue rápida con miles
   de productos.

   ⚠ CONTRATO: cada función devuelve EXACTAMENTE la misma forma que su
     equivalente en js/core/consultas.js (que responde sin servidor). Hay una
     prueba que compara las dos (README → "Pruebas"). Si cambias una, cambia
     la otra.

     consulta_inicio()            ↔ Consultas.inicio
     consulta_categorias()        ↔ Consultas.categorias
     consulta_categoria($id)      ↔ Consultas.categoria
     consulta_producto($id)       ↔ Consultas.producto
     consulta_precios($cat)       ↔ Consultas.precios
     consulta_buscar($q, $lim)    ↔ Consultas.buscar
     consulta_varios($ids)        ↔ Consultas.varios

   Un producto "se ve" en la tienda si él está activo y su categoría también.
   ============================================================================ */

const VISIBLE = 'p.activo = 1 AND c.activa = 1';

/* ---------- Contexto de la petición (se carga una vez) ---------- */
function ctx_categorias(): array { static $c = null; if ($c === null) $c = categorias_todas(bd()); return $c; }
function ctx_listas(): array { static $l = null; if ($l === null) $l = listas_todas(bd()); return $l; }
/* [idGrupo => ['lista' => lista, 'g' => grupo, 'i' => posición]] */
function ctx_grupos(): array {
  static $g = null;
  if ($g === null) { $g = []; foreach (ctx_listas() as $l) foreach ($l['grupos'] as $i => $x) $g[$x['id']] = ['lista' => $l, 'g' => $x, 'i' => $i]; }
  return $g;
}
/* [idGrupo => cuántos productos visibles tiene] */
function ctx_conteo_grupos(): array {
  static $n = null;
  if ($n === null) {
    $n = [];
    foreach (bd()->query('SELECT p.grupo_id, COUNT(*) AS n FROM productos p JOIN categorias c ON c.id = p.categoria_id WHERE ' . VISIBLE . ' AND p.grupo_id IS NOT NULL GROUP BY p.grupo_id') as $r) $n[$r['grupo_id']] = (int) $r['n'];
  }
  return $n;
}
function categorias_activas(): array {
  $cs = array_values(array_filter(ctx_categorias(), function ($c) { return $c['activa']; }));
  usort($cs, 'cmp_orden');
  return $cs;
}
/* Comparador del orden general de productos: categoría (orden, id) y luego el producto. */
function cmp_global(array $a, array $b): int {
  $cs = ctx_categorias();
  return ($cs[$a['categoria']]['orden'] <=> $cs[$b['categoria']]['orden']) ?: (strcmp($a['categoria'], $b['categoria']) ?: cmp_orden($a, $b));
}

/* Filas mínimas de productos visibles (id, nombre, orden, categoria, lista, grupo, destacado), en orden general. */
function visibles_min(string $where = '', array $params = []): array {
  $st = bd()->prepare('SELECT p.id, p.nombre, p.orden, p.categoria_id AS categoria, p.lista_id AS lista, p.grupo_id AS grupo, p.destacado FROM productos p JOIN categorias c ON c.id = p.categoria_id WHERE ' . VISIBLE . ($where ? " AND $where" : ''));
  $st->execute($params);
  $filas = array_map(function ($r) { $r['orden'] = (int) $r['orden']; $r['lista'] = (string) $r['lista']; $r['grupo'] = (string) $r['grupo']; $r['destacado'] = (bool) $r['destacado']; return $r; }, $st->fetchAll());
  usort($filas, 'cmp_global');
  return $filas;
}
/* Productos completos por id, en el mismo orden de $ids. */
function productos_por_ids(array $ids): array {
  $ids = array_values(array_unique($ids));
  if (!$ids) return [];
  $st = bd()->prepare('SELECT * FROM productos WHERE id IN (' . marcas($ids) . ')'); $st->execute($ids);
  $por = [];
  foreach (productos_de_filas(bd(), $st->fetchAll()) as $p) $por[$p['id']] = $p;
  $out = [];
  foreach ($ids as $id) if (isset($por[$id])) $out[] = $por[$id];
  return $out;
}
function ids(array $filas): array { return array_map(function ($r) { return $r['id']; }, $filas); }

/* ---------- Precios ---------- */
function etiqueta_presentacion(array $p, string $unidad): string {
  if (($p['nombre'] ?? '') !== '') return $p['nombre'];
  $n = (string) num($p['cantidad']);
  if ($unidad === '') return $n;
  $len = function_exists('mb_strlen') ? mb_strlen($unidad) : strlen($unidad);
  return $len <= 2 ? $n . $unidad : $n . ' ' . $unidad;
}
/* Igual que Modelo.variantesDe (JS). */
function variantes_de(array $p): array {
  $gi = $p['grupo'] !== '' ? (ctx_grupos()[$p['grupo']] ?? null) : null;
  if ($gi) {
    $l = $gi['lista']; $pr = (array) $gi['g']['precios']; $base = null;
    foreach ($l['presentaciones'] as $v) if ($v['cantidad'] > 0 && ($pr[$v['id']] ?? 0) > 0 && ($base === null || $v['cantidad'] < $base['cantidad'])) $base = $v;
    $porUnidad = $base ? $pr[$base['id']] / $base['cantidad'] : 0;
    return array_map(function ($v) use ($l, $pr, $base, $porUnidad) {
      $precio = $pr[$v['id']] ?? 0;
      // Igual que en JS: primero a 6 decimales, luego al entero (evita diferencias entre versiones de PHP)
      $ahorro = ($base && $v['cantidad'] > $base['cantidad'] && $precio > 0 && $porUnidad > 0) ? (int) round(round((1 - ($precio / $v['cantidad']) / $porUnidad) * 100 * 1e6) / 1e6) : 0;
      return ['id' => $v['id'], 'nombre' => etiqueta_presentacion($v, $l['unidad']), 'cantidad' => num($v['cantidad']), 'precio' => num($precio), 'existencia' => null, 'ahorro' => $ahorro > 0 ? $ahorro : 0];
    }, $l['presentaciones']);
  }
  return array_map(function ($v) { return ['id' => $v['id'], 'nombre' => $v['nombre'], 'cantidad' => 0, 'precio' => $v['precio'], 'existencia' => $v['existencia'], 'ahorro' => 0]; }, $p['variantes']);
}
function desde(array $p) { $ps = array_filter(array_column(variantes_de($p), 'precio'), function ($x) { return $x > 0; }); return $ps ? num(min($ps)) : null; }
/* "Precio B" si la lista tiene varias columnas con productos visibles. */
function nombre_grupo(array $p): string {
  $gi = $p['grupo'] !== '' ? (ctx_grupos()[$p['grupo']] ?? null) : null;
  if (!$gi) return '';
  if ($gi['g']['nombre'] !== '') return $gi['g']['nombre'];
  $n = ctx_conteo_grupos();
  $con = array_values(array_filter($gi['lista']['grupos'], function ($g) use ($n) { return ($n[$g['id']] ?? 0) > 0; }));
  if (count($con) <= 1) return '';
  $i = array_search($gi['g']['id'], array_column($con, 'id'), true);
  return 'Precio ' . chr(65 + max(0, (int) $i));
}

/* ---------- Formas de respuesta ---------- */
/* Producto resumido (tarjetas, buscador, cinta). ⚠ Igual que Modelo.resumen. */
function producto_resumen(array $p): array {
  $cat = ctx_categorias()[$p['categoria']] ?? null;
  $l = $p['lista'] !== '' ? (ctx_listas()[$p['lista']] ?? null) : null;
  return [
    'id' => $p['id'], 'nombre' => $p['nombre'], 'descripcion' => $p['descripcion'],
    'categoria' => $p['categoria'], 'categoriaNombre' => $cat ? $cat['nombre'] : '', 'respaldo' => $cat ? $cat['respaldo'] : 'inicial',
    'imagen' => $p['imagen'], 'dibujo' => $p['dibujo'], 'ajustes' => $p['ajustes'] ?? null,
    'lista' => $l ? $l['id'] : '', 'listaNombre' => $l ? $l['nombre'] : '', 'grupo' => $p['grupo'], 'precioNombre' => nombre_grupo($p),
    'desde' => desde($p), 'disponible' => $p['disponible'], 'destacado' => $p['destacado'],
    'tarjeta' => array_map(function ($a) { return ['nombre' => $a['nombre'], 'valor' => $a['valor']]; }, atributos_de($cat, $p, true)),
  ];
}
function mini(array $p): array { $r = producto_resumen($p); return ['id' => $r['id'], 'nombre' => $r['nombre'], 'imagen' => $r['imagen'], 'dibujo' => $r['dibujo'], 'ajustes' => $r['ajustes'], 'respaldo' => $r['respaldo']]; }

function consulta_base(): array {
  return ['sitio' => sitio_de_bd(bd()), 'contenido' => contenido_de_bd(bd()),
          'menu' => array_map(function ($c) { return ['id' => $c['id'], 'nombre' => $c['nombre']]; }, categorias_activas())];
}

/* Conteo y precio "desde" por categoría con dos consultas agregadas (sirve igual con 10 o 10,000 productos). */
function resumen_categorias(array $cats): array {
  $pdo = bd(); $conteo = []; $min = [];
  foreach ($pdo->query('SELECT p.categoria_id, COUNT(*) AS n FROM productos p JOIN categorias c ON c.id = p.categoria_id WHERE ' . VISIBLE . ' GROUP BY p.categoria_id') as $r) $conteo[$r['categoria_id']] = (int) $r['n'];
  $sqls = [
    'SELECT p.categoria_id, MIN(pg.precio) AS m FROM productos p JOIN categorias c ON c.id = p.categoria_id JOIN lista_presentaciones lp ON lp.lista_id = p.lista_id JOIN precios_grupo pg ON pg.grupo_id = p.grupo_id AND pg.presentacion_id = lp.id WHERE ' . VISIBLE . ' AND pg.precio > 0 GROUP BY p.categoria_id',
    'SELECT p.categoria_id, MIN(v.precio) AS m FROM productos p JOIN categorias c ON c.id = p.categoria_id JOIN producto_variantes v ON v.producto_id = p.id WHERE ' . VISIBLE . ' AND p.grupo_id IS NULL AND v.precio > 0 GROUP BY p.categoria_id',
  ];
  foreach ($sqls as $sql) foreach ($pdo->query($sql) as $r) { $m = (float) $r['m']; $k = $r['categoria_id']; $min[$k] = isset($min[$k]) ? min($min[$k], $m) : $m; }
  return array_map(function ($c) use ($conteo, $min) {
    return ['id' => $c['id'], 'nombre' => $c['nombre'], 'descripcion' => $c['descripcion'], 'imagen' => $c['imagen'], 'icono' => $c['icono'],
            'conteo' => $conteo[$c['id']] ?? 0, 'desde' => isset($min[$c['id']]) ? num($min[$c['id']]) : null];
  }, $cats);
}

function consulta_inicio(): array {
  $vis = visibles_min(); $activas = categorias_activas();
  $idsAct = array_fill_keys(array_column($activas, 'id'), true);
  $listas = array_values(array_filter(ctx_listas(), function ($l) use ($idsAct) { return isset($idsAct[$l['categoria']]); }));
  $dest = array_values(array_filter($vis, function ($r) { return $r['destacado']; }));
  $idsDest = ids(array_slice($dest ?: $vis, 0, 8)); $idsCinta = ids(array_slice($vis, 0, 30));
  $por = [];
  foreach (productos_por_ids(array_merge($idsDest, $idsCinta)) as $p) $por[$p['id']] = producto_resumen($p);
  $sel = function ($ids) use ($por) { return array_values(array_map(function ($id) use ($por) { return $por[$id]; }, array_filter($ids, function ($id) use ($por) { return isset($por[$id]); }))); };
  // Rango de presentaciones ("14g – 224g") si todas las listas usan la misma unidad
  $conCant = array_values(array_filter($listas, function ($l) { foreach ($l['presentaciones'] as $p) if ($p['cantidad'] > 0) return true; return false; }));
  $rango = '';
  if ($conCant && count(array_unique(array_column($conCant, 'unidad'))) === 1) {
    $cs = [];
    foreach ($conCant as $l) foreach ($l['presentaciones'] as $p) if ($p['cantidad'] > 0) $cs[] = $p['cantidad'];
    $u = $conCant[0]['unidad']; $mn = min($cs); $mx = max($cs);
    $rango = $mn == $mx ? etiqueta_presentacion(['cantidad' => $mn], $u) : etiqueta_presentacion(['cantidad' => $mn], $u) . ' – ' . etiqueta_presentacion(['cantidad' => $mx], $u);
  }
  $base = consulta_base();
  return [
    'base' => $base,
    'categorias' => resumen_categorias($activas),
    'destacados' => $sel($idsDest), 'cinta' => $sel($idsCinta),
    'promociones' => array_values(array_filter($base['contenido']['promociones'], function ($p) { return $p['activa']; })),
    'cifras' => ['productos' => count($vis), 'categorias' => count($activas), 'listas' => count($listas), 'rango' => $rango],
  ];
}

function consulta_categorias(): array { return ['base' => consulta_base(), 'categorias' => resumen_categorias(categorias_activas())]; }

function consulta_categoria(string $id): ?array {
  if (!id_ok($id)) return null;
  $cat = ctx_categorias()[$id] ?? null;
  if (!$cat || !$cat['activa']) return null;
  $listas = array_values(array_filter(ctx_listas(), function ($l) use ($id) { return $l['categoria'] === $id; }));
  usort($listas, 'cmp_orden');
  $conFiltro = array_values(array_filter($cat['atributos'], function ($a) { return !empty($a['filtro']); }));
  $productos = array_map(function ($p) use ($conFiltro) {
    $vals = (array) $p['atributos']; $f = [];
    foreach ($conFiltro as $a) if (array_key_exists($a['id'], $vals)) $f[$a['id']] = valor_atributo($a, $vals[$a['id']]);
    return producto_resumen($p) + ['filtros' => (object) $f];
  }, productos_por_ids(ids(visibles_min('p.categoria_id = ?', [$id]))));
  return [
    'base' => consulta_base(),
    'categoria' => ['id' => $cat['id'], 'nombre' => $cat['nombre'], 'descripcion' => $cat['descripcion'], 'imagen' => $cat['imagen'], 'icono' => $cat['icono'], 'info' => $cat['info'],
                    'etiquetaLista' => $cat['etiquetaLista'], 'respaldo' => $cat['respaldo'], 'atributos' => $cat['atributos']],
    'listas' => array_map(function ($l) {
      return ['id' => $l['id'], 'nombre' => $l['nombre'], 'etiqueta' => $l['etiqueta'], 'descripcion' => $l['descripcion'], 'unidad' => $l['unidad'],
              'presentaciones' => array_map(function ($p) use ($l) { return ['id' => $p['id'], 'nombre' => etiqueta_presentacion($p, $l['unidad'])]; }, $l['presentaciones'])];
    }, $listas),
    'productos' => $productos,
  ];
}

function consulta_producto(string $id): ?array {
  if (!id_ok($id)) return null;
  $st = bd()->prepare('SELECT p.* FROM productos p JOIN categorias c ON c.id = p.categoria_id WHERE ' . VISIBLE . ' AND p.id = ?'); $st->execute([$id]);
  $filas = $st->fetchAll();
  if (!$filas) return null;
  $p = productos_de_filas(bd(), $filas)[0];
  $cat = ctx_categorias()[$p['categoria']];
  $l = $p['lista'] !== '' ? (ctx_listas()[$p['lista']] ?? null) : null;
  $mismos = $p['grupo'] !== '' ? visibles_min('p.grupo_id = ? AND p.id <> ?', [$p['grupo'], $p['id']]) : [];
  $detalle = producto_resumen($p) + [
    'galeria' => $p['galeria'], 'atributos' => atributos_de($cat, $p), 'extras' => $p['extras'],
    'variantes' => variantes_de($p),
    'listaInfo' => $l ? ['id' => $l['id'], 'nombre' => $l['nombre'], 'etiqueta' => $l['etiqueta'], 'descripcion' => $l['descripcion'], 'unidad' => $l['unidad']] : null,
    'etiquetaLista' => $cat['etiquetaLista'],
    'mismoPrecio' => array_map(function ($r) { return ['id' => $r['id'], 'nombre' => $r['nombre']]; }, $mismos),
  ];
  // Relacionados: misma categoría, primero los de la misma lista de precios
  $rel = visibles_min('p.categoria_id = ? AND p.id <> ?', [$p['categoria'], $p['id']]);
  $lista = $p['lista'];
  usort($rel, function ($a, $b) use ($lista) { return (($lista !== '' && $b['lista'] === $lista) <=> ($lista !== '' && $a['lista'] === $lista)) ?: cmp_orden($a, $b); });
  return ['base' => consulta_base(), 'producto' => $detalle, 'relacionados' => array_map('producto_resumen', productos_por_ids(ids(array_slice($rel, 0, 8))))];
}

function consulta_precios(string $catId = ''): array {
  $cats = array_values(array_filter(categorias_activas(), function ($c) use ($catId) { return $catId === '' || $c['id'] === $catId; }));
  $ids = array_column($cats, 'id');
  $productos = $ids ? productos_por_ids(ids(visibles_min('p.categoria_id IN (' . marcas($ids) . ')', $ids))) : [];
  $porGrupo = [];
  foreach ($productos as $p) if ($p['grupo'] !== '') $porGrupo[$p['grupo']][] = $p;
  $out = [];
  foreach ($cats as $cat) {
    $listas = array_values(array_filter(ctx_listas(), function ($l) use ($cat) { return $l['categoria'] === $cat['id']; }));
    usort($listas, 'cmp_orden');
    $ls = array_map(function ($l) use ($porGrupo) {
      $gs = array_values(array_filter($l['grupos'], function ($g) use ($porGrupo) { return !empty($porGrupo[$g['id']]); }));
      $n = count($gs);
      return [
        'id' => $l['id'], 'nombre' => $l['nombre'], 'etiqueta' => $l['etiqueta'], 'descripcion' => $l['descripcion'], 'unidad' => $l['unidad'],
        'presentaciones' => array_map(function ($p) use ($l) { return ['id' => $p['id'], 'nombre' => etiqueta_presentacion($p, $l['unidad']), 'cantidad' => num($p['cantidad'])]; }, $l['presentaciones']),
        'grupos' => array_map(function ($g, $i) use ($l, $porGrupo, $n) {
          $pr = (array) $g['precios'];
          return ['id' => $g['id'], 'nombre' => $g['nombre'] !== '' ? $g['nombre'] : ($n > 1 ? 'Precio ' . chr(65 + $i) : ''),
                  'precios' => array_map(function ($p) use ($pr) { return num($pr[$p['id']] ?? 0); }, $l['presentaciones']),
                  'productos' => array_map('mini', $porGrupo[$g['id']])];
        }, $gs, array_keys($gs)),
      ];
    }, $listas);
    $propios = [];
    foreach ($productos as $p) if ($p['categoria'] === $cat['id'] && $p['grupo'] === '' && $p['variantes'])
      $propios[] = mini($p) + ['variantes' => array_map(function ($v) { return ['id' => $v['id'], 'nombre' => $v['nombre'], 'precio' => $v['precio'], 'existencia' => $v['existencia']]; }, $p['variantes'])];
    if ($ls || $propios) $out[] = ['id' => $cat['id'], 'nombre' => $cat['nombre'], 'etiquetaLista' => $cat['etiquetaLista'], 'listas' => $ls, 'propios' => $propios];
  }
  return ['base' => consulta_base(), 'categorias' => $out];
}

/* Buscador: todas las palabras deben aparecer en productos.busqueda. Primero los
   que EMPIEZAN con lo escrito, luego los que lo contienen en el nombre. */
function consulta_buscar(string $q, int $limite = 8, bool $ligero = false): array {
  $terms = array_slice(array_values(array_filter(explode(' ', normalizar_busqueda($q)), 'strlen')), 0, 6);
  $r = ['resultados' => [], 'total' => 0];
  if ($terms) {
    $where = implode(' AND ', array_fill(0, count($terms), "p.busqueda LIKE ? ESCAPE '!'"));
    $params = array_map(function ($t) { return '%' . strtr($t, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%'; }, $terms);
    $filas = visibles_min($where, $params);
    $t0 = $terms[0];
    foreach ($filas as $i => &$f) { $n = normalizar_busqueda($f['nombre']); $f['_k'] = [strpos($n, $t0) === 0 ? 0 : 1, strpos($n, $t0) !== false ? 0 : 1, $i]; }
    unset($f);
    usort($filas, function ($a, $b) { return $a['_k'] <=> $b['_k']; });
    $r = ['resultados' => array_map('producto_resumen', productos_por_ids(ids(array_slice($filas, 0, max(1, min(100, $limite)))))), 'total' => count($filas)];
  }
  return $ligero ? $r : ['base' => consulta_base()] + $r;
}

function consulta_varios(array $ids): array {
  $ids = array_slice(array_values(array_filter($ids, 'id_ok')), 0, 100);
  if (!$ids) return ['productos' => []];
  $visibles = array_fill_keys(ids(visibles_min('p.id IN (' . marcas($ids) . ')', $ids)), true);
  $ps = array_filter(productos_por_ids($ids), function ($p) use ($visibles) { return isset($visibles[$p['id']]); });
  return ['productos' => array_values(array_map(function ($p) { return producto_resumen($p) + ['variantes' => variantes_de($p)]; }, $ps))];
}
