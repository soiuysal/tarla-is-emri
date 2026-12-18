// birim_carpani (SQL, 028) ve birim.js (web) ayni ornekleri kullanir; ikisi birlikte yurur.
// carpan: 1 birim taban birimin kaci eder; null = cevrilemez.
export const CARPAN_ORNEKLERI = [
  { birim: 'ton', taban: 'kg', paket: null, carpan: 1000 },
  { birim: 'kg', taban: 'kg', paket: null, carpan: 1 },
  { birim: 'Lt', taban: 'L', paket: null, carpan: 1 },
  { birim: 'çuval', taban: 'kg', paket: 50, carpan: 50 },
  { birim: 'çuval', taban: 'kg', paket: null, carpan: null },
  { birim: 'çuval', taban: 'kg', paket: 0, carpan: null },
  { birim: 'bidon', taban: 'L', paket: 5, carpan: 5 },
  { birim: 'L', taban: 'kg', paket: null, carpan: null },
  { birim: 'ton', taban: 'L', paket: null, carpan: null },
];
