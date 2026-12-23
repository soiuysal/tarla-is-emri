// Tarla detayi: "Kira odenen kisiler" kaydi, bu sezon farki ve yonetim sekli onayi.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const oku = (g) => fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'tarlalar', g), 'utf8');
const oge = (ek) => Object.assign({ dinle: {}, value: '', classList: { remove() {} }, addEventListener(t, f) { this.dinle[t] = f; } }, ek);

function kur(detay) {
  const cagri = [], onaylar = [], mesajlar = [];
  let sonuc = 'simdi';
  const parcalar = {};
  const el = oge({ innerHTML: '', querySelector: (s) => parcalar[s] || (parcalar[s] = oge()),
    querySelectorAll: (s) => s !== '[data-cikar]' ? [] : [...el.innerHTML.matchAll(/data-cikar="(\d+)"/g)].map((m) => (parcalar['cikar' + m[1]] = oge({ getAttribute: () => m[1] }))) });
  const ozet = oge();
  const yaz = (ad) => (...a) => { cagri.push([ad, ...a.slice(1)]); return Promise.resolve(sonuc); };
  const ctx = vm.createContext({ Arayuz: { onayAc: (m, evet, hayir) => onaylar.push({ m, evet, hayir }) },
    TarlaVeri: { aliciEkle: yaz('ekle'), aliciDegistir: yaz('degistir'), aliciCikar: yaz('cikar'), yonetimKaydet: yaz('yonetim') } });
  vm.runInContext(oku('tarla-detay-yonetim.js'), ctx);
  let degisimAl;
  const B = { ctx: { tarla: { alan_da: 18.2 }, detay, secenek: { toast() {} } }, YONETIM: [['', 'Seçilmedi'], ['kendi_yeri', 'Kendi yeri'], ['icar', 'İcar'], ['musterek', 'Müşterek']],
    bolum: (ad) => (ad === 'yonetim' ? el : ozet), esc: String, sayi: (n) => String(n).replace('.', ','), yonetimAcKapa() {},
    kisiBul: (id) => ({ id, ad: 'Kişi ' + id }), kisiKartiHtml: (k, alt, ek) => `[${k.ad}|${alt}]${ek}`, kisiSecici: () => ({ degerAl: () => Promise.resolve(9) }),
    hisseOrani: (m) => Number(m) || null, kisiKartlariniBagla: (_, f) => { degisimAl = f; },
    kaydet: (b, f, metin) => Promise.resolve(f()).then((s) => mesajlar.push(typeof metin === 'function' ? metin(s) : metin)) };
  ctx.TarlaDetayYonetim.kur(B).yonetimCiz();
  return { html: el.innerHTML, ozet, parcalar, cagri, onaylar, mesajlar, sonucAyarla: (s) => { sonuc = s; },
    degisim: (id) => degisimAl({ closest: () => ({ getAttribute: () => String(id) }) }) };
}
const kira = (id, ek) => Object.assign({ muhatap_id: id, tur: 'kira', oran: 0.25, alan_da: 4.55, ozel: false, bu_sezon: true }, ek);
const bekle = () => new Promise((r) => setImmediate(r));

test('kisiler paylariyla gorunur; dugme tarladan cikarir', async () => {
  const t = kur({ yonetimTuru: 'musterek', kiralar: [kira(1), kira(2)], sezonKiralari: [] });
  assert.match(t.html, /Kişi 1\|Kira · Pay 0,25 · 4,55 da\]/);
  assert.ok(!/iptal et|Yeni sezondan|Bu sezon:/.test(t.html));
  assert.strictEqual(t.ozet.textContent, 'Müşterek · 2 kişi');
  t.parcalar.cikar2.dinle.click();
  assert.deepStrictEqual(t.cagri, []);
  t.onaylar[0].evet(); await bekle();
  assert.deepStrictEqual(t.cagri, [['cikar', 2]]);
  assert.deepStrictEqual(t.mesajlar, ['Kişi bu tarladan çıkarıldı.']);
});

test('odeme sonrasi degisen kisi: bu sezon eski, yeni sezondan itibaren yeni', () => {
  const t = kur({ yonetimTuru: 'icar', kiralar: [kira(2, { oran: 1, bu_sezon: false })], sezonKiralari: [kira(1, { oran: 1, odendi: true })] });
  assert.match(t.html, /Bu sezon: <strong>Kişi 1<\/strong> · Tüm alan \(ödeme yapıldı\)/);
  assert.match(t.html, /Kişi 2\|Kira · Tüm alan · Yeni sezondan itibaren\]/);
});

test('kisi ekleme payi ve yeni sezon mesaji; degismeyen duzenleme yazmaz', async () => {
  const t = kur({ yonetimTuru: 'icar', kiralar: [kira(1)], sezonKiralari: [] });
  t.sonucAyarla('yeni_sezon');
  t.parcalar['#td-kira-pay'] = oge({ value: '0.5' });
  t.parcalar['#td-sahip-ekle'].dinle.click(); await bekle();
  assert.deepStrictEqual(t.cagri, [['ekle', 9, 0.5]]);
  assert.match(t.mesajlar[0], /yeni sezonda geçerli/);
  assert.strictEqual(t.degisim(1).bagla(1, 0.25), null);
  await t.degisim(1).bagla(3, 0.25);
  assert.deepStrictEqual(t.cagri[1], ['degistir', 1, 3, 0.25]);
});

test('kendi yerine cevirme kisi varken sorar, vazgecince eski deger doner', async () => {
  const t = kur({ yonetimTuru: 'icar', kiralar: [kira(1)], sezonKiralari: [] });
  const s = t.parcalar['#td-tur'];
  s.value = 'kendi_yeri'; s.dinle.change.call(s);
  assert.strictEqual(t.onaylar.length, 1);
  t.onaylar[0].hayir();
  assert.strictEqual(s.value, 'icar');
  assert.deepStrictEqual(t.cagri, []);
  s.value = 'musterek'; s.dinle.change.call(s); await bekle();
  assert.deepStrictEqual([t.onaylar.length, t.cagri], [1, [['yonetim', 'musterek']]]);
});

test('kendi yeri tarlada bu sezon odenmis sozlesme yine gorunur', () => {
  const t = kur({ yonetimTuru: 'kendi_yeri', kiralar: [], sezonKiralari: [kira(1, { odendi: true })] });
  assert.match(t.html, /Bu sezon: <strong>Kişi 1/);
  assert.ok(!/Henüz|Kişiyi ekle/.test(t.html));
});

test('kiraBilgisi: yalniz bu sezon, iptal haric; pay farki sezonKiralari', () => {
  const ctx = vm.createContext({ Object, Promise });
  vm.runInContext(oku('tarla-veri.js'), ctx);
  const satir = (m, sezon, ek = {}) => ({ hisse_orani: ek.oran ?? 1, kira_alani_da: 20, ozel_alan: false, kira_sozlesmeleri: { muhatap_id: m, sezon_id: sezon, iptal: !!ek.iptal, kira_odemeleri: ek.odeme ? [{ iptal: false }] : [{ iptal: true }] } });
  const alici = (m, o, ozel = null) => ({ muhatap_id: m, tur: 'kira', hisse_orani: o, ozel_alan_da: ozel });
  const b = JSON.parse(JSON.stringify(ctx.TarlaVeri.kiraBilgisi([alici(1, 0.5), alici(2, 1, 3)],
    [satir(1, 7, { odeme: true }), satir(2, 7), satir(5, 6), satir(6, 7, { iptal: true })], 7, 20)));
  assert.deepStrictEqual(b.kiralar.map((k) => [k.muhatap_id, k.alan_da, k.ozel, k.bu_sezon]), [[1, 10, false, false], [2, 3, true, true]]);
  assert.deepStrictEqual(b.sezonKiralari.map((k) => [k.muhatap_id, k.oran, k.odendi]), [[1, 1, true]]);
});
