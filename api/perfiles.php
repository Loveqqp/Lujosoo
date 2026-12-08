<?php
require_once __DIR__ . '/lib/http.php';
function perfil_validar($p): array {
  if (!is_array($p) || ($p['schemaVersion'] ?? 0) !== 1 || !is_array($p['catalogo'] ?? null)) throw new ErrorUsuario('Formato de perfil incompatible. Usa JSON versión 1.');
  $c = $p['catalogo'];
  foreach (['categorias','productos','listas'] as $k) {
    if (!is_array($c[$k] ?? null)) throw new ErrorUsuario('Falta la colección ' . $k);
    $ids = array_column($c[$k], 'id');
    if (count($ids) !== count($c[$k]) || count(array_unique($ids)) !== count($ids)) throw new ErrorUsuario('Hay identificadores duplicados o incompletos.');
  }
  foreach ($c['productos'] as $x) if (!in_array($x['categoria'] ?? '', array_column($c['categorias'], 'id'), true)) throw new ErrorUsuario('Un producto hace referencia a una categoría inexistente.');
  foreach ($c['listas'] as $x) if (!in_array($x['categoria'] ?? '', array_column($c['categorias'], 'id'), true)) throw new ErrorUsuario('Una lista hace referencia a una categoría inexistente.');
  $c = catalogo_normalizar($c);
  return ['schemaVersion'=>1, 'catalogo'=>$c];
}
$u = usuario_actual();
if (!$u || $u['r'] !== 'admin') error_json('Solo el administrador puede administrar perfiles.',403);
$pdo=bd();
$factory=['id'=>'factory','nombre'=>'Original de fábrica','descripcion'=>'Configuración original protegida','modulos'=>['apariencia','catalogo','promociones','negocio'],'protegido'=>true,'schemaVersion'=>1,'catalogo'=>json_decode(file_get_contents(__DIR__.'/../database/factory-default.json'),true),'fecha'=>'Original','autor'=>'Lujoso'];
function perfiles_estado(PDO $pdo): array { return json_decode(ajuste_leer($pdo,'perfiles') ?: '',true) ?: ['perfiles'=>json_decode(file_get_contents(__DIR__.'/../database/perfiles-iniciales.json'),true),'respaldos'=>[],'activo'=>'','revision'=>0,'historial'=>[]]; }
if ($_SERVER['REQUEST_METHOD']==='GET') { $e=perfiles_estado($pdo); array_unshift($e['perfiles'],$factory); responder(['ok'=>true,'estado'=>$e]); }
exigir_admin();
if ((int)($_SERVER['CONTENT_LENGTH']??0)>2097152) error_json('El JSON supera el límite de 2 MB.',413);
$in=entrada();
en_transaccion($pdo,function() use($pdo,$in,$u,$factory) {
 $e=perfiles_estado($pdo); $a=$in['accion']??''; $actual=catalogo_cargar($pdo); $id=$in['id']??'';
 $todos=array_merge([$factory],$e['perfiles'],$e['respaldos']); $p=null; foreach($todos as $x) if($x['id']===$id) $p=$x;
 $ahora=date('c');
 if ($a==='guardar' || $a==='importar' || $a==='duplicar') {
   if ($a==='duplicar' && !$p) throw new ErrorUsuario('Perfil inexistente.');
   $c=$a==='importar' ? perfil_validar($in['perfil']??null)['catalogo'] : ($a==='duplicar' ? $p['catalogo'] : $actual);
   $nombre=texto($in['nombre']??'',80); if(!$nombre) throw new ErrorUsuario('Escribe un nombre.');
   $mods=$in['modulos']??($p['modulos']??['apariencia','catalogo','promociones','negocio']);
   $mods=array_values(array_intersect(['apariencia','catalogo','promociones','negocio'],is_array($mods)?$mods:[])); if(!$mods) throw new ErrorUsuario('Selecciona al menos un módulo.');
   $e['perfiles'][]=['id'=>bin2hex(random_bytes(12)),'nombre'=>$nombre,'descripcion'=>texto($in['descripcion']??'',300),'fecha'=>$ahora,'autor'=>$u['u'],'schemaVersion'=>1,'modulos'=>$mods,'catalogo'=>$c];
 } elseif ($a==='editar' || $a==='eliminar') {
   if (!$p || $id==='factory') throw new ErrorUsuario('El original de fábrica está protegido.');
   foreach($e['perfiles'] as $i=>$x) if($x['id']===$id) {
     if($a==='eliminar') unset($e['perfiles'][$i]);
     else { $e['perfiles'][$i]['nombre']=texto($in['nombre']??$x['nombre'],80); $e['perfiles'][$i]['descripcion']=texto($in['descripcion']??'',300); $e['perfiles'][$i]['fecha']=$ahora; }
   }
   $e['perfiles']=array_values($e['perfiles']);
 } elseif ($a==='aplicar' || $a==='restaurar') {
   if(!$p) throw new ErrorUsuario('Perfil inexistente.');
   if(($in['revision']??-1)!==$e['revision']) throw new ErrorUsuario('La configuración cambió. Actualiza la vista antes de aplicar.');
   if(empty($in['confirmado'])) throw new ErrorUsuario('Confirma los cambios primero.');
   if($id==='factory' && ($in['palabra']??'')!=='RESTAURAR') throw new ErrorUsuario('Escribe RESTAURAR para confirmar.');
   $origen=perfil_validar($p)['catalogo']; $c=$actual; $mods=array_intersect($p['modulos'],$in['modulos']??$p['modulos']);
   foreach($mods as $m) {
    if($m==='apariencia') $c['sitio']=$origen['sitio'];
    if($m==='negocio') { $prom=$c['contenido']['promociones']; $c['contenido']=$origen['contenido']; $c['contenido']['promociones']=$prom; }
    if($m==='promociones') $c['contenido']['promociones']=$origen['contenido']['promociones'];
    if($m==='catalogo') foreach(['categorias','productos','listas'] as $k) {
      if(($in['modo']??'reemplazar')==='combinar') { $map=array_column($c[$k],null,'id'); foreach($origen[$k] as $x) if(($in['conflictos']??'perfil')==='perfil' || !isset($map[$x['id']])) $map[$x['id']]=$x; $c[$k]=array_values($map); }
      else $c[$k]=$origen[$k];
    }
   }
   perfil_validar(['schemaVersion'=>1,'catalogo'=>$c]);
   array_unshift($e['respaldos'],['id'=>bin2hex(random_bytes(12)),'nombre'=>'Antes de '.$p['nombre'],'fecha'=>$ahora,'autor'=>$u['u'],'schemaVersion'=>1,'modulos'=>['apariencia','catalogo','promociones','negocio'],'catalogo'=>$actual]);
   $e['respaldos']=array_slice($e['respaldos'],0,20);
   catalogo_reemplazar($pdo,$c); $e['activo']=$id; $e['revision']++;
 } else throw new ErrorUsuario('Acción desconocida.');
 array_unshift($e['historial'],['fecha'=>$ahora,'autor'=>$u['u'],'accion'=>$a,'nombre'=>$in['nombre']??($p['nombre']??'')]); $e['historial']=array_slice($e['historial'],0,100);
 ajuste_escribir($pdo,'perfiles',json_encode($e,JSON_UNESCAPED_UNICODE));
});
catalogo_escribir_codigo(catalogo_cargar($pdo));
responder(['ok'=>true]);
