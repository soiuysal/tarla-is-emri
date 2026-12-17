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
    nitelikler: {},
    setAttribute(k, v) { o.nitelikler[k] = String(v); },
    removeAttribute(k) { delete o.nitelikler[k]; },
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

function kur({ liste = LISTE, detay = DETAY, post, get } = {}) {
  const ekran = oge('div');
  const rozetler = []; // menudeki Makineler satirinin sayisi (Kabuk.rozetAyarla)
  const onaylar = [];
  const gonderilen = [];
  let no = 0;
  const ctx = vm.createContext({
    console,
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    Image: class { set src(v) { this.naturalWidth = 4000; this.naturalHeight = 3000; setImmediate(() => this.onload()); } },
    FileReader: class { readAsDataURL(d) { this.result = 'data:' + d.type + ';base64,UERG'; setImmediate(() => this.onload()); } },
    document: { createElement: oge, getElementById: () => ekran },
    Kabuk: { rozetAyarla: (kod, sayi) => rozetler.push([kod, sayi]) },
    Arayuz: {
      onayAc: (mesaj, evet) => onaylar.push({ mesaj, evet }),
      toastGoster: () => {},
      tarihStr: (s) => String(s).slice(0, 10)
    },
    Kuyruk: { uuid: () => 'islem-' + (++no) },
    Api: {
      get: (eylem, params) => {
        if (get && get[eylem]) return Promise.resolve(get[eylem](params));
        return Promise.resolve(eylem === 'makine_detay' ? detay : liste);
      },
      post: (eylem, params) => {
        gonderilen.push(Object.assign({ eylem }, params));
        return post ? post(eylem, params, gonderilen.length) : Promise.resolve({ ok: true });
      }
    }
  });
  ['js/makineler/makine-yardimci.js', 'js/makineler/yonetici-makine-liste.js', 'js/makineler/yonetici-makine-detay.js',
    'js/makineler/yonetici-makine-bakim.js', 'js/makineler/yonetici-makineler.js'].forEach((f) => vm.runInContext(oku(f), ctx, { filename: f }));
  const metinler = () => hepsi(ekran).map((o) => o.textContent).filter(Boolean);
  const dugme = (metin) => hepsi(ekran).find((o) => o.etiket === 'button' && hepsi(o).some((x) => x.textContent === metin));
  const alan = (etiket) => hepsi(ekran).find((o) => o.etiket === 'label' && o.textContent === etiket).children[0];
  const tikla = async (metin) => { dugme(metin).click(); await bekle(); };
  const sonRozet = () => (rozetler.length ? rozetler[rozetler.length - 1] : null);
  return { ctx, ekran, sonRozet, onaylar, gonderilen, metinler, dugme, alan, tikla, ac: async () => { ctx.YoneticiMakineler.ac(); await bekle(); } };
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

test('liste satiri: solda foto ya da bas harf, sagda bilgiler; satirin tamami dokunulur', async () => {
  const foto = 'data:image/jpeg;base64,AAAA';
  const liste = Object.assign({}, LISTE, { makineler: [
    Object.assign({}, LISTE.makineler[0], { foto }),
    Object.assign({}, LISTE.makineler[0], { makine_id: 'M002', ad: 'ince pulluk', tur: 'Ekipman', sayac: 'dekar', foto: '' })
  ] });
  const t = kur({ liste });
  await t.ac();
  const satirlar = hepsi(t.ekran).filter((o) => o.etiket === 'button' && o.className.includes('makine-oge'));
  assert.strictEqual(satirlar.length, 2);
  assert.strictEqual(satirlar[0].children[0].etiket, 'img');
  assert.strictEqual(satirlar[0].children[0].src, foto);
  assert.strictEqual(satirlar[1].children[0].textContent, 'İ');
  assert.ok(hepsi(satirlar[0].children[1]).some((o) => o.textContent === '1.000 sa'));
  satirlar[0].click();
  await bekle();
  assert.ok(t.dugme('Düzenle'));
});

const YAKLASAN = [
  { makine_id: 'M001', tur: 'bakim', plan_id: 'P0001', ad: 'Motor yağı', durum: 'geldi', kalan_saat: -12, kalan_gun: null, aralik_saat: 250, aralik_ay: '', bitis: '' },
  { makine_id: 'M001', tur: 'sigorta', plan_id: '', ad: 'Sigorta', durum: 'yaklasiyor', kalan_saat: null, kalan_gun: 18, bitis: '2026-12-29' },
  { makine_id: 'M001', tur: 'bakim', plan_id: 'P0002', ad: 'Hidrolik', durum: 'sonra', kalan_saat: 150, kalan_gun: 90, aralik_saat: 500, aralik_ay: 12, bitis: '' },
  { makine_id: 'M001', tur: 'bakim', plan_id: 'P0003', ad: 'Gres', durum: 'bilinmiyor', kalan_saat: null, kalan_gun: null, aralik_saat: '', aralik_ay: 3, bitis: '' }
];
const BAKIMLI = Object.assign({}, LISTE, { yaklasanlar: YAKLASAN });
const PLANLI = Object.assign({}, DETAY, { planlar: [
  { plan_id: 'P0001', bakim_adi: 'Motor yağı', aralik_saat: 250, onayli: true, aktif: true },
  { plan_id: 'P0002', bakim_adi: 'Hidrolik', aralik_saat: 500, onayli: true, aktif: true }
] });

test('bakim sekmesi: her satir yapilacak is; basliklar, nedeni ve rozet', async () => {
  const t = kur({ liste: BAKIMLI });
  await t.ac();
  ['Bakım (2)', 'Şimdi yapılmalı', 'Yakında', 'Bilgi eksik', 'Motor yağı', 'Mavi', '12 saat gecikti', 'Her 250 saatte',
    'Sigorta yenilenecek', '18 gün kaldı (2026-12-29)', 'Bu bakımı en son ne zaman yaptırdın? Gir.'].forEach((m) => assert.ok(t.metinler().includes(m), m));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(t.sonRozet())), ['makineler', 2]);
  // Daha sonrakiler kapali gelir.
  assert.ok(!t.metinler().includes('Hidrolik'));
  await t.tikla('Daha sonra (1) ▸');
  assert.ok(t.metinler().includes('Hidrolik'));
  assert.ok(t.metinler().includes('150 saat kaldı · 90 gün kaldı'));
  await t.tikla('Motor yağı');
  assert.ok(t.dugme('Düzenle'));
  await t.tikla('← Geri');
  assert.ok(t.metinler().includes('Şimdi yapılmalı'));
});

test('yapildi kaydet: bakim formu o madde isaretli acilir, kaydedince Bakim sekmesine doner', async () => {
  const t = kur({ liste: BAKIMLI, detay: PLANLI });
  await t.ac();
  await t.tikla('Yapıldı, kaydet');
  const kutular = hepsi(t.ekran).filter((o) => o.type === 'checkbox');
  assert.deepStrictEqual(kutular.map((k) => k.checked), [true, false]);
  await t.tikla('Kaydet');
  assert.strictEqual(t.gonderilen[0].eylem, 'bakim_kaydi_ekle');
  assert.deepStrictEqual(Array.from(t.gonderilen[0].plan_idler), ['P0001']);
  assert.ok(t.metinler().includes('Şimdi yapılmalı'));
});

test('sigorta satirindan yeni tarih girilir', async () => {
  const t = kur({ liste: BAKIMLI });
  await t.ac();
  await t.tikla('Yeni tarihi gir');
  assert.ok(t.alan('Sigorta bitişi'));
});

test('sekmeler arasi gecis secimi hatirlar; acil yoksa makine listesi acilir', async () => {
  const t = kur({ liste: BAKIMLI });
  await t.ac();
  await t.tikla('Makineler');
  assert.ok(t.metinler().includes('Traktörler'));
  await t.tikla('Mavi');
  await t.tikla('← Geri');
  assert.ok(t.metinler().includes('Traktörler'));

  const sakin = kur({ liste: Object.assign({}, LISTE, { yaklasanlar: [] }) });
  await sakin.ac();
  assert.ok(sakin.metinler().includes('Traktörler'));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(sakin.sonRozet())), ['makineler', 0]);
  await sakin.tikla('Bakım');
  assert.ok(sakin.metinler().includes('Şimdi ya da yakında yapılacak bir şey yok.'));
});

test('servisler ucuncu sekme: bakim acikken de gorunur, formdan oraya donulur', async () => {
  const t = kur({ liste: Object.assign({}, LISTE, { yaklasanlar: YAKLASAN }) });
  await t.ac();
  await t.tikla('Servisler');
  assert.ok(t.metinler().includes('Usta A'));
  assert.ok(t.dugme('Bakım (2)'));
  await t.tikla('Servis ekle');
  await t.tikla('← Geri');
  assert.ok(t.metinler().includes('Usta A'));
});

test('muayene satiri: gecikme gorunur, yeni tarih formdan girilip gonderilir', async () => {
  const t = kur({ liste: Object.assign({}, LISTE, { yaklasanlar: [
    { makine_id: 'M001', tur: 'muayene', plan_id: '', ad: 'Muayene', durum: 'geldi', kalan_saat: null, kalan_gun: -5, bitis: '2026-12-06' }
  ] }) });
  await t.ac();
  assert.ok(t.metinler().includes('Muayene yaptırılacak'));
  await t.tikla('Yeni tarihi gir');
  t.alan('Muayene geçerlilik tarihi').value = '2028-12-06';
  await t.tikla('Kaydet');
  assert.strictEqual(t.gonderilen[0].muayene_bitis, '2028-12-06');
});

test('tahmini saat listede ve kartta gorunur', async () => {
  const liste = Object.assign({}, LISTE, { makineler: [Object.assign({}, LISTE.makineler[0], { tahmini_saat: 1018.4 })] });
  const o = kur({ liste, detay: Object.assign({}, DETAY, { tahmini_saat: 1018.4 }) });
  await o.ac();
  assert.ok(o.metinler().includes('1.000 sa · tahmini ~1.018 sa'));
  await o.tikla('Mavi');
  assert.ok(o.metinler().includes('Yapılan işlere göre şu an tahmini ~1.018 sa.'));
});

const ANLATIM = {
  ok: true, bakim_adi: 'Motor yağı', gerekenler: ['15W-40 yağ'], adimlar: ['Motoru ısıt', 'Tapayı sök'],
  dikkat: ['Fazla doldurma'], sayfalar: 'Kitapçık PDF s. 87', resimler: ['Boşaltma tapası', 'Filtre']
};
const anlatimGet = {
  bakim_anlatim: () => ANLATIM,
  bakim_resim: (p) => (p.no === 0 ? { ok: true, veri: 'data:image/jpeg;base64,AAAA' } : { ok: false, hata: 'resim_yok' })
};
const ANLATIMLI_DETAY = Object.assign({}, DETAY, { planlar: [Object.assign({}, DETAY.planlar[0], { anlatim: true })] });

test('nasil yapilir: kartta acilir, metin ve resimler gelir, yuklenemeyen resim yaziyi bozmaz', async () => {
  const t = kur({ detay: ANLATIMLI_DETAY, get: anlatimGet });
  await t.ac();
  await t.tikla('Mavi');
  await t.tikla('Nasıl yapılır?');
  await bekle();
  ['Motor yağı', 'Gerekenler', '15W-40 yağ', 'Adımlar', 'Motoru ısıt', 'Tapayı sök', 'Dikkat', 'Fazla doldurma',
    'Boşaltma tapası', 'Resim yüklenemedi.', 'Kaynak: Kitapçık PDF s. 87'].forEach((m) => assert.ok(t.metinler().includes(m), m));
  const resimler = hepsi(t.ekran).filter((o) => o.etiket === 'img');
  assert.deepStrictEqual(resimler.map((r) => r.src), ['data:image/jpeg;base64,AAAA']);
  await t.tikla('← Geri');
  assert.ok(t.dugme('Maddeyi düzenle'));
});

test('anlatimi olmayan maddede dugme yok', async () => {
  const t = kur();
  await t.ac();
  await t.tikla('Mavi');
  assert.ok(!t.dugme('Nasıl yapılır?'));
});

test('nasil yapilir: bakim sekmesinden acilir ve oraya donulur', async () => {
  const liste = Object.assign({}, LISTE, { yaklasanlar: [Object.assign({}, YAKLASAN[0], { anlatim: true })] });
  const t = kur({ liste, get: anlatimGet });
  await t.ac();
  await t.tikla('Nasıl yapılır?');
  assert.ok(t.metinler().includes('Adımlar'));
  await t.tikla('← Geri');
  assert.ok(t.metinler().includes('Şimdi yapılmalı'));
});

test('kilavuz: pdf adiyla gider, 20 MB ustu gonderilmez; her turde bolum var', async () => {
  const kabul = 'application/pdf,image/*';
  const t = kur({ detay: Object.assign({}, DETAY, { makine: Object.assign({}, DETAY.makine, { tur: 'Ekipman' }) }) });
  await t.ac();
  await t.tikla('Mavi');
  assert.ok(t.metinler().includes('Kılavuzlar'));
  await dosyaSec(t, kabul, { type: 'application/pdf', size: 21e6, name: 'buyuk.pdf' });
  assert.strictEqual(t.gonderilen.length, 0);
  assert.ok(t.metinler().includes('Dosya çok büyük (en çok 20 MB). Drive’a yükleyip “Düzenle” içinden bağlantısını yapıştır.'));
  await dosyaSec(t, kabul, { type: 'application/pdf', size: 8e6, name: 'Pulluk.pdf' });
  const g = t.gonderilen[0];
  assert.deepStrictEqual([g.eylem, g.dosya_adi, g.dosya], ['makine_kilavuz', 'Pulluk.pdf', 'data:application/pdf;base64,UERG']);
});

test('kilavuz baglantilari gorunur ve onayla kaldirilir', async () => {
  const detay = Object.assign({}, DETAY, {
    makine: Object.assign({}, DETAY.makine, { kitapcik_dosya_id: 'eski' }),
    kilavuzlar: [{ belge_id: 'B0001', ad: 'Bakım kitabı', dosya_id: 'abc' }]
  });
  const t = kur({ detay });
  await t.ac();
  await t.tikla('Mavi');
  const a = (metin) => hepsi(t.ekran).find((o) => o.etiket === 'a' && o.textContent === metin);
  assert.strictEqual(a('Bakım kitabı').href, 'https://drive.google.com/file/d/abc/view');
  assert.strictEqual(a('Kitapçığı aç').href, 'https://drive.google.com/file/d/eski/view');
  await t.tikla('Kaldır');
  assert.strictEqual(t.gonderilen.length, 0);
  t.onaylar[0].evet();
  assert.deepStrictEqual([t.gonderilen[0].eylem, t.gonderilen[0].belge_id], ['makine_kilavuz', 'B0001']);
});

test('kartta yapilan islemden sonra sayfa sifirlanmaz: ayni sayfa, ayni kaydirma yeri', async () => {
  const detay = Object.assign({}, DETAY, { kilavuzlar: [] });
  const t = kur({ detay });
  await t.ac();
  await t.tikla('Mavi');
  const geri = t.dugme('← Geri');
  t.ekran.scrollTop = 500;
  detay.kilavuzlar = [{ belge_id: 'B0001', ad: 'Yeni kılavuz', dosya_id: 'abc' }];
  await dosyaSec(t, 'application/pdf,image/*', { type: 'application/pdf', size: 1000, name: 'a.pdf' });
  await bekle();
  assert.ok(t.metinler().includes('Yeni kılavuz'));
  assert.strictEqual(t.dugme('← Geri'), geri);
  assert.strictEqual(t.ekran.scrollTop, 500);
  assert.strictEqual(t.metinler().filter((m) => m === 'Kılavuzlar').length, 1);
});

test('kabuk kutusunda: liste sayfasinda Geri yok, geri() alt sayfadan listeye doner', async () => {
  const t = kur();
  t.ctx.YoneticiMakineler.ac(t.ekran);
  await bekle();
  assert.ok(!t.dugme('← Geri'));
  assert.ok(!hepsi(t.ekran).some((o) => o.etiket === 'h2'));
  assert.strictEqual(t.ctx.YoneticiMakineler.geri(), false);
  await t.tikla('Mavi');
  assert.ok(t.dugme('← Geri'));
  assert.strictEqual(t.ctx.YoneticiMakineler.geri(), true);
  await bekle();
  assert.ok(!t.dugme('← Geri'));
  assert.ok(t.metinler().includes('Traktörler'));
});

test('kutusuz acilis eskisi gibi: liste sayfasinda Geri ve baslik var', async () => {
  const t = kur();
  await t.ac();
  assert.ok(t.dugme('← Geri'));
  assert.ok(t.metinler().includes('Makineler'));
});

test('yeni makine formunda en ustte Fotoğraf ekle var, düzenleme formunda yok', async () => {
  const t = kur();
  await t.ac();
  await t.tikla('Makine ekle');
  const sira = hepsi(t.ekran);
  const foto = sira.findIndex((o) => o.etiket === 'button' && hepsi(o).some((x) => x.textContent === 'Fotoğraf ekle'));
  const ad = sira.findIndex((o) => o.etiket === 'label' && o.textContent === 'Ad');
  assert.ok(foto > -1 && foto < ad);
  const d = kur();
  await d.ac();
  await d.tikla('Mavi');
  await d.tikla('Düzenle');
  assert.strictEqual(d.dugme('Fotoğraf ekle'), undefined);
});

test('yeni makineye secilen fotograf kayittan sonra yuklenir', async () => {
  const t = kur({ post: (e) => Promise.resolve(e === 'makine_kaydet' ? { ok: true, makine_id: 'M002' } : { ok: true }) });
  await t.ac();
  await t.tikla('Makine ekle');
  await dosyaSec(t, 'image/*', { type: 'image/png', size: 9e6 });
  assert.strictEqual(t.gonderilen.length, 0); // secmek tek basina gondermez
  assert.ok(t.dugme('Fotoğrafı değiştir'));
  assert.ok(hepsi(t.ekran).find((o) => o.etiket === 'img'));
  t.alan('Ad').value = 'Yeni';
  await t.tikla('Kaydet');
  await bekle(); await bekle();
  assert.deepStrictEqual(t.gonderilen.map((g) => g.eylem), ['makine_kaydet', 'makine_foto']);
  const f = t.gonderilen[1];
  assert.deepStrictEqual([f.makine_id, f.foto], ['M002', 'data:image/jpeg;base64,320x240']);
  assert.ok(f.istemci_islem_id);
});

test('fotograf yuklenemese de makine karti acilir', async () => {
  const t = kur({ post: (e) => Promise.resolve(e === 'makine_kaydet' ? { ok: true, makine_id: 'M002' } : { ok: false, hata: 'x' }) });
  await t.ac();
  await t.tikla('Makine ekle');
  await dosyaSec(t, 'image/*', { type: 'image/png', size: 9e6 });
  t.alan('Ad').value = 'Yeni';
  await t.tikla('Kaydet');
  await bekle(); await bekle();
  assert.ok(t.dugme('Fotoğraf ekle')); // kartin kendi dugmesi
  assert.ok(t.dugme('Saat gir'));
});

test('servis karti irtibat kisilerini ad, rol ve arama baglantisiyla gosterir', async () => {
  const liste = Object.assign({}, LISTE, { servisler: [Object.assign({}, LISTE.servisler[0], { kisiler: [
    { ad: 'Ali Usta', telefon: '0500 111 22 33', rol: 'Servis müdürü' }, { ad: 'Veli', telefon: '', rol: '' }] })] });
  const t = kur({ liste });
  await t.ac();
  await t.tikla('Servisler');
  ['Ali Usta', 'Servis müdürü', '0500 111 22 33', 'Veli'].forEach((m) => assert.ok(t.metinler().includes(m), m));
  const ara = hepsi(t.ekran).find((o) => o.etiket === 'a' && o.textContent === '0500 111 22 33');
  assert.strictEqual(ara.href, 'tel:05001112233');
});

test('servis formunda birden fazla irtibat kisisi eklenir, kaldirilir ve gonderilir', async () => {
  const t = kur();
  await t.ac();
  await t.tikla('Servisler');
  await t.tikla('Servis ekle');
  t.alan('Ad').value = 'Bayi';
  await t.tikla('Kişi ekle');
  await t.tikla('Kişi ekle');
  await t.tikla('Kişi ekle');
  const hepsiAlan = (etiket) => hepsi(t.ekran).filter((o) => o.etiket === 'label' && o.textContent === etiket).map((o) => o.children[0]);
  assert.strictEqual(hepsiAlan('Kişi adı').length, 3);
  assert.ok(hepsiAlan('Rolü (isteğe bağlı)').length === 3);
  const kaldir = hepsi(t.ekran).filter((o) => o.etiket === 'button' && o.textContent === 'Kişiyi kaldır');
  kaldir[2].click();
  assert.strictEqual(hepsiAlan('Kişi adı').length, 2);
  const ad = hepsiAlan('Kişi adı'); const tel = hepsiAlan('Kişi telefonu'); const rol = hepsiAlan('Rolü (isteğe bağlı)');
  ad[0].value = 'Ali'; tel[0].value = '0500 000 00 00'; rol[0].value = 'Müdür';
  ad[1].value = 'Veli'; tel[1].value = ''; rol[1].value = '';
  await t.tikla('Kaydet');
  const p = t.gonderilen[0];
  assert.strictEqual(p.eylem, 'servis_kaydet');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(p.kisiler)), [
    { ad: 'Ali', telefon: '0500 000 00 00', rol: 'Müdür' }, { ad: 'Veli', telefon: '', rol: '' }]);
});

test('duzenlemede var olan irtibat kisileri forma dolu gelir', async () => {
  const liste = Object.assign({}, LISTE, { servisler: [Object.assign({}, LISTE.servisler[0], { kisiler: [{ ad: 'Ali', telefon: '0500', rol: 'Müdür' }] })] });
  const t = kur({ liste });
  await t.ac();
  await t.tikla('Servisler');
  await t.tikla('Düzenle');
  const ad = hepsi(t.ekran).filter((o) => o.etiket === 'label' && o.textContent === 'Kişi adı').map((o) => o.children[0]);
  assert.deepStrictEqual(ad.map((a) => a.value), ['Ali']);
});
