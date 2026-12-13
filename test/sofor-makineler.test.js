// Soforun "Makineler" ekrani (sahte, kucuk bir DOM ile).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const oku = (g) => fs.readFileSync(path.join(__dirname, '..', 'web', g), 'utf8');

function oge(etiket) {
  const siniflar = new Set();
  const o = {
    etiket, children: [], dinleyiciler: {}, textContent: '', className: '', value: '', checked: false,
    classList: { add: (s) => siniflar.add(s), remove: (s) => siniflar.delete(s), contains: (s) => siniflar.has(s) },
    appendChild(c) { o.children.push(c); return c; },
    addEventListener(t, f) { o.dinleyiciler[t] = f; },
    click() { if (o.dinleyiciler.click) o.dinleyiciler.click(); },
    set innerHTML(v) { o.children = []; }
  };
  return o;
}

const hepsi = (o) => [o].concat(...o.children.map(hepsi));
const bekle = () => new Promise((r) => setImmediate(r));

const MAKINE = {
  makine_id: 'M001', ad: 'Mavi', tur: 'Traktör', marka: 'Ornek', model: '55', plaka: '17AA1', durum: 'Çalışıyor', sayac: 'saat',
  son_saat: 1000, son_saat_tarihi: '2026-12-01', muayene_bitis: '2027-03-12', sigorta_bitis: '', parca_kodlari: 'F-1', foto: '',
  servis: { ad: 'Usta A', tur: 'Usta', telefon: '0500 000 00 00' },
  yapilacaklar: [{ tur: 'bakim', plan_id: 'P0001', ad: 'Motor yağı', durum: 'geldi', kalan_saat: -5, kalan_gun: null, kalan_dekar: null, bitis: '' }],
  planlar: [{ plan_id: 'P0001', bakim_adi: 'Motor yağı', aralik_saat: 250, aralik_ay: '', aralik_dekar: '', ilk_saat: '', anlatim: true }],
  kayitlar: []
};

function kur({ onbellek, ag = true, makine = MAKINE } = {}) {
  const ekran = oge('div');
  const depo = onbellek ? { sofor_makineler: { veri: onbellek } } : {};
  const gonderilen = [];
  const ctx = vm.createContext({
    console,
    document: { createElement: oge, getElementById: () => ekran },
    Arayuz: { tarihStr: (s) => String(s).slice(0, 10), bugunIstanbul: () => '2026-12-12', toastGoster: () => {} },
    Depo: { oku: (k) => depo[k] || null, kaydet: (k, v) => { depo[k] = { veri: JSON.parse(JSON.stringify(v)) }; } },
    Kuyruk: { ekle: (eylem, p) => gonderilen.push(Object.assign({ eylem }, JSON.parse(JSON.stringify(p)))) },
    Uygulama: { yetkisizse: () => false },
    Api: { get: () => (ag ? Promise.resolve({ ok: true, makineler: [JSON.parse(JSON.stringify(makine))] }) : Promise.reject(new Error('ag'))) }
  });
  ['js/makineler/makine-yardimci.js', 'js/makineler/makine-secim.js', 'js/makineler/sofor-makineler.js'].forEach((f) => vm.runInContext(oku(f), ctx, { filename: f }));
  const metinler = () => hepsi(ekran).map((o) => o.textContent).filter(Boolean);
  const dugme = (metin) => hepsi(ekran).find((o) => o.etiket === 'button' && hepsi(o).some((x) => x.textContent === metin));
  const alan = (etiket) => hepsi(ekran).find((o) => o.etiket === 'label' && o.textContent === etiket).children[0];
  const tikla = async (metin) => { dugme(metin).click(); await bekle(); };
  const ac = async () => { ctx.SoforMakineler.ac(); await bekle(); };
  return { ekran, depo, gonderilen, metinler, dugme, alan, tikla, ac };
}

test('liste: makine, saati ve yapilacak is; kart: servisi ara, muayene, parca kodu', async () => {
  const t = kur();
  await t.ac();
  ['Mavi', '1.000 sa', 'Motor yağı: 5 saat gecikti'].forEach((m) => assert.ok(t.metinler().includes(m), m));
  await t.tikla('Mavi');
  ['Muayene geçerlilik tarihi: 2027-03-12', 'Yedek parça: F-1', 'Saat gir', 'Bakım gir', 'Nasıl yapılır?'].forEach((m) => assert.ok(t.metinler().includes(m), m));
  const ara = hepsi(t.ekran).find((o) => o.etiket === 'a');
  assert.strictEqual(ara.href, 'tel:05000000000');
  assert.strictEqual(ara.textContent, 'Servisi ara: Usta A');
});

test('internet yokken onbellekten acilir; onbellek de yoksa bunu soyler', async () => {
  const t = kur({ ag: false, onbellek: { ok: true, makineler: [MAKINE] } });
  await t.ac();
  assert.ok(t.metinler().includes('Mavi'));
  const bos = kur({ ag: false });
  await bos.ac();
  assert.ok(bos.metinler().includes('Makineler yüklenemedi. İnternet bağlantını kontrol et.'));
});

test('saat gir: kuyruga yazilir, kucuk sayi reddedilir, sicrama ikinci dokunus ister', async () => {
  const t = kur();
  await t.ac();
  await t.tikla('Mavi');
  await t.tikla('Saat gir');
  t.alan('Traktörün saati').value = '900';
  await t.tikla('Kaydet');
  assert.strictEqual(t.gonderilen.length, 0);
  t.alan('Traktörün saati').value = '9000';
  await t.tikla('Kaydet');
  assert.strictEqual(t.gonderilen.length, 0);
  await t.tikla('Kaydet');
  assert.deepStrictEqual(t.gonderilen, [{ eylem: 'saat_gir', makine_id: 'M001', saat: '9000', emin: true }]);
  assert.ok(t.metinler().includes('Son saat: 9.000 sa'));
  assert.strictEqual(t.depo.sofor_makineler.veri.makineler[0].son_saat, 9000);
});

test('bakim gir: secilen madde kuyruga yazilir, yapilacaklardan duser, gecmise eklenir', async () => {
  const t = kur();
  await t.ac();
  await t.tikla('Mavi');
  await t.tikla('Bakım gir');
  await t.tikla('Kaydet');
  assert.strictEqual(t.gonderilen.length, 0);
  assert.ok(t.metinler().includes('Bir bakım maddesi seç ya da yapılanları yaz.'));
  hepsi(t.ekran).find((o) => o.type === 'checkbox').checked = true;
  t.alan('Motor saati').value = '1010';
  await t.tikla('Kaydet');
  assert.deepStrictEqual(t.gonderilen, [{ eylem: 'bakim_kaydi_ekle', makine_id: 'M001', tarih: '2026-12-12', saat: '1010', plan_idler: ['P0001'], yapilanlar: '', yapan: 'Servis', emin: false }]);
  const m = t.depo.sofor_makineler.veri.makineler[0];
  assert.deepStrictEqual(m.yapilacaklar, []);
  assert.strictEqual(m.son_saat, 1010);
  assert.ok(t.metinler().includes('2026-12-12 · 1.010 sa · Servis'));
});
