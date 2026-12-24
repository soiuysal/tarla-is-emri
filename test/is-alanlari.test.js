// Is formlarinin ortak parcalari: alt tur listesi, Diger, girdi satirlari, makine fotograflari.
const test = require('node:test');
const assert = require('node:assert');
const A = require('../web/js/isler/is-alanlari.js');

const adet = (s, d) => s.split(d).length - 1;

test('toprak islemede alt tur listeden secilir ve zorunlu degildir', () => {
  const html = A.altTurHtml('Toprak işleme', '');
  assert.ok(html.includes('<select'));
  for (const ad of ['Pulluk', 'Çizel', 'Diskaro', 'Kültivatör', 'Tırmık', 'Merdane', 'Diğer (elle yaz)']) assert.ok(html.includes(ad), ad);
  assert.ok(html.includes('isteğe bağlı'));
  assert.ok(/data-f="alt"[^>]*gizli|gizli[^>]*data-f="alt-kutu"/.test(html), 'elle yazma kutusu kapali baslar');
});

test('listede olmayan eski alt tur elle yazilmis olarak acilir', () => {
  const html = A.altTurHtml('Toprak işleme', 'Dragon ile cizel');
  assert.ok(html.includes('value="Dragon ile cizel"'));
  assert.ok(!/gizli/.test(html));
});

test('farkli degerler (null): bos birakilirsa ayni kalir', () => {
  const html = A.altTurHtml('Toprak işleme', null);
  assert.ok(html.includes('farklı, boşsa aynı kalır'));
});

test('Diger: serbest ve zorunlu; baska turlerde serbest ve istege bagli', () => {
  const diger = A.altTurHtml('Diğer', '');
  assert.ok(diger.includes('Ne yapılacak?'));
  assert.ok(!diger.includes('<select'));
  const gubre = A.altTurHtml('Gübreleme', 'Üst gübre');
  assert.ok(gubre.includes('isteğe bağlı') && gubre.includes('value="Üst gübre"') && !gubre.includes('<select'));
  assert.strictEqual(A.altTurEksik('Diğer', '  '), true);
  assert.strictEqual(A.altTurEksik('Diğer', 'Saha ziyareti'), false);
  assert.strictEqual(A.altTurEksik('Hasat', ''), false);
});

test('girdi: istenen kadar satir acik, en cok 6', () => {
  const html = A.girdilerHtml(['DAP'], []);
  assert.strictEqual(adet(html, 'data-girdi="'), 6);
  assert.strictEqual(adet(html, 'secim-girdi gizli'), 5);
  assert.ok(html.includes('+ Girdi ekle'));
  const uc = A.girdilerHtml(['DAP'], [{ ad: 'DAP', doz: '2' }, { ad: 'DAP', doz: '' }, { ad: 'Eski', doz: '', farkli: true }]);
  assert.strictEqual(adet(uc, 'secim-girdi gizli'), 3);
  assert.ok(uc.includes('value="2"') && uc.includes('tarlaya göre'));
  assert.ok(uc.includes('<option selected>Eski</option>'), 'pasif urun listede kalir');
});

test('urun adi HTML olarak kacirilir', () => {
  assert.ok(A.girdilerHtml(['<b>'], []).includes('&lt;b&gt;'));
});

test('ilaclamada alt tur sorulmaz, urunlerin kategorisinden yazilir', () => {
  assert.strictEqual(A.altTurHtml('İlaçlama', ''), '');
  const urunler = [{ ad: 'Enforcer', kategori: 'Herbisit' }, { ad: 'Defi', kategori: 'Herbisit' }, { ad: 'Znp', kategori: 'Yaprak gübresi' }, { ad: 'Adsız' }];
  const sec = (...adlar) => adlar.map((ad) => ({ ad, doz: '' }));
  assert.strictEqual(A.urundenAlt(sec('Enforcer', 'Defi'), urunler), 'Herbisit');
  assert.strictEqual(A.urundenAlt(sec('Enforcer', 'Znp', 'Adsız', 'Yok'), urunler), 'Herbisit + Yaprak gübresi');
  assert.strictEqual(A.urundenAlt([], urunler), '');
  assert.ok(A.urundenAlt(sec('a', 'b'), [{ ad: 'a', kategori: 'x'.repeat(40) }, { ad: 'b', kategori: 'y'.repeat(40) }]).length <= 60);
});
