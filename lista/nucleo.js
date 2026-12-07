/* 🛒 Súper de casa: el "motor" (sin pantalla). Lo usa index.html y también las pruebas (node).
   Datos compartidos en Firebase (/listas/{código}):
     p  = productos   { id: {n, h, un, tm, c, t, ul, pr, fp, s, al, cf, u, x} }   (gana el cambio más nuevo de cada producto)
     hp = precios     { id: [[fecha, precio, u], ...] }                           (se suman; mismo día → el más nuevo)
     cj = caja        { id: {f, m, a, d, q, k, u, x} }                            (m = cambia la caja, a = cambia el ahorro) */
(function (raiz) {
  'use strict';

  /* ---------- Texto y cantidades ---------- */
  const ENVASES = {paquete:'paquetes',botella:'botellas',sachet:'sachets',lata:'latas',caja:'cajas',frasco:'frascos',bolsa:'bolsas',docena:'docenas',rollo:'rollos',pack:'packs',unidad:'unidades',sobre:'sobres',pote:'potes',bidon:'bidones',maple:'maples',atado:'atados',tubo:'tubos',barra:'barras'};
  const ABREV = {paq:'paquete',u:'unidad',un:'unidad',uni:'unidad',bot:'botella'};
  const MEDIDAS = {kg:'kg',kgs:'kg',kilo:'kg',kilos:'kg',k:'kg',g:'g',gr:'g',grs:'g',gramo:'g',gramos:'g',l:'L',lt:'L',lts:'L',litro:'L',litros:'L',ml:'ml',cc:'ml',cm3:'ml'};
  function normal(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  function cantTxt(n) { return (Math.round(n * 100) / 100).toString().replace('.', ','); }
  const numero = t => /^[\d.,]+$/.test(t) ? (v => v > 0 && v < 10000 ? v : null)(parseFloat(t.replace(',', '.'))) : null;
  function singular(t) { const n = normal(t); if (!n) return ''; if (ABREV[n]) return ABREV[n]; if (ENVASES[n]) return n;
    const k = Object.keys(ENVASES).find(k => ENVASES[k] === n); return k || String(t).trim().toLowerCase(); }
  const esEnvase = t => { const n = normal(t); return !!(ENVASES[n] || ABREV[n] || Object.values(ENVASES).includes(n)); };
  function tamano(t) { const x = String(t || '').trim().toLowerCase().replace(/ /g, ''); const m = x.match(/^([\d.,]+)([a-z0-9]+)$/);
    if (!m) return null; const v = numero(m[1]); const u = MEDIDAS[m[2]]; return v && u ? cantTxt(v) + ' ' + u : null; }
  function acomodar(un, tm) { un = un || ''; tm = tm || '';
    if (tm.trim()) return [singular(un), tm]; const t = tamano(un); if (t) return ['', t];
    const pal = un.trim().split(/\s+/).filter(Boolean);
    if (pal.length && esEnvase(pal[0])) { const t2 = tamano(pal.slice(1).filter(w => normal(w) !== 'de').join(' ')); if (t2) return [singular(pal[0]), t2]; }
    return [singular(un), '']; }
  function interpretar(texto) {
    const pal = String(texto).trim().split(/\s+/).filter(Boolean);
    let tam = null, envase = null, cant = null, i = 0;
    while (i < pal.length && tam == null) {
      const junto = tamano(pal[i]);
      const sep = i + 1 < pal.length && numero(pal[i]) != null && MEDIDAS[normal(pal[i + 1])] ? tamano(pal[i] + pal[i + 1]) : null;
      if (junto) { tam = junto; pal.splice(i, 1); } else if (sep) { tam = sep; pal.splice(i, 2); } else i++;
      if (tam && i > 0 && normal(pal[i - 1] || '') === 'de') pal.splice(i - 1, 1);
    }
    const iE = pal.findIndex(esEnvase);
    if (iE >= 0 && pal.length > 1) { envase = singular(pal.splice(iE, 1)[0]); if (iE < pal.length && iE > 0 && normal(pal[iE]) === 'de') pal.splice(iE, 1); }
    if (pal.length >= 2 && numero(pal[0]) != null) cant = numero(pal.shift());
    else if (pal.length >= 2 && numero(pal[pal.length - 1]) != null) cant = numero(pal.pop());
    const nombre = pal.join(' ');
    return { nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1), cant, envase, tam };
  }
  function textoCant(n, envase, tam) {
    if (!(n > 0)) return 'No hay';
    const c = cantTxt(n);
    if (envase) return c + ' ' + (n === 1 ? envase : (ENVASES[envase] || envase + 's')) + (tam ? ' de ' + tam : '');
    if (tam) return n === 1 ? tam : c + ' × ' + tam;
    return c;
  }

  /* ---------- Fechas (aaaa-mm-dd, hora del teléfono) ---------- */
  const hoy = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const diaN = iso => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);
  const diaYMes = iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '';
  const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const nombreMes = mes => MESES[+mes.slice(5, 7) - 1] + ' ' + mes.slice(0, 4);
  function mesMas(mes, n) { let a = +mes.slice(0, 4), m = +mes.slice(5, 7) - 1 + n; a += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return a + '-' + String(m + 1).padStart(2, '0'); }

  /* ---------- Plata ---------- */
  /** "$4.500,00", "4500.00", "4.500" → número. Un número suelto sin decimales ni $ (código, cantidad) no cuenta. */
  function dinero(t0) {
    let t = String(t0).trim();
    const conPeso = t.startsWith('$');
    t = t.replace(/^\$+/, '').replace(/[-*]+$/, '');
    if (!t || !/^[\d.,]+$/.test(t) || !/^\d/.test(t)) return null;
    const ult = Math.max(t.lastIndexOf('.'), t.lastIndexOf(','));
    if (ult < 0) return conPeso ? parseFloat(t) : null;
    const dec = t.length - ult - 1;
    const ent = t.slice(0, ult).replace(/\D/g, '');
    if (dec === 2) return parseFloat(ent + '.' + t.slice(ult + 1));
    if (dec === 1) return conPeso ? parseFloat(ent + '.' + t.slice(ult + 1)) : null;
    if (dec === 3 && t[0] !== '0' && t.slice(0, ult).length <= 3) { const v = parseFloat(t.replace(/\D/g, '')); return conPeso || v >= 1000 ? v : null; }
    return null;
  }
  const pesos = n => '$' + Math.round(n || 0).toLocaleString('es-AR');

  /* ---------- Leer el ticket ---------- */
  const NO_PRODUCTO = ['total','subtotal','sub total','iva','cuit','factura','fecha','efectivo','tarjeta','vuelto','cambio','pago','saldo','debito','credito',
    'mercado pago','cajero','caja','ticket','comprobante','importe','descuento','bonif','ahorro','redondeo','ingresos brutos','percep','neto','domicilio',
    'cliente','consumidor','cae','telefono','tel ','punto de venta'];

  /** Palabras de la foto {texto, x, y, alto} → renglones (las que están a la misma altura, de izquierda a derecha). */
  function renglones(piezas) {
    if (!piezas.length) return [];
    const altos = piezas.map(p => p.alto).filter(a => a > 0).sort((a, b) => a - b);
    const tol = (altos.length ? altos[Math.floor(altos.length / 2)] : 12) * 0.55;
    const grupos = [];
    for (const p of [...piezas].sort((a, b) => a.y - b.y)) {
      const g = grupos[grupos.length - 1];
      if (g && Math.abs(p.y - g.reduce((s, q) => s + q.y, 0) / g.length) <= tol) g.push(p); else grupos.push([p]);
    }
    return grupos.map(g => g.sort((a, b) => a.x - b.x).map(p => p.texto).join(' '));
  }

  function leerTexto(lineas) {
    const salida = []; let total = null;
    for (const linea of lineas) {
      const pal = String(linea).trim().split(/[ \t]+/).filter(Boolean);
      if (!pal.length) continue;
      let iP = -1; for (let i = pal.length - 1; i >= 0; i--) if (dinero(pal[i]) != null) { iP = i; break; }
      if (iP < 0) continue;
      const precio = dinero(pal[iP]);
      const n = normal(linea);
      if (n.includes('subtotal') || n.includes('sub total')) continue;
      if (n.startsWith('total') || n.includes(' total')) { total = precio; continue; }
      if (NO_PRODUCTO.some(w => (' ' + n + ' ').includes(' ' + w))) continue;
      let cant = 1; const nombre = []; let i = 0;
      while (i < iP) {
        const w = pal[i], sig = (pal[i + 1] || '').toLowerCase();
        const numW = /^[\d.,]+$/.test(w) ? parseFloat(w.replace(',', '.')) : NaN;
        if (!isNaN(numW) && ['x', 'un', 'u', 'uni', 'kg'].includes(sig)) { cant = numW; i += 2; continue; }
        if (w.length > 1 && /x$/i.test(w) && /^[\d.,]+$/.test(w.slice(0, -1))) { cant = parseFloat(w.slice(0, -1).replace(',', '.')); i++; continue; }
        if (dinero(w) != null && nombre.length) { i++; continue; }
        if (/[a-záéíóúñ]/i.test(w)) nombre.push(w);
        i++;
      }
      const txt = nombre.join(' ');
      if ((txt.match(/[a-záéíóúñ]/gi) || []).length < 3 || !(precio > 0)) continue;
      salida.push({ texto: txt, precio, cant: cant > 0 && cant < 100 ? cant : 1 });
    }
    return { renglones: salida, total };
  }

  const SUELTAS = new Set(['de', 'la', 'el', 'con', 'sin', 'para', 'x', 'y', 'en']);
  const singularW = w => w.endsWith('es') && w.length > 4 ? w.slice(0, -2) : w.endsWith('s') && w.length > 3 ? w.slice(0, -1) : w;
  /** De 0 a 1: cuántas palabras del producto aparecen en el renglón del ticket (enteras o abreviadas). */
  function parecido(ticket, producto) {
    const pp = producto.split(' ').filter(w => w.length >= 3 && !SUELTAS.has(w) && /[a-z]/.test(w));
    if (!pp.length) return 0;
    const tt = ticket.split(' ').filter(w => w.length >= 3 && /[a-z]/.test(w));
    const ok = pp.filter(w => tt.some(t => t === w || w.startsWith(t) || (w.length >= 4 && t.startsWith(w.slice(0, 4))) || singularW(t) === singularW(w))).length;
    return ok / pp.length;
  }
  /** Qué producto es cada renglón (id o null): primero lo aprendido (alias), después palabra por palabra. */
  function emparejar(rs, productos) {
    const usados = new Set();
    return rs.map(r => {
      const clave = normal(r.texto);
      let elegido = productos.find(p => !usados.has(p.id) && (p.al || []).includes(clave));
      if (!elegido) {
        let mejor = null, nota = 0.5;
        for (const p of productos) { if (usados.has(p.id)) continue; const v = parecido(clave, normal(p.n)); if (v >= nota && (!mejor || v > nota)) { mejor = p; nota = v; } }
        elegido = mejor;
      }
      if (elegido) usados.add(elegido.id);
      return elegido ? elegido.id : null;
    });
  }

  /* ---------- Juntar lo de los dos teléfonos ---------- */
  function juntarPorU(a, b) {
    const t = { ...(a || {}) };
    for (const [id, p] of Object.entries(b || {})) if (!t[id] || (p.u || 0) > (t[id].u || 0)) t[id] = p;
    return t;
  }
  function juntarPrecios(a, b) {
    const t = {};
    for (const fuente of [a || {}, b || {}]) for (const [id, l] of Object.entries(fuente)) {
      const m = new Map((t[id] || []).map(e => [e[0], e]));
      for (const e of l || []) { const ya = m.get(e[0]); if (!ya || (e[2] || 0) > (ya[2] || 0)) m.set(e[0], e); }
      t[id] = [...m.values()].sort((x, y) => x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0).slice(-40);
    }
    return t;
  }
  const mismo = (a, b) => JSON.stringify(orden(a)) === JSON.stringify(orden(b));
  function orden(o) { if (Array.isArray(o)) return o.map(orden); if (o && typeof o === 'object') return Object.keys(o).sort().map(k => [k, orden(o[k])]); return o; }

  /* ---------- Productos y precios ---------- */
  const vivos = prods => Object.entries(prods).filter(([, p]) => !p.x).map(([id, p]) => ({ id, ...p })).sort((a, b) => normal(a.n).localeCompare(normal(b.n)));
  const enLista = p => !p.x && (p.c || 0) > 0;

  function preciosDe(hp, prods, id) {
    const h = (hp[id] || []).filter(e => e[1] > 0);
    if (h.length) return h.map(e => ({ fecha: e[0], precio: e[1] }));
    const p = prods[id];
    return p && p.pr > 0 && (p.fp || '').length >= 10 ? [{ fecha: p.fp, precio: p.pr }] : [];
  }
  /** El último precio contra el último del mes anterior (si no hay de otro mes, contra el anterior). */
  function cambio(hp, prods, id) {
    const h = preciosDe(hp, prods, id);
    if (h.length < 2) return null;
    const ult = h[h.length - 1];
    const previos = h.slice(0, -1);
    const antes = [...previos].reverse().find(e => e.fecha.slice(0, 7) < ult.fecha.slice(0, 7)) || previos[previos.length - 1];
    const pct = antes.precio > 0 ? (ult.precio - antes.precio) / antes.precio * 100 : 0;
    return { antes, ahora: ult, pct, subio: pct >= 0.5, bajo: pct <= -0.5 };
  }
  function anotarPrecio(hp, prods, id, fecha, precio, u) {
    if (!(precio > 0)) return;
    if (!hp[id] || !hp[id].length) hp[id] = preciosDe({}, prods, id).map(e => [e.fecha, e.precio, 0]);
    hp[id] = hp[id].filter(e => e[0] !== fecha).concat([[fecha, precio, u]]).sort((x, y) => x[0] < y[0] ? -1 : 1).slice(-40);
  }

  /** Lo del ticket: precio de cada uno, alias (para reconocerlo la próxima), al changuito y al historial. */
  function aplicarTicket(prods, hp, asignados, nuevos, fecha, ahora, idNuevo) {
    for (const [id, r] of asignados) {
      const p = prods[id]; if (!p) continue;
      const cant = r.cant > 0 ? r.cant : 1, precio = Math.round(r.precio / cant), clave = normal(r.texto);
      anotarPrecio(hp, prods, id, fecha, precio, ahora);
      const al = p.al || [];
      prods[id] = { ...p, pr: precio, fp: fecha, al: !clave || al.includes(clave) ? al : al.concat(clave).slice(-5), t: true, c: p.c > 0 ? p.c : cant, u: ahora };
    }
    for (const [r, nombre] of nuevos) {
      const id = idNuevo(), cant = r.cant > 0 ? r.cant : 1, precio = Math.round(r.precio / cant);
      prods[id] = { n: (nombre || r.texto).trim(), h: 0, un: '', tm: '', c: cant, t: true, ul: 0, pr: precio, fp: fecha, s: false, al: [normal(r.texto)], cf: [], u: ahora };
      anotarPrecio(hp, prods, id, fecha, precio, ahora);
    }
  }

  const enChanguito = prods => vivos(prods).filter(p => enLista(p) && p.t);
  const estimado = lista => lista.reduce((s, p) => s + (p.pr || 0) * (p.c || 0), 0);

  /** Terminé la compra: lo tildado pasa a "Hay en casa", se anota la fecha de compra (para saber cada cuánto se acaba). */
  function terminarCompra(prods, fecha, ahora) {
    for (const p of enChanguito(prods)) {
      const cf = (prods[p.id].cf || []).filter(f => f !== fecha).concat(fecha).sort().slice(-12);
      prods[p.id] = { ...prods[p.id], h: (p.h || 0) + p.c, ul: p.c, c: 0, t: false, cf, u: ahora };
    }
  }

  /** ¿Me alcanza? La lista "Para comprar" con los últimos precios, contra lo que queda en la caja. */
  function meAlcanza(prods, saldo) {
    const lista = vivos(prods).filter(enLista);
    const total = estimado(lista);
    const sinPrecio = lista.filter(p => !(p.pr > 0)).length;
    const caros = lista.filter(p => p.pr > 0).map(p => ({ n: p.n, total: p.pr * p.c })).sort((a, b) => b.total - a.total).slice(0, 3);
    return { total, sinPrecio, saldo, alcanza: total <= saldo, diferencia: saldo - total, caros };
  }

  /** Se está por acabar: lo que compraste al menos 2 veces, si ya pasó casi el tiempo que suele durar. */
  function porAcabarse(prods, fecha) {
    const salida = [];
    for (const p of vivos(prods)) {
      if (enLista(p)) continue;
      const cf = (p.cf || []).slice().sort();
      if (cf.length < 2) continue;
      const lapsos = []; for (let i = 1; i < cf.length; i++) lapsos.push(diaN(cf[i]) - diaN(cf[i - 1]));
      const dura = Math.round(lapsos.reduce((s, x) => s + x, 0) / lapsos.length);
      if (dura < 2) continue;
      const pasaron = diaN(fecha) - diaN(cf[cf.length - 1]);
      if (pasaron >= Math.max(1, Math.round(dura * 0.85))) salida.push({ id: p.id, n: p.n, dura, pasaron, faltan: dura - pasaron });
    }
    return salida.sort((a, b) => a.faltan - b.faltan);
  }

  /* ---------- Caja del súper ---------- */
  const movs = cj => Object.entries(cj || {}).filter(([, m]) => !m.x).map(([id, m]) => ({ id, ...m })).sort((a, b) => a.f < b.f ? 1 : a.f > b.f ? -1 : (b.u || 0) - (a.u || 0));
  const saldoCaja = cj => movs(cj).reduce((s, m) => s + (m.m || 0), 0);
  const ahorro = cj => movs(cj).reduce((s, m) => s + (m.a || 0), 0);
  /** Tipos: carga (m+), compra (m−), cierre (m− y a+: el sobrante va al ahorro), retiro (a− y m+: del ahorro a la caja). */
  function movimiento(cj, id, datos, ahora) { cj[id] = { a: 0, m: 0, d: '', q: '', ...datos, u: ahora }; }
  function cerrarMes(cj, id, fecha, quien, ahora) {
    const s = saldoCaja(cj); if (!(s > 0)) return 0;
    movimiento(cj, id, { k: 'cierre', f: fecha, m: -s, a: s, d: 'Sobrante del mes al ahorro', q: quien }, ahora);
    return s;
  }
  /** Resumen del mes (aaaa-mm): cuánto se cargó, cuánto se gastó, en cuántas compras, quién, y lo que más subió. */
  function resumenMes(cj, hp, prods, mes) {
    const del = movs(cj).filter(m => (m.f || '').slice(0, 7) === mes);
    const cargas = del.filter(m => m.k === 'carga'), compras = del.filter(m => m.k === 'compra');
    const cargado = cargas.reduce((s, m) => s + m.m, 0), gastado = -compras.reduce((s, m) => s + m.m, 0);
    const porQuien = {};
    for (const m of compras) { const q = m.q || '¿?'; porQuien[q] = (porQuien[q] || 0) - m.m; }
    const subas = [];
    for (const p of vivos(prods)) { const c = cambio(hp, prods, p.id); if (c && c.ahora.fecha.slice(0, 7) === mes && c.subio) subas.push({ n: p.n, pct: c.pct, antes: c.antes.precio, ahora: c.ahora.precio }); }
    subas.sort((a, b) => b.pct - a.pct);
    const cierre = del.find(m => m.k === 'cierre');
    return { cargado, gastado, compras: compras.length, quedo: cargado - gastado, porQuien, subas: subas.slice(0, 5), alAhorro: cierre ? cierre.a : 0 };
  }

  /** 💸 ¿Cuánto pongo? Lo que hace falta en el mes = lo ya gastado + lo que falta de la lista + los gastos previstos (ej.: Carne $70.000).
      Se reparte según la parte de cada uno (parteMartin = 0,5 → mitad y mitad) y se compara con lo que ya puso cada uno a la caja.
      falta > 0: le falta poner eso; falta < 0: ya puso de más. */
  function cuantoPoner(cj, prods, mes, parteMartin, quienes) {
    const del = movs(cj).filter(m => (m.f || '').slice(0, 7) === mes);
    const gastado = -del.filter(m => m.k === 'compra').reduce((s, m) => s + m.m, 0);
    const lista = estimado(vivos(prods).filter(enLista));
    const previstos = movs(cj).filter(m => m.k === 'previsto');
    const totPrev = previstos.reduce((s, m) => s + (m.e || 0), 0);
    const necesario = gastado + lista + totPrev;
    const [yo, ella] = quienes || ['Martín', 'Mariela'];
    const puso = q => del.filter(m => m.k === 'carga' && m.q === q).reduce((s, m) => s + m.m, 0);
    const parte = Math.min(1, Math.max(0, parteMartin == null ? 0.5 : parteMartin));
    const cuota = { [yo]: Math.round(necesario * parte), [ella]: necesario - Math.round(necesario * parte) };
    const cada = [yo, ella].map(q => ({ q, toca: cuota[q], puso: puso(q), falta: cuota[q] - puso(q) }));
    const cargado = del.filter(m => m.k === 'carga').reduce((s, m) => s + m.m, 0);
    return { gastado, lista, previstos, totPrev, necesario, cada, cargado, sobra: cargado - necesario };
  }

  const API = { ENVASES, normal, cantTxt, numero, singular, tamano, acomodar, interpretar, textoCant, hoy, diaN, diaYMes, nombreMes, mesMas,
    dinero, pesos, renglones, leerTexto, parecido, emparejar, juntarPorU, juntarPrecios, mismo, vivos, enLista, preciosDe, cambio, anotarPrecio,
    aplicarTicket, enChanguito, estimado, terminarCompra, meAlcanza, porAcabarse, movs, saldoCaja, ahorro, movimiento, cerrarMes, resumenMes, cuantoPoner };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.Super = API;
})(this);
