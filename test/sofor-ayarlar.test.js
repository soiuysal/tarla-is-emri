// Sofor ayarlari ekrani ve ust menusu (sahte, kucuk bir DOM ile).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function oge(etiket) {
  const siniflar = new Set();
  const o = {
    etiket, children: [], style: {}, dinleyiciler: {}, textContent: '', className: '', value: '', disabled: false,
    classList: {
      add: (s) => siniflar.add(s),
      remove: (s) => siniflar.delete(s),
      contains: (s) => siniflar.has(s),
      toggle: (s, acik) => { if (acik === undefined ? !siniflar.has(s) : acik) siniflar.add(s); else siniflar.delete(s); }
    },
    setAttribute() {},
    appendChild(c) { o.children.push(c); return c; },
    insertBefore(c) { o.children.push(c); return c; },
    addEventListener(t, f) { o.dinleyiciler[t] = f; },
    contains: (x) => hepsi(o).includes(x),
    click() { if (o.dinleyiciler.click) o.dinleyiciler.click({ target: o }); },
    set innerHTML(v) { o.children = []; }
  };
  return o;
}

function hepsi(o) { return [o].concat(...o.children.map(hepsi)); }
const bekle = () => new Promise((r) => setImmediate(r));
const FOTO = 'data:image/jpeg;base64,AAAA';

const SOFOR_GIRIS = fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'kullanicilar', 'sofor-giris.js'), 'utf8');

test('avatar: yuklenen foto acilmazsa depodaki dosyaya, o da yoksa bas harfe duser', () => {
  const ctx = vm.createContext({ document: { createElement: oge } });
  vm.runInContext(SOFOR_GIRIS, ctx);
  const kap = oge('div');
  ctx.SoforGiris.avatarEkle(kap, 'Ali', FOTO);
  const img = kap.children[0];
  assert.strictEqual(img.src, FOTO);
  img.onerror();
  assert.strictEqual(img.src, 'img/soforler/ali.webp');
  img.onerror();
  assert.strictEqual(kap.children[1].textContent, 'A');
});

function kur({ ayarlarim, yanit, onbellek, mod = 'sofor' } = {}) {
  const sabit = {};
  ['ust-bar', 'profil-buton', 'profil-menu', 'profil-ayarlar', 'profil-makineler', 'profil-cikis', 'sofor-ayarlar-ekran'].forEach((id) => {
    sabit[id] = oge('div');
  });
  sabit['profil-buton'].classList.add('gizli');
  sabit['profil-menu'].classList.add('gizli');
  sabit['sofor-ayarlar-ekran'].classList.add('gizli');
  const gonderilen = [];
  const onaylar = [];
  let cikisSayisi = 0;
  let depo = onbellek ? { veri: { profiller: onbellek } } : null;
  let sira = 0;
  const ctx = vm.createContext({
    console,
    document: {
      createElement: (e) => (e === 'canvas'
        ? Object.assign(oge(e), { getContext: () => ({ fillRect() {}, drawImage() {} }), toDataURL: () => FOTO })
        : oge(e)),
      getElementById: (id) => sabit[id],
      addEventListener: () => {}
    },
    Image: function () {
      const img = {};
      Object.defineProperty(img, 'src', { set() { img.naturalWidth = 400; img.naturalHeight = 300; img.onload(); } });
      return img;
    },
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} },
    Depo: { oku: () => depo, kaydet: (k, veri) => { depo = { veri }; } },
    Oturum: { mod: () => mod, gecerliMi: () => true },
    Uygulama: { cikisYap: () => { cikisSayisi++; }, yetkisizse: () => false },
    Arayuz: { onayAc: (mesaj, evet) => onaylar.push({ mesaj, evet }) },
    Kuyruk: { uuid: () => 'islem-' + (++sira) },
    Api: {
      get: () => (ayarlarim === undefined ? Promise.resolve({ ok: true, ad: 'A', telefon: '555', foto: '' }) : ayarlarim()),
      post: (eylem, params) => {
        gonderilen.push(Object.assign({ eylem }, params));
        return yanit === undefined ? Promise.resolve({ ok: true }) : yanit();
      }
    }
  });
  ['kullanicilar/sofor-giris.js', 'kullanicilar/sofor-ayarlar.js'].forEach((f) => {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'js', f), 'utf8'), ctx, { filename: f });
  });
  const ekran = sabit['sofor-ayarlar-ekran'];
  const alan = (id) => hepsi(ekran).find((o) => o.id === id);
  const dugme = (metin) => hepsi(ekran).find((o) => o.etiket === 'button' && o.textContent === metin);
  const metinler = () => hepsi(ekran).map((o) => o.textContent).filter(Boolean);
  const duz = (x) => JSON.parse(JSON.stringify(x));
  ctx.SoforAyarlar.bagla();
  ctx.SoforAyarlar.ustGuncelle('A');
  return {
    sabit, ekran, alan, dugme, metinler, onaylar,
    gonderilen: () => duz(gonderilen),
    depo: () => duz(depo),
    cikis: () => cikisSayisi,
    ac: async () => { sabit['profil-ayarlar'].click(); await bekle(); }
  };
}

test('ust menu: soforde gorunur, menuden kullanici degistirilir', () => {
  const o = kur();
  assert.strictEqual(o.sabit['profil-buton'].classList.contains('gizli'), false);
  o.sabit['profil-buton'].click();
  assert.strictEqual(o.sabit['profil-menu'].classList.contains('gizli'), false);
  o.sabit['profil-cikis'].click();
  assert.strictEqual(o.cikis(), 1);
});

test('ust menu: yoneticide gorunmez', () => {
  const o = kur({ mod: 'yonetici' });
  assert.strictEqual(o.sabit['profil-buton'].classList.contains('gizli'), true);
});

test('telefon yuklenmeden kaydedilemez (bos alan numarayi silmesin)', async () => {
  const o = kur({ ayarlarim: () => new Promise(() => {}) });
  await o.ac();
  assert.strictEqual(o.dugme('Telefonu kaydet').disabled, true);
});

test('yuklenemezse ne yapilacagi yazar ve tekrar denenebilir', async () => {
  let n = 0;
  const o = kur({ ayarlarim: () => (++n === 1 ? Promise.reject(new Error('ag')) : Promise.resolve({ ok: true, telefon: '777', foto: '' })) });
  await o.ac();
  assert.ok(o.metinler().some((m) => m.includes('İnternet bağlantını kontrol et')));
  o.dugme('Tekrar dene').click();
  await bekle();
  assert.strictEqual(o.alan('ayar-telefon').value, '777');
});

test('telefon kaydi dogru istegi gonderir', async () => {
  const o = kur();
  await o.ac();
  assert.strictEqual(o.alan('ayar-telefon').value, '555');
  o.alan('ayar-telefon').value = '0532 000';
  o.dugme('Telefonu kaydet').click();
  await bekle();
  assert.deepStrictEqual(o.gonderilen(), [{ eylem: 'ayar_telefon', istemci_islem_id: 'islem-1', telefon: '0532 000' }]);
  assert.ok(o.metinler().includes('Kaydedildi'));
});

test('ayni olmayan ya da eksik yeni kod sunucuya gonderilmez', async () => {
  const o = kur();
  await o.ac();
  o.alan('ayar-eski-kod').value = '2468';
  o.alan('ayar-yeni-kod').value = '1111';
  o.alan('ayar-yeni-kod2').value = '1112';
  o.dugme('Kodu değiştir').click();
  assert.ok(o.metinler().includes('Yeni kodlar aynı değil.'));
  o.alan('ayar-yeni-kod').value = '11';
  o.alan('ayar-yeni-kod2').value = '11';
  o.dugme('Kodu değiştir').click();
  assert.ok(o.metinler().includes('Kodlar 4 rakam olmalı.'));
  assert.deepStrictEqual(o.gonderilen(), []);
});

test('kod degisince alanlar temizlenir; yanlis eski kodda ne oldugu yazar', async () => {
  let sonuc = { ok: false, hata: 'kod_yanlis' };
  const o = kur({ yanit: () => Promise.resolve(sonuc) });
  await o.ac();
  const doldur = () => {
    o.alan('ayar-eski-kod').value = '2468';
    o.alan('ayar-yeni-kod').value = '1111';
    o.alan('ayar-yeni-kod2').value = '1111';
    o.dugme('Kodu değiştir').click();
  };
  doldur();
  await bekle();
  assert.ok(o.metinler().includes('Şimdiki kod yanlış.'));
  sonuc = { ok: true };
  doldur();
  await bekle();
  assert.ok(o.metinler().includes('Kodun değişti'));
  assert.strictEqual(o.alan('ayar-eski-kod').value, '');
  assert.strictEqual(o.alan('ayar-yeni-kod').value, '');
  assert.deepStrictEqual(o.gonderilen()[1], { eylem: 'ayar_kod', istemci_islem_id: 'islem-2', eski_kod: '2468', yeni_kod: '1111' });
});

test('internet yokken kaydetme: mesaj gorunur ve dugme yeniden acilir', async () => {
  const o = kur({ yanit: () => Promise.reject(new Error('ag')) });
  await o.ac();
  o.dugme('Telefonu kaydet').click();
  await bekle();
  assert.ok(o.metinler().includes('Kaydedilemedi. İnternet bağlantını kontrol et.'));
  assert.strictEqual(o.dugme('Telefonu kaydet').disabled, false);
});

test('fotograf secilince kucultulup gonderilir ve profil onbellegine yazilir', async () => {
  const o = kur({ onbellek: [{ ad: 'A' }, { ad: 'B' }] });
  await o.ac();
  const dosya = o.alan('ayar-foto-dosya');
  dosya.files = [{}];
  dosya.dinleyiciler.change();
  await bekle();
  await bekle();
  assert.deepStrictEqual(o.gonderilen(), [{ eylem: 'ayar_foto', istemci_islem_id: 'islem-1', foto: FOTO }]);
  assert.deepStrictEqual(o.depo().veri.profiller, [{ ad: 'A', foto: FOTO }, { ad: 'B' }]);
});

test('fotograf kaldirma onay ister', async () => {
  const o = kur({ ayarlarim: () => Promise.resolve({ ok: true, telefon: '', foto: FOTO }) });
  await o.ac();
  o.dugme('Fotoğrafı kaldır').click();
  assert.deepStrictEqual(o.gonderilen(), []);
  o.onaylar[0].evet();
  await bekle();
  assert.deepStrictEqual(o.gonderilen(), [{ eylem: 'ayar_foto', istemci_islem_id: 'islem-1', foto: '' }]);
});

test('geri donunce ekran kapanir ve numara sayfada kalmaz', async () => {
  const o = kur();
  await o.ac();
  o.dugme('← Geri').click();
  assert.strictEqual(o.ekran.classList.contains('gizli'), true);
  assert.strictEqual(o.ekran.children.length, 0);
});
