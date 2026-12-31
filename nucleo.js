'use strict';
/* FeGest Móvil — NÚCLEO: guardado en el celular, nube, sincronización y cálculo de stock.
   Todo lo que se hace queda primero en el celular (IndexedDB) y después se sube a la nube
   cuando hay internet. El stock que se ve = catálogo de la notebook + operaciones nuevas. */

const VERSION = '1.0.37';
const F = {};            // espacio de nombres compartido con app.js

/* ───────────── IndexedDB ───────────── */
let _db = null;
function idb() {
  if (_db) return _db;
  _db = new Promise((res, rej) => {
    const r = indexedDB.open('fegest-movil', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('kv'); d.createObjectStore('ops', { keyPath: 'u' }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return _db;
}
function tx(store, modo, fn) {
  return idb().then(d => new Promise((res, rej) => {
    const t = d.transaction(store, modo); const s = t.objectStore(store);
    let out; try { out = fn(s); } catch (e) { rej(e); return; }
    t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
    t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  }));
}
const kvGet = k => tx('kv', 'readonly', s => s.get(k));
const kvSet = (k, v) => tx('kv', 'readwrite', s => { s.put(v, k); });
const opPut = o => tx('ops', 'readwrite', s => { s.put(o); });
const opsTodas = () => tx('ops', 'readonly', s => s.getAll());
const opBorrar = u => tx('ops', 'readwrite', s => { s.delete(u); });

/* ───────────── Estado en memoria ───────────── */
const S = F.S = {
  cfg: null,          // {u, t, eq}
  snap: null,         // catálogo publicado por la notebook
  ops: new Map(),     // u -> operación (con seq si la nube ya la numeró)
  lastPull: 0,        // última operación bajada de la nube
  cart: [],
  may: { on: false, pct: null },
  promos: [],
  tk: {},
  sync: { estado: 'idle', ultima: '', error: '', enCurso: false },
  derivado: null,
  tn: { ped: null, avi: null, pend: [] },   // [v1.0.37] pedidos/avisos de la tienda online (marca de lo último visto + lista sin ver)
};

function ahora() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
function hoyStr() { return ahora().slice(0, 10); }
function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
}

F.kvSet = kvSet;
F.fechaHace = d => { const x = new Date(Date.now() - d * 86400000), p = n => String(n).padStart(2, '0'); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`; };

F.cargar = async function () {
  S.cfg = (await kvGet('cfg')) || null;
  S.snap = (await kvGet('snap')) || null;
  S.lastPull = (await kvGet('lastPull')) || 0;
  S.cart = (await kvGet('cart')) || [];
  for (const x of S.cart) if (!x.combo && x.ofe == null) { x.base = x.base != null ? x.base : x.pr; x.ofe = x.pr; }   // carrito guardado por una versión anterior
  S.may = (await kvGet('may')) || { on: false, pct: null };
  S.promos = (await kvGet('promos')) || [];
  S.tk = (await kvGet('tk')) || {};
  S.tn = (await kvGet('tn')) || { ped: null, avi: null, pend: [] };     // [v1.0.37] pedidos de la tienda sin mirar
  S.fondo = (await kvGet('fondo')) || '';
  S.ultCierre = (await kvGet('ultCierre')) || '';
  S.sync.ultima = (await kvGet('ultimaSync')) || '';
  S.ops = new Map();
  for (const o of await opsTodas()) S.ops.set(o.u, o);
  await cargarFotosGuardadas();
  F.recalcular();
};
/* v1.0.25 — miniaturas de fotos subidas a la notebook: se bajan UNA vez y quedan guardadas en el celular */
F.fotos = {};                                   // código de foto -> data URL (en memoria)
const _RE_FOTO_DATA = /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/;
async function cargarFotosGuardadas() {
  try {
    const rango = IDBKeyRange.bound('foto:', 'foto:\uffff');
    const claves = await tx('kv', 'readonly', s => s.getAllKeys(rango));
    const vals = await tx('kv', 'readonly', s => s.getAll(rango));
    F.fotos = {};
    (claves || []).forEach((k, i) => { if (_RE_FOTO_DATA.test(vals[i] || '')) F.fotos[String(k).slice(5)] = vals[i]; });
  } catch (e) { F.fotos = {}; }
}
async function bajarFotos() {
  const sn = S.snap; if (!sn) return 0;
  const usadas = new Set(sn.prods.filter(p => p.fh).map(p => p.fh));
  for (const p of sn.prods) for (const v of (p.vs || [])) if (v[2] && /^p\d{1,9}_[0-9a-f]{8}$/.test(v[2])) usadas.add(v[2]);      // v1.0.26: fotos de variantes
  const faltan = [...usadas].filter(h => !F.fotos[h]);
  let nuevas = 0;
  for (let i = 0; i < faltan.length; i += 20) {
    let r; try { r = await hub('foto_get', { hs: faltan.slice(i, i + 20) }, 45000); } catch (e) { break; }   // script de Google viejo o sin internet: se reintenta en la próxima
    const f = (r && r.fotos) || {};
    for (const h of Object.keys(f)) {
      if (!/^p\d{1,9}_[0-9a-f]{8}$/.test(h) || !_RE_FOTO_DATA.test(f[h])) continue;
      F.fotos[h] = f[h]; await kvSet('foto:' + h, f[h]); nuevas++;
    }
  }
  // limpia las que ya no usa ningún producto
  for (const h of Object.keys(F.fotos)) if (!usadas.has(h)) { delete F.fotos[h]; try { await tx('kv', 'readwrite', s => { s.delete('foto:' + h); }); } catch (e) {} }
  return nuevas;
}
F.guardarCfg = async c => { S.cfg = c; await kvSet('cfg', c); };
F.guardarCart = () => kvSet('cart', S.cart);
F.guardarMay = () => kvSet('may', S.may);
F.guardarFondo = v => { S.fondo = v; return kvSet('fondo', v); };

/* Crea una operación (queda guardada en el celular al instante) */
F.nuevaOp = async function (k, p) {
  const op = { u: uuid(), d: S.cfg.eq || 'celular', ts: ahora(), k, p, seq: null };
  S.ops.set(op.u, op);
  await opPut(op);
  F.recalcular();
  F.sincronizarSoon();
  return op;
};

/* ───────────── Nube (Google Apps Script) ───────────── */
async function hub(accion, datos, ms) {
  if (!S.cfg || !S.cfg.u) throw new Error('Falta conectar con la notebook.');
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), ms || 30000);
  try {
    const r = await fetch(S.cfg.u, {
      method: 'POST', redirect: 'follow', signal: ctl.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },      // sin preflight (Apps Script no lo soporta)
      body: JSON.stringify(Object.assign({ t: S.cfg.t, a: accion }, datos || {})),
    });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error === 'token' ? 'El enlace de conexión no es válido (token). Pedí uno nuevo en la notebook.' : 'La nube respondió: ' + j.error);
    return j;
  } finally { clearTimeout(to); }
}

let _timer = null;
F.sincronizarSoon = function () { clearTimeout(_timer); _timer = setTimeout(() => F.sincronizar(), 600); };

F.pendientes = () => [...S.ops.values()].filter(o => o.seq == null);

F.sincronizar = async function (manual) {
  if (S.sync.enCurso || !S.cfg || !S.cfg.u) return false;
  S.sync.enCurso = true; S.sync.estado = 'sync'; F.pintarEstado && F.pintarEstado();
  let huboCambio = false;
  try {
    // 1) subir lo pendiente (de a 40)
    for (;;) {
      const pend = F.pendientes().sort((a, b) => a.ts < b.ts ? -1 : 1).slice(0, 40);
      if (!pend.length) break;
      const r = await hub('push', { ops: pend.map(o => ({ u: o.u, d: o.d, ts: o.ts, k: o.k, p: o.p })) });
      for (const x of r.res || []) {
        const o = S.ops.get(x.u); if (o) { o.seq = x.seq; await opPut(o); }
      }
      huboCambio = true;
    }
    // 2) operaciones nuevas (la respuesta también avisa si la notebook publicó un catálogo nuevo)
    let avisoSnap = null;
    for (;;) {
      const r = await hub('pull', { since: S.lastPull, limit: 200 });
      if (avisoSnap === null) avisoSnap = r;
      const lista = r.ops || [];
      for (const o of lista) {
        const ya = S.ops.get(o.u);
        const nuevo = ya ? Object.assign(ya, { seq: o.seq }) : { u: o.u, d: o.d, ts: o.ts, k: o.k, p: o.p, seq: o.seq };
        S.ops.set(o.u, nuevo); await opPut(nuevo);
        S.lastPull = Math.max(S.lastPull, o.seq);
      }
      await kvSet('lastPull', S.lastPull);
      if (lista.length) huboCambio = true;
      if (lista.length < 200) break;
    }
    // 3) catálogo nuevo de la notebook (solo si cambió)
    if (avisoSnap && avisoSnap.snapPartes > 0 && avisoSnap.snapTs && avisoSnap.snapTs !== (S.snap ? S.snap.ts : '')) {
      const g = await hub('snap_get', null, 60000);
      if (g.json) {
        const sn = JSON.parse(g.json);
        S.snap = sn; await kvSet('snap', sn);
        if (S.lastPull < sn.seq) { S.lastPull = sn.seq; await kvSet('lastPull', S.lastPull); }
        huboCambio = true;
      }
    }
    try { if (await bajarFotos()) huboCambio = true; } catch (e) { /* las fotos nunca frenan la sincronización */ }
    try { await F.revisarTienda(manual); } catch (e) { /* el aviso de la tienda nunca frena la sincronización */ }
    await podar();
    S.sync.estado = 'ok'; S.sync.error = ''; S.sync.ultima = ahora(); await kvSet('ultimaSync', S.sync.ultima);
    if (huboCambio) F.recalcular();
    return true;
  } catch (e) {
    S.sync.estado = (navigator.onLine === false || /fetch|network|Failed|abort/i.test(String(e))) ? 'off' : 'error';
    S.sync.error = (e && e.name === 'AbortError') ? 'La conexión tardó demasiado.' : String(e && e.message || e);
    return false;
  } finally {
    S.sync.enCurso = false;
    F.pintarEstado && F.pintarEstado();
    F.alActualizar && F.alActualizar();
  }
};

/* ───────────── [v1.0.37] Pedidos de la tienda online: aviso en el celular ─────────────
   Usa la acción 'tienda_pull' que ya trae el script de la nube de cada negocio (no hace falta actualizar el script).
   La primera vez solo toma nota de "hasta acá" (no avisa por pedidos viejos). Después, cada ~1 minuto (si la app
   está abierta) pregunta si hay pedidos o avisos nuevos y los deja en una lista hasta que el vendedor los marque como vistos. */
let _tnUlt = 0;
F.revisarTienda = async function (forzar) {
  if (!S.snap || !S.snap.tn || !S.cfg) return false;                  // la notebook avisa en el catálogo si la tienda está activa
  if (!forzar && Date.now() - _tnUlt < 55000) return false;
  _tnUlt = Date.now();
  const tn = S.tn || (S.tn = { ped: null, avi: null, pend: [] });
  const primera = tn.ped == null || tn.avi == null;
  const r = await hub('tienda_pull', { ped: primera ? 1e9 : tn.ped, cli: 1e9, avi: primera ? 1e9 : tn.avi }, 25000);
  const nuevos = [];
  for (const p of r.pedidos || []) {
    if (p.estado && p.estado !== 'nuevo') continue;
    const pj = p.pedido || {}, cl = pj.cliente || {}, en = pj.entrega || {};
    nuevos.push({ t: 'p', c: String(p.codigo || ''), ts: p.ts || '', n: ((cl.nombre || '') + ' ' + (cl.apellido || '')).trim(), tel: cl.tel || '',
      tot: Number(pj.total) || 0, it: (pj.items || []).map(i => ({ n: i.n, c: i.c })).slice(0, 12), en: en.tipo || '', pago: pj.pago || '', nota: pj.nota || '' });
  }
  for (const a of r.avisos || []) nuevos.push({ t: 'a', c: 'a' + a.seq, ts: a.ts || '', n: a.nombre || '', tel: a.tel || '', prod: a.producto || '', nota: a.texto || '' });
  tn.ped = Number(r.ped_ultima) || 0; tn.avi = Number(r.avi_ultima) || 0;
  if (!primera) for (const x of nuevos) if (!tn.pend.some(y => y.c === x.c)) tn.pend.push(x);
  await kvSet('tn', tn);
  if (!primera && nuevos.length && F.alTienda) F.alTienda(nuevos);
  F.pintarTienda && F.pintarTienda();
  return nuevos.length > 0;
};
F.tnMarcarVistos = async function (codigos) {
  const tn = S.tn; if (!tn) return;
  tn.pend = codigos ? tn.pend.filter(x => !codigos.includes(x.c)) : [];
  await kvSet('tn', tn); F.pintarTienda && F.pintarTienda();
};

/* borra operaciones ya numeradas con más de 21 días (para no crecer sin fin) */
async function podar() {
  const lim = new Date(Date.now() - 21 * 86400000); const p = n => String(n).padStart(2, '0');
  const corte = `${lim.getFullYear()}-${p(lim.getMonth() + 1)}-${p(lim.getDate())}`;
  for (const o of [...S.ops.values()]) if (o.seq != null && o.ts.slice(0, 10) < corte) { S.ops.delete(o.u); await opBorrar(o.u); }
}

/* ───────────── Cálculo de stock, precios y fiados ───────────── */
F.precioOferta = function (p) {
  if (p.o && p.o[0] > 0 && (!p.o[1] || p.o[1] >= hoyStr())) return Math.round(p.p * (1 - p.o[0] / 100) * 100) / 100;
  return p.p;
};

F.recalcular = function () {
  const sn = S.snap;
  if (!sn) { S.derivado = null; return; }
  const refs = sn.refs || {};
  const P = new Map(), Fi = new Map();
  for (const p of sn.prods) P.set('i:' + p.i, Object.assign({}, p, { key: 'i:' + p.i, vs: p.vs ? p.vs.map(x => x.slice()) : null }));
  for (const f of sn.fiados) Fi.set('i:' + f.i, Object.assign({}, f, { key: 'i:' + f.i, it: f.it ? f.it.map(x => x.slice()) : null, pd: f.pd ? f.pd.slice() : [] }));
  const CT = new Map();                              // contactos: teléfono (solo números) -> [id, nombre, teléfono, descripción]
  for (const c of (sn.ct || [])) CT.set(String(c[2]).replace(/\D/g, ''), c.slice());
  const kP = it => {
    if (it.id) return 'i:' + it.id;
    if (it.ref) { const r = refs[it.ref]; return (r && r[0] === 'prod') ? 'i:' + r[1] : 'r:' + it.ref; }
    return null;
  };
  const kF = it => {
    if (it.id) return 'i:' + it.id;
    if (it.ref) { const r = refs[it.ref]; return (r && r[0] === 'fiado') ? 'i:' + r[1] : 'r:' + it.ref; }
    return null;
  };
  const todas = [...S.ops.values()];
  const ventas = new Map();                          // u -> venta/fiado (para anular y listar)
  for (const o of todas) if (o.k === 'venta' || o.k === 'fiado_nuevo') ventas.set(o.u, o);
  const anuladas = new Set(todas.filter(o => o.k === 'venta_anular').map(o => o.p.venta_u));
  // solo se vuelven a aplicar las operaciones que el catálogo todavía no incluye
  const aplicar = todas.filter(o => o.seq == null || o.seq > sn.seq)
    .sort((a, b) => (a.seq == null ? 1e12 : a.seq) - (b.seq == null ? 1e12 : b.seq) || (a.ts < b.ts ? -1 : 1));

  const mover = (items, signo) => {                // signo -1 = vender, +1 = devolver
    for (const it of items || []) {
      if (it.libre) continue;
      const p = P.get(kP(it)); if (!p) continue;
      p.s += signo * (it.c || 0);
      if (p.vs && it.n && it.n.startsWith(p.n + ' - ')) {
        const nom = it.n.slice(p.n.length + 3); const v = p.vs.find(x => x[0] === nom);
        if (v) v[1] += signo * (it.c || 0);
      }
    }
  };
  for (const o of aplicar) {
    const p = o.p || {};
    if (o.k === 'venta') mover(p.items, -1);
    else if (o.k === 'venta_anular') { const v = ventas.get(p.venta_u); if (v) mover(v.p.items, +1); }
    else if (o.k === 'prod_nuevo') {
      const real = refs[p.ref || o.u]; if (real && P.has('i:' + real[1])) continue;
      const vs = (p.variantes || []).filter(v => v.n).map(v => [v.n, +v.s || 0]);
      const k = 'r:' + (p.ref || o.u);
      P.set(k, { key: k, i: 0, ref: p.ref || o.u, n: p.nombre, p: +p.precio || 0, s: vs.length ? vs.reduce((a, v) => a + v[1], 0) : (+p.stock || 0),
        cb: p.codigo || '', c: p.categoria || 'GENERAL', vs: vs.length ? vs : null, nuevo: true });
    } else if (o.k === 'prod_edit') {
      const x = P.get(kP(p)); if (!x) continue; const c = p.campos || {};
      if ('nombre' in c) x.n = c.nombre; if ('precio' in c) x.p = +c.precio; if ('categoria' in c) x.c = c.categoria; if ('codigo' in c) x.cb = c.codigo;
      if (p.stock_nuevo != null && p.stock_antes != null) x.s += (+p.stock_nuevo) - (+p.stock_antes);
    } else if (o.k === 'fiado_nuevo') {
      mover(p.items, -1);
      const k = 'r:' + (p.ref || o.u);
      if (!(refs[p.ref || o.u] && Fi.has('i:' + refs[p.ref || o.u][1])))
        Fi.set(k, { key: k, c: p.cliente, t: +p.total || 0, p: +p.pagado || 0, nuevo: true, f: (o.ts || '').slice(0, 10), pd: [],
          it: (p.items || []).map(i => [null, i.n, i.c, Math.round((+i.pr || 0) * (+i.c || 0) * 100) / 100]) });
    } else if (o.k === 'fiado_pago') {
      const f = Fi.get(kF(p)); if (f) { f.p += (+p.monto || 0); if (p.det && p.det.length) f.pd = (f.pd || []).concat(p.det); }
    } else if (o.k === 'fiado_items') {                                  // v1.0.26: se sumaron productos a un fiado
      const f = Fi.get(kF(p)); if (!f) continue;
      mover(p.items, -1);
      const suma = (p.items || []).reduce((a, i) => a + (+i.pr || 0) * (+i.c || 0), 0);
      f.t = Math.round((f.t + suma) * 100) / 100;
      f.it = (f.it || []).concat((p.items || []).map(i => [null, i.n, i.c, Math.round((+i.pr || 0) * (+i.c || 0) * 100) / 100]));
    } else if (o.k === 'prod_masivo') {                                  // v1.0.26: edición masiva
      const ids = (p.prods || []).map(kP).filter(Boolean).map(k => P.get(k)).filter(Boolean);
      const r = F.calcMasivo(ids, p);
      if (!r.error) for (const fila of r.filas) {
        const x = P.get(fila.k); if (!x) continue;
        if (fila.precio) x.p = fila.precio[1];
        if (fila.costo) x.co = fila.costo[1];
        if (fila.stock) x.s = fila.stock[1];
        if (fila.categoria) x.c = fila.categoria[1];
      }
    } else if (o.k === 'contacto') {                                      // v1.0.26: contacto nuevo
      const d = String(p.telefono || '').replace(/\D/g, '');
      if (d) CT.set(d, [0, p.nombre, d, p.descripcion || '']);
    }
  }
  S.derivado = { P, Fi, ventas, anuladas, kP, CT };
};

/* v1.0.26 — Edición masiva: calcula el antes/después (mismas reglas que la notebook).
   regla = { precio:{modo,valor}, costo:{...}, stock:{...}, categoria, redondeo } · prods = productos ya derivados (con .key) */
F.calcMasivo = function (prods, r) {
  const red = parseFloat(r.redondeo) || 0, r2 = n => Math.round(n * 100) / 100;
  const nuevo = (act, reg, entero) => {
    const v = parseFloat(reg.valor); if (isNaN(v)) return { error: 'El valor no es un número' };
    let n = reg.modo === 'fijo' ? v : reg.modo === 'pct' ? act * (1 + v / 100) : reg.modo === 'suma' ? act + v : NaN;
    if (isNaN(n)) return { error: 'Modo de cambio desconocido' };
    if (red > 0 && !entero) n = Math.floor(n / red + 0.5) * red;
    n = r2(n); if (entero) n = Math.floor(n + 0.5);
    return { n };
  };
  const filas = [], errores = [];
  for (const p of prods) {
    const f = { k: p.key, n: p.n };
    if (r.precio && r.precio.modo) { const x = nuevo(p.p, r.precio); if (x.error) return { error: x.error }; if (x.n < 0) { errores.push('«' + p.n + '»: el precio quedaría negativo'); continue; } f.precio = [p.p, x.n]; }
    if (r.costo && r.costo.modo) { const x = nuevo(p.co || 0, r.costo); if (x.error) return { error: x.error }; if (x.n < 0) { errores.push('«' + p.n + '»: el costo quedaría negativo'); continue; } f.costo = [p.co || 0, x.n]; }
    if (r.stock && r.stock.modo) {
      if (p.vs && p.vs.length) f.stockOmitido = true;
      else { const x = nuevo(p.s, r.stock, true); if (x.error) return { error: x.error }; if (x.n < 0) { errores.push('«' + p.n + '»: el stock quedaría negativo'); continue; } f.stock = [p.s, x.n]; }
    }
    if (r.categoria) f.categoria = [p.c, String(r.categoria).trim().slice(0, 80)];
    filas.push(f);
  }
  return { filas, errores };
};

F.productos = () => S.derivado ? [...S.derivado.P.values()] : [];
F.fiadosAbiertos = () => S.derivado ? [...S.derivado.Fi.values()].filter(f => f.t - f.p > 0.009) : [];

/* Texto de estado para el botón de arriba */
F.resumenEstado = function () {
  const n = F.pendientes().length;
  if (S.sync.estado === 'sync') return ['sync', 'Sincronizando…'];
  if (S.sync.estado === 'off' || navigator.onLine === false) return ['off', n ? `Sin internet · ${n} por subir` : 'Sin internet'];
  if (S.sync.estado === 'error') return ['off', n ? `Error · ${n} por subir` : 'Error de conexión'];
  if (n) return ['pend', `${n} por subir`];
  return ['ok', 'Al día'];
};

window.F = F;
