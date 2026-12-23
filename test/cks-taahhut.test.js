// CKS taahhutname: durum, oneri, sayfalama ve EK-5 ciktisi (docs/features/14-cks.md 14.5).
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const baglam = vm.createContext({});
for (const f of ['cks-xlsx.js', 'cks-cikti.js', 'cks-taahhut.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'cks', f), 'utf8'), baglam);
}
const T = vm.runInContext('CksTaahhut', baglam);
const dz = (x) => JSON.parse(JSON.stringify(x));

const kisi = (ad, m2, tc = '1000000' + String(ad.length).padStart(4, '0')) => ({ ad, tc, hisse: null, hisse_m2: m2 });
let sira = 0;
const satir = (o) => Object.assign({ kadastro_id: ++sira, koy: 'Evreşe', mahalle: 'Keşanoğlu', ada: '100', parsel: String(sira),
  tapu_alani_m2: 10000, kullanilan_m2: 10000, tarla_id: sira, tarla_ad: 'Tarla ' + sira, parsel_sayisi: 1,
  tasarruf_sekli: 'Taahhütname', sozlesme_baslangic: '2026-10-01', sozlesme_bitis: '2030-09-30', hissedarlar: [], alicilar: [] }, o);
const ada = (s) => s.satirlar.map((r) => r.ada + '/' + r.parsel).filter((x) => x !== '/');

test('durum: 30 Agustos bitis yenilenmeli, 31 Agustos gecerli, tarih yoksa yok', () => {
  assert.strictEqual(T.durum(satir({ sozlesme_bitis: '2028-08-30' }), 2028), 'yenilenmeli');
  assert.strictEqual(T.durum(satir({ sozlesme_bitis: '2028-08-31' }), 2028), 'gecerli');
  assert.strictEqual(T.durum(satir({ sozlesme_baslangic: '2028-08-31', sozlesme_bitis: '2032-08-30' }), 2028), 'yenilenmeli');
  assert.strictEqual(T.durum(satir({ sozlesme_baslangic: null, sozlesme_bitis: null }), 2028), 'yok');
  assert.strictEqual(T.durum(satir({ sozlesme_bitis: null }), 2028), 'yok');
});

test('tarih: varsayilan baslangic ve bitis hesabi', () => {
  assert.strictEqual(T.varsayilanBaslangic(2028), '2027-10-01');
  assert.strictEqual(T.bitisHesapla('2026-10-01', 4), '2030-09-30');
  assert.strictEqual(T.bitisHesapla('2027-03-01', 1), '2028-02-29');
});

test('evet ve oneri: tek sahipli tam parsel kira, hisseli taahhutname', () => {
  assert.strictEqual(T.evetMi(satir({ tapu_alani_m2: 7515, kullanilan_m2: 7515.4 })), true);
  assert.strictEqual(T.evetMi(satir({ tapu_alani_m2: 7515, kullanilan_m2: 7507 })), false);
  assert.strictEqual(T.evetMi(satir({ tapu_alani_m2: null })), false);
  assert.strictEqual(T.oneri(satir({ hissedarlar: [kisi('Ali Kaya', 10000)] })), 'Kira');
  assert.strictEqual(T.oneri(satir({ hissedarlar: [] })), 'Kira');
  assert.strictEqual(T.oneri(satir({ hissedarlar: [kisi('Ali Kaya', 5000), kisi('Ayşe Kaya', 5000)] })), 'Taahhütname');
  assert.strictEqual(T.oneri(satir({ kullanilan_m2: 6000, hissedarlar: [kisi('Ali Kaya', 6000)] })), 'Taahhütname');
});

test('bicim: soyadi buyuk harf, muhtar satiri', () => {
  assert.strictEqual(T.adBicim('Fatma Uraz'), 'Fatma URAZ');
  assert.strictEqual(T.adBicim('Hakkı uysal'), 'Hakkı UYSAL');
  assert.strictEqual(T.adBicim('ilçe'), 'İLÇE');
  assert.strictEqual(T.muhtarSatiri('Evreşe', 'Keşanoğlu'), 'Keşanoğlu Mahalle Muhtarı');
  assert.strictEqual(T.muhtarSatiri('Bayramiç', ''), 'Bayramiç Köy Muhtarı');
});

test('sayfalar: Kesanoglu ornegi; ayni kisinin Evet parselleri bir sayfada, ortak hissedarli Hayir parselleri bir sayfada', () => {
  const maltepe = [kisi('Mehmet Maltepe', 5000)];
  const aile = ['Ali Ak', 'Bora Ak', 'Cem Ak', 'Deniz Ak', 'Ece Ak'];
  const satirlar = [
    satir({ ada: '185', parsel: '79', tapu_alani_m2: 5000, kullanilan_m2: 5000, hissedarlar: maltepe, tarla_ad: 'Maltepe 2' }),
    satir({ ada: '208', parsel: '212', kullanilan_m2: 8000, hissedarlar: aile.slice(0, 4).map((a) => kisi(a, 2000)) }),
    satir({ ada: '114', parsel: '33', tapu_alani_m2: 5000, kullanilan_m2: 5000, hissedarlar: maltepe, tarla_ad: 'Maltepe 1' }),
    satir({ ada: '208', parsel: '226', tapu_alani_m2: 27368, kullanilan_m2: 20000, hissedarlar: aile.map((a) => kisi(a, 4000)) }),
    satir({ ada: '189', parsel: '60', kullanilan_m2: 8000, hissedarlar: ['Ece Ak', 'Fuat Ak', 'Gül Ak', 'Hale Ak'].map((a) => kisi(a, 2000)) }),
    satir({ ada: '150', parsel: '1', hissedarlar: [kisi('Zeki Su', 10000)], tarla_ad: 'Su' }),
    satir({ ada: '150', parsel: '2', tasarruf_sekli: 'Kira' }),
    satir({ ada: '150', parsel: '3', sozlesme_bitis: null }),
    satir({ ada: '150', parsel: '4', tapu_alani_m2: null }),
  ];
  const s = dz(T.sayfalar(satirlar));
  assert.strictEqual(s.length, 3);
  assert.deepStrictEqual(s.map((p) => p.evet), [true, true, false]);
  assert.deepStrictEqual(ada(s[0]), ['114/33', '185/79']);
  assert.deepStrictEqual(ada(s[1]), ['150/1']);
  assert.strictEqual(s[2].satirlar.length, 13);
  assert.deepStrictEqual(ada(s[2]), ['189/60', '208/212', '208/226']);
  assert.deepStrictEqual(s[0].satirlar[0], { yer: 'Evreşe/Keşanoğlu', ada: '114', parsel: '33', parselM2: 5000, hisseM2: 5000, ad: '', tc: '' });
  const ilk226 = s[2].satirlar.findIndex((r) => r.ada === '208' && r.parsel === '226');
  assert.strictEqual(s[2].satirlar[ilk226].hisseM2, 4000);
  assert.strictEqual(s[2].satirlar[ilk226 + 1].ada, '');
  assert.strictEqual(s[2].satirlar[ilk226 + 1].parselM2, 27368);
  assert.strictEqual(s[2].baslangic, '2026-10-01');
});

test('sayfalar: muhtarlik ve donem ayri sayfa, baskasinin parseli ayri sayfa', () => {
  const s = dz(T.sayfalar([
    satir({ mahalle: 'Çeşme', hissedarlar: [kisi('Ali Ak', 10000)] }),
    satir({ mahalle: 'Keşanoğlu', hissedarlar: [kisi('Ali Ak', 10000)] }),
    satir({ mahalle: 'Keşanoğlu', hissedarlar: [kisi('Ali Ak', 10000)], sozlesme_bitis: '2029-09-30' }),
    satir({ mahalle: 'Keşanoğlu', kullanilan_m2: 5000, hissedarlar: [kisi('Ali Ak', 5000)] }),
    satir({ mahalle: 'Keşanoğlu', kullanilan_m2: 5000, hissedarlar: [kisi('Veli Su', 5000)] }),
  ]));
  assert.deepStrictEqual(s.map((p) => p.mahalle + (p.evet ? ' E ' : ' H ') + p.bitis + ' ' + p.satirlar.length),
    ['Çeşme E 2030-09-30 1', 'Keşanoğlu E 2029-09-30 1', 'Keşanoğlu E 2030-09-30 1', 'Keşanoğlu H 2030-09-30 1', 'Keşanoğlu H 2030-09-30 1']);
});

test('sayfalar: 15 hissedarli parsel iki sayfaya bolunur, ikinci sayfada parsel tekrar yazilir', () => {
  const k = Array.from({ length: 15 }, (_, i) => kisi('Kişi ' + String.fromCharCode(65 + i), 500));
  const s = dz(T.sayfalar([satir({ ada: '213', parsel: '51', kullanilan_m2: 7500, hissedarlar: k })]));
  assert.deepStrictEqual(s.map((p) => p.satirlar.length), [14, 1]);
  assert.strictEqual(s[1].satirlar[0].ada, '213');
  assert.strictEqual(s[1].satirlar[0].ad, 'Kişi O');
});

test('uyarilar: toplam tutmuyor, TC ve hisse eksik, hissedar yok, cok parselli tarla', () => {
  const tut = T.uyarilar(satir({ tapu_alani_m2: 8333, kullanilan_m2: 3700, hissedarlar: [kisi('A Bey', 8333)] })).join(' ');
  assert.match(tut, /tutmuyor \(8\.333 m² \/ 3\.700 m²\)/);
  const eksik = T.uyarilar(satir({ kullanilan_m2: 5000, hissedarlar: [kisi('Ali Ak', 2500, null), kisi('Veli Su', null)] })).join(' ');
  assert.match(eksik, /TC'si eksik: Ali Ak\./);
  assert.match(eksik, /Hisse alanı eksik: Veli Su\./);
  assert.match(T.uyarilar(satir({ kullanilan_m2: 5000 })).join(' '), /Hissedar yok/);
  assert.match(T.uyarilar(satir({ kullanilan_m2: 5000, parsel_sayisi: 2, hissedarlar: [kisi('Ali Ak', 5000)] })).join(' '), /Birden çok parselli/);
  assert.match(T.uyarilar(satir({ tapu_alani_m2: null })).join(' '), /Tapu alanı yok/);
  assert.deepStrictEqual(dz(T.uyarilar(satir({ hissedarlar: [kisi('Ali Ak', 4000)] }))), [], 'Evet parselde hissedar uyarisi yok');
  assert.deepStrictEqual(dz(T.uyarilar(satir({ tasarruf_sekli: 'Kira', kullanilan_m2: 5000 }))), [], 'kira parselde hissedar uyarisi yok');
});

test('taahhutHtml: donem, muhtar, alanlar, isaret kutulari, kacis, bos TC noktali', () => {
  const sayfa = T.sayfalar([
    satir({ ada: '208', parsel: '226', tapu_alani_m2: 27368, kullanilan_m2: 10000, hissedarlar: [kisi('Ali <b>Ak', 6000, null), kisi('Veli Su', 4000)] }),
  ]);
  const h = T.taahhutHtml(sayfa, { il: 'Çanakkale', ilce: 'Gelibolu', ciftci: { ad: 'Hakkı Uysal', tc: '10000000146' } });
  assert.match(h, /01\/10\/2026 tarihinden 30\/09\/2030 tarihine kadar/);
  assert.match(h, /Keşanoğlu Mahalle Muhtarı/);
  assert.match(h, /27\.368/);
  assert.match(h, /Hayır ☒/);
  assert.match(h, /Evet ☐/);
  assert.match(h, /Ali &lt;B&gt;AK/);
  assert.ok(!/<b>Ak/.test(h));
  assert.match(h, /Hakkı UYSAL/);
  assert.match(h, /10000000146/);
  assert.match(h, /Çanakkale/);
  assert.strictEqual((h.match(/<section class="cks-ek5">/g) || []).length, 1);
  assert.strictEqual((h.match(/<tr class="cks-ek5-satir">/g) || []).length, 14);
  assert.match(h, /cks-ek5-bos/);
});

test('sayfalar: ayni isimli farkli kisiler ayri sayfa (kisi kimligiyle kumelenir)', () => {
  const s = dz(T.sayfalar([
    satir({ kullanilan_m2: 5000, hissedarlar: [Object.assign(kisi('Ali Ak', 5000), { id: 1 })] }),
    satir({ kullanilan_m2: 5000, hissedarlar: [Object.assign(kisi('Ali Ak', 5000), { id: 2 })] }),
    satir({ kullanilan_m2: 5000, hissedarlar: [Object.assign(kisi('Ali Ak', 5000), { id: 1 })] }),
  ]));
  assert.deepStrictEqual(s.map((p) => p.satirlar.length), [2, 1]);
});

test('sayfalar: cok parselli tarlada kismi parsel basilmaz, uyari bunu soyler', () => {
  const r = satir({ kullanilan_m2: 5000, parsel_sayisi: 2, hissedarlar: [kisi('Ali Ak', 5000)] });
  assert.strictEqual(T.sayfalar([r]).length, 0);
  assert.strictEqual(T.sayfalar([satir({ parsel_sayisi: 2 })]).length, 1, 'tam parsel (Evet) basilir');
  assert.match(T.uyarilar(r).join(' '), /yazdırılmaz/);
});

test('yazdirOzeti: basilmayan satirlar ve sezonu kapsamayan donemler sayilir', () => {
  const o = dz(T.yazdirOzeti([
    satir({}), satir({ sozlesme_bitis: '2028-08-30' }), satir({ sozlesme_bitis: null }),
    satir({ tasarruf_sekli: 'Kira' }), satir({ tapu_alani_m2: null }),
  ], 2028));
  assert.deepStrictEqual(o, { basilan: 2, atlanan: 3, eski: 1 });
});
