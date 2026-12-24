// "Ayarlar ve listeler" ekrani ve sofor pasife alma (yalniz kayit yeri vt iken), sahte DOM ile.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const oku = (g) => fs.readFileSync(path.join(__dirname, '..', 'web', g), 'utf8');
const json = (x) => JSON.parse(JSON.stringify(x));
const bekle = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };

function oge(etiket) {
  const siniflar = new Set();
  const o = { etiket, children: [], style: {}, d: {}, textContent: '', className: '', disabled: false, value: '', checked: false,
    classList: { add: (s) => siniflar.add(s), remove: (s) => siniflar.delete(s), contains: (s) => siniflar.has(s) },
    setAttribute() {}, scrollIntoView() {}, appendChild(c) { o.children.push(c); return c; }, insertBefore(c) { o.children.unshift(c); return c; },
    addEventListener(t, f) { o.d[t] = f; }, click() { if (!o.disabled && o.d.click) o.d.click(); }, set innerHTML(v) { o.children = []; } };
  return o;
}
const hepsi = (o) => [o].concat(...o.children.map(hepsi));
const LISTELER = { ok: true,
  is_turleri: [{ is_turu: 'Ekim', girdi_gerekir: 'Evet', kisaltma: 'EK', kullanimda: true }, { is_turu: 'Çit', girdi_gerekir: 'Hayır', kisaltma: '', kullanimda: false }],
  is_hizlari: [{ is_turu: 'Ekim', alt_tur: '', dekar_saat: 25.5 }],
  ayarlar: { yonetici_eposta: 'y@ornek.test', gun_sonu_raporu: 'Evet', yenileme_saniye: '20' },
  tarla_ekleri: [{ tarla_id: 'T002', ad: 'Gizli tarla', aktif: 'Hayır', ic_not: '' }, { tarla_id: 'T001', ad: 'Notlu', aktif: 'Evet', ic_not: 'x' }] };

function kur({ dosya = 'js/uygulama/yonetici-listeler.js', cevap = () => ({ ok: true }), liste = () => LISTELER, vt = true } = {}) {
  const ekran = oge('div'), onaylar = [], gonderilen = [];
  let n = 0;
  const ctx = vm.createContext({ console, document: { createElement: oge, getElementById: () => ekran },
    Arayuz: { onayAc: (mesaj, evet) => onaylar.push({ mesaj, evet }), sayiStr: (x) => String(x).replace('.', ',') }, Kuyruk: { uuid: () => 'i' + (++n) },
    SoforGiris: { avatarEkle() {} },
    Api: { kayitVt: () => vt, get: async () => json(liste()), post: async (eylem, p) => { gonderilen.push([eylem, json(p)]); return cevap(eylem, p); } } });
  vm.runInContext(oku(dosya), ctx, { filename: dosya });
  const dugme = (m, i = 0) => hepsi(ekran).filter((o) => o.etiket === 'button' && o.textContent === m)[i];
  const alan = (etiket) => { const l = hepsi(ekran).find((o) => o.etiket === 'label' && (o.textContent === etiket || o.children.some((c) => c.textContent === etiket))); return l && l.children.find((c) => ['input', 'select', 'textarea'].includes(c.etiket)); };
  const metinler = () => hepsi(ekran).map((o) => o.textContent).filter(Boolean);
  return { ctx, ekran, onaylar, dugme, alan, metinler, gonderilen: () => gonderilen.splice(0), ac: async () => { (ctx.YoneticiListeler || ctx.YoneticiSoforler).ac(ekran); await bekle(); } };
}

test('is turleri: ekleme, duzenleme ve yalniz kullanilmayani silme tam eylemle gider', async () => {
  const o = kur();
  await o.ac();
  assert.ok(o.metinler().includes('EK · ürün seçilir') && o.metinler().includes('ürün seçilmez'));
  assert.strictEqual(hepsi(o.ekran).filter((x) => x.textContent === 'Sil').length, 2, 'Çit ve hiz satiri; Ekim islerde kullaniliyor');
  o.dugme('+ Yeni iş türü').click();
  o.alan('Ad').value = ' Çapa '; o.alan('Kısaltma (en fazla 6 harf)').value = 'ÇA'; o.alan('Bu işte ürün seçilir').checked = false;
  o.dugme('Kaydet').click(); await bekle();
  assert.deepStrictEqual(o.gonderilen(), [['is_turu_kaydet', { istemci_islem_id: 'i1', is_turu: 'Çapa', kisaltma: 'ÇA', girdi_gerekir: 'Hayır' }]]);
  o.dugme('Düzenle').click();
  assert.strictEqual(o.alan('Ad').readOnly, true);
  o.dugme('Kaydet').click(); await bekle();
  assert.deepStrictEqual(o.gonderilen(), [['is_turu_kaydet', { istemci_islem_id: 'i2', is_turu: 'Ekim', kisaltma: 'EK', girdi_gerekir: 'Evet' }]]);
  o.dugme('Sil').click();
  assert.deepStrictEqual(o.gonderilen(), []);
  assert.ok(o.onaylar[0].mesaj.includes('Çit'));
  o.onaylar[0].evet(); await bekle();
  assert.deepStrictEqual(o.gonderilen(), [['is_turu_kaydet', { istemci_islem_id: 'i3', is_turu: 'Çit', sil: true }]]);
});

test('is hizlari: virgullu sayi oldugu gibi gider; silme onay ister', async () => {
  const o = kur();
  await o.ac();
  assert.ok(o.metinler().some((m) => m.includes('25,5 dekar/saat')));
  o.dugme('+ Yeni hız').click();
  o.alan('İş türü').value = 'Ekim'; o.alan('Alt tür (yoksa boş bırak)').value = 'Mibzer'; o.alan('Saatte kaç dekar').value = '30,5';
  o.dugme('Kaydet').click(); await bekle();
  assert.deepStrictEqual(o.gonderilen(), [['is_hizi_kaydet', { istemci_islem_id: 'i1', is_turu: 'Ekim', alt_tur: 'Mibzer', dekar_saat: '30,5' }]]);
  o.dugme('Sil', 1).click(); o.onaylar[0].evet(); await bekle();
  assert.deepStrictEqual(o.gonderilen(), [['is_hizi_kaydet', { istemci_islem_id: 'i2', is_turu: 'Ekim', alt_tur: '', sil: true }]]);
});

test('ayarlar: yalniz degisenler gider; hata Turkce yazilir, dugme acilir, yazilanlar durur', async () => {
  let hata = 'deger_gecersiz';
  const o = kur({ cevap: (e, p) => (hata && p.anahtar === 'yakin_esik_saat' ? { ok: false, hata } : { ok: true }) });
  await o.ac();
  assert.strictEqual(o.alan('Rapor ve uyarıların gideceği e-posta').value, 'y@ornek.test');
  assert.strictEqual(o.alan('Gün sonu raporu gönderilsin').checked, true);
  assert.strictEqual(o.alan('Bakım uyarısı e-postayla gelsin').checked, false);
  o.dugme('Ayarları kaydet').click(); await bekle();
  assert.deepStrictEqual(o.gonderilen(), []);
  o.alan('Bakım uyarısı e-postayla gelsin').checked = true;
  const saat = o.alan('Bakıma kaç saat kala uyarılsın (boşsa 30)');
  saat.value = 'abc';
  o.dugme('Ayarları kaydet').click(); await bekle();
  assert.deepStrictEqual(o.gonderilen().map((g) => [g[1].anahtar, g[1].deger]), [['eposta_bildirimi', 'Evet'], ['yakin_esik_saat', 'abc']]);
  assert.ok(o.metinler().some((m) => m.includes('Bakıma kaç saat kala uyarılsın') && m.includes('geçerli değil')));
  assert.strictEqual(o.dugme('Ayarları kaydet').disabled, false);
  assert.strictEqual(saat.value, 'abc');
  hata = null; saat.value = '40';
  o.dugme('Ayarları kaydet').click(); await bekle();
  assert.deepStrictEqual(o.gonderilen().map((g) => g[1].anahtar), ['yakin_esik_saat'], 'kaydedilmis ayar yeniden gonderilmez');
});

test('haritada gizlenen tarla listelenir ve geri acilir; ag hatasinda dugme yeniden acilir', async () => {
  let kopuk = true;
  const o = kur({ cevap: () => { if (kopuk) throw new Error('ag'); return { ok: true }; } });
  await o.ac();
  assert.ok(o.metinler().includes('Gizli tarla') && !o.metinler().includes('Notlu'));
  o.dugme('Haritada göster').click(); await bekle();
  assert.ok(o.metinler().includes('Kaydedilemedi. İnternet bağlantını kontrol et.'));
  assert.strictEqual(o.dugme('Haritada göster').disabled, false);
  kopuk = false;
  o.dugme('Haritada göster').click(); await bekle();
  assert.deepStrictEqual(o.gonderilen().map((g) => [g[0], g[1].tarla_id, g[1].aktif]), [['tarla_ek', 'T002', 'Evet'], ['tarla_ek', 'T002', 'Evet']]);
});

test('liste alinamazsa tekrar denenir', async () => {
  let n = 0;
  const o = kur({ liste: () => (++n === 1 ? { ok: false, hata: 'sunucu_hatasi' } : LISTELER) });
  await o.ac();
  assert.ok(o.metinler().some((m) => m.includes('yüklenemedi')));
  o.dugme('Tekrar dene').click(); await bekle();
  assert.ok(o.dugme('+ Yeni iş türü'));
});

test('sofor pasife alinir ve geri alinir; kayit Sheet teyken bu dugmeler yok', async () => {
  const liste = () => ({ ok: true, soforler: [{ ad: 'Ali', telefon: '', foto: '', not: '' }], pasifler: ['Eski'] });
  const o = kur({ dosya: 'js/kullanicilar/yonetici-soforler.js', liste });
  await o.ac();
  o.dugme('Pasife al').click();
  assert.deepStrictEqual(o.gonderilen(), []);
  assert.ok(/Ali.*uygulamaya giremez/.test(o.onaylar[0].mesaj));
  o.onaylar[0].evet(); await bekle();
  o.dugme('Yeniden etkinleştir').click(); await bekle();
  assert.deepStrictEqual(o.gonderilen(), [['sofor_guncelle', { istemci_islem_id: 'i1', ad: 'Ali', aktif: 'Hayır' }], ['sofor_guncelle', { istemci_islem_id: 'i2', ad: 'Eski', aktif: 'Evet' }]]);
  const s = kur({ dosya: 'js/kullanicilar/yonetici-soforler.js', liste, vt: false });
  await s.ac();
  assert.ok(!s.dugme('Pasife al') && !s.dugme('Yeniden etkinleştir') && s.dugme('Kodu yenile'));
});

test('tarla karti: ic not kaydedilir, tarla onayla haritadan gizlenir; Sheet teyken bolum bos', async () => {
  const calistir = async (vt) => {
    const el = oge('div'), onaylar = [], gonderilen = [], degisen = [];
    const ctx = vm.createContext({ document: { createElement: oge }, Kuyruk: { uuid: () => 'k' }, Arayuz: { onayAc: (m, e) => onaylar.push({ m, e }) },
      Api: { kayitVt: () => vt, get: async () => ({ ok: true, tarla_ekleri: [{ tarla_id: 'T001', aktif: 'Evet', ic_not: 'taşlı' }] }), post: async (e, p) => { gonderilen.push([e, json(p)]); return { ok: true }; } } });
    vm.runInContext(oku('js/tarlalar/tarla-detay-not.js'), ctx);
    const B = { ctx: { tarla: { tarla_id: 'T001', ad: 'Dere' }, secenek: { toast() {}, tarlaDegisti: (id) => degisen.push(id) } }, bolum: () => el, kapat() { degisen.push('kapandi'); } };
    ctx.TarlaDetayNot.kur(B).notCiz(); await bekle();
    return { el, onaylar, gonderilen, degisen };
  };
  const o = await calistir(true), bul = (m) => hepsi(o.el).find((x) => x.etiket === 'button' && x.textContent === m), alan = hepsi(o.el).find((x) => x.etiket === 'textarea');
  assert.strictEqual(alan.value, 'taşlı');
  alan.value = 'taşlı, dikkat'; bul('Notu kaydet').click(); await bekle();
  bul('Haritadan gizle').click();
  assert.strictEqual(o.gonderilen.length, 1);
  o.onaylar[0].e(); await bekle();
  assert.deepStrictEqual(o.gonderilen, [['tarla_ek', { istemci_islem_id: 'k', tarla_id: 'T001', ic_not: 'taşlı, dikkat' }], ['tarla_ek', { istemci_islem_id: 'k', tarla_id: 'T001', aktif: 'Hayır' }]]);
  assert.deepStrictEqual(o.degisen, ['kapandi', 'T001']);
  assert.strictEqual((await calistir(false)).el.children.length, 0);
});
