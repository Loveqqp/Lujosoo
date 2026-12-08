// Cliente mínimo de la API con cookie de sesión y token CSRF (para pruebas/paridad.js).
// Cliente mínimo de la API con cookies (para pruebas).
module.exports = function cliente(base){
  let cookie = '', csrf = '';
  async function pedir(ruta, { json, metodo } = {}){
    const op = { method: metodo || (json ? 'POST' : 'GET'), headers: {} };
    if (cookie) op.headers.cookie = cookie;
    if (json){ op.headers['content-type'] = 'application/json'; op.headers['x-csrf'] = csrf; op.body = JSON.stringify(json); }
    const r = await fetch(base + ruta, op);
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    const t = await r.text(); let j; try { j = JSON.parse(t); } catch(e){ throw new Error('No JSON: ' + t.slice(0, 300)); }
    if (j.csrf) csrf = j.csrf;
    return { status: r.status, j };
  }
  return { get cookie(){return cookie;}, get csrf(){return csrf;}, pedir, async login(u, p){ await pedir('api/auth.php'); return pedir('api/auth.php', { json: { accion: 'entrar', usuario: u, contrasena: p } }); } };
};
