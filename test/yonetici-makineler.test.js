// Yoneticinin "Makineler" ekrani (sahte, kucuk bir DOM ile).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const oku = (g) => fs.readFileSync(path.join(__dirname, '..', 'web', g), 'utf8');

function oge(etiket) {
  const siniflar = new Set();
  const o = {
    etiket, children: [], style: {}, dinleyiciler: {}, textContent: '', className: '', disabled: false, value: '', checked: false,
    classList: { add: (s) => siniflar.add(s), remove: (s) => siniflar.delete(s), contains: (s) => siniflar.has(s) },
    setAttribute() {},
    appendChild(c) { o.children.push(c); return c; },
    addEventListener(t, f) { o.dinleyiciler[t] = f; },
    click() { if (!o.disabled && o.dinleyiciler.click) o.dinleyiciler.click(); },
    degistir(v) { o.value = v; if (o.dinleyiciler.change) o.dinleyiciler.change(); },
    set innerHTML(v) { o.children = []; },
    getContext: () => ({ fillRect() {}, drawImage() {} }),
    toDataURL: () => 'data:image/jpeg;base64,' + o.width + 'x' + o.height
  };
  return o;
}

const hepsi = (o) => [o].concat(...o.children.map(hepsi));
const bekle = () => new Promise((r) => setImmediate(r));

const LISTE = {
  ok: true,
  makineler: [{ makine_id: 'M001', ad: 'Mavi', tur: 'Traktör', marka: 'Ornek', model: '55', durum: 'Çalışıyor', sayac: 'saat', son_saat: 1000, son_saat_tarihi: '2026-12-01', aktif: 'Evet' }],
  servisler: [{ servis_id: 'S001', ad: 'Usta A', tur: 'Usta', telefon: '0500 000 00 00', sofor_gorebilir: 'Evet', not: '' }],
  ekipman_turleri: ['Pulluk']
};
const DETAY = {
  ok: true,
  makine: { makine_id: 'M001', ad: 'Mavi', tur: 'Traktör', sayac: 'saat', durum: 'Çalışıyor', aktif: 'Evet', kitapcik_dosya_id: '' },
  okumalar: [{ okuma_id: 'O00001', zaman: '2026-12-01T10:00:00', saat: 1000, giren: 'Y', kaynak: 'elle', gecersiz: false }],
  planlar: [{ plan_id: 'P0001', bakim_adi: 'Motor yağı', aralik_saat: 250, aralik_ay: '', aralik_dekar: '', ilk_saat: '', kaynak: 'Kitapçık s. 84', onayli: false, aktif: true }],
  kayitlar: []
};

function kur({ liste = LISTE, detay = DETAY, post } = {}) {
  const ekran = oge('div');
  const onaylar = [];
  const gonderilen = [];
  let no = 0;
  const ctx = vm.createContext({
    console,
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    Image: class { set src(v) { this.naturalWidth = 4000; this.naturalHeight = 3000; setImmediate(() => this.onload()); } },
    FileReader: class { readAsDataURL(d) { this.result = 'data:' + d.type + ';base64,UERG'; setImmediate(() => this.onload()); } },
    document: { createElement: oge, getElementById: () => ekran },
    Arayuz: {
      onayAc: (mesaj, evet) => onaylar.push({ mesaj, evet }),
      toastGoster: () => {},
      tarihStr: (s) => String(s).slice(0, 10)
    },
    Kuyruk: { uuid: () => 'islem-' + (++no) },
    Api: {
      get: (eylem) => Promise.resolve(eylem === 'makine_detay' ? detay : liste),
      post: (eylem, params) => {
        gonderilen.push(Object.assign({ eylem }, params));
        return post ? post(eylem, params, gonderilen.length) : Promise.resolve({ ok: true });
      }
    }
  });
  ['js/makine-yardimci.js', 'js/yonetici-makineler.js'].forEach((f) => vm.runInContext(oku(f), ctx, { filename: f }));
  const metinler = () => hepsi(ekran).map((o) => o.textContent).filter(Boolean);
  const dugme = (metin) => hepsi(ekran).find((o) => o.etiket === 'button' && o.textContent === metin);
  const alan = (etiket) => hepsi(ekran).find((o) => o.etiket === 'label' && o.textContent === etiket).children[0];
  const tikla = async (metin) => { dugme(metin).click(); await bekle(); };
  return { ctx, ekran, onaylar, gonderilen, metinler, dugme, alan, tikla, ac: async () => { ctx.YoneticiMakineler.ac(); await bekle(); } };
}

test('liste gruplari ve bos durum', async () => {
  const dolu = kur();
  await dolu.ac();
  ['Makineler', 'Traktörler', 'Mavi', 'Çalışıyor', '1.000 sa'].forEach((m) => assert.ok(dolu.metinler().includes(m), m));
  const bos = kur({ liste: { ok: true, makineler: [], servisler: [], ekipman_turleri: [] } });
  await bos.ac();
  assert.ok(bos.metinler().includes('Henüz makine yok. “Makine ekle” ile başla.'));
});

test('makine ekle formu makine_kaydet gonderir, kaydederken dugme kapali', async () => {
  let bitir;
  const t = kur({ post: () => new Promise((r) => { bitir = r; }) });
  await t.ac();
  await t.tikla('Makine ekle');
  t.alan('Ad').value = 'Kirmizi';
  t.alan('Marka').value = 'Ornek';
  t.alan('Şu anki saat').value = '1200';
  await t.tikla('Kaydet');
  assert.strictEqual(t.dugme('Kaydet').disabled, true);
  await t.tikla('Kaydet');
  assert.strictEqual(t.gonderilen.length, 1);
  const p = t.gonderilen[0];
  assert.strictEqual(p.eylem, 'makine_kaydet');
  assert.deepStrictEqual([p.ad, p.tur, p.marka, p.ilk_saat, p.sayac, p.durum], ['Kirmizi', 'Traktör', 'Ornek', '1200', 'saat', 'Çalışıyor']);
  assert.ok(p.istemci_islem_id);
  bitir({ ok: true, makine_id: 'M002' });
  await bekle();
  // Yeni makinenin kartina gecilir: fotograf ve ruhsat hemen eklenebilsin.
  assert.ok(t.dugme('Fotoğraf ekle'));
});

test('hata kodu turkce gosterilir', async () => {
  const t = kur({ post: () => Promise.resolve({ ok: false, hata: 'ad_mevcut' }) });
  await t.ac();
  await t.tikla('Makine ekle');
  await t.tikla('Kaydet');
  assert.ok(t.metinler().includes('Bu adla bir kayıt zaten var.'));
  assert.strictEqual(t.dugme('Kaydet').disabled, false);
});

test('saat sicramasi onay ister ve emin ile tekrar gonderir', async () => {
  const t = kur({ post: (e, p, n) => Promise.resolve(n === 1 ? { ok: false, hata: 'saat_sicrama' } : { ok: true }) });
  await t.ac();
  await t.tikla('Mavi');
  await t.tikla('Saat gir');
  t.alan('Motor saati').value = '5000';
  await t.tikla('Kaydet');
  assert.strictEqual(t.onaylar.length, 1);
  t.onaylar[0].evet();
  await bekle();
  assert.strictEqual(t.gonderilen[1].emin, true);
  assert.strictEqual(t.gonderilen[1].saat, '5000');
  assert.notStrictEqual(t.gonderilen[1].istemci_islem_id, t.gonderilen[0].istemci_islem_id);
});

test('onay bekleyen plan maddesi onaylanir', async () => {
  const t = kur();
  await t.ac();
  await t.tikla('Mavi');
  assert.ok(t.metinler().includes('Onay bekliyor'));
  await t.tikla('Onayla');
  assert.strictEqual(t.gonderilen[0].eylem, 'bakim_plani_kaydet');
  assert.strictEqual(t.gonderilen[0].plan_id, 'P0001');
  assert.strictEqual(t.gonderilen[0].onayla, true);
});

test('bakim gir: yalniz onayli maddeler secilebilir', async () => {
  const detay = Object.assign({}, DETAY, { planlar: DETAY.planlar.concat([{ plan_id: 'P0002', bakim_adi: 'Filtre', aralik_saat: 500, onayli: true, aktif: true }]) });
  const t = kur({ detay });
  await t.ac();
  await t.tikla('Mavi');
  await t.tikla('Bakım gir');
  const kutular = hepsi(t.ekran).filter((o) => o.type === 'checkbox');
  assert.strictEqual(kutular.length, 1);
  kutular[0].checked = true;
  await t.tikla('Kaydet');
  assert.strictEqual(t.gonderilen[0].eylem, 'bakim_kaydi_ekle');
  assert.deepStrictEqual(Array.from(t.gonderilen[0].plan_idler), ['P0002']);
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(t.gonderilen[0].tarih));
});

test('servisler: numara ve gorunurluk', async () => {
  const t = kur();
  await t.ac();
  await t.tikla('Servisler');
  assert.ok(t.metinler().includes('Şoförler görebilir'));
  await t.tikla('Düzenle');
  await t.tikla('Kaydet');
  assert.strictEqual(t.gonderilen[0].eylem, 'servis_kaydet');
  assert.strictEqual(t.gonderilen[0].servis_id, 'S001');
  assert.strictEqual(t.gonderilen[0].sofor_gorebilir, 'Evet');
});

test('yeni ekran basa kayar; ekipman turu yalniz ekipmanda gorunur', async () => {
  const t = kur();
  await t.ac();
  t.ekran.scrollTop = 400;
  await t.tikla('Makine ekle');
  assert.strictEqual(t.ekran.scrollTop, 0);
  const etiket = hepsi(t.ekran).find((o) => o.etiket === 'label' && o.textContent === 'Ekipman türü');
  assert.strictEqual(etiket.classList.contains('gizli'), true);
  t.alan('Tür').degistir('Ekipman');
  assert.strictEqual(etiket.classList.contains('gizli'), false);
  assert.strictEqual(t.alan('Bakım takibi').value, 'dekar');
  const saat = hepsi(t.ekran).find((o) => o.etiket === 'label' && o.textContent === 'Şu anki saat');
  assert.strictEqual(saat.classList.contains('gizli'), true);
  t.alan('Bakım takibi').degistir('saat');
  assert.strictEqual(saat.classList.contains('gizli'), false);
});

const dosyaSec = async (t, kabul, dosya) => {
  const g = hepsi(t.ekran).find((o) => o.etiket === 'input' && o.type === 'file' && o.accept === kabul);
  g.files = [dosya];
  g.degistir('x');
  await bekle(); await bekle(); await bekle();
};

test('profil fotografi kucultulup gonderilir', async () => {
  const t = kur();
  await t.ac();
  await t.tikla('Mavi');
  await dosyaSec(t, 'image/*', { type: 'image/png', size: 9e6 });
  const p = t.gonderilen[0];
  assert.deepStrictEqual([p.eylem, p.makine_id, p.foto], ['makine_foto', 'M001', 'data:image/jpeg;base64,320x240']);
  assert.ok(p.istemci_islem_id);
});

test('fotograf listede ve kartta gorunur, kaldirmak onay ister', async () => {
  const foto = 'data:image/jpeg;base64,AAAA';
  const liste = Object.assign({}, LISTE, { makineler: [Object.assign({}, LISTE.makineler[0], { foto })] });
  const detay = Object.assign({}, DETAY, { makine: Object.assign({}, DETAY.makine, { foto }) });
  const t = kur({ liste, detay });
  await t.ac();
  const gorsel = () => hepsi(t.ekran).find((o) => o.etiket === 'img');
  assert.strictEqual(gorsel().src, foto);
  await t.tikla('Mavi');
  assert.strictEqual(gorsel().src, foto);
  assert.ok(t.dugme('Fotoğrafı değiştir'));
  await t.tikla('Fotoğrafı kaldır');
  assert.strictEqual(t.gonderilen.length, 0);
  t.onaylar[0].evet();
  assert.deepStrictEqual([t.gonderilen[0].eylem, t.gonderilen[0].foto], ['makine_foto', '']);
});

test('ruhsat: pdf oldugu gibi, resim kucultulerek gider; buyuk pdf gonderilmez', async () => {
  const kabul = 'image/*,application/pdf';
  const pdf = kur();
  await pdf.ac();
  await pdf.tikla('Mavi');
  await dosyaSec(pdf, kabul, { type: 'application/pdf', size: 6e6 });
  assert.strictEqual(pdf.gonderilen.length, 0);
  assert.ok(pdf.metinler().includes('Dosya çok büyük (en çok 5 MB).'));
  await dosyaSec(pdf, kabul, { type: 'application/pdf', size: 1000 });
  assert.deepStrictEqual([pdf.gonderilen[0].eylem, pdf.gonderilen[0].dosya], ['makine_ruhsat', 'data:application/pdf;base64,UERG']);

  const resim = kur();
  await resim.ac();
  await resim.tikla('Mavi');
  await dosyaSec(resim, kabul, { type: 'image/heic', size: 9e6 });
  assert.strictEqual(resim.gonderilen[0].dosya, 'data:image/jpeg;base64,2000x1500');
});

test('ruhsat baglantisi gorunur; ekipmanda ruhsat bolumu yok', async () => {
  const detay = Object.assign({}, DETAY, { makine: Object.assign({}, DETAY.makine, { ruhsat_dosya_id: 'abc' }) });
  const t = kur({ detay });
  await t.ac();
  await t.tikla('Mavi');
  const a = hepsi(t.ekran).find((o) => o.etiket === 'a' && o.textContent === 'Ruhsatı aç');
  assert.strictEqual(a.href, 'https://drive.google.com/file/d/abc/view');
  const ekipman = kur({ detay: Object.assign({}, DETAY, { makine: Object.assign({}, DETAY.makine, { tur: 'Ekipman' }) }) });
  await ekipman.ac();
  await ekipman.tikla('Mavi');
  assert.ok(!ekipman.metinler().includes('Ruhsat'));
});
