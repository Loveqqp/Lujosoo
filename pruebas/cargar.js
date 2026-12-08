// Carga los módulos de js/core en Node (sin navegador) para la prueba de paridad.
// Carga los módulos del navegador en Node para pruebas y generación de datos.
const fs = require('fs'), path = require('path'), vm = require('vm');
module.exports = function cargar(raiz, archivos){
  const ctx = { console, Intl, URLSearchParams, setTimeout, clearTimeout, Math, JSON, Date, Map, Set, WeakMap, Object, Array, String, Number, Boolean, RegExp, Error, Promise, isFinite, encodeURIComponent, encodeURI };
  ctx.window = ctx; ctx.document = { querySelector(){return null}, querySelectorAll(){return []}, addEventListener(){}, createElement(){ return {} } };
  ctx.location = { protocol: 'file:', search: '' }; ctx.localStorage = { _d:{}, getItem(k){return this._d[k] ?? null}, setItem(k,v){this._d[k]=String(v)}, removeItem(k){delete this._d[k]} };
  ctx.addEventListener = () => {}; ctx.matchMedia = () => ({ matches: false });
  vm.createContext(ctx);
  for (const f of archivos) vm.runInContext(fs.readFileSync(path.join(raiz, f), 'utf8'), ctx, { filename: f });
  return ctx;
};
