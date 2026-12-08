/* ============================================================================
   PRUEBA DE PARIDAD  ·  pruebas/paridad.js
   ----------------------------------------------------------------------------
   Compara, sobre el MISMO catálogo, cada respuesta de api/catalogo.php
   (servidor, MySQL) contra js/core/consultas.js (modo sin servidor).
   Deben ser idénticas: así cualquier página funciona igual en los dos modos.

   Uso (Node.js 18 o superior, con XAMPP encendido):
       node pruebas/paridad.js http://localhost/lujoso/ [usuario] [contraseña]
   Usa la cuenta de administrador para leer el catálogo completo
   (contraseña en LUJOSO_TEST_PASSWORD).
   ============================================================================ */
const path = require('path');
const cargar = require('./cargar'), cliente = require('./api-cliente');
const BASE = (process.argv[2] || 'http://localhost/lujoso/').replace(/\/?$/, '/'), RAIZ = path.join(__dirname, '..');
const USUARIO = process.argv[3] || 'Admin', CLAVE = process.env.LUJOSO_TEST_PASSWORD || process.argv[4];
const ctx = cargar(RAIZ, ['js/core/utilidades.js', 'js/core/modelo.js', 'js/core/consultas.js']);
const canon = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);
function diff(a, b, ruta = ''){
  if (canon(a) === canon(b)) return [];
  if (a && b && typeof a === 'object' && typeof b === 'object'){
    const ks = new Set([...Object.keys(a), ...Object.keys(b)]); let out = [];
    for (const k of ks) out = out.concat(diff(a[k], b[k], ruta + '.' + k));
    return out;
  }
  return [`${ruta}: php=${JSON.stringify(a)} js=${JSON.stringify(b)}`];
}
(async () => {
  const api = cliente(BASE);
  const L = await api.login(USUARIO, CLAVE);
  if (!L.j.ok) throw new Error('No se pudo entrar como administrador: ' + L.j.error);
  const todo = (await api.pedir('api/catalogo.php?accion=todo')).j.catalogo;
  const c = ctx.Modelo.normalizar(JSON.parse(JSON.stringify(todo)));
  const Q = ctx.Consultas;
  const casos = [
    ['inicio', {}, () => Q.inicio(c)], ['categorias', {}, () => Q.categorias(c)],
    ['categoria', { id: 'no-existe' }, () => Q.categoria(c, 'no-existe')], ['precios', {}, () => Q.precios(c, '')],
    ['varios', { ids: c.productos.slice(0, 5).map(p => p.id).join(',') }, () => Q.varios(c, c.productos.slice(0, 5).map(p => p.id))]
  ];
  for (const k of c.categorias){ casos.push(['categoria', { id: k.id }, () => Q.categoria(c, k.id)]); casos.push(['precios', { categoria: k.id }, () => Q.precios(c, k.id)]); }
  for (const p of c.productos) casos.push(['producto', { id: p.id }, () => Q.producto(c, p.id)]);
  const palabras = [...new Set(c.productos.slice(0, 12).flatMap(p => p.nombre.split(' ')))].concat(['de', 'zz', '%', '_', 'mediano']);
  for (const q of palabras)
    for (const lig of [0, 1]) casos.push(['buscar', Object.assign({ q, limite: 5 }, lig ? { ligero: 1 } : {}), () => { const r = Q.buscar(c, q, 5); return lig ? r : Object.assign({ base: Q.base(c) }, r); }]);
  let malos = 0;
  for (const [accion, params, js] of casos){
    const qs = new URLSearchParams(Object.assign({ accion }, params)).toString();
    const r = await api.pedir('api/catalogo.php?' + qs);
    const php = r.status === 404 ? null : r.j.respuesta;
    const d = diff(php, js());
    if (d.length){ malos++; console.log('✗', qs); d.slice(0, 6).forEach(x => console.log('   ', x)); }
  }
  console.log(`${casos.length - malos}/${casos.length} respuestas idénticas`);
  process.exit(malos ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
