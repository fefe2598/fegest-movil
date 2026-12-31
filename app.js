'use strict';
/* FeGest Móvil — pantallas. La lógica de guardado y sincronización está en nucleo.js */
const $ = s => document.querySelector(s);
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mon = n => ((S.snap && S.snap.neg && S.snap.neg.moneda) || '$') + ' ' + Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });
const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const r2 = n => Math.round(n * 100) / 100;
const ui = { combo: null, tab: 'vender', q: '', cat: '', pq: '', fq: '', cobro: null, fFiltro: 'imp', vVista: 'todas', fa: null, mas: null, ia: null };
const ICONO = { 'EFECTIVO': '💵', 'TRANSFERENCIA': '📲', 'QR': '📱', 'DÉBITO': '💳', 'CRÉDITO': '💳' };
const METODOS = () => (S.snap && S.snap.metodos) || ['EFECTIVO', 'TRANSFERENCIA', 'QR', 'DÉBITO', 'CRÉDITO'];
const cap = m => m === 'QR' ? 'QR' : m.charAt(0) + m.slice(1).toLowerCase();
let instalador = null;

/* ───────────── avisos y hojas ───────────── */
let _tAviso = null;
function aviso(txt, tipo) {
  const a = $('#aviso'); a.className = tipo || ''; a.textContent = txt; a.hidden = false;
  clearTimeout(_tAviso); _tAviso = setTimeout(() => { a.hidden = true; }, tipo === 'mal' ? 5000 : 2200);
}
function hoja(html, alCerrar) {
  $('#velo').hidden = false; const h = $('#hoja'); h.hidden = false; h.innerHTML = html; h.scrollTop = 0;
  h._alCerrar = alCerrar || null;
}
function cerrar() {
  $('#velo').hidden = true; const h = $('#hoja'); h.hidden = true; h.innerHTML = '';
  const f = h._alCerrar; h._alCerrar = null; if (f) f();
  ui.cobro = null;
}
const hayHoja = () => !$('#hoja').hidden;
function tituloHoja(t) { return `<h2>${esc(t)}<button type="button" data-act="cerrar" aria-label="Cerrar">✕</button></h2>`; }

/* ───────────── encabezado ───────────── */
F.pintarEstado = function () {
  const [cls, txt] = F.resumenEstado();
  $('#punto').className = cls; $('#estadoTxt').textContent = txt;
  F.pintarTienda();
};

/* ───────────── [v1.0.37] pedidos y avisos de la tienda online ───────────── */
let _tnBanner = null;
F.pintarTienda = function () {
  const b = $('#btnTienda'), ban = $('#bannerTn'); if (!b || !ban) return;
  const activa = !!(S.cfg && S.snap && S.snap.tn);
  b.hidden = !activa;
  const pend = (S.tn && S.tn.pend) || [], n = pend.length;
  $('#tnBadge').hidden = !n; $('#tnBadge').textContent = n > 99 ? '99+' : String(n);
  if (!activa || !n) { ban.hidden = true; return; }
  const np = pend.filter(x => x.t === 'p').length, na = n - np;
  const txt = [np ? np + (np === 1 ? ' pedido nuevo' : ' pedidos nuevos') : '', na ? na + (na === 1 ? ' aviso de cliente' : ' avisos de clientes') : ''].filter(Boolean).join(' y ');
  ban.innerHTML = '<span>🛍 ' + esc(txt) + ' en la tienda</span><u>Ver</u>';
  ban.hidden = false;
};
function tnSonar() {
  try { if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 300]); } catch (e) { }
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = new AC(), t0 = c.currentTime;
    [[880, 0], [1175, 0.18], [1568, 0.36]].forEach(([f, d]) => {
      const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(c.destination);
      g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(0.25, t0 + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.17);
      o.start(t0 + d); o.stop(t0 + d + 0.2);
    });
    setTimeout(() => { try { c.close(); } catch (e) { } }, 1200);
  } catch (e) { }
}
F.alTienda = function (nuevos) {
  tnSonar();
  const np = nuevos.filter(x => x.t === 'p').length;
  const txt = np ? '🛍 ¡Pedido nuevo en la tienda!' : '🔔 Un cliente pide que le avisen';
  const ban = $('#bannerTn'); if (ban) { ban.classList.remove('nuevo'); void ban.offsetWidth; ban.classList.add('nuevo'); }
  aviso(txt, 'ok');
  try {
    if (window.Notification && Notification.permission === 'granted') {
      const x = nuevos[0], cuerpo = x.t === 'p' ? ((x.n || 'Un cliente') + ' · ' + mon(x.tot)) : ((x.n || 'Un cliente') + ' quiere: ' + (x.prod || ''));
      const op = { body: cuerpo, tag: 'fg-tienda', renotify: true, icon: 'icon-192.png', vibrate: [200, 100, 200] };
      if (navigator.serviceWorker && navigator.serviceWorker.ready) navigator.serviceWorker.ready.then(r => r.showNotification(txt, op)).catch(() => { try { new Notification(txt, op); } catch (e) { } });
      else new Notification(txt, op);
    }
  } catch (e) { }
};
function abrirPedidosTienda() {
  const pend = (S.tn && S.tn.pend) || [];
  const permiso = window.Notification ? Notification.permission : 'no';
  const bell = permiso === 'granted' ? '<p class="nota">🔔 Avisos del sistema activados. Suenan y vibran mientras la app está abierta (aunque esté en segundo plano unos minutos).</p>'
    : permiso === 'denied' ? '<p class="nota">🔕 Los avisos del sistema están bloqueados en este celular (se desbloquean desde los ajustes del navegador). Igual verás el cartel rojo con sonido cuando la app esté abierta.</p>'
    : permiso === 'default' ? '<button class="btn sec ancho chico" data-act="tnpermiso">🔔 Activar avisos en este celular</button>' : '';
  const card = x => {
    if (x.t === 'p') {
      const its = (x.it || []).map(i => esc(i.n) + (i.c > 1 ? ' ×' + i.c : '')).join(', ');
      return `<div class="tn-card"><h3>🛍 ${esc(x.n || 'Cliente')} · ${mon(x.tot)}</h3>
        <div class="tn-l">Pedido <b>${esc(x.c)}</b> · ${esc(String(x.ts || '').slice(5, 16))}</div>
        <div class="tn-l">${its || 'Sin detalle'}</div>
        <div class="tn-l">${x.en === 'envio' ? '🚚 Envío' : x.en === 'retiro' ? '🏪 Retira en el local' : esc(x.en || '')}${x.pago ? ' · ' + esc(x.pago) : ''}</div>
        ${x.nota ? `<div class="tn-l">📝 ${esc(x.nota)}</div>` : ''}
        <div class="tn-acc"><button class="btn sec chico" data-act="tnwpp" data-c="${esc(x.c)}">💬 WhatsApp</button><button class="btn chico" data-act="tnvisto" data-c="${esc(x.c)}">✔ Visto</button></div></div>`;
    }
    return `<div class="tn-card"><h3>🔔 ${esc(x.n || 'Un cliente')} quiere: ${esc(x.prod || '')}</h3>
      <div class="tn-l">${esc(String(x.ts || '').slice(5, 16))}${x.tel ? ' · ' + esc(x.tel) : ''}</div>${x.nota ? `<div class="tn-l">📝 ${esc(x.nota)}</div>` : ''}
      <div class="tn-acc"><button class="btn sec chico" data-act="tnwpp" data-c="${esc(x.c)}">💬 WhatsApp</button><button class="btn chico" data-act="tnvisto" data-c="${esc(x.c)}">✔ Visto</button></div></div>`;
  };
  hoja(tituloHoja('🛍 Tienda online') + bell +
    (pend.length ? `<p class="nota">El pedido se gestiona (pago, armado, envío) desde FeGest en la notebook, en <b>Tienda → Pedidos</b>. Acá solo te enteras al instante y le podés escribir al cliente.</p>` +
      pend.slice().reverse().map(card).join('') + `<button class="btn sec ancho" style="margin-top:10px" data-act="tnvistos">Marcar todo como visto</button>`
      : '<p class="nota" style="padding:14px 0">No hay pedidos ni avisos nuevos. Cuando llegue uno suena, vibra y aparece acá.</p>'));
}
F.alActualizar = function () {
  if (hayHoja() || !S.cfg || ui.conectando) return;
  const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
  render();
};

/* ───────────── pantallas ───────────── */
function render() {
  uiAplicar();
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab));
  F.pintarEstado();
  if (!S.cfg) { $('#tabs').hidden = true; $('#top').hidden = false; return bienvenida(); }
  $('#tabs').hidden = false;
  ({ vender: rVender, productos: rProductos, ventas: rVentas, fiados: rFiados, caja: rCaja }[ui.tab])();
  barraCarrito();
}

function sinCatalogo() {
  return `<div class="bienvenida"><h1>Esperando el catálogo</h1>
    <p>Todavía no llegaron los productos de la notebook. Conectate a internet y tocá el botón de arriba para sincronizar.</p>
    <p class="nota">Si es la primera vez: la notebook del local tiene que estar prendida (con internet) al menos una vez para publicar los productos. Después ya no hace falta.</p>
    <button class="btn ancho" data-act="sync">Sincronizar ahora</button></div>`;
}

/* ===== Bienvenida / conexión ===== */
function leerEnlace(txt) {
  try {
    const t = String(txt || '').trim(); const h = t.includes('#') ? t.slice(t.indexOf('#') + 1) : t;
    const p = new URLSearchParams(h); const u = p.get('u'), k = p.get('t');
    if (u && k && /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:\/])/.test(u)) return { u, t: k };
  } catch (e) { /* nada */ }
  return null;
}
function bienvenida() {
  const pre = ui.enlacePre || '';
  $('#main').innerHTML = `<div class="bienvenida">
    <h1>Conectar con la notebook</h1>
    <p class="nota">Una sola vez. Abrí el <b>enlace de conexión</b> que te muestra FeGest en la notebook (Configuración → 📱 FeGest Móvil), o pegalo acá.</p>
    <label class="campo">Enlace de conexión</label>
    <textarea id="enlace" class="entrada" rows="3" placeholder="https://…#u=…&t=…">${esc(pre)}</textarea>
    <label class="campo">Nombre de este celular</label>
    <input id="equipo" class="entrada" maxlength="20" placeholder="Ej: Fede" value="${esc((S.cfg && S.cfg.eq) || ui.equipoPre || '')}">
    <p class="nota">Si usás dos celulares, ponele un nombre distinto a cada uno: así se sabe quién hizo cada venta.</p>
    <button class="btn ancho" data-act="conectar">Conectar</button>
    <p id="msgConexion" class="nota"></p></div>`;
  $('#barraCarrito').hidden = true;
}
async function conectar() {
  const l = leerEnlace($('#enlace').value); const eq = $('#equipo').value.trim().replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 20);
  const m = $('#msgConexion');
  if (!l) { m.textContent = 'El enlace no es válido. Tiene que empezar con https:// y tener "#u=" y "&t=".'; return; }
  if (!eq) { m.textContent = 'Poné un nombre para este celular.'; return; }
  m.textContent = 'Conectando…';
  const txt = $('#enlace').value;
  ui.conectando = true;
  await F.guardarCfg({ u: l.u, t: l.t, eq });
  ui.enlacePre = '';
  const ok = await F.sincronizar(true);
  ui.conectando = false;
  if (!ok && /token|enlace/i.test(S.sync.error || '')) {      // enlace equivocado: no se guarda, se vuelve a pedir
    const err = S.sync.error;
    await F.guardarCfg(null);
    ui.enlacePre = txt; ui.equipoPre = eq; render();
    $('#msgConexion').textContent = err;
    return;
  }
  render();
  if (!ok) { aviso('Sin conexión por ahora: ' + (S.sync.error || 'probá de nuevo con internet') + '. El enlace quedó guardado.', 'mal'); return; }
  if (ok && !S.snap) aviso('Conectado. Falta que la notebook publique el catálogo.', 'ok');
  else if (ok) aviso('¡Conectado! ' + S.snap.prods.length + ' productos cargados.', 'ok');
}

/* ===== VENDER ===== */
function filtrarProductos(q, cat) {
  const ws = norm(q).split(/\s+/).filter(Boolean);
  return F.productos().filter(p => (!cat || p.c === cat) && ws.every(w => norm(p.n).includes(w) || (p.cb && p.cb.includes(w))))
    .sort((a, b) => norm(a.n) < norm(b.n) ? -1 : 1);
}
function stockTag(p) {
  const s = p.s; const c = s <= 0 ? 'cero' : s <= 3 ? 'bajo' : '';
  return `<span class="stock ${c}">${s <= 0 ? 'Sin stock' : s + ' u.'}</span>`;
}
/* v1.0.22 — foto chica y botón i (descripción): se tocan y abren la ficha grande */
function fotoSegura(u) { return /^https:\/\/[^\s"'<>`\\]+$/i.test(u || '') ? u : ''; }
function fotoMini(u) { return fotoSegura(u).replace(/([?&])sz=w\d+/, '$1sz=w160'); }
/* v1.0.25: foto subida a la notebook (miniatura guardada en el celular) */
function fotoLocal(p) { return (p && p.fh && F.fotos && F.fotos[p.fh]) || ''; }
function miniFotoHTML(p, cls) {
  const m = fotoMini(p.im) || fotoLocal(p); if (!m || !p.key) return '';
  return `<img class="${cls}" src="${esc(m)}" data-act="info" data-k="${esc(p.key)}" loading="lazy" referrerpolicy="no-referrer" alt="" onerror="this.style.display='none'">`;
}
function infoBtnHTML(p) {
  return p.de && p.de.trim() && p.key ? `<span class="infob" role="button" tabindex="0" data-act="info" data-k="${esc(p.key)}" aria-label="Más info">i</span>` : '';
}
function infoProducto(key) {
  const p = S.derivado.P.get(key); if (!p) return;
  const g = fotoSegura(p.im) || fotoLocal(p), det = (p.de || '').trim();
  const vf = (p.vs || []).filter(v => fotoVar(v));
  if (!g && !det && !vf.length) return;
  hoja(tituloHoja(p.n) + (g ? `<img class="foto-grande" src="${esc(g)}" referrerpolicy="no-referrer" alt="" onerror="this.style.display='none'">` : '')
    + (det ? `<p class="detalle">${esc(det)}</p>` : '')
    + (vf.length ? `<div class="vgal">${vf.map(v => `<figure><img src="${esc(fotoVar(v))}" data-act="vfoto" data-k="${esc(p.key)}" data-v="${esc(v[0])}" alt="" referrerpolicy="no-referrer"><figcaption>${esc(v[0])}</figcaption></figure>`).join('')}</div>` : '')
    + `<p class="nota" style="margin:4px 0 0">${mon(F.precioOferta(p))} · ${p.s <= 0 ? 'sin stock' : p.s + ' u.'}</p>`
    + `<div class="dos" style="margin-top:10px"><button class="btn sec" data-act="cerrar">Cerrar</button><button class="btn" data-act="addinfo" data-k="${esc(p.key)}">＋ Agregar al carrito</button></div>`);
}
function filaProducto(p, act) {
  const of = F.precioOferta(p) < p.p;
  return `<button class="fila" data-act="${act}" data-k="${esc(p.key)}">${miniFotoHTML(p, 'mini')}
    <div class="nom"><b>${esc(p.n)}${of ? `<span class="oferta">-${p.o[0]}%</span>` : ''}${infoBtnHTML(p)}</b><small>${esc(p.c)}${p.cb ? ' · ' + esc(p.cb) : ''}${p.nuevo ? ' · nuevo' : ''}</small></div>
    <div style="text-align:right"><div class="pre">${mon(F.precioOferta(p))}</div>${stockTag(p)}</div></button>`;
}
function rVender() {
  if (!S.snap) { $('#main').innerHTML = sinCatalogo(); return; }
  const cats = [...new Set(F.productos().map(p => p.c))].sort();
  $('#main').innerHTML = `<div class="buscar"><input id="q" type="search" inputmode="search" autocomplete="off" placeholder="Buscar producto o código…" value="${esc(ui.q)}">
    <button class="btn" data-act="scan" aria-label="Escanear">📷</button><button class="btn sec" data-act="combo" aria-label="Armar combo">🎁</button><button class="btn sec" data-act="manual" aria-label="Producto manual">＋</button></div>
    <div class="chips"><button class="chip ${!ui.cat ? 'on' : ''}" data-act="cat" data-v="">Todos</button>${cats.map(c => `<button class="chip ${ui.cat === c ? 'on' : ''}" data-act="cat" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <div id="lista"></div>`;
  pintarLista();
}
function pintarLista() {
  const l = filtrarProductos(ui.q, ui.cat);
  $('#lista').innerHTML = l.length ? l.slice(0, 80).map(p => filaProducto(p, 'add')).join('') + (l.length > 80 ? `<p class="nota" style="text-align:center">Mostrando 80 de ${l.length}. Escribí para filtrar.</p>` : '')
    : '<div class="vacio">No hay productos con ese nombre.<br>Podés cargar uno suelto con el botón ＋</div>';
}
/* ---- Carrito: precios (oferta, mayorista, a mano) ---- */
const pctMayGlobal = () => (S.snap && S.snap.neg && S.snap.neg.pctMay) || 0;
const pctMayLinea = x => (S.may.pct != null) ? S.may.pct : (x.pm || pctMayGlobal());
function precioLinea(x) {
  if (x.combo) return x.pr;
  if (x.prOv != null) return x.prOv;
  if (S.may.on && !x.sinMay) return r2(x.base * (1 - pctMayLinea(x) / 100));
  return x.ofe;
}
const totalCarrito = () => r2(S.cart.reduce((a, x) => a + precioLinea(x) * x.c, 0));
const hayMayoristaActivo = () => S.may.on && S.cart.some(x => !x.combo && !x.sinMay && x.prOv == null);
function limpiarMay() { S.may = { on: false, pct: null }; F.guardarMay(); }

function agregarAlCarrito(key, variante) {
  const p = S.derivado.P.get(key); if (!p) return;
  if (p.mv) return aviso('Ese producto se vende por peso: cobralo desde la notebook.', 'mal');
  if (p.vs && p.vs.length && variante == null) return elegirVariante(p);
  const lid = key + (variante ? '|' + variante : '');
  const ex = S.cart.find(x => x.lid === lid);
  if (ex) ex.c++;
  else S.cart.push({ lid, k: key, n: variante ? `${p.n} - ${variante}` : p.n, base: p.p, ofe: F.precioOferta(p), pm: p.pm || 0, c: 1 });
  F.guardarCart(); barraCarrito(); aviso('+ ' + p.n + (variante ? ' (' + variante + ')' : ''));
  if (navigator.vibrate) navigator.vibrate(15);
}
function elegirVariante(p) {
  hoja(tituloHoja(p.n) + `<p class="nota">Elegí la variante (tocá la foto para verla grande):</p>` + p.vs.map(v => filaVariante(p, v, 'addv', true)).join(''));
}
function barraCarrito() {
  const b = $('#barraCarrito'); const n = S.cart.reduce((a, x) => a + x.c, 0);
  if (!n || !S.cfg || ui.tab !== 'vender') { b.hidden = true; return; }
  b.hidden = false;
  b.innerHTML = `<button type="button" data-act="carrito"><span>🛒 ${n} ${n === 1 ? 'producto' : 'productos'}${hayMayoristaActivo() ? ' · 💼' : ''}</span><span>${mon(totalCarrito())} ›</span></button>`;
}
function lineaCarritoHTML(x, i) {
  if (x.combo) {
    return `<div class="lin"><div class="nom"><b>🎁 ${esc(x.n)}</b><small>${x.cit.map(c => esc(c.n) + ' ×' + c.c).join(' · ')}<br>Lista ${mon(x.lista)}${x.lista > x.pr ? ' · descuento −' + mon(x.lista - x.pr) : ''}</small></div>
      <button class="btn sec chico" data-act="cbedit" data-i="${i}">✎</button>
      <b style="min-width:70px;text-align:right">${mon(x.pr)}</b><button class="btn sec chico" data-act="quitar" data-i="${i}" aria-label="Quitar">✕</button></div>`;
  }
  const pr = precioLinea(x); const dif = Math.abs(pr - x.base) > 0.004;
  const tag = (S.may.on && !x.sinMay && x.prOv == null) ? '<span class="oferta" style="background:#dbeafe;color:#1d4ed8">💼 may.</span>'
    : (x.prOv == null && x.ofe < x.base - 0.004 ? '<span class="oferta">oferta</span>' : '');
  const _pp = S.derivado && S.derivado.P.get(x.k);
  return `<div class="lin">${_pp ? miniFotoHTML(_pp, 'mini') : ''}<div class="nom"><b>${esc(x.n)} ${tag}</b>
      <small><button class="precio-edit" data-act="precio" data-i="${i}">${mon(pr)}</button> c/u${dif ? ` <s>${mon(x.base)}</s>` : ''}</small></div>
      <div class="cant"><button data-act="menos" data-i="${i}">−</button><span>${x.c}</span><button data-act="mas" data-i="${i}">+</button></div>
      <b style="min-width:70px;text-align:right">${mon(pr * x.c)}</b></div>`;
}
function abrirCarrito() {
  if (!S.cart.length) return cerrar();
  const may = hayMayoristaActivo();
  hoja(tituloHoja('Carrito') + S.cart.map(lineaCarritoHTML).join('') +
    `<div class="total-g"><span>Total</span><span>${mon(totalCarrito())}</span></div>
     ${may ? `<div class="nota">💼 Precio mayorista activo${S.may.pct != null ? ' (−' + S.may.pct + '%)' : ''} · <button class="precio-edit" data-act="mayo">cambiar</button></div>` : ''}
     <div class="dos" style="margin-top:8px"><button class="btn sec" data-act="manual">＋ Suelto</button><button class="btn sec" data-act="combo">🎁 Combo</button><button class="btn sec ${may ? 'on' : ''}" data-act="mayo">💼 Mayorista</button></div>
     <div class="dos" style="margin-top:8px"><button class="btn sec" data-act="vaciar">Vaciar</button></div>
     <button class="btn ok ancho" style="margin-top:10px;padding:15px;font-size:17px" data-act="cobrar">Cobrar ${mon(totalCarrito())}</button>`);
}
function cambiarPrecio(i) {
  const x = S.cart[i]; const v = prompt('Precio de "' + x.n + '"', precioLinea(x)); if (v == null) return;
  const n = parseFloat(String(v).replace(',', '.')); if (!(n >= 0)) return aviso('Precio no válido', 'mal');
  x.prOv = r2(n); F.guardarCart(); abrirCarrito(); barraCarrito();
}
function productoManual() {
  hoja(tituloHoja('Producto suelto') + `<p class="nota">Para algo que no está cargado en el sistema. No descuenta stock.</p>
    <label class="campo">Descripción</label><input id="mn" class="entrada" maxlength="80" placeholder="Ej: Perfume varios">
    <div class="dos"><div><label class="campo">Precio</label><input id="mp" class="entrada" inputmode="decimal" placeholder="0"></div>
    <div><label class="campo">Cantidad</label><input id="mc" class="entrada" inputmode="numeric" value="1"></div></div>
    <button class="btn ancho" style="margin-top:14px" data-act="manualok">Agregar al carrito</button>`);
  setTimeout(() => $('#mn') && $('#mn').focus(), 80);
}
function manualOk() {
  const n = $('#mn').value.trim() || 'Producto varios'; const p = parseFloat(String($('#mp').value).replace(',', '.')); const c = parseInt($('#mc').value, 10) || 1;
  if (!(p > 0)) return aviso('Poné el precio', 'mal');
  S.cart.push({ lid: 'L' + Date.now(), k: null, n, base: r2(p), ofe: r2(p), c: Math.max(1, c), libre: true });
  F.guardarCart(); cerrar(); barraCarrito(); aviso('+ ' + n);
}

/* ---- Mayorista ---- */
function abrirMayo() {
  const lineas = S.cart.map((x, i) => ({ x, i })).filter(o => !o.x.combo);
  if (!lineas.length) return aviso('Agregá productos para usar el mayorista', 'mal');
  const glob = pctMayGlobal();
  hoja(tituloHoja('💼 Precio mayorista') + `<p class="nota">Elegí el % de descuento y en qué productos se aplica. Los combos no llevan mayorista.</p>
    <label class="campo">Descuento mayorista (%)</label>
    <input id="mpct" class="entrada" inputmode="decimal" value="${S.may.pct != null ? S.may.pct : ''}" placeholder="${glob ? 'Vacío = el % de cada producto (general ' + glob + '%)' : 'Ej: 10'}">
    <label class="campo">Aplicar a:</label><div id="mlista">${lineas.map(({ x, i }) => `<label class="lin" style="gap:10px"><input type="checkbox" data-mi="${i}" ${x.sinMay ? '' : 'checked'}>
      <span class="nom"><b>${esc(x.n)}</b><small>×${x.c}</small></span><span class="mpr" id="mpr${i}"></span></label>`).join('')}</div>
    <div id="mtot" class="total-g" style="font-size:17px"></div>
    <button class="btn ok ancho" style="margin-top:10px" data-act="mayook">Aplicar mayorista</button>
    ${S.may.on ? '<button class="btn sec ancho" style="margin-top:8px" data-act="mayoquitar">Quitar mayorista</button>' : ''}`);
  mayoPreview();
}
function mayoPreview() {
  const raw = $('#mpct').value.trim(); const manual = raw === '' ? null : Math.min(Math.max(parseFloat(raw.replace(',', '.')) || 0, 0), 100);
  let total = 0, ahorro = 0;
  S.cart.forEach((x, i) => {
    if (x.combo) { total += x.pr * x.c; return; }
    const cb = document.querySelector(`#mlista input[data-mi="${i}"]`); const on = cb ? cb.checked : !x.sinMay;
    const normal = x.prOv != null ? x.prOv : x.ofe; const pct = manual != null ? manual : (x.pm || pctMayGlobal());
    const may = x.prOv != null ? x.prOv : r2(x.base * (1 - pct / 100)); const el = document.getElementById('mpr' + i);
    if (on) { total += may * x.c; ahorro += (normal - may) * x.c; if (el) el.innerHTML = `<s>${mon(normal)}</s> ${mon(may)}`; }
    else { total += normal * x.c; if (el) el.textContent = mon(normal) + ' · sin desc.'; }
  });
  $('#mtot').innerHTML = `<span>Total</span><span>${mon(r2(total))}</span>` + (ahorro > 0.004 ? `<small style="color:#16a34a">−${mon(r2(ahorro))}</small>` : '');
}
function mayoOk() {
  const raw = $('#mpct').value.trim(); let pct = null;
  if (raw !== '') { pct = parseFloat(raw.replace(',', '.')); if (!(pct >= 0 && pct <= 100)) return aviso('Poné un % entre 0 y 100', 'mal'); }
  else if (!pctMayGlobal() && !S.cart.some(x => x.pm)) return aviso('Poné el % de descuento', 'mal');
  const cbs = [...document.querySelectorAll('#mlista input[data-mi]')];
  if (!cbs.some(c => c.checked)) return aviso('Tildá al menos un producto', 'mal');
  cbs.forEach(c => { const x = S.cart[+c.dataset.mi]; if (x) { if (c.checked) delete x.sinMay; else x.sinMay = true; } });
  S.may = { on: true, pct }; F.guardarMay(); F.guardarCart();
  abrirCarrito(); barraCarrito(); aviso('💼 Mayorista activado', 'ok');
}
function mayoQuitar() { limpiarMay(); S.cart.forEach(x => { delete x.sinMay; }); F.guardarCart(); abrirCarrito(); barraCarrito(); aviso('Mayorista quitado'); }

/* ---- Combos y promos ---- */
const cbVacio = () => ({ nombre: '', items: [], modo: 'final', tipo: 'monto', valor: '', n: 0, editando: false });
function cbTotales() {
  const c = ui.combo; const lista = r2(c.items.reduce((a, i) => a + i.lista * i.c, 0)); const costo = r2(c.items.reduce((a, i) => a + (i.co || 0) * i.c, 0));
  const v = parseFloat(String(c.valor).replace(',', '.')) || 0; let desc = 0;
  if (c.modo === 'final') desc = v > 0 ? lista - v : 0;
  else if (c.tipo === 'pct') desc = lista * Math.min(Math.max(v, 0), 100) / 100;
  else desc = Math.min(Math.max(v, 0), lista);
  desc = r2(desc);
  return { lista, costo, desc, precio: r2(lista - desc), sinCosto: c.items.some(i => !(i.co > 0)) };
}
function abrirCombo(pre) {
  ui.combo = pre || cbVacio();
  const promos = S.promos || [];
  hoja(tituloHoja(ui.combo.editando ? 'Editar combo' : '🎁 Armar combo') +
    (promos.length ? `<div class="nota" style="margin-bottom:4px">Promos guardadas (tocá para usar):</div><div class="chips" style="flex-wrap:wrap">${promos.map((p, i) =>
      `<span class="chip" style="display:inline-flex;gap:8px;align-items:center"><span data-act="promousar" data-i="${i}">${esc(p.nombre)} · ${mon(p.precio)}</span><b data-act="promoborrar" data-i="${i}" style="opacity:.6">✕</b></span>`).join('')}</div>` : '') +
    `<label class="campo">Nombre (opcional)</label><input id="cbn" class="entrada" maxlength="60" placeholder="Ej: 2 desodorantes" value="${esc(ui.combo.nombre)}">
     <label class="campo">Agregar productos</label>
     <div class="dos"><input id="cbq" type="search" class="entrada" autocomplete="off" placeholder="Buscar producto o código…"><button class="btn sec" style="flex:none" data-act="cbmanualtoggle">✍ A mano / nuevo</button></div>
     ${!ui.combo.editando && S.cart.some(x => !x.combo) && !ui.combo.deCarrito ? '<button class="btn sec ancho chico" style="margin-top:6px" data-act="cbcarrito">🛒 Armar el combo con lo que ya tengo en el carrito</button>' : ''}
     <div id="cbman" hidden style="background:var(--sup2);border-radius:12px;padding:10px;margin-top:6px"><div class="nota" style="margin-bottom:6px">Para algo que no está cargado: se suma al combo y, si querés, queda guardado como producto.</div><div class="dos"><input id="cbmn" class="entrada" placeholder="Descripción"><input id="cbmp" class="entrada" inputmode="decimal" placeholder="Precio"></div>
       <div class="dos" style="margin-top:6px"><input id="cbmc" class="entrada" inputmode="decimal" placeholder="Costo (opcional)"><input id="cbmq" class="entrada" inputmode="numeric" placeholder="Cantidad" value="1"></div>
       <label class="campo" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="cbmg"> Guardarlo también como producto nuevo (con ese stock)</label>
       <button class="btn ancho" style="margin-top:6px" data-act="cbmanualok">Agregar al combo</button></div>
     <div id="cbres"></div>
     <div id="cbn-hint" class="nota"></div>
     <div id="cblista"></div>
     <div class="metodos" style="grid-template-columns:1fr 1fr"><button id="cbmf" data-act="cbmodo" data-v="final" class="${ui.combo.modo === 'final' ? 'on' : ''}">Precio final</button><button id="cbmd" data-act="cbmodo" data-v="desc" class="${ui.combo.modo === 'desc' ? 'on' : ''}">Descuento</button></div>
     <div class="dos"><select id="cbt" class="entrada" ${ui.combo.modo === 'final' ? 'hidden' : ''}><option value="monto" ${ui.combo.tipo === 'monto' ? 'selected' : ''}>$ de descuento</option><option value="pct" ${ui.combo.tipo === 'pct' ? 'selected' : ''}>% de descuento</option></select>
       <input id="cbv" class="entrada" inputmode="decimal" value="${esc(ui.combo.valor)}" placeholder="${ui.combo.modo === 'final' ? 'Monto final. Ej: 12000' : '0'}"></div>
     <div id="cbtot"></div>
     <button class="btn ok ancho" style="margin-top:12px;padding:14px" data-act="cbagregar">${ui.combo.editando ? 'Guardar cambios' : 'Agregar el combo al carrito'}</button>
     <button class="btn sec ancho" style="margin-top:8px" data-act="promoguardar">⭐ Guardar como promo</button>`);
  cbPintar();
}
function cbPintar() {
  const c = ui.combo; const t = cbTotales();
  $('#cblista').innerHTML = c.items.length ? c.items.map((it, k) => `<div class="lin"><div class="nom"><b>${esc(it.n)}${it.libre ? ' <span class="tag">a mano</span>' : ''}</b><small>${mon(it.lista)} c/u</small></div>
      <div class="cant"><button data-act="cbmenos" data-i="${k}">−</button><span>${it.c}</span><button data-act="cbmas" data-i="${k}">+</button></div>
      <b style="min-width:64px;text-align:right">${mon(it.lista * it.c)}</b></div>`).join('') : '<div class="vacio" style="padding:14px">Todavía no agregaste productos al combo</div>';
  const u = c.items.reduce((a, i) => a + i.c, 0);
  $('#cbn-hint').textContent = c.n ? `Promo de ${c.n} productos: llevás ${u}${u === c.n ? ' ✔' : ''}` : '';
  const gan = t.precio - t.costo;
  $('#cbtot').innerHTML = `<div class="kv"><span>Precio de los productos sueltos</span><b>${mon(t.lista)}</b></div>
    <div class="kv"><span>${t.desc < 0 ? 'Recargo' : 'Descuento'}</span><b style="color:#dc2626">${t.desc > 0 ? '−' : t.desc < 0 ? '+' : ''}${mon(Math.abs(t.desc))}</b></div>
    <div class="total-g"><span>Precio del combo</span><span>${mon(t.precio)}</span></div>
    ${c.items.length && t.costo > 0 ? `<div class="nota">Ganás ${mon(gan)} (lo que te costaron: ${mon(t.costo)})${t.sinCosto ? ' · hay productos sin costo' : ''}</div>` : ''}
    ${c.items.length && t.costo > 0 && gan < 0 ? '<div class="aviso-caja" style="color:#b91c1c;background:#fef2f2;border-color:#fecaca">⚠ Con este precio perdés plata en el combo</div>' : ''}`;
}
function cbBuscar() {
  const q = $('#cbq').value; const box = $('#cbres');
  if (!q.trim()) { box.innerHTML = ''; return; }
  const l = filtrarProductos(q, '').filter(p => !p.mv).slice(0, 6);
  box.innerHTML = l.length ? l.map(p => `<button class="fila" data-act="cbadd" data-k="${esc(p.key)}"><div class="nom"><b>${esc(p.n)}</b><small>${esc(p.c)}</small></div><div class="pre">${mon(F.precioOferta(p))}</div></button>`).join('') : '<div class="nota" style="padding:6px">Sin resultados</div>';
}
function cbAgregar(key, variante) {
  const p = S.derivado.P.get(key); if (!p) return;
  if (p.vs && p.vs.length && variante == null) {
    $('#cbres').innerHTML = `<div class="nota">${esc(p.n)}: elegí la variante</div>` + p.vs.map(v => filaVariante(p, v, 'cbaddv')).join('');
    return;
  }
  const lid = key + (variante ? '|' + variante : ''); const ex = ui.combo.items.find(i => i.lid === lid);
  if (ex) ex.c++; else ui.combo.items.push({ lid, k: key, n: variante ? `${p.n} - ${variante}` : p.n, c: 1, lista: F.precioOferta(p), co: p.co || 0 });
  $('#cbq').value = ''; $('#cbres').innerHTML = ''; cbPintar();
}
function cbLeerCampos() {
  ui.combo.nombre = $('#cbn').value.trim(); ui.combo.valor = $('#cbv').value; const t = $('#cbt'); if (t) ui.combo.tipo = t.value;
}
function cbValidar() {
  cbLeerCampos(); const c = ui.combo; const t = cbTotales();
  if (!c.items.length) { aviso('Agregá al menos un producto al combo', 'mal'); return null; }
  if (c.modo === 'final' && !(parseFloat(String(c.valor).replace(',', '.')) > 0)) { aviso('Poné el monto final del combo', 'mal'); return null; }
  if (t.precio < 0) { aviso('El descuento es mayor al precio', 'mal'); return null; }
  return t;
}
function cbAlCarrito() {
  const t = cbValidar(); if (!t) return; const c = ui.combo;
  if (c.deCarrito) S.cart = S.cart.filter(x => !c.deCarrito.includes(x.lid));
  const linea = { lid: 'C' + Date.now(), combo: true, n: c.nombre || 'Combo', cit: c.items.map(i => ({ k: i.k, n: i.n, c: i.c, lista: i.lista, libre: !!i.libre, co: i.co || 0 })), pr: t.precio, lista: t.lista, c: 1 };
  if (c.editando && c.pos != null) S.cart.splice(c.pos, 0, linea); else S.cart.push(linea);
  F.guardarCart(); cerrar(); barraCarrito(); aviso('🎁 Combo agregado · ' + mon(t.precio), 'ok');
}
function cbEditar(i) {
  const x = S.cart[i]; if (!x || !x.combo) return;
  S.cart.splice(i, 1); F.guardarCart(); barraCarrito();
  abrirCombo({ nombre: x.n === 'Combo' ? '' : x.n, items: x.cit.map(c => ({ lid: (c.k || 'L' + Math.random()) + '|' + c.n, k: c.k, n: c.n, c: c.c, lista: c.lista, libre: c.libre, co: c.co })), modo: 'final', tipo: 'monto', valor: String(x.pr), n: 0, editando: true, pos: i });
}
function promoGuardar() {
  const t = cbValidar(); if (!t) return; const c = ui.combo;
  const nombre = prompt('Nombre de la promo', c.nombre || ('Combo ' + mon(t.precio))); if (!nombre) return;
  const fijos = confirm('¿Guardar también los productos elegidos?\n\nAceptar = la promo vuelve a cargar estos mismos productos.\nCancelar = solo guarda el nombre, la cantidad y el precio (después elegís los productos).');
  const promo = { nombre: nombre.trim().slice(0, 40), n: c.items.reduce((a, i) => a + i.c, 0), precio: t.precio };
  if (fijos) promo.items = c.items.map(i => ({ lid: i.lid, k: i.k, n: i.n, c: i.c, libre: !!i.libre, co: i.co || 0, lista: i.lista }));
  S.promos = (S.promos || []).filter(p => p.nombre.toLowerCase() !== promo.nombre.toLowerCase()); S.promos.push(promo); F.kvSet('promos', S.promos);
  aviso('⭐ Promo guardada', 'ok'); abrirCombo(Object.assign(cbVacio(), { nombre: c.nombre, items: c.items, modo: c.modo, tipo: c.tipo, valor: c.valor }));
}
function promoUsar(i) {
  const p = (S.promos || [])[i]; if (!p) return;
  const items = (p.items || []).map(it => {
    const pr = it.k && S.derivado.P.get(it.k); return pr ? Object.assign({}, it, { lista: F.precioOferta(pr), co: pr.co || 0 }) : it;
  });
  abrirCombo(Object.assign(cbVacio(), { nombre: p.nombre, items, modo: 'final', valor: String(p.precio), n: p.items ? 0 : p.n }));
}
function promoBorrar(i) {
  const p = (S.promos || [])[i]; if (!p || !confirm('¿Borrar la promo "' + p.nombre + '"?')) return;
  S.promos.splice(i, 1); F.kvSet('promos', S.promos); const c = ui.combo; cbLeerCampos(); abrirCombo(c);
}

/* ---- Cobro ---- */
function lineaOp(x, pr) {
  if (x.libre) return { id: 0, n: x.n, c: x.c, pr, libre: true };
  const o = { n: x.n, c: x.c, pr };
  if (x.k.startsWith('i:')) o.id = +x.k.slice(2); else o.ref = x.k.slice(2);
  return o;
}
function itemsOp() {
  const items = [], combos = [];
  S.cart.forEach(x => {
    if (!x.combo) { items.push(lineaOp(x, precioLinea(x))); return; }
    const f = x.lista > 0 ? x.pr / x.lista : 0; const idx = combos.length; combos.push(x.n === 'Combo' ? '' : x.n);
    x.cit.forEach(c => { const o = lineaOp(c, Math.round(c.lista * f * 10000) / 10000); o.cb = idx; o.pl = c.lista; if (c.co) o.co = c.co; items.push(o); });
  });
  return { items, combos };
}
function cobroCampos() { const c = ui.cobro; if (!c) return; if ($('#cliente')) c.cliente = $('#cliente').value; if ($('#ctel')) c.tel = $('#ctel').value; }
function totalCobro() {
  const c = ui.cobro; const base = totalCarrito();
  return c.metodo === 'CRÉDITO' ? r2(base * (1 + (parseFloat(c.rec) || 0) / 100)) : base;
}
function abrirCobro() {
  if (!S.cart.length) return;
  ui.cobro = { metodo: 'EFECTIVO', rec: '', recibido: '', cliente: '', tel: '', nota: '', dividir: false, pagos: [] };
  pintarCobro();
}
function pintarCobro() {
  const c = ui.cobro; const tot = totalCobro();
  let extra = '';
  if (c.dividir) {
    extra = `<label class="campo">Pago dividido (la suma tiene que dar ${mon(tot)})</label>` +
      c.pagos.map((p, i) => `<div class="dos" style="margin-bottom:6px"><select class="entrada" data-pg="m" data-i="${i}">${METODOS().map(m => `<option ${m === p.metodo ? 'selected' : ''}>${m}</option>`).join('')}</select>
      <input class="entrada" inputmode="decimal" data-pg="v" data-i="${i}" value="${esc(p.monto)}" placeholder="Monto"></div>`).join('') +
      `<button class="btn sec chico" data-act="pgmas">＋ Otro medio</button>`;
  } else {
    extra = `<div class="metodos">${METODOS().map(m => `<button data-act="metodo" data-v="${esc(m)}" class="${c.metodo === m ? 'on' : ''}"><b>${ICONO[m] || '💰'}</b>${esc(cap(m))}</button>`).join('')}</div>`;
    if (c.metodo === 'CRÉDITO') extra += `<label class="campo">Recargo por tarjeta (%)</label><input id="rec" class="entrada" inputmode="decimal" value="${esc(c.rec)}" placeholder="0">`;
    if (c.metodo === 'EFECTIVO') {
      const rc = parseFloat(String(c.recibido).replace(',', '.'));
      extra += `<label class="campo">Recibido (para calcular el vuelto)</label><input id="recibido" class="entrada" inputmode="decimal" value="${esc(c.recibido)}" placeholder="${tot}">
        <div id="vuelto" class="nota" style="font-size:16px;font-weight:700;margin-top:6px">${rc > 0 ? (rc >= tot ? 'Vuelto: ' + mon(rc - tot) : 'Faltan ' + mon(tot - rc)) : ''}</div>`;
    }
  }
  hoja(tituloHoja('Cobrar') + `<div class="grande" id="totalCobro" style="text-align:center">${mon(tot)}</div>` + extra +
    `<label class="campo">Cliente (opcional)</label><input id="cliente" class="entrada" maxlength="60" placeholder="Mostrador" value="${esc(c.cliente)}" list="ctnombres">
     <label class="campo">WhatsApp del cliente (opcional · para mandarle el ticket)</label><input id="ctel" class="entrada" inputmode="tel" maxlength="24" placeholder="Código de área + número" value="${esc(c.tel)}" list="cttels">
     <datalist id="ctnombres">${F.contactos().slice(0, 300).map(x => `<option value="${esc(x[1])}">`).join('')}</datalist><datalist id="cttels">${F.contactos().slice(0, 300).map(x => `<option value="${esc(x[2])}">${esc(x[1])}</option>`).join('')}</datalist>
     <button class="btn ok ancho" style="margin-top:14px;padding:15px;font-size:17px" data-act="confirmarVenta">✔ Confirmar venta</button>
     <div class="dos" style="margin-top:8px"><button class="btn sec" data-act="dividir">${c.dividir ? 'Un solo medio' : 'Dividir pago'}</button><button class="btn sec" data-act="fiar">📒 Fiar</button></div>`);
}
async function confirmarVenta() {
  const c = ui.cobro; const tot = totalCobro(); const cliente = ($('#cliente').value.trim() || 'Mostrador');
  const io = itemsOp();
  const p = { items: io.items, total: tot, metodo: c.metodo, cliente };
  if (io.combos.length) p.combos = io.combos;
  if (hayMayoristaActivo()) p.may = S.may.pct != null ? S.may.pct : 1;
  if (c.dividir) {
    const pagos = c.pagos.map(x => ({ metodo: x.metodo, monto: r2(parseFloat(String(x.monto).replace(',', '.')) || 0) })).filter(x => x.monto > 0);
    const suma = r2(pagos.reduce((a, x) => a + x.monto, 0));
    if (!pagos.length || Math.abs(suma - tot) > 0.5) return aviso(`La suma (${mon(suma)}) no da el total (${mon(tot)})`, 'mal');
    p.pagos = pagos; p.metodo = pagos[0].metodo;
  }
  const tel = normTel($('#ctel') ? $('#ctel').value : ''); if (tel.length >= 11) p.tel = tel;
  const op = await F.nuevaOp('venta', p);
  S.cart = []; limpiarMay(); await F.guardarCart(); cerrar(); barraCarrito(); render();
  if (p.tel) ticketFormulario(op.u, '✔ Venta guardada · ' + mon(tot)); else aviso('✔ Venta guardada · ' + mon(tot), 'ok');
}
function fiarDesdeCarrito() {
  hoja(tituloHoja('Anotar como fiado') + `<div class="grande" style="text-align:center">${mon(totalCarrito())}</div>
    <label class="campo">Nombre del cliente *</label><input id="fcli" class="entrada" maxlength="60" list="clientes" placeholder="Nombre y apellido">
    <datalist id="clientes">${[...new Set(F.fiadosAbiertos().map(f => f.c))].map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    <div class="dos"><div><label class="campo">Seña hoy (opcional)</label><input id="fsena" class="entrada" inputmode="decimal" placeholder="0"></div>
    <div><label class="campo">Medio de la seña</label><select id="fmet" class="entrada">${['Efectivo', 'Transferencia', 'Débito'].map(m => `<option>${m}</option>`).join('')}</select></div></div>
    <button class="btn ancho" style="margin-top:14px" data-act="fiarok">Guardar fiado</button>`);
}
async function fiarOk() {
  const cli = $('#fcli').value.trim(); if (!cli) return aviso('Falta el nombre del cliente', 'mal');
  const tot = totalCarrito(); const sena = r2(parseFloat(String($('#fsena').value).replace(',', '.')) || 0);
  if (sena < 0 || sena > tot) return aviso('La seña no puede ser mayor al total', 'mal');
  await F.nuevaOp('fiado_nuevo', { ref: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), cliente: cli, items: itemsOp().items, total: tot, pagado: sena, metodo: $('#fmet').value });
  S.cart = []; limpiarMay(); await F.guardarCart(); cerrar(); barraCarrito(); render();
  aviso('📒 Fiado anotado: ' + cli, 'ok');
}

/* ===== PRODUCTOS ===== */
function rProductos() {
  if (!S.snap) { $('#main').innerHTML = sinCatalogo(); return; }
  $('#main').innerHTML = `<div class="buscar"><input id="pq" type="search" autocomplete="off" placeholder="Buscar producto…" value="${esc(ui.pq)}">
    <button class="btn sec" data-act="masivo" aria-label="Editar varios">✏️ Varios</button><button class="btn" data-act="pnuevo">＋ Nuevo</button></div>
    <button class="btn sec ancho chico" style="margin:0 0 8px" data-act="ctnuevoc">🎁 Armar un combo para la tienda</button><div id="plista"></div>`;
  pintarProductos();
}
function pintarProductos() {
  const l = filtrarProductos(ui.pq, '');
  $('#plista').innerHTML = l.length ? l.slice(0, 80).map(p => filaProducto(p, 'pedit')).join('') : '<div class="vacio">No hay productos con ese nombre.</div>';
}
function categorias() { return [...new Set(F.productos().map(p => p.c))].sort(); }
function editarProducto(key) {
  const p = S.derivado.P.get(key); if (!p) return;
  const conVar = p.vs && p.vs.length;
  hoja(tituloHoja('Editar producto') + `<label class="campo">Nombre</label><input id="en" class="entrada" maxlength="120" value="${esc(p.n)}">
    <div class="dos"><div><label class="campo">Precio</label><input id="ep" class="entrada" inputmode="decimal" value="${p.p}"></div>
    <div><label class="campo">${conVar ? 'Stock total (por variantes)' : 'Stock'}</label><input id="es" class="entrada" inputmode="numeric" value="${p.s}" ${conVar ? 'disabled' : ''}></div></div>
    <label class="campo">Categoría</label><input id="ec" class="entrada" list="cats" maxlength="40" value="${esc(p.c)}"><datalist id="cats">${categorias().map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    <label class="campo">Código de barras</label><div class="dos"><input id="eb" class="entrada" inputmode="numeric" value="${esc(p.cb)}" ${conVar ? 'disabled' : ''}><button class="btn sec" style="flex:none" data-act="scanpara" data-para="eb">📷</button></div>
    ${conVar ? `<p class="nota">Variantes: ${p.vs.map(v => esc(v[0]) + ' (' + v[1] + ')').join(' · ')}.<br>Las variantes se cambian desde la notebook.</p>` : ''}
    <button class="btn ancho" style="margin-top:14px" data-act="peditok" data-k="${esc(key)}">Guardar cambios</button>`);
}
async function guardarEdicion(key) {
  const p = S.derivado.P.get(key); const campos = {};
  const n = $('#en').value.trim(), pr = parseFloat(String($('#ep').value).replace(',', '.')), cat = $('#ec').value.trim() || 'GENERAL', cb = $('#eb').value.trim();
  if (!n) return aviso('El nombre no puede estar vacío', 'mal'); if (!(pr >= 0)) return aviso('Precio no válido', 'mal');
  if (n !== p.n) campos.nombre = n; if (r2(pr) !== r2(p.p)) campos.precio = r2(pr); if (cat !== p.c) campos.categoria = cat; if (cb !== (p.cb || '')) campos.codigo = cb;
  const op = { campos };
  if (key.startsWith('i:')) op.id = +key.slice(2); else op.ref = key.slice(2);
  if (!(p.vs && p.vs.length)) {
    const sNuevo = parseInt($('#es').value, 10); if (isNaN(sNuevo)) return aviso('Stock no válido', 'mal');
    if (sNuevo !== p.s) { op.stock_antes = p.s; op.stock_nuevo = sNuevo; }
  }
  if (!Object.keys(campos).length && op.stock_nuevo == null) return cerrar();
  await F.nuevaOp('prod_edit', op); cerrar(); render(); aviso('✔ Producto actualizado', 'ok');
}
/* ---- Combo para la TIENDA (se arma acá y aparece en FeGest > Tienda > Combos y en la tienda online) ---- */
const CTC_MAX_B64 = 30000;      // la celda de la hoja admite ~50.000 caracteres: la foto tiene que entrar con margen
function ctcAbrir() {
  ui.ctc = { nombre: '', precio: '', desc: '', items: [], foto: null };
  hoja(tituloHoja('🎁 Combo para la tienda') + `<p class="nota">Queda en la notebook (Tienda → Combos) y se publica en la tienda online con <b>solo el precio del combo</b>.</p>
    <label class="campo">Nombre del combo *</label><input id="ctcn" class="entrada" maxlength="80" placeholder="Ej: Kit cuidado facial">
    <div class="dos"><div><label class="campo">Precio del combo *</label><input id="ctcp" class="entrada" inputmode="decimal" placeholder="0"></div>
    <div><label class="campo">Foto (opcional)</label><button class="btn sec ancho" data-act="ctcfoto" style="padding:11px">📷 Sacar / elegir</button></div></div>
    <input id="ctcfoto" type="file" accept="image/*" hidden>
    <div id="ctcfotovista"></div>
    <label class="campo">Descripción (opcional)</label><input id="ctcd" class="entrada" maxlength="300" placeholder="Ej: Incluye jabón, crema y tónico">
    <label class="campo">Productos del combo *</label>
    <input id="ctcq" type="search" class="entrada" autocomplete="off" placeholder="Buscar producto o código…">
    <div id="ctcres"></div><div id="ctclista"></div><div id="ctcinfo" class="nota"></div>
    <button class="btn ok ancho" style="margin-top:12px;padding:14px" data-act="ctcok">Crear combo</button>`, () => { ui.ctc = null; });
  ctcPintar();
}
function ctcLeer() {
  const c = ui.ctc; if (!c) return;
  c.nombre = ($('#ctcn') || {}).value || ''; c.precio = ($('#ctcp') || {}).value || ''; c.desc = ($('#ctcd') || {}).value || '';
}
function ctcBuscar() {
  const q = $('#ctcq').value; const box = $('#ctcres'); if (!q.trim()) { box.innerHTML = ''; return; }
  const l = filtrarProductos(q, '').filter(p => !p.mv).slice(0, 6);
  box.innerHTML = l.length ? l.map(p => filaProducto(p, 'ctcadd')).join('') : '<div class="nota" style="padding:6px">Sin resultados</div>';
}
function ctcAgregar(key, variante) {
  const p = S.derivado.P.get(key); if (!p) return; ctcLeer();
  if (p.vs && p.vs.length && variante == null) {
    $('#ctcres').innerHTML = `<div class="nota">${esc(p.n)}: elegí la variante para este combo</div>` + p.vs.map(v => filaVariante(p, v, 'ctcaddv')).join('');
    return;
  }
  const v = variante || ''; const ex = ui.ctc.items.find(i => i.k === key && i.v === v);
  if (ex) ex.c++; else ui.ctc.items.push({ k: key, n: p.n, v, c: 1, lista: F.precioOferta(p), s: variante ? ((p.vs.find(x => x[0] === variante) || [0, 0])[1]) : p.s, im: p });
  $('#ctcq').value = ''; $('#ctcres').innerHTML = ''; ctcPintar();
}
function ctcPintar() {
  const c = ui.ctc; if (!c || !$('#ctclista')) return;
  $('#ctclista').innerHTML = c.items.length ? c.items.map((it, k) => `<div class="lin">${(m => m ? `<img class="mini" src="${esc(m)}" loading="lazy" referrerpolicy="no-referrer" alt="" onerror="this.style.display='none'">` : '')(fotoMini(it.im.im) || fotoLocal(it.im))}<div class="nom"><b>${esc(it.n)}${it.v ? ' · ' + esc(it.v) : ''}</b><small>${mon(it.lista)} c/u · ${it.s} u. en stock${it.s < it.c ? ' ⚠' : ''}</small></div>
      <div class="cant"><button data-act="ctcmenos" data-i="${k}">−</button><span>${it.c}</span><button data-act="ctcmas" data-i="${k}">+</button></div></div>`).join('')
    : '<div class="vacio" style="padding:12px">Todavía no agregaste productos</div>';
  const suma = r2(c.items.reduce((a, i) => a + i.lista * i.c, 0));
  $('#ctcinfo').textContent = c.items.length ? `Los productos sueltos suman ${mon(suma)} (esto solo lo ves vos: en la tienda se muestra únicamente el precio del combo).` : '';
  const fv = $('#ctcfotovista');
  if (fv) fv.innerHTML = c.foto ? `<div class="dos" style="align-items:center;margin-top:6px"><img src="${c.foto}" style="width:72px;height:72px;object-fit:cover;border-radius:10px"><button class="btn sec chico" data-act="ctcquitarfoto">Quitar foto</button></div>` : '';
}
/* achica la foto a un JPEG chico (la hoja admite poco por celda) */
function ctcReducirFoto(file) {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => {
      try {
        let lado = 360, q = 0.72, out = '';
        for (let i = 0; i < 12; i++) {
          const esc_ = Math.min(1, lado / Math.max(img.width, img.height)); const cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(img.width * esc_)); cv.height = Math.max(1, Math.round(img.height * esc_));
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); out = cv.toDataURL('image/jpeg', q);
          if (out.length <= CTC_MAX_B64) break;
          if (q > 0.45) q -= 0.1; else lado = Math.round(lado * 0.8);
        }
        URL.revokeObjectURL(url); out.length <= CTC_MAX_B64 ? ok(out) : mal(new Error('grande'));
      } catch (e) { mal(e); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); mal(new Error('imagen')); };
    img.src = url;
  });
}
async function ctcGuardar() {
  const c = ui.ctc; if (!c) return; ctcLeer();
  const nombre = c.nombre.trim(), precio = parseFloat(String(c.precio).replace(',', '.'));
  if (!nombre) return aviso('Falta el nombre del combo', 'mal');
  if (!(precio > 0)) return aviso('Poné el precio del combo', 'mal');
  if (!c.items.length) return aviso('Agregá al menos un producto', 'mal');
  const op = { ref: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), nombre, precio: r2(precio), descripcion: c.desc.trim(),
    items: c.items.map(i => ({ k: i.k, n: i.n, v: i.v, c: i.c })) };
  if (c.foto) op.foto = c.foto;
  await F.nuevaOp('combo_nuevo', op); ui.ctc = null; cerrar(); render();
  aviso('✔ Combo enviado: aparece en la notebook y en la tienda en unos minutos', 'ok');
}
document.addEventListener('change', async e => {
  const t = e.target; if (!t || t.id !== 'ctcfoto' || !t.files || !t.files[0] || !ui.ctc) return;
  try { ui.ctc.foto = await ctcReducirFoto(t.files[0]); ctcPintar(); } catch (_) { aviso('No pude usar esa foto, probá con otra', 'mal'); }
  t.value = '';
});
function nuevoProducto() {
  hoja(tituloHoja('Producto nuevo') + `<label class="campo">Nombre *</label><input id="nn" class="entrada" maxlength="120">
    <div class="dos"><div><label class="campo">Precio *</label><input id="np" class="entrada" inputmode="decimal"></div>
    <div><label class="campo">Costo</label><input id="nc" class="entrada" inputmode="decimal" placeholder="0"></div></div>
    <div class="dos"><div><label class="campo">Stock inicial</label><input id="ns" class="entrada" inputmode="numeric" value="1"></div>
    <div><label class="campo">Categoría</label><input id="nk" class="entrada" list="cats" maxlength="40" placeholder="GENERAL"></div></div>
    <datalist id="cats">${categorias().map(c => `<option value="${esc(c)}">`).join('')}</datalist>
    <label class="campo">Código de barras (opcional)</label><div class="dos"><input id="nb" class="entrada" inputmode="numeric"><button class="btn sec" style="flex:none" data-act="scanpara" data-para="nb">📷</button></div>
    <label class="campo">Variantes (opcional, si no tiene código)</label>
    <textarea id="nv" class="entrada" rows="3" placeholder="Una por línea. Ej:&#10;Rojo = 5&#10;Azul = 3"></textarea>
    <button class="btn ancho" style="margin-top:14px" data-act="pnuevook">Guardar producto</button>`);
}
async function guardarNuevo() {
  const n = $('#nn').value.trim(), pr = parseFloat(String($('#np').value).replace(',', '.'));
  if (!n) return aviso('Falta el nombre', 'mal'); if (!(pr >= 0)) return aviso('Falta el precio', 'mal');
  const cb = $('#nb').value.trim();
  if (cb && F.productos().some(p => p.cb === cb)) return aviso('Ya existe un producto con ese código', 'mal');
  const variantes = [];
  if (!cb) for (const l of $('#nv').value.split('\n')) {
    const m = l.trim().match(/^(.+?)\s*(?:=|x|:)\s*(\d+)$/i) || (l.trim() ? [0, l.trim(), '0'] : null);
    if (m) variantes.push({ n: m[1].trim(), s: parseInt(m[2], 10) || 0 });
  }
  await F.nuevaOp('prod_nuevo', { ref: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), nombre: n, precio: r2(pr),
    costo: parseFloat(String($('#nc').value).replace(',', '.')) || 0, stock: parseInt($('#ns').value, 10) || 0,
    categoria: ($('#nk').value.trim() || 'GENERAL').toUpperCase(), codigo: cb, variantes });
  cerrar(); render(); aviso('✔ Producto creado', 'ok');
}

/* ===== VENTAS ===== */
function resumenItems(p) {
  const partes = (p.combos || []).map(n => '🎁 ' + (n || 'Combo'));
  (p.items || []).filter(i => i.cb == null).forEach(i => partes.push(`${i.c}× ${i.n}`));
  return partes.join(', ');
}
function detalleVenta(u) {
  const o = S.ops.get(u); if (!o) return; const anu = S.derivado.anuladas.has(u); const fi = o.k === 'fiado_nuevo';
  hoja(tituloHoja(fi ? 'Fiado' : 'Venta') + `<p class="nota">${esc(o.ts)} · ${esc(o.d)}</p>` +
    (o.p.combos || []).map((n, k) => { const its = (o.p.items || []).filter(i => i.cb === k); return `<div class="kv"><span>🎁 <b>${esc(n || 'Combo')}</b><br><small class="nota">${its.map(i => i.c + '× ' + esc(i.n)).join(' · ')}</small></span><b>${mon(its.reduce((s, i) => s + i.pr * i.c, 0))}</b></div>`; }).join('') +
    (o.p.items || []).filter(i => i.cb == null).map(i => `<div class="kv"><span>${i.c}× ${esc(i.n)}</span><b>${mon(i.pr * i.c)}</b></div>`).join('') +
    `<div class="total-g"><span>Total</span><span>${mon(o.p.total)}</span></div>
    ${o.p.may ? '<p class="nota">💼 Precio mayorista</p>' : ''}
    <p class="nota">${fi ? 'Cliente: ' + esc(o.p.cliente) + (o.p.pagado ? ' · Seña: ' + mon(o.p.pagado) : '') : 'Pago: ' + (o.p.pagos ? o.p.pagos.map(x => esc(cap(x.metodo)) + ' ' + mon(x.monto)).join(' + ') : esc(cap(o.p.metodo || '')))}
    ${o.seq == null ? '<br>⏳ Todavía no se subió a la nube.' : '<br>✔ Ya está en la nube.'}</p>` +
    (anu ? '<span class="tag mal">Anulada</span>' : fi ? '<p class="nota">Los fiados se anulan desde la notebook.</p>' :
      `<button class="btn mal ancho" data-act="anular" data-u="${esc(u)}">Anular esta venta</button>`) +
    (anu ? '' : `<button class="btn sec ancho" style="margin-top:8px" data-act="tkform" data-u="${esc(u)}">📲 Enviar ticket por WhatsApp</button>`));
}
function pedirAnulacion(u) {
  hoja(tituloHoja('Anular venta') + `<p>Se devuelve el stock y la venta queda anulada en la notebook.</p><label class="campo">Motivo</label>
    <input id="motivo" class="entrada" maxlength="100" value="Error de carga"><button class="btn mal ancho" style="margin-top:14px" data-act="anularok" data-u="${esc(u)}">Sí, anular</button>`);
}
async function anularOk(u) {
  if (S.derivado.anuladas.has(u)) return cerrar();
  await F.nuevaOp('venta_anular', { venta_u: u, motivo: $('#motivo').value.trim() || 'Anulada desde el celular' });
  cerrar(); render(); aviso('Venta anulada', 'ok');
}

/* ===== FIADOS ===== */
/* ═══════════════ v1.0.26 ═══════════════
   Fotos de variantes · fiados (pagados/impagos, productos elegidos, sumar productos) · contactos ·
   ticket por WhatsApp · combo rápido · edición masiva · ventas de la notebook · IAFEF · apariencia */

/* ---- teléfonos (misma regla que la notebook) ---- */
function sinQuince(d) { for (const n of [2, 3, 4]) if (d.slice(n, n + 2) === '15') return d.slice(0, n) + d.slice(n + 2); return d; }
function normTel(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  else if (d.length === 13 && d.startsWith('0')) d = sinQuince(d.slice(1));
  else if (d.length === 12 && !d.startsWith('54')) d = sinQuince(d);
  if (d.length === 10) d = '549' + d;
  else if (d.length === 12 && d.startsWith('54') && !d.startsWith('549')) d = '549' + d.slice(2);
  return d;
}
function fmtTel(t) { const d = String(t || '').replace(/\D/g, ''); return d.startsWith('549') ? '+54 9 ' + d.slice(3) : (d ? '+' + d : ''); }
function abrirWpp(tel, texto) {
  const n = normTel(tel); if (n.length < 10) return aviso('El número parece incompleto (código de área + número)', 'mal');
  window.open('https://wa.me/' + n + (texto ? '?text=' + encodeURIComponent(texto) : ''), '_blank');
}

/* ---- fotos de variantes ---- */
function fotoVar(v) {
  const t = v && v[2]; if (!t) return '';
  return /^https:\/\//i.test(t) ? fotoMini(t) : ((F.fotos && F.fotos[t]) || '');
}
function fotoVarGrande(v) { const t = v && v[2]; return t && /^https:\/\//i.test(t) ? fotoSegura(t) : fotoVar(v); }
function filaVariante(p, v, act, zoom) {
  const im = fotoVar(v), q = v[1];
  return `<button class="fila" data-act="${act}" data-k="${esc(p.key)}" data-v="${esc(v[0])}">${im ? `<img class="mini" src="${esc(im)}" ${zoom ? `data-act="vfoto" data-k="${esc(p.key)}" data-v="${esc(v[0])}"` : ''} loading="lazy" referrerpolicy="no-referrer" alt="" onerror="this.style.display='none'">` : ''}
    <div class="nom"><b>${esc(v[0])}</b></div><span class="stock ${q <= 0 ? 'cero' : q <= 2 ? 'bajo' : ''}">${q <= 0 ? 'Sin stock' : q + ' u.'}</span></button>`;
}
function verFotoVariante(key, nombre) {
  const p = S.derivado.P.get(key); if (!p) return; const v = (p.vs || []).find(x => x[0] === nombre); if (!v) return;
  const g = fotoVarGrande(v); if (!g) return;
  hoja(tituloHoja(p.n + ' · ' + v[0]) + `<img class="foto-grande" src="${esc(g)}" referrerpolicy="no-referrer" alt="">` +
    `<div class="dos" style="margin-top:10px"><button class="btn sec" data-act="cerrar">Cerrar</button><button class="btn" data-act="addv" data-k="${esc(key)}" data-v="${esc(nombre)}">＋ Agregar al carrito</button></div>`);
}

/* ---- FIADOS ---- */
F.fiadosTodos = () => S.derivado ? [...S.derivado.Fi.values()] : [];
const saldoF = f => r2(f.t - f.p);
function rFiados() {
  if (!S.snap) { $('#main').innerHTML = sinCatalogo(); return; }
  const todos = F.fiadosTodos(), nImp = todos.filter(f => saldoF(f) > 0.009).length, nPag = todos.length - nImp;
  $('#main').innerHTML = `<div class="buscar"><input id="fq" type="search" autocomplete="off" placeholder="Buscar cliente…" value="${esc(ui.fq)}"></div>
    <div class="chips" id="fchips">${[['imp', 'Impagos', nImp], ['pag', 'Pagados', nPag], ['todos', 'Todos', todos.length]].map(([k, t, n]) =>
      `<button class="chip ${ui.fFiltro === k ? 'on' : ''}" data-act="ffiltro" data-v="${k}">${t} <b>${n}</b></button>`).join('')}</div>
    <div id="flista"></div>`;
  pintarFiados(); $('#barraCarrito').hidden = true;
}
function pintarFiados() {
  const ws = norm(ui.fq);
  const l = F.fiadosTodos().filter(f => norm(f.c).includes(ws) && (ui.fFiltro === 'todos' || (ui.fFiltro === 'pag') === (saldoF(f) <= 0.009)))
    .sort((a, b) => ui.fFiltro === 'pag' ? ((b.f || '') < (a.f || '') ? -1 : 1) : (norm(a.c) < norm(b.c) ? -1 : 1));
  $('#flista').innerHTML = l.length ? l.map(f => {
    const s = saldoF(f), pago = s <= 0.009, parcial = !pago && f.p > 0.009;
    return `<button class="fila" data-act="fdet" data-k="${esc(f.key)}"><div class="nom"><b>${esc(f.c)} ${pago ? '<span class="tag ok">Pagado</span>' : parcial ? '<span class="tag pend">Parcial</span>' : ''}</b><small>Total ${mon(f.t)} · pagó ${mon(f.p)}${f.f ? ' · ' + esc(f.f.slice(8, 10) + '/' + f.f.slice(5, 7)) : ''}</small></div>
    <div style="text-align:right">${pago ? '<div class="pre" style="color:var(--ok)">✔</div>' : `<div class="pre">${mon(s)}</div><small class="nota">debe</small>`}</div></button>`;
  }).join('') : `<div class="vacio">${ui.fFiltro === 'pag' ? 'No hay fiados pagados en los últimos días.' : ui.fFiltro === 'imp' ? 'No hay fiados pendientes. 👍' : 'No hay fiados.'}</div>`;
}
function detalleFiado(key) {
  const f = S.derivado.Fi.get(key); if (!f) return; const saldo = saldoF(f);
  const pd = new Set(f.pd || []);
  const its = (f.it || []).map(x => ({ id: x[0], n: x[1], c: x[2], sub: x[3], pago: x[0] != null && pd.has(x[0]), local: x[0] == null }));
  ui.fsel = new Set();
  const filas = its.length ? `<label class="campo">Productos${saldo > 0.009 ? ' (tildá los que paga ahora)' : ''}</label>` + its.map((x, i) =>
    `<label class="lin" style="gap:10px;${x.pago ? 'opacity:.6' : ''}">${x.pago || x.local || saldo <= 0.009 ? '<span style="width:20px">' + (x.pago ? '✔' : '·') + '</span>' : `<input type="checkbox" data-fi="${x.id}" data-sub="${x.sub}">`}
      <span class="nom"><b>${x.c}× ${esc(x.n)}</b><small>${x.pago ? 'pagado' : x.local ? 'recién sumado: se podrá tildar al sincronizar' : 'debe'}</small></span><b>${mon(x.sub)}</b></label>`).join('') : '';
  hoja(tituloHoja(f.c) + `<div class="kv"><span>Total</span><b>${mon(f.t)}</b></div><div class="kv"><span>Pagó</span><b>${mon(f.p)}</b></div><div class="kv"><span>Debe</span><b>${mon(saldo)}</b></div>` + filas +
    (saldo > 0.009 ? `<div id="fselbox" class="nota" style="margin:6px 0" hidden></div>
    <label class="campo">Cobrar ahora</label><input id="fm" class="entrada" inputmode="decimal" value="${saldo}">
    <label class="campo">Medio</label><select id="fmed" class="entrada">${['Efectivo', 'Transferencia', 'Débito'].map(m => `<option>${m}</option>`).join('')}</select>
    <button class="btn ok ancho" style="margin-top:14px" data-act="fpago" data-k="${esc(key)}">Registrar cobro</button>
    <button class="btn sec ancho" style="margin-top:8px" data-act="fadd" data-k="${esc(key)}">➕ Sumar productos a este fiado</button>` : '') +
    `<button class="btn sec ancho" style="margin-top:8px" data-act="fwpp" data-k="${esc(key)}">💬 Avisar por WhatsApp</button>`);
}
function fiadoSeleccion() {                         // actualiza el monto según los productos tildados
  const cbs = [...document.querySelectorAll('#hoja input[data-fi]')]; if (!cbs.length) return;
  const marc = cbs.filter(c => c.checked); const suma = r2(marc.reduce((a, c) => a + (parseFloat(c.dataset.sub) || 0), 0));
  const box = $('#fselbox'); if (!box) return;
  if (marc.length) { box.hidden = false; box.innerHTML = `Tildaste <b>${marc.length}</b> producto${marc.length > 1 ? 's' : ''}: <b>${mon(suma)}</b> — el resto queda impago.`; $('#fm').value = suma; }
  else { box.hidden = true; const f = S.derivado.Fi.get($('#hoja [data-act="fpago"]').dataset.k); if (f) $('#fm').value = saldoF(f); }
}
async function registrarCobro(key) {
  const f = S.derivado.Fi.get(key); const saldo = saldoF(f); const m = r2(parseFloat(String($('#fm').value).replace(',', '.')) || 0);
  if (!(m > 0) || m > saldo + 0.01) return aviso('El monto tiene que estar entre 0 y ' + mon(saldo), 'mal');
  const det = [...document.querySelectorAll('#hoja input[data-fi]:checked')].map(c => +c.dataset.fi);
  const p = { monto: m, metodo: $('#fmed').value }; if (det.length) p.det = det; if (key.startsWith('i:')) p.id = +key.slice(2); else p.ref = key.slice(2);
  await F.nuevaOp('fiado_pago', p); cerrar(); render(); aviso('✔ Cobro registrado', 'ok');
}
function fiadoWpp(key) {
  const f = S.derivado.Fi.get(key); if (!f) return; const s = saldoF(f);
  const ct = [...S.derivado.CT.values()].find(c => norm(c[1]) === norm(f.c));
  const neg = (S.snap.neg && S.snap.neg.nombre) || '';
  const txt = `Hola ${f.c}! 👋 Te escribimos de ${neg}. Tu saldo pendiente es ${mon(s)}. ¡Gracias!` + ticketPie();
  if (ct) return abrirWpp(ct[2], txt);
  hoja(tituloHoja('Avisar a ' + f.c) + `<label class="campo">WhatsApp de ${esc(f.c)}</label><input id="wtel" class="entrada" inputmode="tel" placeholder="Código de área + número">
    <button class="btn ok ancho" style="margin-top:12px" data-act="wsend" data-t="${esc(txt)}">💬 Abrir WhatsApp</button>`);
}
/* sumar productos a un fiado */
function abrirFiadoAgregar(key, conservar) {
  const f = S.derivado.Fi.get(key); if (!f) return;
  ui.fa = conservar && ui.fa && ui.fa.key === key ? ui.fa : { key, items: [] };
  hoja(tituloHoja('➕ Sumar a ' + f.c) + `<p class="nota">Lo que sumes se descuenta del stock y queda <b>sin pagar</b>.</p>
    <input id="faq" type="search" class="entrada" autocomplete="off" placeholder="Buscar producto o código…">
    <div id="fares"></div><div class="dos" style="margin-top:6px"><button class="btn sec chico" data-act="faman">✍ Algo que no está cargado</button></div>
    <div id="falista"></div><div id="fatot" class="total-g" style="font-size:17px"></div>
    <button class="btn ok ancho" style="margin-top:10px" data-act="faok">Sumar al fiado</button>`, () => { ui.fa = null; });
  faPintar();
}
function faBuscar() {
  const q = $('#faq').value; const box = $('#fares'); if (!q.trim()) { box.innerHTML = ''; return; }
  const l = filtrarProductos(q, '').filter(p => !p.mv).slice(0, 6);
  box.innerHTML = l.length ? l.map(p => `<button class="fila" data-act="faadd" data-k="${esc(p.key)}"><div class="nom"><b>${esc(p.n)}</b><small>${esc(p.c)}</small></div><div class="pre">${mon(F.precioOferta(p))}</div></button>`).join('') : '<div class="nota" style="padding:6px">Sin resultados</div>';
}
function faAgregar(key, variante) {
  const p = S.derivado.P.get(key); if (!p) return;
  if (p.vs && p.vs.length && variante == null) { $('#fares').innerHTML = `<div class="nota">${esc(p.n)}: elegí la variante</div>` + p.vs.map(v => filaVariante(p, v, 'faaddv')).join(''); return; }
  const lid = key + (variante ? '|' + variante : ''); const ex = ui.fa.items.find(i => i.lid === lid);
  if (ex) ex.c++; else ui.fa.items.push({ lid, k: key, n: variante ? `${p.n} - ${variante}` : p.n, c: 1, pr: F.precioOferta(p) });
  $('#faq').value = ''; $('#fares').innerHTML = ''; faPintar();
}
function faPintar() {
  const l = $('#falista'); if (!l) return;
  l.innerHTML = ui.fa.items.length ? ui.fa.items.map((i, k) => `<div class="lin"><div class="nom"><b>${esc(i.n)}${i.libre ? ' <span class="tag">a mano</span>' : ''}</b><small>${mon(i.pr)} c/u</small></div>
    <div class="cant"><button data-act="famenos" data-i="${k}">−</button><span>${i.c}</span><button data-act="famas" data-i="${k}">+</button></div><b style="min-width:64px;text-align:right">${mon(i.pr * i.c)}</b></div>`).join('')
    : '<div class="vacio" style="padding:12px">Todavía no sumaste nada</div>';
  const t = r2(ui.fa.items.reduce((a, i) => a + i.pr * i.c, 0)); $('#fatot').innerHTML = ui.fa.items.length ? `<span>Se suman</span><span>${mon(t)}</span>` : '';
}
function faManual() {
  hoja(tituloHoja('Algo que no está cargado') + `<label class="campo">Descripción</label><input id="fmn" class="entrada" maxlength="80" placeholder="Ej: Bolsa de regalo">
    <div class="dos"><div><label class="campo">Precio</label><input id="fmp" class="entrada" inputmode="decimal" placeholder="0"></div><div><label class="campo">Cantidad</label><input id="fmc" class="entrada" inputmode="numeric" value="1"></div></div>
    <button class="btn ancho" style="margin-top:12px" data-act="famanok" data-k="${esc(ui.fa.key)}">Agregar</button>`);
}
async function faGuardar() {
  if (!ui.fa || !ui.fa.items.length) return aviso('Sumá al menos un producto', 'mal');
  const f = S.derivado.Fi.get(ui.fa.key); const p = { items: ui.fa.items.map(i => lineaOp({ k: i.k, n: i.n, c: i.c, libre: i.libre }, i.pr)) };
  if (ui.fa.key.startsWith('i:')) p.id = +ui.fa.key.slice(2); else p.ref = ui.fa.key.slice(2);
  await F.nuevaOp('fiado_items', p); const n = ui.fa.items.length; ui.fa = null; cerrar(); render(); aviso(`✔ ${n} producto${n > 1 ? 's' : ''} sumado${n > 1 ? 's' : ''} al fiado de ${f ? f.c : ''}`, 'ok');
}

/* ---- CONTACTOS ---- */
F.contactos = () => S.derivado ? [...S.derivado.CT.values()].sort((a, b) => norm(a[1]) < norm(b[1]) ? -1 : 1) : [];
function abrirContactos() {
  hoja(tituloHoja('👥 Contactos de WhatsApp') + `<p class="nota">Se guardan en la notebook (los mismos de la ventana de WhatsApp) para armar grupos más adelante.</p>
    <div class="dos"><input id="ctq" type="search" class="entrada" autocomplete="off" placeholder="Buscar nombre o número…"><button class="btn" style="flex:none" data-act="ctnuevo">＋ Nuevo</button></div>
    <div id="ctlista" style="margin-top:8px"></div>`);
  ctPintar();
}
function ctPintar() {
  const ws = norm($('#ctq') ? $('#ctq').value : '').split(/\s+/).filter(Boolean); const l = F.contactos().filter(c => ws.every(w => norm(c[1] + ' ' + c[2] + ' ' + c[3]).includes(w)));
  $('#ctlista').innerHTML = l.length ? l.slice(0, 120).map(c => `<div class="lin"><div class="nom"><b>${esc(c[1])}</b><small>${esc(fmtTel(c[2]))}${c[3] ? ' · ' + esc(c[3]) : ''}</small></div>
    <button class="btn sec chico" data-act="ctwpp" data-t="${esc(c[2])}">💬</button></div>`).join('') + (l.length > 120 ? '<p class="nota">Escribí para filtrar.</p>' : '') : '<div class="vacio">Todavía no hay contactos.</div>';
}
function ctForm(pre) {
  pre = pre || {};
  hoja(tituloHoja('Nuevo contacto') + `<label class="campo">Nombre *</label><input id="ctn" class="entrada" maxlength="80" value="${esc(pre.n || '')}" placeholder="Nombre y apellido">
    <label class="campo">WhatsApp *</label><input id="ctt" class="entrada" inputmode="tel" value="${esc(pre.t || '')}" placeholder="Código de área + número, sin 0 ni 15">
    <label class="campo">Nota (opcional)</label><input id="ctd" class="entrada" maxlength="120" placeholder="Ej: clienta de Natura">
    <button class="btn ancho" style="margin-top:14px" data-act="ctok">Guardar contacto</button>
    <button class="btn sec ancho" style="margin-top:8px" data-act="contactos">← Volver a la lista</button>`);
}
async function ctGuardar() {
  const n = $('#ctn').value.trim(), t = $('#ctt').value.trim(), d = $('#ctd').value.trim();
  if (!n) return aviso('Poné el nombre', 'mal'); const num = normTel(t); if (num.length < 11) return aviso('El número parece incompleto: código de área + número', 'mal');
  await F.nuevaOp('contacto', { nombre: n, telefono: num, descripcion: d }); abrirContactos(); aviso('✔ Contacto guardado: ' + n, 'ok');
}

/* ---- TICKET POR WHATSAPP ---- */
function ticketCfg() {
  const neg = (S.snap && S.snap.neg) || {}; const c = S.tk || {};
  return { ig: (c.ig != null ? c.ig : neg.ig) || '', tel: (c.tel != null ? c.tel : neg.tel) || '', msg: (c.msg != null ? c.msg : neg.msg) || '' };
}
function ticketPie() {
  const c = ticketCfg(); let t = '';
  if (c.msg) t += '\n\n' + c.msg;
  if (c.ig) t += '\n📸 Instagram: @' + String(c.ig).replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/$/, '');
  if (c.tel) t += '\n📱 WhatsApp: ' + (fmtTel(normTel(c.tel)) || c.tel);
  return t;
}
function ticketTexto(o) {
  const neg = (S.snap && S.snap.neg && S.snap.neg.nombre) || ''; const p = o.p || {}; const L = [];
  L.push(`🧾 *${neg || 'Tu compra'}*`, '¡Gracias por tu compra! 💕', o.ts.slice(8, 10) + '/' + o.ts.slice(5, 7) + '/' + o.ts.slice(0, 4) + ' ' + o.ts.slice(11, 16), '');
  (p.combos || []).forEach((n, k) => { const its = (p.items || []).filter(i => i.cb === k); L.push(`🎁 ${n || 'Combo'} — ${mon(its.reduce((s, i) => s + i.pr * i.c, 0))}`); its.forEach(i => L.push(`   • ${i.c}× ${i.n}`)); });
  (p.items || []).filter(i => i.cb == null).forEach(i => L.push(`${i.c}× ${i.n} — ${mon(i.pr * i.c)}`));
  L.push('', `*Total: ${mon(p.total)}*`);
  if (o.k === 'fiado_nuevo') L.push(p.pagado ? `Entregó: ${mon(p.pagado)} · Saldo: ${mon(p.total - p.pagado)}` : `Queda a cuenta: ${mon(p.total)}`);
  else L.push('Pago: ' + (p.pagos ? p.pagos.map(x => cap(x.metodo) + ' ' + mon(x.monto)).join(' + ') : cap(p.metodo || 'EFECTIVO')));
  return L.join('\n') + ticketPie();
}
function ticketFormulario(u, titulo) {
  const o = S.ops.get(u); if (!o) return;
  const nom = o.p.cliente && o.p.cliente !== 'Mostrador' ? o.p.cliente : '';
  hoja(tituloHoja(titulo || '📲 Enviar ticket') + `<label class="campo">WhatsApp del cliente</label><input id="wtel" class="entrada" inputmode="tel" list="ctsug" placeholder="Código de área + número, sin 0 ni 15" value="${esc(o.p.tel || '')}">
    <datalist id="ctsug">${F.contactos().slice(0, 300).map(c => `<option value="${esc(c[2])}">${esc(c[1])}</option>`).join('')}</datalist>
    ${nom ? `<label class="campo" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="wgc" checked> Guardar a ${esc(nom)} en contactos</label>` : ''}
    <button class="btn ok ancho" style="margin-top:12px;padding:15px;font-size:17px" data-act="tkenviar" data-u="${esc(u)}">📲 Enviar ticket por WhatsApp</button>
    <button class="btn sec ancho" style="margin-top:8px" data-act="cerrar">Ahora no</button>`);
}
async function ticketEnviar(u) {
  const o = S.ops.get(u); if (!o) return; const tel = $('#wtel') ? $('#wtel').value.trim() : '';
  const num = normTel(tel); if (num.length < 11) return aviso('Falta el número de WhatsApp (código de área + número)', 'mal');
  if ($('#wgc') && $('#wgc').checked && o.p.cliente && o.p.cliente !== 'Mostrador' && !S.derivado.CT.has(num))
    await F.nuevaOp('contacto', { nombre: o.p.cliente, telefono: num, descripcion: 'Cliente (venta del celu)' });
  abrirWpp(num, ticketTexto(o));
}
function ticketAjustes() {
  const c = ticketCfg();
  return `<div class="tarjeta"><h3>📲 Ticket por WhatsApp</h3><p class="nota">Lo que se agrega al final del ticket que le mandás al cliente.</p>
    <label class="campo">Instagram (sin @)</label><input id="tig" class="entrada" maxlength="60" value="${esc(c.ig)}" placeholder="auradeflor.cdia">
    <label class="campo">WhatsApp del negocio</label><input id="ttel" class="entrada" inputmode="tel" maxlength="30" value="${esc(c.tel)}" placeholder="Para que el cliente te escriba">
    <label class="campo">Mensaje final</label><input id="tmsg" class="entrada" maxlength="120" value="${esc(c.msg)}" placeholder="¡Que disfrutes tu compra!">
    <button class="btn sec ancho" style="margin-top:10px" data-act="tkguardar">Guardar</button></div>`;
}

/* ---- COMBO RÁPIDO ---- */
function comboDesdeCarrito() {
  const lin = S.cart.filter(x => !x.combo && !x.libre);
  const libres = S.cart.filter(x => !x.combo && x.libre);
  const all = [...lin, ...libres]; if (!all.length) return aviso('Agregá productos al carrito primero', 'mal');
  const items = all.map(x => { const pr = S.derivado.P.get(x.k); return { lid: x.lid, k: x.k, n: x.n, c: x.c, lista: precioLinea(x), co: (pr && pr.co) || 0, libre: !!x.libre }; });
  const c = Object.assign(cbVacio(), { items, deCarrito: all.map(x => x.lid) });
  abrirCombo(c);
}
function cbManualOkNuevo() {
  const n = $('#cbmn').value.trim() || 'Producto a mano'; const p = parseFloat(String($('#cbmp').value).replace(',', '.')); if (!(p > 0)) return aviso('Poné el precio', 'mal');
  const c = Math.max(1, parseInt($('#cbmq').value, 10) || 1), co = parseFloat(String($('#cbmc').value).replace(',', '.')) || 0;
  const crear = $('#cbmg') && $('#cbmg').checked;
  if (crear) {                                       // además se crea como producto en el sistema
    const ref = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    F.nuevaOp('prod_nuevo', { ref, nombre: n, precio: r2(p), costo: co, stock: c, categoria: 'GENERAL', codigo: '', variantes: [] });
    ui.combo.items.push({ lid: 'r:' + ref, k: 'r:' + ref, n, c, lista: r2(p), co });
  } else ui.combo.items.push({ lid: 'L' + Date.now(), k: null, n, c, lista: r2(p), co, libre: true });
  cbLeerCampos(); abrirCombo(ui.combo);
}

/* ---- EDICIÓN MASIVA ---- */
const MAS_VACIO = () => ({ q: '', cat: '', sel: new Set(), pm: '', pv: '', cm: '', cv: '', sm: '', sv: '', cn: '', red: '0', prev: null });
function abrirMasivo(keep) {
  if (!keep) ui.mas = MAS_VACIO();
  const m = ui.mas;
  hoja(tituloHoja('✏️ Editar varios productos') + `<p class="nota">Elegí los productos (ej.: todos los «Textil»), decí qué cambiar y mirá los cambios antes de guardar.</p>
    <input id="masq" type="search" class="entrada" autocomplete="off" placeholder="Buscar…" value="${esc(m.q)}">
    <div class="chips" style="margin-top:6px"><button class="chip ${!m.cat ? 'on' : ''}" data-act="mascat" data-v="">Todas</button>${categorias().map(c => `<button class="chip ${m.cat === c ? 'on' : ''}" data-act="mascat" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <div class="dos"><button class="btn sec chico" data-act="massel">Marcar los que se ven</button><button class="btn sec chico" data-act="masnada">Desmarcar todos</button></div>
    <div id="masn" class="nota" style="margin:6px 0"></div><div id="maslista" style="max-height:34vh;overflow:auto"></div>
    <div class="tarjeta" style="margin-top:8px"><h3>Qué cambiar</h3>
      ${['p', 'c', 's'].map(k => { const t = { p: 'Precio', c: 'Costo', s: 'Stock' }[k]; const opts = k === 's' ? [['fijo', 'Poner'], ['suma', 'Sumar/restar']] : [['fijo', 'Poner'], ['pct', 'Subir/bajar %'], ['suma', 'Sumar/restar $']];
        return `<label class="campo">${t}</label><div class="dos"><select class="entrada" data-mas="${k}m"><option value="">No cambiar</option>${opts.map(([v, l]) => `<option value="${v}" ${m[k + 'm'] === v ? 'selected' : ''}>${l}</option>`).join('')}</select><input class="entrada" inputmode="decimal" data-mas="${k}v" value="${esc(m[k + 'v'])}" placeholder="Valor"></div>`; }).join('')}
      <label class="campo">Categoría nueva</label><input class="entrada" data-mas="cn" maxlength="40" list="cats" value="${esc(m.cn)}" placeholder="No cambiar"><datalist id="cats">${categorias().map(c => `<option value="${esc(c)}">`).join('')}</datalist>
      <label class="campo">Redondear precios a</label><select class="entrada" data-mas="red">${[['0', 'Sin redondeo'], ['1', '$1'], ['10', '$10'], ['50', '$50'], ['100', '$100']].map(([v, l]) => `<option value="${v}" ${m.red === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div id="masprev"></div>
    <button class="btn sec ancho" data-act="masver">👁 Ver cambios</button>
    <button class="btn ok ancho" style="margin-top:8px" data-act="masok" ${m.prev && m.prev.filas.length && !m.prev.errores.length ? '' : 'disabled'}>Aplicar a ${m.prev ? m.prev.filas.length : 0} productos</button>`);
  masPintar(); if (m.prev) masPrev();
}
function masFiltrados() { const m = ui.mas; return filtrarProductos(m.q, m.cat); }
function masPintar() {
  const m = ui.mas, l = masFiltrados();
  $('#maslista').innerHTML = l.slice(0, 150).map(p => `<label class="lin" style="gap:10px"><input type="checkbox" data-masp="${esc(p.key)}" ${m.sel.has(p.key) ? 'checked' : ''}><span class="nom"><b>${esc(p.n)}</b><small>${esc(p.c)} · stock ${p.s}</small></span><b>${mon(p.p)}</b></label>`).join('') + (l.length > 150 ? '<p class="nota">Mostrando 150. Escribí para filtrar.</p>' : '') || '<div class="vacio">Sin resultados</div>';
  $('#masn').textContent = `${m.sel.size} seleccionado${m.sel.size === 1 ? '' : 's'} · ${l.length} a la vista`;
}
function masLeer() {
  const m = ui.mas, r = { redondeo: parseFloat(m.red) || 0 };
  for (const [k, c] of [['p', 'precio'], ['c', 'costo'], ['s', 'stock']]) if (m[k + 'm']) { const v = parseFloat(String(m[k + 'v']).replace(',', '.')); if (isNaN(v)) return { error: 'Poné el valor de ' + c }; r[c] = { modo: m[k + 'm'], valor: v }; }
  if (m.cn.trim()) r.categoria = m.cn.trim();
  if (!m.sel.size) return { error: 'Marcá al menos un producto' };
  if (!r.precio && !r.costo && !r.stock && !r.categoria) return { error: 'Elegí qué querés cambiar' };
  return { r };
}
function masVer() {
  const x = masLeer(); if (x.error) { ui.mas.prev = null; masPintar(); return aviso(x.error, 'mal'); }
  const prods = [...ui.mas.sel].map(k => S.derivado.P.get(k)).filter(Boolean);
  const res = F.calcMasivo(prods, x.r); if (res.error) return aviso(res.error, 'mal');
  ui.mas.prev = res; const sc = $('#hoja').scrollTop; abrirMasivo(true); $('#hoja').scrollTop = sc;
}
function masPrev() {
  const pv = ui.mas.prev; if (!pv) return;
  const cel = (f, k, fm) => f[k] ? `<small>${fm(f[k][0])} → <b>${fm(f[k][1])}</b></small>` : '';
  $('#masprev').innerHTML = `<div class="tarjeta"><h3>Así queda</h3>${pv.filas.slice(0, 40).map(f => `<div class="kv" style="display:block"><b>${esc(f.n)}</b><br>${cel(f, 'precio', mon)} ${cel(f, 'costo', mon)} ${cel(f, 'stock', x => x)} ${cel(f, 'categoria', x => esc(x || '—'))}${f.stockOmitido ? '<small class="nota"> (stock: tiene variantes, no se toca)</small>' : ''}</div>`).join('')}${pv.filas.length > 40 ? `<p class="nota">…y ${pv.filas.length - 40} más</p>` : ''}${pv.errores.length ? `<p class="aviso-caja">⚠ ${esc(pv.errores[0])}</p>` : ''}</div>`;
}
async function masAplicar() {
  const x = masLeer(); if (x.error) return aviso(x.error, 'mal');
  const prods = [...ui.mas.sel].map(k => ({ k })).map(o => o.k.startsWith('i:') ? { id: +o.k.slice(2) } : { ref: o.k.slice(2) });
  if (!confirm('¿Aplicar los cambios a ' + prods.length + ' productos?')) return;
  await F.nuevaOp('prod_masivo', Object.assign({ prods }, x.r)); ui.mas = null; cerrar(); render(); aviso('✔ ' + prods.length + ' productos actualizados', 'ok');
}

/* ---- VENTAS (celular + notebook) ---- */
const ventasPC = () => ((S.snap && S.snap.vp) || []);
function resumenDia() {
  const hoy = hoyStr(); let n = 0, t = 0;
  for (const o of S.derivado.ventas.values()) if (o.k === 'venta' && o.ts.slice(0, 10) === hoy && !S.derivado.anuladas.has(o.u)) { n++; t += o.p.total; }
  for (const v of ventasPC()) if (v.t.slice(0, 10) === hoy && !v.a) { n++; t += v.n; }
  return { n, t: r2(t) };
}
function rVentas() {
  if (!S.snap) { $('#main').innerHTML = sinCatalogo(); return; }
  const D = S.derivado; const lim = F.fechaHace(3);
  const propias = [...D.ventas.values()].filter(o => o.d === S.cfg.eq && o.ts.slice(0, 10) >= lim).map(o => ({ ts: o.ts, o }));
  const pc = ventasPC().map(v => ({ ts: v.t, v }));
  let l = ui.vVista === 'cel' ? propias : ui.vVista === 'pc' ? pc : [...propias, ...pc];
  l.sort((a, b) => a.ts < b.ts ? 1 : -1);
  const rd = resumenDia(); let dia = '';
  $('#main').innerHTML = `<div class="tarjeta" style="padding:10px 14px"><div class="kv"><span>Hoy (celular + notebook)</span><b>${rd.n} venta${rd.n === 1 ? '' : 's'} · ${mon(rd.t)}</b></div></div>
    <div class="chips">${[['todas', 'Todas'], ['cel', '📱 Este celular'], ['pc', '🖥 Notebook']].map(([k, t]) => `<button class="chip ${ui.vVista === k ? 'on' : ''}" data-act="vvista" data-v="${k}">${t}</button>`).join('')}</div>` +
    (l.length ? l.map(x => {
      let h = ''; const d = x.ts.slice(0, 10); if (d !== dia) { dia = d; h = `<div class="nota" style="margin:12px 4px 4px;font-weight:700">${d === hoyStr() ? 'Hoy' : d}</div>`; }
      if (x.v) { const v = x.v;
        return h + `<button class="fila" data-act="vpc" data-i="${esc(v.i)}" style="${v.a ? 'opacity:.55' : ''}"><div class="nom"><b style="${v.a ? 'text-decoration:line-through' : ''}">${esc(v.s || 'Venta')}</b><small>${v.t.slice(11, 16)} · 🖥 ${esc(v.u || 'Notebook')} · ${esc(cap(v.m || 'EFECTIVO'))}</small></div>
        <div style="text-align:right"><div class="pre">${mon(v.n)}</div>${v.a ? '<span class="tag mal">Anulada</span>' : '<span class="tag">Notebook</span>'}</div></button>`; }
      const o = x.o, anu = D.anuladas.has(o.u), fi = o.k === 'fiado_nuevo';
      return h + `<button class="fila" data-act="vdet" data-u="${esc(o.u)}" style="${anu ? 'opacity:.55' : ''}"><div class="nom"><b style="${anu ? 'text-decoration:line-through' : ''}">${esc(resumenItems(o.p) || 'Venta')}</b>
      <small>${o.ts.slice(11, 16)} · 📱 ${esc(o.d)} · ${fi ? '📒 Fiado ' + esc(o.p.cliente) : esc(cap(o.p.metodo || 'EFECTIVO'))}</small></div>
      <div style="text-align:right"><div class="pre">${mon(o.p.total)}</div>${anu ? '<span class="tag mal">Anulada</span>' : o.seq == null ? '<span class="tag pend">Por subir</span>' : '<span class="tag ok">Enviada</span>'}</div></button>`;
    }).join('') : '<div class="vacio">Todavía no hay ventas en los últimos días.</div>');
  $('#barraCarrito').hidden = true;
}
function detalleVentaPC(id) {
  const v = ventasPC().find(x => String(x.i) === String(id)); if (!v) return;
  hoja(tituloHoja('Venta de la notebook') + `<p class="nota">${esc(v.t)} · ${esc(v.u || '')}</p><div class="kv"><span>${esc(v.s || '')}</span><b>${mon(v.n)}</b></div>
    <p class="nota">Pago: ${esc(cap(v.m || 'EFECTIVO'))}${v.c && v.c !== 'Mostrador' ? ' · Cliente: ' + esc(v.c) : ''}<br>Esta venta se hizo en la notebook: ${v.a ? 'está anulada. ' : ''}se anula desde allá.</p>
    <button class="btn sec ancho" data-act="vpcwpp" data-i="${esc(v.i)}">📲 Enviar ticket por WhatsApp</button>`);
}
function ticketPC(id) {
  const v = ventasPC().find(x => String(x.i) === String(id)); if (!v) return;
  const o = { ts: v.t, k: 'venta', p: { total: v.n, metodo: v.m, items: String(v.s || '').split(', ').filter(Boolean).map(s => { const m = s.match(/^([\d.,]+)× (.*)$/); return { c: m ? m[1] : 1, n: m ? m[2] : s, pr: 0, cb: null }; }) } };
  const L = []; const neg = (S.snap.neg && S.snap.neg.nombre) || '';
  L.push(`🧾 *${neg || 'Tu compra'}*`, '¡Gracias por tu compra! 💕', v.t.slice(8, 10) + '/' + v.t.slice(5, 7) + '/' + v.t.slice(0, 4) + ' ' + v.t.slice(11, 16), '');
  o.p.items.forEach(i => L.push(`${i.c}× ${i.n}`)); L.push('', `*Total: ${mon(v.n)}*`, 'Pago: ' + cap(v.m || 'EFECTIVO'));
  hoja(tituloHoja('📲 Enviar ticket') + `<label class="campo">WhatsApp del cliente</label><input id="wtel" class="entrada" inputmode="tel" list="ctsug" placeholder="Código de área + número, sin 0 ni 15">
    <datalist id="ctsug">${F.contactos().slice(0, 300).map(c => `<option value="${esc(c[2])}">${esc(c[1])}</option>`).join('')}</datalist>
    <button class="btn ok ancho" style="margin-top:12px" data-act="wsend" data-t="${esc(L.join('\n') + ticketPie())}">📲 Abrir WhatsApp</button>`);
}

/* ---- APARIENCIA ---- */
const UI_BASE = { modo: 'claro', color: '#2563eb', estilo: 'clasico', barra: 'abajo', letra: 'normal', fondo: 'liso', radio: 14, igual: false };
const COLORES = ['#2563eb', '#e91e63', '#7c3aed', '#16a34a', '#ea580c', '#0d9488', '#dc2626', '#475569'];
const FONDOS_UI = { liso: '', aurora: 'linear-gradient(135deg,#ddd6fe 0%,#fbcfe8 50%,#bae6fd 100%)', atardecer: 'linear-gradient(160deg,#fed7aa 0%,#fda4af 55%,#c4b5fd 100%)', oceano: 'linear-gradient(160deg,#bae6fd 0%,#93c5fd 55%,#a5b4fc 100%)', bosque: 'linear-gradient(160deg,#bbf7d0 0%,#a7f3d0 55%,#bae6fd 100%)' };
const FONDOS_OSC = { liso: '', aurora: 'linear-gradient(135deg,#2e1065 0%,#4a044e 50%,#082f49 100%)', atardecer: 'linear-gradient(160deg,#431407 0%,#4c0519 55%,#2e1065 100%)', oceano: 'linear-gradient(160deg,#082f49 0%,#1e3a8a 55%,#312e81 100%)', bosque: 'linear-gradient(160deg,#052e16 0%,#064e3b 55%,#082f49 100%)' };
function uiLeer() { try { return Object.assign({}, UI_BASE, JSON.parse(localStorage.getItem('fgm-ui') || '{}')); } catch (e) { return Object.assign({}, UI_BASE); } }
function uiDeNotebook() {                           // diseño de la notebook traducido al celular
  const u = (S.snap && S.snap.ui) || {}; const d = v => { v = String(v || ''); if (v[0] === '~') { try { return decodeURIComponent(v.slice(1)); } catch (e) { return v; } } return v; };
  let c = {}; try { c = JSON.parse(d(u['fegest-ui-cfg']) || '{}') || {}; } catch (e) { c = {}; }
  const tema = d(u['fegest-tema']) || 'noche';
  const est = c.e === 'moderno' ? 'moderno' : c.e === 'cristal' ? 'cristal' : 'clasico';
  const fo = ['aurora', 'atardecer', 'oceano', 'bosque'].includes(c.fo) ? c.fo : 'liso';
  return { modo: tema === 'dia' ? 'claro' : 'oscuro', color: /^#[0-9a-f]{6}$/i.test(u.acento || '') ? u.acento : UI_BASE.color, estilo: est, barra: c.b === 'arriba' ? 'arriba' : 'abajo', fondo: fo, radio: Math.max(6, Math.min(24, +c.r || 14)) };
}
function uiAplicar(c) {
  c = c || uiLeer(); if (c.igual && S.snap) c = Object.assign({}, c, uiDeNotebook());
  const R = document.documentElement; R.setAttribute('data-modo', c.modo); R.setAttribute('data-estilo', c.estilo); R.setAttribute('data-barra', c.barra); R.setAttribute('data-letra', c.letra);
  R.style.setProperty('--pri', c.color); R.style.setProperty('--r', c.radio + 'px');
  const fb = (c.modo === 'oscuro' ? FONDOS_OSC : FONDOS_UI)[c.fondo] || ''; R.style.setProperty('--fondo-img', fb || 'none');
  R.setAttribute('data-fondo', fb ? '1' : '0');
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.setAttribute('content', c.modo === 'oscuro' ? '#0b1020' : '#1f2937');
}
function uiGuardar(cambios) { const c = Object.assign(uiLeer(), cambios); try { localStorage.setItem('fgm-ui', JSON.stringify(c)); } catch (e) { /* nada */ } uiAplicar(c); }
function aparienciaHTML() {
  const c = uiLeer(); const op = (k, lista) => lista.map(([v, t]) => `<button class="chip ${c[k] === v ? 'on' : ''}" data-act="uiset" data-k="${k}" data-v="${v}">${t}</button>`).join('');
  return `<div class="tarjeta"><h3>🎨 Apariencia</h3>
    <button class="btn ancho ${c.igual ? '' : 'sec'}" data-act="uiigual">${c.igual ? '✔ Igual que la notebook (tocá para elegir el tuyo)' : '🖥 Igualar a la notebook'}</button>
    <p class="nota">${c.igual ? 'El celular copia el estilo, los colores y el fondo que elegiste en la notebook.' : 'O elegí cómo querés verlo en este celular:'}</p>
    <div ${c.igual ? 'style="opacity:.45;pointer-events:none"' : ''}>
    <label class="campo">Modo</label><div class="chips">${op('modo', [['claro', '☀ Claro'], ['oscuro', '🌙 Oscuro']])}</div>
    <label class="campo">Estilo</label><div class="chips">${op('estilo', [['clasico', 'Clásico'], ['moderno', 'Moderno'], ['cristal', 'Cristal']])}</div>
    <label class="campo">Color</label><div class="chips">${COLORES.map(k => `<button class="chip ${c.color === k ? 'on' : ''}" data-act="uiset" data-k="color" data-v="${k}" style="background:${k};border-color:${k};color:#fff;min-width:38px">${c.color === k ? '✓' : '&nbsp;'}</button>`).join('')}</div>
    <label class="campo">Fondo</label><div class="chips">${op('fondo', [['liso', 'Liso'], ['aurora', 'Aurora'], ['atardecer', 'Atardecer'], ['oceano', 'Océano'], ['bosque', 'Bosque']])}</div>
    <label class="campo">Barra de botones</label><div class="chips">${op('barra', [['abajo', '⬇ Abajo'], ['arriba', '⬆ Arriba']])}</div>
    <label class="campo">Tamaño de letra</label><div class="chips">${op('letra', [['normal', 'Normal'], ['grande', 'Grande'], ['xl', 'Muy grande']])}</div></div>
    <button class="btn sec ancho" style="margin-top:10px" data-act="uireset">Volver al diseño clásico</button></div>`;
}

/* ---- IAFEF (ayudante) ---- */
function abrirIA(pre) {
  const nombre = (S.cfg && S.cfg.eq) || '';
  if (!ui.ia) ui.ia = [{ de: 'ia', ...window.IAFEF.responder('hola', { plat: 'movil', nombre }) }];
  hoja(tituloHoja('🤖 IAFEF · tu ayudante') + `<div id="iachat" class="iachat"></div>
    <div id="iasug" class="chips" style="flex-wrap:wrap"></div>
    <div class="dos" style="margin-top:6px"><input id="iaq" class="entrada" autocomplete="off" placeholder="Preguntame algo o hacé una cuenta…" enterkeyhint="send"><button class="btn" style="flex:none" data-act="iasend">➤</button></div>
    <p class="nota" style="margin:8px 0 0">Funciona sin internet. Explica el sistema y hace cuentas; no busca información de afuera.</p>`);
  iaPintar(); if (pre) iaEnviar(pre);
}
function iaPintar() {
  const c = $('#iachat'); if (!c) return;
  c.innerHTML = ui.ia.map(m => `<div class="iab ${m.de}">${m.de === 'ia' ? window.IAFEF.html(m.texto) : esc(m.texto)}</div>`).join('');
  const ult = [...ui.ia].reverse().find(m => m.de === 'ia'); const sug = (ult && ult.sug) || [];
  $('#iasug').innerHTML = sug.map(s => `<button class="chip" data-act="iasug" data-t="${esc(s)}">${esc(s)}</button>`).join('');
  c.scrollTop = c.scrollHeight;
}
function iaEnviar(txt) {
  txt = String(txt || '').trim(); if (!txt) return;
  const r = window.IAFEF.responder(txt, { plat: 'movil', nombre: (S.cfg && S.cfg.eq) || '' });
  ui.ia.push({ de: 'yo', texto: txt }); ui.ia.push({ de: 'ia', texto: r.texto, sug: r.sug });
  if (ui.ia.length > 40) ui.ia = ui.ia.slice(-40);
  const q = $('#iaq'); if (q) q.value = ''; iaPintar();
}

/* ===== CAJA ===== */
function periodoCaja() {
  const eq = S.cfg.eq; const desde = S.ultCierre || ''; const D = S.derivado;
  const porMetodo = {}; let nVentas = 0, efFiado = 0, otrosFiado = 0;
  const suma = (m, v) => { porMetodo[m] = r2((porMetodo[m] || 0) + v); };
  for (const o of S.ops.values()) {
    if (o.d !== eq || o.ts <= desde) continue;
    if (o.k === 'venta' && !D.anuladas.has(o.u)) {
      nVentas++;
      if (o.p.pagos) o.p.pagos.forEach(x => suma(x.metodo, x.monto)); else suma(o.p.metodo || 'EFECTIVO', o.p.total);
    } else if (o.k === 'fiado_nuevo' && o.p.pagado > 0) {
      const m = String(o.p.metodo || 'Efectivo').toUpperCase(); suma(m, o.p.pagado); if (m === 'EFECTIVO') efFiado += o.p.pagado; else otrosFiado += o.p.pagado;
    } else if (o.k === 'fiado_pago') {
      const m = String(o.p.metodo || 'Efectivo').toUpperCase(); suma(m, o.p.monto); if (m === 'EFECTIVO') efFiado += o.p.monto; else otrosFiado += o.p.monto;
    }
  }
  return { porMetodo, nVentas, total: r2(Object.values(porMetodo).reduce((a, b) => a + b, 0)), desde };
}
function rCaja() {
  if (!S.snap) { $('#main').innerHTML = sinCatalogo(); return; }
  const c = periodoCaja(); const fondo = parseFloat(String(S.fondo).replace(',', '.')) || 0;
  const esperado = r2(fondo + (c.porMetodo['EFECTIVO'] || 0));
  const cierres = [...S.ops.values()].filter(o => o.k === 'caja_cierre' && o.d === S.cfg.eq).sort((a, b) => a.ts < b.ts ? 1 : -1).slice(0, 5);
  $('#main').innerHTML = `<div class="aviso-caja">Estas ventas se suman <b>mezcladas con la caja de la notebook</b> (en el turno que estaba abierto a esa hora). Acá solo cerrás el control de <b>este celular</b>.</div>
    <div class="tarjeta"><h3>Desde ${c.desde ? c.desde.slice(0, 16) : 'el principio'} · ${esc(S.cfg.eq)}</h3>
      <div class="kv"><span>Ventas</span><b>${c.nVentas}</b></div>
      ${Object.entries(c.porMetodo).map(([m, v]) => `<div class="kv"><span>${ICONO[m] || '💰'} ${esc(cap(m))}</span><b>${mon(v)}</b></div>`).join('') || '<div class="nota">Sin movimientos todavía.</div>'}
      <div class="kv"><span><b>Total cobrado</b></span><b class="grande" style="font-size:20px">${mon(c.total)}</b></div></div>
    <div class="tarjeta"><h3>Cierre de caja</h3>
      <label class="campo">Efectivo con el que empezaste (cambio inicial)</label><input id="cfondo" class="entrada" inputmode="decimal" value="${esc(S.fondo)}" placeholder="0">
      <div class="kv" style="margin-top:8px"><span>Efectivo que debería haber</span><b id="cesp">${mon(esperado)}</b></div>
      <label class="campo">Efectivo que contaste</label><input id="ccont" class="entrada" inputmode="decimal" placeholder="${esperado}">
      <div id="cdif" class="nota" style="font-weight:700;font-size:15px;margin:6px 0"></div>
      <label class="campo">Nota (opcional)</label><input id="cnota" class="entrada" maxlength="120" placeholder="Ej: faltó cambio">
      <button class="btn ancho" style="margin-top:12px" data-act="cerrarcaja">Cerrar caja</button></div>
    ${cierres.length ? `<div class="tarjeta"><h3>Cierres anteriores</h3>${cierres.map(o => `<div class="kv"><span>${o.ts.slice(0, 16)}</span><b>${mon(o.p.contado)} <small class="nota">(dif. ${mon(o.p.contado - o.p.esperado)})</small></b></div>`).join('')}</div>` : ''}`;
  $('#barraCarrito').hidden = true;
}
function actualizarCaja() {
  const c = periodoCaja(); const fondo = parseFloat(String($('#cfondo').value).replace(',', '.')) || 0;
  const esperado = r2(fondo + (c.porMetodo['EFECTIVO'] || 0)); $('#cesp').textContent = mon(esperado);
  const v = parseFloat(String($('#ccont').value).replace(',', '.'));
  $('#cdif').textContent = isNaN(v) ? '' : (Math.abs(v - esperado) < 0.01 ? '✔ Caja justa' : v > esperado ? 'Sobran ' + mon(v - esperado) : 'Faltan ' + mon(esperado - v));
  F.guardarFondo($('#cfondo').value);
}
async function cerrarCaja() {
  const c = periodoCaja(); const fondo = parseFloat(String($('#cfondo').value).replace(',', '.')) || 0;
  const esperado = r2(fondo + (c.porMetodo['EFECTIVO'] || 0)); const v = parseFloat(String($('#ccont').value).replace(',', '.'));
  if (isNaN(v)) return aviso('Poné cuánto efectivo contaste', 'mal');
  if (!confirm('¿Cerrar la caja de este celular?\nDebería haber ' + mon(esperado) + ' y contaste ' + mon(v) + '.')) return;
  const op = await F.nuevaOp('caja_cierre', { inicial: fondo, esperado, contado: r2(v), ventas: c.porMetodo, desde: c.desde, nota: $('#cnota').value.trim() });
  S.ultCierre = op.ts; await F.kvSet('ultCierre', op.ts); await F.guardarFondo('');
  render(); aviso('✔ Caja cerrada', 'ok');
}

/* ===== AJUSTES ===== */
function ajustes() {
  const n = F.pendientes().length; const sn = S.snap;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !navigator.standalone;
  hoja(tituloHoja('Ajustes') + `<div class="tarjeta" style="padding:6px 14px">
    <div class="kv"><span>Celular</span><b>${esc(S.cfg ? S.cfg.eq : '—')}</b></div>
    <div class="kv"><span>Por subir</span><b>${n}</b></div>
    <div class="kv"><span>Última sincronización</span><b>${esc(S.sync.ultima ? S.sync.ultima.slice(5, 16) : 'nunca')}</b></div>
    <div class="kv"><span>Catálogo de la notebook</span><b>${esc(sn ? sn.ts.slice(5, 16) : 'sin catálogo')}</b></div>
    <div class="kv"><span>Versión</span><b>${VERSION}</b></div></div>
    ${S.sync.error ? `<div class="aviso-caja">${esc(S.sync.error)}</div>` : ''}
    <button class="btn ancho" data-act="sync2">🔄 Sincronizar ahora</button>
    ${instalador ? '<button class="btn sec ancho" style="margin-top:8px" data-act="instalar">📲 Instalar como app</button>' : ''}
    <p class="nota">Instalar: en Chrome, Edge y Samsung Internet, menú ⋮ → "Instalar app" o "Agregar a pantalla principal". En Firefox, menú ⋮ → "Instalar". En iPhone (Safari), Compartir → "Agregar a inicio".${ios ? ' <b>Estás en iPhone: usá esa opción.</b>' : ''}</p>
    <label class="campo">Nombre de este celular</label><div class="dos"><input id="aeq" class="entrada" maxlength="20" value="${esc(S.cfg ? S.cfg.eq : '')}"><button class="btn sec" style="flex:none" data-act="aeqok">Guardar</button></div>
    ${ticketAjustes()}${aparienciaHTML()}
    <button class="btn sec ancho" style="margin-top:14px" data-act="reconectar">Conectar con otra notebook</button>`);
}

/* ───────────── escáner de códigos ─────────────
   Chrome/Edge/Samsung usan el detector del propio navegador (rápido). Firefox, Safari y otros
   no lo tienen: ahí se carga una librería (zxing.min.js, viene guardada en la app). */
let _stream = null, _scanOn = false, _zx = null;
function cargarZXing() {
  if (window.ZXing) return Promise.resolve();
  if (_zx) return _zx;
  _zx = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'zxing.min.js'; s.onload = res; s.onerror = () => { _zx = null; rej(new Error('zxing')); }; document.head.appendChild(s); });
  return _zx;
}
async function escanear(alLeer) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return aviso('Este navegador no deja usar la cámara. Usá el buscador.', 'mal');
  const nativo = 'BarcodeDetector' in window; let det = null;
  if (nativo) { try { det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'] }); } catch (e) { det = null; } }
  if (!det) { try { await cargarZXing(); } catch (e) { return aviso('No se pudo cargar el escáner. Usá el buscador.', 'mal'); } }
  const d = document.createElement('div'); d.id = 'escaner'; d.innerHTML = '<video playsinline muted autoplay></video><button type="button">Cerrar</button><p>Apuntá al código de barras</p>';
  document.body.appendChild(d); const v = d.querySelector('video'); _scanOn = true; let reader = null;
  const fin = () => { _scanOn = false; try { if (reader) reader.reset(); } catch (e) { /* nada */ } if (_stream) _stream.getTracks().forEach(t => t.stop()); _stream = null; d.remove(); };
  d.querySelector('button').onclick = fin;
  if (det) {
    try { _stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); } catch (e) { fin(); return aviso('No se pudo usar la cámara (¿diste el permiso?)', 'mal'); }
    v.srcObject = _stream; await v.play().catch(() => { });
    (async function loop() {
      while (_scanOn) {
        try { const r = await det.detect(v); if (r.length) { const val = r[0].rawValue; fin(); alLeer(val); return; } } catch (e) { /* sigue */ }
        await new Promise(r => setTimeout(r, 220));
      }
    })();
  } else {
    try {
      const Z = window.ZXing; const hints = new Map();
      hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E, Z.BarcodeFormat.CODE_128, Z.BarcodeFormat.CODE_39, Z.BarcodeFormat.QR_CODE]);
      hints.set(Z.DecodeHintType.TRY_HARDER, true);
      reader = new Z.BrowserMultiFormatReader(hints, 250);
      await reader.decodeFromConstraints({ video: { facingMode: 'environment' } }, v, (res) => { if (res && _scanOn) { const val = res.getText(); fin(); alLeer(val); } });
    } catch (e) { fin(); aviso('No se pudo usar la cámara (¿diste el permiso?)', 'mal'); }
  }
}
function codigoLeido(cod) {
  const p = F.productos().find(x => x.cb === cod);
  if (p) agregarAlCarrito(p.key); else { ui.q = cod; render(); aviso('Código sin producto: ' + cod, 'mal'); }
}

/* ───────────── eventos ───────────── */
document.addEventListener('click', async ev => {
  if (ev.target.closest('#bannerTn')) { abrirPedidosTienda(); return; }
  const t = ev.target.closest('[data-act],[data-tab]'); if (!t) { if (ev.target.id === 'velo') cerrar(); return; }
  if (t.dataset.tab) { ui.tab = t.dataset.tab; cerrar(); render(); $('#main').scrollTop = 0; return; }
  const a = t.dataset.act, d = t.dataset;
  // acciones que guardan algo: si ya hay una en curso (doble toque) se ignora la segunda
  const ESCRIBE = ['confirmarVenta', 'fiarok', 'pnuevook', 'peditok', 'anularok', 'fpago', 'cerrarcaja', 'conectar', 'faok', 'ctok', 'masok'];
  if (ESCRIBE.includes(a)) { if (window._ocupado) return; window._ocupado = true; }
  try { await accion(a, d); } finally { if (ESCRIBE.includes(a)) window._ocupado = false; }
});
async function accion(a, d) {
  switch (a) {
    case 'cerrar': cerrar(); break;
    case 'sync': case 'sync2': { aviso('Sincronizando…'); const ok = await F.sincronizar(true); render(); if (a === 'sync2') ajustes(); aviso(ok ? '✔ Todo al día' : 'No se pudo sincronizar: ' + (S.sync.error || 'sin conexión'), ok ? 'ok' : 'mal'); break; }
    case 'ajustes': ajustes(); break;
    case 'pedidos': abrirPedidosTienda(); break;
    case 'tnpermiso': { try { await Notification.requestPermission(); } catch (e) { } abrirPedidosTienda(); break; }
    case 'tnvisto': await F.tnMarcarVistos([d.c]); abrirPedidosTienda(); break;
    case 'tnvistos': await F.tnMarcarVistos(null); cerrar(); break;
    case 'tnwpp': {
      const x = ((S.tn && S.tn.pend) || []).find(y => y.c === d.c); if (!x) break;
      abrirWpp(x.tel, x.t === 'p' ? `Hola ${x.n || ''}! Recibimos tu pedido ${x.c} de la tienda 🛍` : `Hola ${x.n || ''}! Te escribo por ${x.prod || 'lo que pediste'} 😊`); break;
    }
    case 'contactos': abrirContactos(); break;
    case 'ctnuevo': ctForm(); break;
    case 'ctok': await ctGuardar(); break;
    case 'ctwpp': abrirWpp(d.t, ''); break;
    case 'ia': abrirIA(); break;
    case 'iasend': iaEnviar($('#iaq').value); break;
    case 'iasug': iaEnviar(d.t); break;
    case 'vfoto': verFotoVariante(d.k, d.v); break;
    case 'ffiltro': ui.fFiltro = d.v; rFiados(); break;
    case 'fadd': abrirFiadoAgregar(d.k, false); break;
    case 'faman': faManual(); break;
    case 'famanok': {
      const n = $('#fmn').value.trim() || 'Producto a mano'; const pr = parseFloat(String($('#fmp').value).replace(',', '.')); if (!(pr > 0)) return aviso('Poné el precio', 'mal');
      ui.fa.items.push({ lid: 'L' + Date.now(), k: null, n, c: Math.max(1, parseInt($('#fmc').value, 10) || 1), pr: r2(pr), libre: true }); abrirFiadoAgregar(d.k, true); break; }
    case 'faadd': faAgregar(d.k); break;
    case 'faaddv': faAgregar(d.k, d.v); break;
    case 'famas': ui.fa.items[+d.i].c++; faPintar(); break;
    case 'famenos': { const it = ui.fa.items[+d.i]; if (--it.c <= 0) ui.fa.items.splice(+d.i, 1); faPintar(); break; }
    case 'faok': await faGuardar(); break;
    case 'fwpp': fiadoWpp(d.k); break;
    case 'wsend': abrirWpp($('#wtel') ? $('#wtel').value : '', d.t); break;
    case 'tkform': ticketFormulario(d.u); break;
    case 'tkenviar': await ticketEnviar(d.u); break;
    case 'tkguardar': { S.tk = { ig: $('#tig').value.trim().replace(/^@/, ''), tel: $('#ttel').value.trim(), msg: $('#tmsg').value.trim() }; await F.kvSet('tk', S.tk); aviso('Guardado', 'ok'); break; }
    case 'vvista': ui.vVista = d.v; rVentas(); break;
    case 'vpc': detalleVentaPC(d.i); break;
    case 'vpcwpp': ticketPC(d.i); break;
    case 'masivo': abrirMasivo(false); break;
    case 'mascat': { ui.mas.cat = d.v; abrirMasivo(true); break; }
    case 'massel': masFiltrados().forEach(p => ui.mas.sel.add(p.key)); ui.mas.prev = null; masPintar(); break;
    case 'masnada': ui.mas.sel.clear(); ui.mas.prev = null; masPintar(); break;
    case 'masver': masVer(); break;
    case 'masok': await masAplicar(); break;
    case 'uiset': { const v = d.k === 'radio' ? +d.v : d.v; uiGuardar({ [d.k]: v, igual: false }); ajustes(); break; }
    case 'uiigual': { const c = uiLeer(); uiGuardar({ igual: !c.igual }); ajustes(); break; }
    case 'uireset': uiGuardar(Object.assign({}, UI_BASE)); ajustes(); break;
    case 'cat': ui.cat = d.v; rVender(); break;
    case 'add': agregarAlCarrito(d.k); break;
    case 'info': infoProducto(d.k); break;
    case 'addinfo': cerrar(); agregarAlCarrito(d.k); break;
    case 'addv': cerrar(); agregarAlCarrito(d.k, d.v); break;
    case 'carrito': abrirCarrito(); break;
    case 'mas': S.cart[+d.i].c++; F.guardarCart(); abrirCarrito(); barraCarrito(); break;
    case 'menos': { const x = S.cart[+d.i]; if (--x.c <= 0) S.cart.splice(+d.i, 1); F.guardarCart(); abrirCarrito(); barraCarrito(); break; }
    case 'precio': cambiarPrecio(+d.i); break;
    case 'vaciar': if (confirm('¿Vaciar el carrito?')) { S.cart = []; limpiarMay(); F.guardarCart(); cerrar(); barraCarrito(); } break;
    case 'quitar': S.cart.splice(+d.i, 1); if (!S.cart.length) limpiarMay(); F.guardarCart(); abrirCarrito(); barraCarrito(); break;
    case 'mayo': abrirMayo(); break;
    case 'mayook': mayoOk(); break;
    case 'mayoquitar': mayoQuitar(); break;
    case 'combo': abrirCombo(); break;
    case 'cbedit': cbEditar(+d.i); break;
    case 'cbadd': cbAgregar(d.k); break;
    case 'cbaddv': cbAgregar(d.k, d.v); break;
    case 'cbmas': ui.combo.items[+d.i].c++; cbPintar(); break;
    case 'cbmenos': { const it = ui.combo.items[+d.i]; if (--it.c <= 0) ui.combo.items.splice(+d.i, 1); cbPintar(); break; }
    case 'cbmodo': cbLeerCampos(); ui.combo.modo = d.v; ui.combo.valor = ''; abrirCombo(ui.combo); break;
    case 'cbmanualtoggle': $('#cbman').hidden = !$('#cbman').hidden; break;
    case 'cbmanualok': cbManualOkNuevo(); break;
    case 'cbcarrito': cbLeerCampos(); comboDesdeCarrito(); break;
    case 'cbagregar': cbAlCarrito(); break;
    case 'promoguardar': promoGuardar(); break;
    case 'promousar': promoUsar(+d.i); break;
    case 'promoborrar': promoBorrar(+d.i); break;
    case 'manual': productoManual(); break;
    case 'manualok': manualOk(); break;
    case 'scan': escanear(codigoLeido); break;
    case 'scanpara': { const id = d.para; escanear(v => { const e = document.getElementById(id); if (e) e.value = v; }); break; }
    case 'cobrar': abrirCobro(); break;
    case 'metodo': ui.cobro.metodo = d.v; cobroCampos(); pintarCobro(); break;
    case 'dividir': cobroCampos(); ui.cobro.dividir = !ui.cobro.dividir;
      if (ui.cobro.dividir) ui.cobro.pagos = [{ metodo: 'EFECTIVO', monto: '' }, { metodo: 'TRANSFERENCIA', monto: '' }]; pintarCobro(); break;
    case 'pgmas': ui.cobro.pagos.push({ metodo: 'EFECTIVO', monto: '' }); cobroCampos(); pintarCobro(); break;
    case 'confirmarVenta': await confirmarVenta(); break;
    case 'fiar': fiarDesdeCarrito(); break;
    case 'fiarok': await fiarOk(); break;
    case 'pnuevo': nuevoProducto(); break;
    case 'ctnuevoc': ctcAbrir(); break;
    case 'ctcadd': ctcAgregar(d.k); break;
    case 'ctcaddv': ctcAgregar(d.k, d.v); break;
    case 'ctcmas': ui.ctc.items[+d.i].c++; ctcPintar(); break;
    case 'ctcmenos': { const it = ui.ctc.items[+d.i]; if (--it.c <= 0) ui.ctc.items.splice(+d.i, 1); ctcPintar(); break; }
    case 'ctcfoto': { const f = $('#ctcfoto'); if (f) f.click(); break; }
    case 'ctcquitarfoto': ui.ctc.foto = null; ctcPintar(); break;
    case 'ctcok': ctcGuardar(); break;
    case 'pnuevook': await guardarNuevo(); break;
    case 'pedit': editarProducto(d.k); break;
    case 'peditok': await guardarEdicion(d.k); break;
    case 'vdet': detalleVenta(d.u); break;
    case 'anular': pedirAnulacion(d.u); break;
    case 'anularok': await anularOk(d.u); break;
    case 'fdet': detalleFiado(d.k); break;
    case 'fpago': await registrarCobro(d.k); break;
    case 'cerrarcaja': await cerrarCaja(); break;
    case 'conectar': await conectar(); break;
    case 'instalar': if (instalador) { instalador.prompt(); await instalador.userChoice; instalador = null; cerrar(); } break;
    case 'aeqok': { const v = $('#aeq').value.trim().slice(0, 20); if (v) { S.cfg.eq = v; await F.guardarCfg(S.cfg); aviso('Guardado', 'ok'); } break; }
    case 'reconectar':
      if (F.pendientes().length) return aviso('Primero subí lo pendiente (hay ' + F.pendientes().length + ' operaciones sin enviar).', 'mal');
      if (confirm('¿Conectar con otra notebook? Se borran los datos de este celular.')) { await indexedDB.deleteDatabase('fegest-movil'); location.reload(); } break;
  }
}
document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.id === 'q') { ui.q = t.value; pintarLista(); }
  else if (t.id === 'pq') { ui.pq = t.value; pintarProductos(); }
  else if (t.id === 'fq') { ui.fq = t.value; pintarFiados(); }
  else if (t.id === 'rec') { ui.cobro.rec = t.value; $('#totalCobro').textContent = mon(totalCobro()); }
  else if (t.id === 'recibido') { ui.cobro.recibido = t.value; const tot = totalCobro(), rc = parseFloat(String(t.value).replace(',', '.')); $('#vuelto').textContent = rc > 0 ? (rc >= tot ? 'Vuelto: ' + mon(rc - tot) : 'Faltan ' + mon(tot - rc)) : ''; }
  else if (t.id === 'cfondo' || t.id === 'ccont') actualizarCaja();
  else if (t.id === 'mpct') mayoPreview();
  else if (t.id === 'cbq') cbBuscar();
  else if (t.id === 'ctcq') ctcBuscar();
  else if (t.id === 'ctcn' || t.id === 'ctcp' || t.id === 'ctcd') ctcLeer();
  else if (t.id === 'faq') faBuscar();
  else if (t.id === 'ctq') ctPintar();
  else if (t.id === 'masq') { ui.mas.q = t.value; masPintar(); }
  else if (t.dataset && t.dataset.mas) { ui.mas[t.dataset.mas] = t.value; ui.mas.prev = null; }
  else if (t.id === 'cbv' || t.id === 'cbn') { cbLeerCampos(); cbPintar(); }
  else if (t.dataset && t.dataset.pg === 'v') ui.cobro.pagos[+t.dataset.i].monto = t.value;
});
document.addEventListener('change', ev => { const t = ev.target;
  if (t.dataset && t.dataset.fi !== undefined) return fiadoSeleccion();
  if (t.dataset && t.dataset.masp !== undefined) { if (t.checked) ui.mas.sel.add(t.dataset.masp); else ui.mas.sel.delete(t.dataset.masp); ui.mas.prev = null; return masPintar(); }
  if (t.dataset && t.dataset.mas) { ui.mas[t.dataset.mas] = t.value; ui.mas.prev = null; return; }
  if (t.id === 'cbt') { cbLeerCampos(); cbPintar(); } else if (t.dataset && t.dataset.mi !== undefined) mayoPreview(); if (t.dataset && t.dataset.pg === 'm') ui.cobro.pagos[+t.dataset.i].metodo = t.value; });
document.addEventListener('keydown', ev => {
  if (ev.key === 'Enter' && ev.target.id === 'iaq') { ev.preventDefault(); iaEnviar(ev.target.value); return; }
  if (ev.key === 'Enter' && ev.target.id === 'q') {
    const v = ev.target.value.trim(); const p = F.productos().find(x => x.cb && x.cb === v);
    if (p) { ev.preventDefault(); ui.q = ''; ev.target.value = ''; agregarAlCarrito(p.key); pintarLista(); }
  }
});
window.addEventListener('online', () => F.sincronizar());
window.addEventListener('offline', () => { S.sync.estado = 'off'; F.pintarEstado(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) F.sincronizar(); });
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); instalador = e; });
setInterval(() => { if (!document.hidden && S.cfg) F.sincronizar(); }, 30000);
setInterval(() => { if (!document.hidden && S.cfg) F.revisarTienda().catch(() => { }); }, 20000);      // [v1.0.37] (revisarTienda se frena sola a 1 consulta por minuto)

/* ───────────── arranque ───────────── */
(async function iniciar() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  await F.cargar();
  const l = leerEnlace(location.hash);
  if (l) {
    ui.enlacePre = location.href.slice(location.href.indexOf('#'));
    history.replaceState(null, '', location.pathname + location.search);
    if (S.cfg && S.cfg.u === l.u && S.cfg.t === l.t) ui.enlacePre = '';
    else S.cfg = null;            // enlace nuevo: muestra la pantalla de conexión (pide el nombre del celular)
  }
  render();
  if (S.cfg) F.sincronizar();
})();
