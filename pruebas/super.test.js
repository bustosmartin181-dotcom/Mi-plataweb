/* Pruebas del motor del súper. Correr con: node --test pruebas/ */
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../lista/nucleo.js');

let reloj = 1000; const t = () => ++reloj;
let n = 0; const id = () => 'n' + (++n);

const ticketA4 = [
  'SUPERMERCADO EJEMPLO S.A.   CUIT 30-12345678-9',
  'Fecha 06/12/2026  Factura B 0003-00012345',
  '7790387000123 YERBA PLAYADITO 1KG        1 x 4.500,00      4.500,00',
  '7790001000456 LECHE LS ENT SACHET 1L     3 x 1.200,00      3.600,00',
  '7790070000789 AZUCAR LEDESMA 1KG         1 x 1.350,00      1.350,00',
  '7791234000111 GALLETITAS CRIOLLITAS 3U   2 x 1.100,00      2.200,00',
  'SUBTOTAL                                                  11.650,00',
  'TOTAL                                                  $  11.650,00',
  'Pago con Mercado Pago                                     11.650,00',
];

test('plata', () => {
  assert.equal(S.dinero('4.500,00'), 4500); assert.equal(S.dinero('$4.500,00'), 4500);
  assert.equal(S.dinero('4500.00'), 4500); assert.equal(S.dinero('1.234,50'), 1234.5); assert.equal(S.dinero('12.500'), 12500);
  assert.equal(S.dinero('7790001234567'), null); assert.equal(S.dinero('2'), null); assert.equal(S.dinero('YERBA'), null);
});

test('interpreta lo que escribís', () => {
  const q = x => { const r = S.interpretar(x); return [r.nombre, r.cant, r.envase, r.tam]; };
  assert.deepEqual(q('arroz 2 paquetes de 1 kg'), ['Arroz', 2, 'paquete', '1 kg']);
  assert.deepEqual(q('3 leche'), ['Leche', 3, null, null]);
  assert.equal(S.textoCant(2, 'paquete', '1 kg'), '2 paquetes de 1 kg');
});

test('lee el ticket A4 y lo empareja con la lista', () => {
  const l = S.leerTexto(ticketA4);
  assert.equal(l.total, 11650); assert.equal(l.renglones.length, 4);
  assert.equal(l.renglones[1].cant, 3); assert.equal(l.renglones[1].precio, 3600);
  const prods = { y: { n: 'Yerba', c: 1 }, l: { n: 'Leche', c: 3 }, a: { n: 'Azúcar', c: 1 } };
  const m = S.emparejar(l.renglones, S.vivos(prods));
  assert.deepEqual(m, ['y', 'l', 'a', null]);
});

test('renglones desde la foto (nombre y precio en columnas separadas)', () => {
  const p = [{ texto: '4.500,00', x: 900, y: 101, alto: 20 }, { texto: 'YERBA', x: 100, y: 100, alto: 20 }, { texto: 'PLAYADITO', x: 220, y: 99, alto: 20 },
    { texto: 'AZUCAR', x: 100, y: 140, alto: 20 }, { texto: '1.350,00', x: 900, y: 141, alto: 20 }];
  assert.deepEqual(S.renglones(p), ['YERBA PLAYADITO 4.500,00', 'AZUCAR 1.350,00']);
});

test('Mis precios: se guardan con cada ticket, se comparan con el mes anterior y aprende el alias', () => {
  const prods = { l: { n: 'Leche', c: 3 }, y: { n: 'Yerba', c: 1 } }, hp = {};
  S.aplicarTicket(prods, hp, [['l', { texto: 'LECHE LS', precio: 3600, cant: 3 }]], [], '2026-11-05', t(), id);
  assert.equal(S.cambio(hp, prods, 'l'), null);
  S.aplicarTicket(prods, hp, [['l', { texto: 'LECHE LS', precio: 1250, cant: 1 }]], [], '2026-11-20', t(), id);
  S.aplicarTicket(prods, hp, [['l', { texto: 'LECHE LS', precio: 1350, cant: 1 }]], [], '2026-12-06', t(), id);
  assert.deepEqual(S.preciosDe(hp, prods, 'l').map(e => e.precio), [1200, 1250, 1350]);
  const c = S.cambio(hp, prods, 'l');
  assert.equal(c.antes.fecha, '2026-11-20'); assert.ok(Math.abs(c.pct - 8) < 0.01); assert.ok(c.subio);
  assert.equal(prods.l.pr, 1350); assert.ok(prods.l.t); assert.ok(prods.l.al.includes('leche ls'));
  // mismo día: reemplaza
  S.aplicarTicket(prods, hp, [['l', { texto: 'LECHE LS', precio: 1300, cant: 1 }]], [], '2026-12-06', t(), id);
  assert.equal(hp.l.length, 3);
  // nuevo del ticket
  S.aplicarTicket(prods, hp, [], [[{ texto: 'ARROZ GALLO 1KG', precio: 2400, cant: 2 }, 'Arroz']], '2026-12-06', t(), id);
  const arroz = S.vivos(prods).find(p => p.n === 'Arroz');
  assert.deepEqual(S.preciosDe(hp, prods, arroz.id), [{ fecha: '2026-12-06', precio: 1200 }]);
  // la próxima lo reconoce por el alias aunque se llame distinto
  prods.l.n = 'La Serenísima';
  assert.deepEqual(S.emparejar([{ texto: 'LECHE LS' }], S.vivos(prods)), ['l']);
});

test('precios de antes (los de Mi plata) cuentan como el primero', () => {
  const prods = { l: { n: 'Leche', pr: 1100, fp: '2026-10-10', c: 1 } }, hp = {};
  S.aplicarTicket(prods, hp, [['l', { texto: 'LECHE', precio: 1210, cant: 1 }]], [], '2026-12-01', t(), id);
  assert.ok(Math.abs(S.cambio(hp, prods, 'l').pct - 10) < 0.01);
});

test('juntar los dos teléfonos: productos, precios y caja', () => {
  const p = S.juntarPorU({ a: { n: 'Pan', u: 10 } }, { a: { n: 'Pan casero', u: 20 }, b: { n: 'Té', u: 5 } });
  assert.equal(p.a.n, 'Pan casero'); assert.ok(p.b);
  const h = S.juntarPrecios({ l: [['2026-11-01', 100, 1]] }, { l: [['2026-12-01', 120, 2], ['2026-11-01', 105, 3]] });
  assert.deepEqual(h.l, [['2026-11-01', 105, 3], ['2026-12-01', 120, 2]]);
  // lo que no tiene el otro no se pierde (ej.: si alguien subió sin precios)
  assert.deepEqual(S.juntarPrecios({ l: [['2026-11-01', 100, 1]] }, {}).l.length, 1);
  assert.ok(S.mismo({ a: 1, b: [1, 2] }, { b: [1, 2], a: 1 }));
});

test('terminé la compra y se está por acabar', () => {
  const prods = { y: { n: 'Yerba', c: 1, t: true, h: 0, cf: ['2026-11-01', '2026-11-16'] }, p: { n: 'Pan', c: 2, t: false } };
  S.terminarCompra(prods, '2026-12-01', t());
  assert.equal(prods.y.h, 1); assert.equal(prods.y.c, 0); assert.deepEqual(prods.y.cf, ['2026-11-01', '2026-11-16', '2026-12-01']);
  assert.equal(prods.p.c, 2);   // lo no tildado queda en la lista
  // la yerba dura ~15 días: el 10/12 todavía no, el 14/12 ya avisa
  assert.equal(S.porAcabarse(prods, '2026-12-10').length, 0);
  const pa = S.porAcabarse(prods, '2026-12-14');
  assert.equal(pa.length, 1); assert.equal(pa[0].n, 'Yerba'); assert.equal(pa[0].dura, 15);
});

test('¿Me alcanza?', () => {
  const prods = { l: { n: 'Leche', c: 3, pr: 1200 }, c: { n: 'Carne', c: 2, pr: 9000 }, s: { n: 'Sal', c: 1 } };
  const r = S.meAlcanza(prods, 20000);
  assert.equal(r.total, 21600); assert.equal(r.sinPrecio, 1); assert.equal(r.alcanza, false); assert.equal(r.diferencia, -1600);
  assert.equal(r.caros[0].n, 'Carne');
  assert.ok(S.meAlcanza(prods, 30000).alcanza);
});

test('caja del súper: cargas, compras, sobrante al ahorro y resumen del mes', () => {
  const cj = {}, prods = { l: { n: 'Leche' } }, hp = { l: [['2026-11-10', 1000, 1], ['2026-12-05', 1100, 2]] };
  S.movimiento(cj, 'c1', { k: 'carga', f: '2026-12-04', m: 200000, d: 'Mi parte', q: 'Martín' }, t());
  S.movimiento(cj, 'c2', { k: 'carga', f: '2026-12-04', m: 200000, d: 'Su parte', q: 'Mariela' }, t());
  S.movimiento(cj, 'g1', { k: 'compra', f: '2026-12-06', m: -150000, d: 'Compra del súper', q: 'Martín' }, t());
  S.movimiento(cj, 'g2', { k: 'compra', f: '2026-12-15', m: -80000, d: 'Compra del súper', q: 'Mariela' }, t());
  S.movimiento(cj, 'g3', { k: 'compra', f: '2026-12-16', m: -5000, d: 'error', q: 'Martín', x: true }, t());   // borrada
  assert.equal(S.saldoCaja(cj), 170000);
  const r = S.resumenMes(cj, hp, prods, '2026-12');
  assert.equal(r.cargado, 400000); assert.equal(r.gastado, 230000); assert.equal(r.compras, 2); assert.equal(r.quedo, 170000);
  assert.deepEqual(r.porQuien, { 'Martín': 150000, 'Mariela': 80000 });
  assert.equal(r.subas[0].n, 'Leche');
  // cierre: el sobrante va al ahorro y la caja queda en 0
  assert.equal(S.cerrarMes(cj, 'k1', '2026-12-31', 'Martín', t()), 170000);
  assert.equal(S.saldoCaja(cj), 0); assert.equal(S.ahorro(cj), 170000);
  assert.equal(S.resumenMes(cj, hp, prods, '2026-12').alAhorro, 170000);
  // sacar del ahorro a la caja
  S.movimiento(cj, 'r1', { k: 'retiro', f: '2027-01-05', m: 20000, a: -20000, d: 'Del ahorro', q: 'Martín' }, t());
  assert.equal(S.saldoCaja(cj), 20000); assert.equal(S.ahorro(cj), 150000);
  assert.equal(S.mesMas('2026-12', 1), '2027-01'); assert.equal(S.mesMas('2027-01', -1), '2026-12');
});

test('¿Cuánto pongo? (el ejemplo de Martín: súper $190.000 y falta la carne)', () => {
  const cj = {};
  S.movimiento(cj, 'c1', { k: 'carga', f: '2026-12-04', m: 200000, q: 'Martín' }, t());
  S.movimiento(cj, 'c2', { k: 'carga', f: '2026-12-04', m: 200000, q: 'Mariela' }, t());
  S.movimiento(cj, 'g1', { k: 'compra', f: '2026-12-06', m: -190000, q: 'Mariela' }, t());
  S.movimiento(cj, 'p1', { k: 'previsto', f: '2026-12-06', m: 0, e: 70000, d: 'Carne' }, t());
  const r = S.cuantoPoner(cj, {}, '2026-12', 0.5);
  assert.equal(r.necesario, 260000); assert.equal(r.sobra, 140000);
  assert.deepEqual(r.cada.map(c => [c.q, c.toca, c.puso, c.falta]), [['Martín', 130000, 200000, -70000], ['Mariela', 130000, 200000, -70000]]);
  assert.equal(S.saldoCaja(cj), 210000);   // lo previsto no mueve la caja hasta que se compra
  // si Martín todavía no puso nada: le falta su mitad
  const cj2 = {}; S.movimiento(cj2, 'c2', { k: 'carga', f: '2026-12-04', m: 200000, q: 'Mariela' }, t());
  S.movimiento(cj2, 'g1', { k: 'compra', f: '2026-12-06', m: -190000, q: 'Mariela' }, t());
  S.movimiento(cj2, 'p1', { k: 'previsto', f: '2026-12-06', m: 0, e: 70000, d: 'Carne' }, t());
  const r2 = S.cuantoPoner(cj2, { l: { n: 'Leche', c: 2, pr: 1000 } }, '2026-12', 0.5);
  assert.equal(r2.necesario, 262000); assert.equal(r2.cada[0].falta, 131000); assert.equal(r2.cada[1].falta, -69000);
});
