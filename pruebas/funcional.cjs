const assert=require('node:assert/strict'),{spawn,spawnSync}=require('child_process'),fs=require('fs');
const root=require('path').resolve(__dirname,'..');const php='C:/xampp/php/php.exe';const cargar=require('./cargar');
async function run(base){
 const client=require('./api-cliente'),a=client(base),guest=client(base);
 let r=await guest.pedir('api/perfiles.php');assert.equal(r.status,403);
 r=await a.login('Admin',process.env.LUJOSO_TEST_PASSWORD);assert.equal(r.status,200);assert.equal(r.j.usuario.r,'admin');
 const initial=(await a.pedir('api/catalogo.php?accion=todo')).j.catalogo;
 let e=(await a.pedir('api/perfiles.php')).j.estado;assert.equal(e.perfiles[0].id,'factory');
 const post=i=>a.pedir('api/perfiles.php',{json:i});
 r=await post({accion:'guardar',nombre:'Prueba integración',modulos:['apariencia','catalogo','promociones','negocio']});assert.equal(r.status,200);
 e=(await a.pedir('api/perfiles.php')).j.estado;const p=e.perfiles.find(x=>x.nombre==='Prueba integración');assert.ok(p);
 r=await post({accion:'duplicar',id:p.id,nombre:'Copia integración'});assert.equal(r.status,200);
 r=await post({accion:'importar',nombre:'Inválido',perfil:{schemaVersion:99}});assert.equal(r.status,400);
 r=await post({accion:'eliminar',id:'factory'});assert.equal(r.status,400);
 r=await post({accion:'importar',nombre:'JSON integración',perfil:p});assert.equal(r.status,200);
 r=await post({accion:'aplicar',id:p.id,revision:e.revision,confirmado:true,modo:'combinar',conflictos:'actual'});assert.equal(r.status,200);
 e=(await a.pedir('api/perfiles.php')).j.estado;assert.equal(e.respaldos.length>=1,true);
 r=await post({accion:'aplicar',id:'factory',revision:e.revision,confirmado:true,palabra:'NO'});assert.equal(r.status,400);
 r=await post({accion:'aplicar',id:'factory',revision:e.revision,confirmado:true,palabra:'RESTAURAR'});assert.equal(r.status,200);
 e=(await a.pedir('api/perfiles.php')).j.estado;
 r=await post({accion:'aplicar',id:p.id,revision:e.revision,confirmado:true,modo:'reemplazar'});assert.equal(r.status,200);
 const final=(await a.pedir('api/catalogo.php?accion=todo')).j.catalogo;assert.deepEqual(final,initial);
 e=(await a.pedir('api/perfiles.php')).j.estado;for(const x of e.perfiles.filter(x=>/integración/.test(x.nombre)))assert.equal((await post({accion:'eliminar',id:x.id})).status,200);
 await a.pedir('api/auth.php',{json:{accion:'salir'}});r=await a.pedir('api/perfiles.php');assert.equal(r.status,403);
 for(const p of ['database/lujoso.sqlite','api/config.php','.git/config','cloudflare/worker.mjs','package.json']){r=await fetch(base+p);assert.ok([403,404].includes(r.status),p);}
 console.log('OK: Admin, permisos, perfiles, duplicado, JSON inválido/válido, combinar, fábrica, reemplazar, conservación de datos, salida y archivos privados.');
}
(async()=>{
 if(!process.env.LUJOSO_TEST_PASSWORD)throw new Error('Define LUJOSO_TEST_PASSWORD.');
 if(process.argv[2])return run(process.argv[2]);
 spawnSync(php,['scripts/preparar-local.php'],{cwd:root});
 const server=spawn(php,['-S','127.0.0.1:8012','-t',root+'/.runtime/public'],{stdio:'ignore',windowsHide:true});try{await new Promise(r=>setTimeout(r,500));await run('http://127.0.0.1:8012/');}finally{server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
