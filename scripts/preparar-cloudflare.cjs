const fs=require('fs'),path=require('path');
// Solo recursos públicos. Nunca copia PHP, secretos, SQLite ni herramientas.
const out=path.resolve('dist');if(path.dirname(out)!==process.cwd())throw new Error('Directorio de salida inválido.');fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
for(const f of fs.readdirSync('.').filter(x=>x.endsWith('.html')))fs.copyFileSync(f,path.join('dist',f));
for(const dir of ['admin','css','js','img','uploads']){
 const walk=(src,dst)=>{fs.mkdirSync(dst,{recursive:true});for(const e of fs.readdirSync(src,{withFileTypes:true})){if(e.name.startsWith('.'))continue;const a=path.join(src,e.name),b=path.join(dst,e.name);if(e.isDirectory())walk(a,b);else if(/\.(html|css|js|png|jpe?g|webp|gif|svg|ico|avif|woff2?)$/i.test(e.name))fs.copyFileSync(a,b);}};
 walk(dir,path.join('dist',dir));
}
// Reutiliza exactamente los validadores y consultas del sitio, sin otro modelo duplicado.
let code=fs.readFileSync('js/core/utilidades.js','utf8').replace('window.Util =','const Util =');
code+='\n'+fs.readFileSync('js/core/modelo.js','utf8').replace('window.Modelo =','const Modelo =');
code+='\n'+fs.readFileSync('js/core/consultas.js','utf8').replace('window.Consultas =','const Consultas =');
code+='\nexport {Util, Modelo, Consultas};\n';fs.writeFileSync('cloudflare/modelo.mjs',code);
const factory=JSON.parse(fs.readFileSync('database/factory-default.json','utf8'));fs.writeFileSync('cloudflare/factory.mjs','export default '+JSON.stringify(factory)+';\n');
console.log('Recursos públicos preparados en dist/; configuración y cuentas excluidas.');

fs.writeFileSync('dist/_headers',`/*
  Cache-Control: no-cache
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' https: data: blob:; connect-src 'self' https://challenges.cloudflare.com; frame-src 'self' https://challenges.cloudflare.com; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'
`);

fs.mkdirSync('dist/js/vendor',{recursive:true});fs.copyFileSync('node_modules/fflate/esm/browser.js','dist/js/vendor/fflate.js');

{const txt=fs.readFileSync('js/catalogo-inicial.js','utf8');const pos=txt.indexOf('window.CATALOGO_INICIAL');const datos=JSON.parse(txt.slice(txt.indexOf('{',pos),txt.lastIndexOf('}')+1));fs.writeFileSync('cloudflare/initial.mjs','export default '+JSON.stringify(datos)+';\n');}
