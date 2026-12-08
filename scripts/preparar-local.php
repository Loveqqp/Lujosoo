<?php
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
$raiz=dirname(__DIR__);
$publico=$raiz.'/.runtime/public';
if(!is_dir($publico))mkdir($publico,0775,true);
foreach(glob($raiz.'/*.html') as $f)copy($f,$publico.'/'.basename($f));
function copiar_publicos(string $de,string $a): void {
 if(!is_dir($a))mkdir($a,0775,true);
 foreach(new DirectoryIterator($de) as $f){
  if($f->isDot() || substr($f->getFilename(),0,1)==='.')continue;
  $dest=$a.'/'.$f->getFilename();
  if($f->isDir())copiar_publicos($f->getPathname(),$dest);
  elseif(preg_match('/\.(html|css|js|png|jpe?g|webp|gif|svg|ico|avif|woff2?)$/i',$f->getFilename()))copy($f->getPathname(),$dest);
 }
}
foreach(['admin','css','js','img','uploads'] as $d)copiar_publicos($raiz.'/'.$d,$publico.'/'.$d);
if(!is_dir($publico.'/api'))mkdir($publico.'/api',0775,true);
foreach(['auth','catalogo','admin','perfiles','subir','estado','exportar'] as $a){
 $destino=$raiz.'/api/'.$a.'.php';
 file_put_contents($publico.'/api/'.$a.'.php',"<?php\nrequire ".var_export($destino,true).";\n");
}
echo "Carpeta publica lista.\n";
