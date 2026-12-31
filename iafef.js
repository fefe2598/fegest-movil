/* ═══════════════ IAFEF — ayudante de FeGest (v1.0.26) ═══════════════
   Funciona sin internet y sin costo: contesta dudas del sistema / la app (paso a paso), ayuda a resolver
   problemas comunes y hace cuentas rápidas (porcentajes, descuentos, IVA, cuotas, vuelto).
   Lo comparten la notebook y el celular. window.IAFEF.responder(texto, {plat:'pc'|'movil', nombre}) */
(function () {
  'use strict';
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9%$+*\/().,\-\s]/g, ' ');
  const M = (n, d) => (Math.round(n * 100) / 100).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: d == null ? 2 : d });
  const $$ = n => '$' + M(n);

  /* ───────── números ───────── */
  function num(s) {
    s = String(s).replace(/[$\s]/g, '');
    if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
    else if (s.includes(',')) s = s.replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = parseFloat(s); return isNaN(n) ? null : n;
  }
  const NUM = '(\\d[\\d.,]*)';

  /* evaluador seguro de + - * / ( ) con números (sin eval) */
  function evaluar(expr) {
    const tk = []; const re = /\s*(\d[\d.,]*|[()+\-*\/])/gy; let m, pos = 0;
    expr = expr.replace(/×|x(?=\s*\d)/gi, '*').replace(/÷/g, '/').replace(/\bpor\b/g, '*').replace(/\bmas\b/g, '+').replace(/\bmenos\b/g, '-').replace(/\bentre\b|\bdividido\b/g, '/');
    while (pos < expr.length && (m = re.exec(expr))) { tk.push(m[1]); pos = re.lastIndex; }
    if (pos < expr.replace(/\s+$/, '').length || !tk.length) return null;
    const out = [], ops = [], pr = { '+': 1, '-': 1, '*': 2, '/': 2 }; let prev = null;
    for (let t of tk) {
      if (/^\d/.test(t)) { const n = num(t); if (n == null) return null; out.push(n); prev = 'n'; }
      else if (t === '(') { ops.push(t); prev = '('; }
      else if (t === ')') { while (ops.length && ops[ops.length - 1] !== '(') out.push(ops.pop()); if (!ops.length) return null; ops.pop(); prev = ')'; }
      else {
        if (t === '-' && (prev === null || prev === '(' || prev === 'o')) { out.push(0); }   // negativo unario
        while (ops.length && ops[ops.length - 1] !== '(' && pr[ops[ops.length - 1]] >= pr[t]) out.push(ops.pop());
        ops.push(t); prev = 'o';
      }
    }
    while (ops.length) { const o = ops.pop(); if (o === '(') return null; out.push(o); }
    const st = [];
    for (const x of out) {
      if (typeof x === 'number') st.push(x);
      else { const b = st.pop(), a = st.pop(); if (a == null || b == null) return null; st.push(x === '+' ? a + b : x === '-' ? a - b : x === '*' ? a * b : (b === 0 ? NaN : a / b)); }
    }
    return st.length === 1 && isFinite(st[0]) ? st[0] : null;
  }

  /* cuentas con palabras: devuelve texto o null */
  function calcular(t0) {
    const t = norm(t0).replace(/\s+/g, ' ').trim(); let m;
    // vuelto
    if ((m = t.match(new RegExp('(?:vuelto|cambio).*?' + NUM + '.*?(?:paga|pago|abona|entrega|recibo|recibi).*?' + NUM))) || (m = t.match(new RegExp(NUM + '.*?(?:paga|pagó|pago|abona|entrega)\\w*(?: con)?.*?' + NUM)))) {
      const tot = num(m[1]), pag = num(m[2]);
      if (tot != null && pag != null) return pag >= tot ? `💵 Vuelto: **${$$(pag - tot)}** (total ${$$(tot)}, paga con ${$$(pag)}).` : `⚠ Faltan **${$$(tot - pag)}** (total ${$$(tot)}, paga con ${$$(pag)}).`;
    }
    // X% de Y
    if ((m = t.match(new RegExp(NUM + '\\s*%\\s*(?:de|del|sobre)\\s*\\$?' + NUM)))) { const p = num(m[1]), y = num(m[2]); if (p != null && y != null) return `📊 El ${M(p)}% de ${$$(y)} es **${$$(y * p / 100)}**.\nSumado: ${$$(y * (1 + p / 100))} · Restado: ${$$(y * (1 - p / 100))}`; }
    // descuento X% a/de Y   |   Y con X% de descuento
    if ((m = t.match(new RegExp('(?:descuento|dto|rebaja)(?: de)?\\s*' + NUM + '\\s*%?\\s*(?:a|de|en|sobre|para)?\\s*\\$?' + NUM))) || (m = t.match(new RegExp('\\$?' + NUM + '.*?(?:con|y)\\s*' + NUM + '\\s*%\\s*(?:de\\s*)?(?:descuento|dto|off)')))) {
      let a = num(m[1]), b = num(m[2]); const [p, y] = t.indexOf('descuento') < t.search(NUM) || /^(descuento|dto|rebaja)/.test(t) ? [a, b] : [b, a];
      if (p != null && y != null) return `🏷 ${$$(y)} con ${M(p)}% de descuento = **${$$(y * (1 - p / 100))}** (ahorra ${$$(y * p / 100)}).`;
    }
    // aumento / recargo / ganancia / subir X% a Y
    if ((m = t.match(new RegExp('(?:aumento|aumentar|subir|sube|recargo|ganancia|margen|suma(?:r)?|mas)\\s*(?:de|del|un)?\\s*' + NUM + '\\s*%\\s*(?:a|de|al|sobre|en)?\\s*(?:costo|precio)?\\s*\\$?' + NUM)))) {
      const p = num(m[1]), y = num(m[2]); if (p != null && y != null) return `📈 ${$$(y)} + ${M(p)}% = **${$$(y * (1 + p / 100))}** (diferencia ${$$(y * p / 100)}).`;
    }
    // Y + X%   /  Y - X%
    if ((m = t.match(new RegExp('^\\$?' + NUM + '\\s*(\\+|-|mas|menos)\\s*' + NUM + '\\s*%$')))) {
      const y = num(m[1]), p = num(m[3]), s = (m[2] === '+' || m[2] === 'mas') ? 1 : -1; if (y != null && p != null) return `📊 ${$$(y)} ${s > 0 ? '+' : '−'} ${M(p)}% = **${$$(y * (1 + s * p / 100))}**.`;
    }
    // IVA
    if ((m = t.match(new RegExp('\\$?' + NUM + '.*?(?:mas|\\+|con)\\s*iva')))) { const y = num(m[1]); const a = /10[.,]5/.test(t) ? 10.5 : 21; if (y != null) return `🧾 ${$$(y)} + IVA ${a}% = **${$$(y * (1 + a / 100))}** (IVA ${$$(y * a / 100)}).`; }
    if ((m = t.match(new RegExp('iva.*?' + NUM + '.*?(?:incluido|ya incluido|final)|\\$?' + NUM + '.*?(?:iva incluido|con iva incluido|sin iva|neto)')))) {
      const y = num(m[1] || m[2]); const a = /10[.,]5/.test(t) ? 10.5 : 21; if (y != null) return `🧾 ${$$(y)} con IVA incluido (${a}%): neto **${$$(y / (1 + a / 100))}** + IVA ${$$(y - y / (1 + a / 100))}.`;
    }
    // cuotas / dividir
    if ((m = t.match(new RegExp(NUM + '.*?(?:en|dividido|entre|/)\\s*(\\d+)\\s*(?:cuotas?|pagos|partes|personas)?')))) {
      if (/cuota|dividi|dividir|entre|partes|personas|pagos/.test(t)) { const y = num(m[1]), n = parseInt(m[2], 10); if (y != null && n > 0) return `➗ ${$$(y)} en ${n} = **${$$(y / n)}** cada una (${n} × ${$$(y / n)} = ${$$(y / n * n)}).`; }
    }
    // ganancia sobre costo: "costo 2000 vendo 4800"
    if ((m = t.match(new RegExp('costo\\s*\\$?' + NUM + '.*?(?:vend\\w*|precio|venta)\\s*\\$?' + NUM)))) {
      const c = num(m[1]), v = num(m[2]); if (c && v != null) return `💹 Costo ${$$(c)}, venta ${$$(v)}: ganás **${$$(v - c)}** por unidad = ${M((v - c) / c * 100)}% sobre el costo (margen ${M((v - c) / v * 100)}% del precio).`;
    }
    // expresión aritmética pura
    const limp = t.replace(/^(cuanto es|cuanto da|cuanto|calcula|calcular|calculame|cuenta|resolve|resultado de)\s*/, '').replace(/[=?¿]/g, '').trim();
    if (/\d/.test(limp) && /[+\-*\/x×()]|\bpor\b|\bmas\b|\bmenos\b|\bentre\b|\bdividido\b/.test(limp)) {
      const r = evaluar(limp); if (r != null) return `🧮 ${limp.replace(/\s+/g, ' ')} = **${M(r)}**`;
    }
    return null;
  }

  /* ───────── conocimiento ───────── */
  // plat: 'pc' | 'movil' | undefined (los dos)
  const KB = [
    { k: 'vender venta cobrar carrito agregar producto', plat: 'pc', t: 'Hacer una venta (notebook)', a: '1) En **Venta** tocá el producto, escaneá el código o escribí el nombre en el buscador (**F3**). Con **F8** cargás un código a mano y con **F5** abrís el buscador flotante.\n2) Cambiá las cantidades en el carrito.\n3) Tocá **F10 — Cobrar**, elegí el medio de pago y confirmá.\nPara anotarlo a cuenta usá **🤝 Fiado**. **🆕 Nueva venta** deja esta venta en espera para atender a otro cliente. **F9** vacía el carrito.' },
    { k: 'vender venta cobrar carrito agregar producto escanear', plat: 'movil', t: 'Hacer una venta (celular)', a: '1) En **Vender** tocá el producto (o 📷 para escanear el código).\n2) Tocá la barra de abajo "🛒 productos" para ver el carrito y cambiar cantidades.\n3) **Cobrar** → elegí el medio de pago → **Confirmar venta**.\nSi no hay internet no pasa nada: queda guardada y sube sola cuando vuelve.' },
    { k: 'anular venta cancelar devolver devolucion error cargue', t: 'Anular una venta', plat: 'pc', a: 'En **🧾 Ventas del día** buscá la venta y tocá **Anular**: se abre "Anular / Editar venta", elegís qué hacer y confirmás. El stock vuelve solo. Si la venta ya tenía factura ARCA, la factura se anula con una **Nota de crédito** desde la factura.' },
    { k: 'anular venta cancelar devolver error', t: 'Anular una venta', plat: 'movil', a: 'En **Ventas** tocá la venta y **Anular esta venta**. Se devuelve el stock y queda anulada en la notebook. Los fiados y las ventas hechas en la notebook se anulan desde la notebook.' },
    { k: 'fiado fiar deuda cuenta anotar debe', t: 'Fiar una venta', a: 'Con el carrito armado tocá **🤝 Fiado** (en el celu: **📒 Fiar**), poné el nombre del cliente y, si te dejó una seña, cuánto y con qué medio. Después lo ves en **🤝 Fiados**.' },
    { k: 'fiado sumar agregar mas productos otro fiado existente', t: 'Sumar productos a un fiado que ya existe', a: 'En **Fiados**, en la tarjeta del cliente tocá **➕ Productos** (en el celu: abrí el fiado → **➕ Sumar productos**). Buscás el producto o cargás algo a mano. Se descuenta del stock y se suma a la deuda **sin pagar**. Si el fiado tiene recargos o cuotas, primero hay que quitarlos.' },
    { k: 'fiado pagar producto elegido parcial pago tildar marcar pagado resto impago', t: 'Cobrar solo algunos productos de un fiado', a: 'En la PC tocá **💰 Pago** en la tarjeta del fiado y tildá los productos que paga ahora. En el celu abrí el fiado y tildalos ahí. El monto se calcula solo y el resto sigue impago; queda anotado qué productos se pagaron.' },
    { k: 'fiado pagado impago filtro ver pagados pendientes', t: 'Ver fiados pagados o impagos', plat: 'movil', a: 'Arriba de **Fiados** tenés los botones **Impagos / Pagados / Todos**. Los pagados se ven por 60 días.' },
    { k: 'fiado pagado impago pendiente parcial filtro', t: 'Filtrar fiados', plat: 'pc', a: 'Arriba de **🤝 Fiados** hay botones por estado (todos, pendientes, parciales, pagados) con la cantidad de cada uno. También podés buscar por nombre.' },
    { k: 'fiado cuotas recargo plan interes', t: 'Recargos y cuotas en un fiado', plat: 'pc', a: 'Al tocar **💰 Pago** en el fiado aparece **⚙ Recargos y cuotas**: podés sumar un % por producto o al total y partir la deuda en cuotas con fechas. Para sumar productos después, primero quitá el plan.' },
    { k: 'combo promo armar combo oferta pack', plat: 'movil', t: 'Armar un combo en el momento', a: 'Con productos ya en el carrito tocá **🎁 Combo rápido**: arma el combo con lo que tenés y vos ponés el **precio final** o el descuento. O tocá 🎁 y buscá productos cargados, o **✍ A mano** para sumar algo que no está (podés guardarlo también como producto nuevo).' },
    { k: 'combo promo armar combo oferta pack', plat: 'pc', t: 'Armar un combo', a: 'Tocá **🎁 Armar** (o **F7**): elegís productos ya cargados o sumás uno con **✍️ Agregar un producto a mano**, o varios juntos con **📋 Anotar varios de una vez**. Ponés el precio final o el descuento. Se puede guardar la promo para reusarla.' },
    { k: 'mayorista precio mayor descuento', t: 'Precio mayorista', a: 'Con el carrito armado tocá **💼 Mayorista**: poné el % de descuento y elegí en qué productos se aplica. Los combos no llevan mayorista.' },
    { k: 'producto nuevo cargar crear agregar stock', t: 'Cargar un producto nuevo', plat: 'pc', a: 'En **📦 Productos** (o con **F2**) → **Nuevo producto**: nombre, precio, costo, stock y categoría. Sin código de barras podés cargar **variantes** (colores, aromas) y a cada una ponerle **foto**.' },
    { k: 'producto nuevo cargar crear agregar', t: 'Cargar un producto nuevo', plat: 'movil', a: 'En **Productos** → **＋ Nuevo**: nombre, precio, costo, stock y categoría. Si no tiene código, podés escribir las variantes una por línea (ej. "Rojo = 5").' },
    { k: 'variante variantes color aroma talle sabor foto', t: 'Variantes con foto', plat: 'pc', a: 'En la ficha del producto (sin código de barras) abrí **Variantes**: poné nombre y cantidad de cada una. Con el botón 📷 de la fila subís su foto, o con 🔗 pegás un link. Al vender, el sistema pregunta cuál se lleva y muestra su foto.' },
    { k: 'variante variantes color aroma talle sabor foto', t: 'Ver las variantes con foto', plat: 'movil', a: 'Al tocar un producto con variantes aparece la lista con la foto de cada una. Tocá la foto para verla grande. Las variantes se cargan y cambian desde la notebook.' },
    { k: 'editar varios muchos masiva masivo precio todos subir aumento textil lote', t: 'Cambiar el precio de muchos productos juntos', plat: 'pc', a: 'En **📦 Productos** tocá **✏️ Edición masiva** (junto a 🏷 Ofertas): buscá (ej. "textil"), marcá los productos, elegí qué cambiar (precio fijo, % o suma, costo, stock, categoría) y mirá la **vista previa** antes de aplicar. Queda en el historial de cada producto.' },
    { k: 'editar varios muchos masiva masivo precio todos subir aumento lote', t: 'Cambiar el precio de muchos productos juntos', plat: 'movil', a: 'En **Productos** tocá **✏️ Varios**: buscá, marcá los productos, elegí qué cambiar y tocá **Ver cambios** antes de **Aplicar**. Se actualiza también en la notebook.' },
    { k: 'foto imagen producto subir link drive', t: 'Ponerle foto a un producto', a: 'En la ficha del producto: **subí un archivo** o pegá un **link** (por ejemplo de Google Drive compartido como "Cualquier persona con el enlace"). Los archivos subidos desde la notebook viajan al celu como miniatura liviana, una sola vez.' },
    { k: 'contacto contactos whatsapp numero telefono grupo agenda', plat: 'movil', t: 'Guardar números de WhatsApp', a: 'Tocá **👥** arriba (al lado de ⚙): **＋ Nuevo** y cargá nombre y número (código de área + número, sin 0 ni 15). Se guardan también en la notebook, en los contactos de WhatsApp, para armar grupos más adelante.' },
    { k: 'contacto contactos whatsapp numero telefono grupo agenda', plat: 'pc', t: 'Contactos de WhatsApp', a: 'Con **F1** abrís la ventana flotante de WhatsApp: cargá nombre y número, buscalos y abrí el chat. Los que cargues desde el celu aparecen acá también.' },
    { k: 'ticket whatsapp enviar cliente comprobante instagram', t: 'Mandarle el ticket al cliente por WhatsApp', plat: 'movil', a: 'Al cobrar, en el cuadro de pago escribí el **WhatsApp del cliente** (opcional): al confirmar te aparece **📲 Enviar ticket por WhatsApp** con el detalle, el total, tu Instagram y tu número. También desde **Ventas** → la venta → **Enviar ticket**. Instagram y teléfono del negocio se cargan en **⚙ Ajustes** o en la notebook (Configuración → Identidad).' },
    { k: 'ticket whatsapp enviar cliente comprobante instagram', t: 'Mandar el ticket por WhatsApp', plat: 'pc', a: 'En el comprobante de la venta tocá **💬 Enviar x WPP**, escribí el número del cliente y se abre WhatsApp con el detalle de la compra y tu Instagram y teléfono al final (se cargan en ⚙️ Configuración → 🏪 Identidad).' },
    { k: 'apariencia interfaz diseno tema color oscuro claro estilo fondo barra', t: 'Cambiar cómo se ve', plat: 'pc', a: '⚙️ Configuración → **🎨 Apariencia** → **Diseño de la interfaz**: estilo (Clásico, Moderno, Cristal), barra de botones (izquierda, derecha, arriba, abajo), bordes, transparencia y fondo. Con "Volver al diseño clásico" lo dejás como siempre.' },
    { k: 'apariencia interfaz diseno tema color oscuro claro estilo fondo letra', t: 'Cambiar cómo se ve la app', plat: 'movil', a: 'En **⚙ Ajustes → Apariencia**: modo claro/oscuro, estilo, color, fondo, barra arriba o abajo y tamaño de letra. **🖥 Igualar a la notebook** copia el diseño de la notebook.' },
    { k: 'ventas notebook pc reflejar ver celular', plat: 'movil', t: 'Ver las ventas de la notebook en el celu', a: 'En **Ventas** ves las del celu y las de la notebook (últimos 3 días) con el total de hoy. Elegí **📱 Este celular** o **🖥 Notebook** para separarlas. Se actualizan cada vez que la notebook sincroniza.' },
    { k: 'pedido pedidos tienda online aviso avisos notificacion notificaciones sonido campana nuevo cliente', plat: 'movil', t: 'Avisos de pedidos de la tienda', a: 'Si el negocio tiene tienda online activa, arriba aparece el botón **🛍**. Cuando entra un pedido (o un cliente pide que le avisen de un producto) suena, vibra y sale un cartel rojo; tocalo para ver el detalle y escribirle por WhatsApp. Para que también llegue como notificación del celular tocá **🔔 Activar avisos en este celular**. Ojo: con la app cerrada del todo no puede avisar; para eso activá el mail de avisos en FeGest > Tienda > Ajustes. El pedido se gestiona en la notebook (Tienda > Pedidos).' },
    { k: 'celular celu sincronizar sincroniza nube feria movil móvil conectar enlace', t: 'Conectar o sincronizar el celular', a: 'En la notebook: Configuración → **FeGest Móvil** (ahí está el enlace de conexión y el estado). En el celu abrí ese enlace y poné un nombre al equipo. La notebook tiene que estar prendida con internet para publicar el catálogo; el celu vende aunque no tenga señal y sube todo después.' },
    { k: 'actualizar actualizacion version nueva', t: 'Actualizar FeGest', plat: 'pc', a: '⚙️ Configuración → **🔧 Sistema y Licencia** → actualizar (descarga la versión nueva y reinicia). Si el antivirus de Windows borra el .exe, ejecutá **permitir_en_defender.bat** una vez como administrador.' },
    { k: 'caja abrir cerrar turno arqueo efectivo', t: 'Abrir y cerrar la caja', plat: 'pc', a: 'En **💵 Caja** abrís el turno con el efectivo inicial y al final lo cerrás contando lo que hay: el sistema compara con lo que debería haber (ventas en efectivo + cobros de fiados).' },
    { k: 'caja cerrar cierre efectivo contado', t: 'Cerrar la caja del celular', plat: 'movil', a: 'En **Caja** ves lo cobrado por medio de pago desde el último cierre. Poné el efectivo inicial, contá el efectivo y **Cerrar caja de la feria**. Es el control de este celular; las ventas igual suman en la caja de la notebook.' },
    { k: 'factura arca afip electronica facturar cae', plat: 'pc', t: 'Facturación electrónica ARCA', a: '⚙️ Configuración → **🧾 Facturación ARCA**: te guía en 5 pasos (datos, pedido de certificado, certificado, punto de venta y prueba). Empezá en **Pruebas**. Después aparece **🧾 Facturar** en el comprobante y en Ventas del día.' },
    { k: 'imprimir impresora ticket no imprime', plat: 'pc', t: 'La impresora no imprime', a: 'Revisá ⚙️ Configuración → **🖨️ Impresora**: que esté activada, el nombre exacto de la impresora de Windows (o la IP si es de red) y probá imprimir. Verificá que tenga papel y esté prendida.' },
    { k: 'usuario pin clave contrasena olvide cajero', plat: 'pc', t: 'Usuarios y PIN', a: 'En **👥 Usuarios** el administrador crea usuarios, cambia PINes y elige qué puede hacer cada uno. Si olvidaste el PIN, otro administrador te lo cambia desde ahí.' },
    { k: 'copia seguridad backup respaldo datos', plat: 'pc', t: 'Copias de seguridad', a: 'Tus datos están en **fegest.db** (carpeta de FeGest), junto con las carpetas **fotos** y **arca**. Copiá esa carpeta a un pendrive o a la nube de vez en cuando. Si usás facturación, incluí siempre **arca**.' },
    { k: 'stock negativo cero sin stock', t: 'Stock en cero o negativo', a: 'Pasa cuando se vende algo que figuraba sin stock. Corregilo en **Productos** (ingreso de mercadería o editando el stock). El sistema deja vender igual para no frenarte.' },
    { k: 'instalar app celular pantalla inicio', plat: 'movil', t: 'Instalar la app en el celular', a: 'En Chrome/Edge/Samsung: menú ⋮ → "Instalar app". En iPhone (Safari): Compartir → "Agregar a inicio". Así abre como una app y funciona sin internet.' },
    { k: 'ayuda que podes hacer ayudame', t: 'Qué puedo hacer', a: 'Te explico cómo hacer las cosas en FeGest paso a paso, te ayudo con problemas del sistema/app y hago cuentas rápidas (porcentajes, descuentos, IVA, cuotas, vuelto).' },
  ];

  const PROBLEMAS = [
    { k: 'no sincroniza sincronizacion celu error nube sin conexion no actualiza celular', plat: 'movil', t: 'El celu no sincroniza', a: '1) Mirá el punto de arriba: verde = al día, naranja = hay cosas por subir, rojo = sin internet/error.\n2) Tocá el punto para sincronizar y revisá **⚙ Ajustes** (muestra el error).\n3) Si dice "token" o "enlace": pedí un enlace nuevo en la notebook (⚙️ Configuración → 📱 FeGest Móvil) y volvé a conectar.\n4) Para ver cambios de la notebook, la notebook tiene que estar prendida con internet.' },
    { k: 'foto no se ve no aparece celu miniatura imagen', plat: 'movil', t: 'No se ven las fotos en el celu', a: '1) Las fotos subidas desde la notebook llegan como miniatura después de sincronizar; esperá un momento con internet.\n2) Hay que haber actualizado el **script de Google** y subido la carpeta **movil** (versión 1.0.25 o más). En la notebook, ⚙️ Configuración → 📱 FeGest Móvil te avisa si el script es viejo.\n3) Las fotos por **link** (Drive) se ven siempre que estén compartidas como "Cualquier persona con el enlace".' },
    { k: 'foto no se ve no aparece imagen producto', plat: 'pc', t: 'No se ve una foto', a: '1) Si es un link: pegalo de nuevo y comprobá que Drive esté compartido como "Cualquier persona con el enlace".\n2) Si la subiste como archivo, debe verse al instante en la notebook. Para el celu, revisá ⚙️ Configuración → 📱 FeGest Móvil (estado de las fotos).' },
    { k: 'exe borro antivirus defender desaparecio troyano virus', plat: 'pc', t: 'Windows borró FeGest.exe', a: 'Es un falso positivo de Windows Defender con programas hechos con PyInstaller. Ejecutá **permitir_en_defender.bat** como administrador (clic derecho → Ejecutar como administrador) y volvé a compilar/actualizar. No restaures el archivo desde cuarentena.' },
    { k: 'no abre no arranca pantalla blanca servidor puerto', plat: 'pc', t: 'FeGest no abre', a: '1) Cerralo del todo (Administrador de tareas → FeGest.exe) y abrilo de nuevo.\n2) Probá **FeGest_debug.exe**: muestra una consola con el error.\n3) Si dice licencia, revisá Configuración → Sistema y Licencia.' },
    { k: 'factura rechazada error arca certificado no autoriza', plat: 'pc', t: 'ARCA rechaza o falla', a: 'En Configuración → Facturación ARCA tocá **Probar conexión**: te dice en cuál de los 4 controles falla (servidores, certificado, servicio/punto de venta). Lo más común: el punto de venta no es de tipo "Web Services", el certificado venció o no está autorizado el servicio "Facturación electrónica" para ese certificado.' },
    { k: 'precio no cambia no se actualiza producto', t: 'Cambié un precio y no se ve', a: 'En la notebook, refrescá con F5/recargá Productos. En el celu, el cambio llega en la próxima sincronización (tocá el punto de arriba). Si lo cambiaste desde el celu, queda "por subir" hasta tener internet.' },
  ];

  /* ───────── búsqueda ───────── */
  const STOP = new Set('el la los las un una unos unas de del al a en y o que como para por con sin se me mi mis tu tus es son esta este eso esto lo le les hay quiero puedo podes puedes necesito hacer hago donde cual cuales cuando'.split(' '));
  const toks = t => norm(t).split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)).map(w => w.replace(/(es|s)$/, ''));
  function puntaje(consulta, e) {
    const q = toks(consulta); if (!q.length) return 0;
    const bolsa = toks(e.k + ' ' + e.t); let s = 0;
    for (const w of q) {
      if (bolsa.includes(w)) s += 2;
      else if (bolsa.some(b => b.length > 3 && w.length > 3 && (b.startsWith(w) || w.startsWith(b)))) s += 1;
    }
    return s / Math.sqrt(q.length);
  }
  function buscar(consulta, plat) {
    const lista = [...PROBLEMAS, ...KB].filter(e => !e.plat || e.plat === plat);
    const esProblema = /no (anda|funciona|aparece|se ve|veo|carga|abre|arranca|sincroniza|imprime|pude|puedo|deja|guarda)|error|problema|falla|fallo|roto|se borro|se rompio|rechaz|ayuda con/.test(norm(consulta));
    const pt = lista.map(e => ({ e, s: puntaje(consulta, e) * (PROBLEMAS.includes(e) ? (esProblema ? 1.4 : 0.8) : 1) })).filter(x => x.s >= 1.2).sort((a, b) => b.s - a.s);
    return pt.map(x => x.e);
  }
  const SUG = {
    pc: ['¿Cómo hago una venta?', 'Cambiar el precio de varios productos', 'Sumar productos a un fiado', 'Facturación ARCA', '15% de 4800'],
    movil: ['¿Cómo mando el ticket por WhatsApp?', 'El celu no sincroniza', 'Armar un combo', 'Editar varios productos', '4800 + 10%']
  };

  function responder(texto, ctx) {
    ctx = ctx || {}; const plat = ctx.plat === 'movil' ? 'movil' : 'pc'; const n = (ctx.nombre || '').trim();
    const t = norm(texto).trim();
    if (!t) return { texto: 'Escribime tu duda o una cuenta. Por ejemplo: "15% de 4800".', sug: SUG[plat] };
    if (/^(hola|buenas|buen dia|buenos dias|buenas tardes|buenas noches|hey|ey|ola|que tal)\b/.test(t) && t.split(' ').length <= 4)
      return { texto: `¡Hola${n ? ' ' + n : ''}! 👋 Soy **IAFEF**, tu ayudante de FeGest. Te explico cómo hacer las cosas, te ayudo si algo no anda y hago cuentas rápidas. ¿Qué necesitás?`, sug: SUG[plat] };
    if (/^(gracias|muchas gracias|genial|buenisimo|perfecto|ok|dale|listo)\b/.test(t))
      return { texto: `¡De nada${n ? ', ' + n : ''}! Acá estoy para lo que necesites. 😊`, sug: [] };
    const c = calcular(texto); if (c) return { texto: c, sug: [] };
    const r = buscar(texto, plat);
    if (r.length) {
      const p = r[0]; const otros = r.slice(1, 3);
      return { texto: `**${p.t}**\n${p.a}`, sug: otros.map(o => o.t) };
    }
    return { texto: `No encontré eso en el sistema${n ? ', ' + n : ''}. 🤔 Probá con otras palabras (por ejemplo "fiado", "combo", "foto", "caja", "sincronizar") o contame qué te pasó.\n\nPor ahora trabajo **sin internet**: no puedo buscar información de afuera, pero sí resolver cuentas (ej. "20% de 15000", "4800 + 10%", "20000 en 3 cuotas") y guiarte por el sistema.`, sug: SUG[plat] };
  }

  function html(txt) {                                  // **negrita** y saltos de línea, con el texto escapado
    return String(txt).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
  }
  window.IAFEF = { responder, html, calcular, SUG, _kb: KB, _prob: PROBLEMAS };
})();
