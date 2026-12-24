// Yoneticinin "Soforler" ekrani (sahte, kucuk bir DOM ile).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const oku = (g) => fs.readFileSync(path.join(__dirname, '..', 'web', g), 'utf8');

function oge(etiket) {
  const siniflar = new Set();
  const o = {
    etiket, children: [], style: {}, dinleyiciler: {}, textContent: '', className: '', disabled: false, value: '',
    classList: { add: (s) => siniflar.add(s), remove: (s) => siniflar.delete(s), contains: (s) => siniflar.has(s) },
    setAttribute() {},
    appendChild(c) { o.children.push(c); return c; },
    insertBefore(c) { o.children.push(c); return c; },
    addEventListener(t, f) { o.dinleyiciler[t] = f; },
    click() { if (o.dinleyiciler.click) o.dinleyiciler.click(); },
    set innerHTML(v) { o.children = []; }
  };
  return o;
}

const hepsi = (o) => [o].concat(...o.children.map(hepsi));
const bekle = () => new Promise((r) => setImmediate(r));
const IKI = { ok: true, soforler: [{ ad: 'Ali', telefon: '+90 (500) 000', foto: '', not: 'Ehliyet C' }, { ad: 'Veli', telefon: '', foto: '', not: '' }] };

function kur({ liste, yenile } = {}) {
  const ekran = oge('div');
  ekran.classList.add('gizli');
  const onaylar = [];
  const gonderilen = [];
  const ctx = vm.createContext({
    console,
    document: { createElement: oge, getElementById: () => ekran },
    Arayuz: { onayAc: (mesaj, evet) => onaylar.push({ mesaj, evet }) },
    Kuyruk: { uuid: () => 'islem-1' },
    Api: {
      kayitVt: () => false,
      get: () => (liste ? liste() : Promise.resolve(IKI)),
      post: (eylem, params) => {
        gonderilen.push(Object.assign({ eylem }, params));
        return yenile ? yenile() : Promise.resolve({ ok: true, kod: '4321' });
      }
    }
  });
  ['js/kullanicilar/sofor-giris.js', 'js/kullanicilar/yonetici-soforler.js'].forEach((f) => vm.runInContext(oku(f), ctx, { filename: f }));
  const metinler = () => hepsi(ekran).map((o) => o.textContent).filter(Boolean);
  const dugmeler = (metin) => hepsi(ekran).filter((o) => o.etiket === 'button' && o.textContent === metin);
  return {
    ctx, ekran, onaylar, metinler, dugmeler,
    gonderilen: () => JSON.parse(JSON.stringify(gonderilen)),
    ac: async () => { ctx.YoneticiSoforler.ac(); await bekle(); }
  };
}

test('her sofor icin ad, aranabilir telefon ve kod yenile dugmesi gorunur', async () => {
  const o = kur();
  await o.ac();
  assert.ok(o.metinler().includes('Ali'));
  assert.ok(o.metinler().includes('Telefon girilmemiş'));
  assert.strictEqual(hepsi(o.ekran).find((x) => x.etiket === 'a').href, 'tel:+90500000');
  assert.strictEqual(o.dugmeler('Kodu yenile').length, 2);
});

test('kod yenileme onay ister, sonra yeni kodu gosterir', async () => {
  const o = kur();
  await o.ac();
  o.dugmeler('Kodu yenile')[1].click();
  assert.deepStrictEqual(o.gonderilen(), []);
  assert.ok(o.onaylar[0].mesaj.includes('Veli'));
  o.onaylar[0].evet();
  await bekle();
  assert.deepStrictEqual(o.gonderilen(), [{ eylem: 'sofor_kod_yenile', istemci_islem_id: 'islem-1', ad: 'Veli' }]);
  assert.ok(o.metinler().some((m) => m.includes('Yeni kod: 4321')));
});

test('kod yenilenemezse bunu yazar ve dugme yeniden acilir', async () => {
  const o = kur({ yenile: () => Promise.reject(new Error('ag')) });
  await o.ac();
  o.dugmeler('Kodu yenile')[0].click();
  o.onaylar[0].evet();
  await bekle();
  assert.ok(o.metinler().includes('Kod yenilenemedi. İnternet bağlantını kontrol et.'));
  assert.strictEqual(o.dugmeler('Kodu yenile')[0].disabled, false);
});

test('liste yuklenemezse tekrar denenebilir; bossa ne yapilacagi yazar', async () => {
  let n = 0;
  const o = kur({ liste: () => (++n === 1 ? Promise.reject(new Error('ag')) : Promise.resolve({ ok: true, soforler: [] })) });
  await o.ac();
  assert.ok(o.metinler().some((m) => m.includes('Şoförler yüklenemedi')));
  o.dugmeler('Tekrar dene')[0].click();
  await bekle();
  assert.ok(o.metinler().some((m) => m.includes('Kayıtlı ekip arkadaşı yok')));
});

// Formdaki alanlar: sirayla ad, telefon, not.
const alanlar = (o) => hepsi(o.ekran).filter((x) => x.etiket === 'input' || x.etiket === 'textarea');

test('yeni ekip arkadasi: form acilir, sofor_ekle gonderilir, kod gosterilir', async () => {
  const o = kur();
  await o.ac();
  o.dugmeler('+ Yeni ekip arkadaşı')[0].click();
  const [ad, tel, not] = alanlar(o);
  ad.value = 'Yeni Usta'; tel.value = '0555 1'; not.value = 'Not 1';
  o.dugmeler('Ekle')[0].click();
  await bekle();
  await bekle();
  assert.deepStrictEqual(o.gonderilen(), [{ eylem: 'sofor_ekle', istemci_islem_id: 'islem-1', ad: 'Yeni Usta', telefon: '0555 1', not: 'Not 1' }]);
  assert.ok(o.metinler().some((m) => m.includes('Kodu: 4321')));
});

test('bilgileri guncelle: ad degismez, sofor_guncelle gonderilir; notu kartta gorunur', async () => {
  const o = kur({ yenile: () => Promise.resolve({ ok: true }) });
  await o.ac();
  assert.ok(o.metinler().includes('Not: Ehliyet C'));
  o.dugmeler('Bilgileri güncelle')[0].click();
  const [ad, tel, not] = alanlar(o);
  assert.strictEqual(ad.readOnly, true);
  assert.strictEqual(not.value, 'Ehliyet C');
  tel.value = '0532 9';
  o.dugmeler('Kaydet')[0].click();
  await bekle();
  await bekle(); // kayıttan sonra liste yeniden yüklenir
  assert.deepStrictEqual(o.gonderilen(), [{ eylem: 'sofor_guncelle', istemci_islem_id: 'islem-1', ad: 'Ali', telefon: '0532 9', not: 'Ehliyet C' }]);
  assert.ok(o.metinler().includes('Bilgiler kaydedildi.'));
});

test('kayit hatasinda Turkce mesaj yazar ve dugme yeniden acilir', async () => {
  const o = kur({ yenile: () => Promise.resolve({ ok: false, hata: 'ad_kullanimda' }) });
  await o.ac();
  o.dugmeler('+ Yeni ekip arkadaşı')[0].click();
  o.dugmeler('Ekle')[0].click();
  await bekle();
  assert.ok(o.metinler().includes('Bu isimde bir ekip arkadaşı zaten var.'));
  assert.strictEqual(o.dugmeler('Ekle')[0].disabled, false);
});

test('geri donunce ekran kapanir ve numaralar sayfada kalmaz', async () => {
  const o = kur();
  await o.ac();
  o.dugmeler('← Geri')[0].click();
  assert.strictEqual(o.ekran.classList.contains('gizli'), true);
  assert.strictEqual(o.ekran.children.length, 0);
});

test('yonetici ekrani sofor paketine girmez (gerektiginde yuklenir)', () => {
  assert.ok(!oku('index.html').includes('yonetici-soforler'));
  assert.ok(!oku('sw.js').includes('yonetici-soforler'));
});

test('kabuk kutusunda acilinca ust duzeyde Geri ve baslik yok; kutusuz acilis eskisi gibi', async () => {
  const o = kur();
  const kutu = oge('div');
  o.ctx.YoneticiSoforler.ac(kutu);
  await bekle();
  const kutudakiler = hepsi(kutu);
  assert.ok(!kutudakiler.some((x) => x.etiket === 'button' && x.textContent === '← Geri'));
  assert.ok(!kutudakiler.some((x) => x.etiket === 'h2'));
  assert.ok(kutudakiler.some((x) => x.etiket === 'button' && x.textContent === '+ Yeni ekip arkadaşı'));
  assert.deepStrictEqual(o.dugmeler('← Geri'), []);
  await o.ac();
  assert.strictEqual(o.dugmeler('← Geri').length, 1);
});
