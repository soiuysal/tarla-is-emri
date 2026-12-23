// Ayna (Supabase kopyasi) yukleri: yalniz beyaz listedeki sutunlar, Apps Script ile ayni metinler.
const test = require('node:test');
const assert = require('node:assert');
const { ortamKur } = require('./sahte-sheet');

const d = (x) => JSON.parse(JSON.stringify(x));
const YASAK = ['ic_not', 'telefon', 'token', 'kod', 'link', 'foto', 'not', 'yonetici_eposta', 'ada', 'parsel', 'yonetim_turu'];
const TUM = ['Tarlalar', 'Is_Emirleri', 'Is_Turleri', 'Girdiler', 'Konumlar', 'Makineler', 'Is_Makineleri', 'Ayarlar', 'Soforler'];

function kur() {
  const o = ortamKur();
  const g = o.g;
  let uuid = 0;
  g.Utilities.getUuid = () => 'uuid-' + (++uuid);
  const tarih = vm_(g, 'new Date("2026-12-13T09:00:00Z")');
  o.sekme('Tarlalar', [
    { tarla_id: 'T001', ad: 'Dere', koy: 'K', mahsul: 'Buğday', ada: '12', parsel: '3', alan_da: 40, geometri: '{"type":"Polygon"}', aktif: 'Evet', ic_not: 'GIZLI' },
    { tarla_id: 'T002', ad: 'Bozuk', geometri: '{bozuk', aktif: 'Evet' }
  ]);
  o.sekme('Is_Emirleri', [
    { is_id: 'IE-0001', planlanan_tarih: tarih, tarla: 'Dere', is_turu: 'İlaçlama', alan_da: 40, durum: 'Tamamlandı', tamamlanma_zamani: tarih, su_lt_da: '20,5', planli_makineler: 'M001, M003', baslama_zamani: 'dün' },
    { is_id: 'IE-0002', planlanan_tarih: 'yarın', tarla: 'Bozuk', tamamlanma_zamani: 'yarın', su_lt_da: tarih }
  ]);
  o.sekme('Is_Turleri', [{ is_turu: 'İlaçlama', girdi_gerekir: 'Evet', kisaltma: 'İL' }]);
  o.sekme('Girdiler', [{ girdi_adi: 'Gübre', kategori: 'k', birim: 'kg', doz_bugday: 5, aktif: 'Evet' }]);
  o.sekme('Konumlar', [{ sofor: 'Ali', enlem: 1, boylam: 2, dogruluk_m: 9, zaman: tarih }, { sofor: '', zaman: tarih }, { sofor: 'Veli', zaman: '' }]);
  o.sekme('Kayitlar', [
    { is_id: 'IE-0001', eylem: 'is_olustur', istemci_islem_id: 'G1' },
    { is_id: 'IE-0001', eylem: 'yonetici_tamamla' }
  ]);
  o.sekme('Soforler', [
    { ad: 'Ali', telefon: '555', token: 't', aktif: 'Evet', link: 'l', kod: '1234', foto: 'f', not: 'n' },
    { ad: 'Veli', aktif: 'Hayır', kisi_id: 'K-9' }
  ]);
  o.sekme('Ayarlar', [
    { anahtar: 'yonetici_eposta', deger: 'x@y.z' }, { anahtar: 'yenileme_saniye', deger: '20' },
    { anahtar: 'saat_dilimi', deger: 'Europe/Istanbul' }, { anahtar: 'gun_sonu_raporu', deger: 'Evet' }
  ]);
  return o;
}
function vm_(g, kod) { return require('vm').runInContext(kod, g); }

test('hicbir yukte yasak sutun yok', () => {
  const o = kur();
  TUM.concat(['Saat_Sorulari']).forEach((ad) => {
    o.g.aynaSatirlari_(ad).forEach((s) => {
      const anahtarlar = Object.keys(s.veri);
      assert.deepStrictEqual(anahtarlar.filter((k) => YASAK.includes(k)), [], ad);
      assert.strictEqual(typeof s.veri.sira === 'number' || ad === 'Saat_Sorulari', true, ad);
    });
  });
  const ay = d(o.g.aynaSatirlari_('Ayarlar'));
  assert.ok(!ay.some((s) => s.anahtar === 'yonetici_eposta' || s.anahtar === 'gun_sonu_raporu'));
  assert.deepStrictEqual(ay.map((s) => s.anahtar), ['yenileme_saniye', 'saat_dilimi', 'okuma_kaynagi', 'yonetici_okuma_kaynagi', 'sheet_url']);
  assert.strictEqual(ay[2].veri.deger, 'sheet');
  assert.strictEqual(ay[3].veri.deger, 'sheet');
  assert.strictEqual(ay[4].veri.deger, 'url');
});

test('tarihler Apps Script metni olarak; elle yazilan metin oldugu gibi', () => {
  const [a, b] = d(vm_(kur().g, 'aynaSatirlari_("Is_Emirleri")')).map((s) => s.veri);
  assert.strictEqual(a.planlanan_tarih, '2026-12-13');
  assert.strictEqual(a.tamamlanma_zamani, '2026-12-13T09:00:00');
  assert.strictEqual(a.baslama_zamani, 'dün');
  assert.strictEqual(b.planlanan_tarih, 'yarın');
  assert.strictEqual(b.tamamlanma_zamani, 'yarın');
  assert.strictEqual(b.su_lt_da, '');
  assert.strictEqual(a.su_lt_da, 20.5);
});

test('is emri ek alanlari: tarla kodu, grup, kaynaklar, makineler', () => {
  const [a, b] = d(kur().g.aynaSatirlari_('Is_Emirleri'));
  assert.strictEqual(a.anahtar, 'IE-0001');
  assert.strictEqual(a.veri._tarla_id, 'T001');
  assert.strictEqual(a.veri._grup_id, 'G1');
  assert.strictEqual(a.veri._tamamlama_kaynagi, 'yonetici');
  assert.strictEqual(a.veri._baslama_kaynagi, '');
  assert.strictEqual(a.veri.planli_makineler, 'M001, M003');
  assert.strictEqual(a.veri.sira, 0);
  assert.strictEqual(b.veri._grup_id, '');
  assert.strictEqual(b.veri._tarla_id, 'T002');
});

test('geometri: ayristirilir, bozuksa null', () => {
  const [a, b] = d(kur().g.aynaSatirlari_('Tarlalar'));
  assert.deepStrictEqual(a.veri.geometri, { type: 'Polygon' });
  assert.strictEqual(b.veri.geometri, null);
  assert.strictEqual(a.anahtar, 'T001');
  assert.strictEqual(a.veri.ada, undefined);
});

test('konumlar: bos sofor ya da zaman atlanir; zaman metin', () => {
  const k = d(kur().g.aynaSatirlari_('Konumlar'));
  assert.strictEqual(k.length, 1);
  assert.strictEqual(k[0].anahtar, 'Ali');
  assert.strictEqual(k[0].veri.zaman, '2026-12-13T09:00:00');
  assert.strictEqual(k[0].veri.dogruluk_m, undefined);
});

test('soforler: anahtar kisi_id; Is_Makineleri bilesik anahtar', () => {
  const o = kur();
  o.g.kisiKimligiGarantile_();
  const s = d(o.g.aynaSatirlari_('Soforler'));
  assert.strictEqual(s[1].anahtar, 'K-9');
  assert.deepStrictEqual(Object.keys(s[0].veri).sort(), ['ad', 'aktif', 'kisi_id', 'sira']);
  const o2 = kur();
  o2.sekme('Is_Makineleri', [{ is_id: 'IE-1', sofor: 'Ali', traktor_id: 'M001', ekipman_id: 'M003' }]);
  assert.strictEqual(d(o2.g.aynaSatirlari_('Is_Makineleri'))[0].anahtar, 'IE-1|Ali');
});

test('eksik makine sekmeleri bos liste doner, sekme olusturmaz', () => {
  const o = kur();
  ['Makineler', 'Is_Makineleri', 'Saat_Sorulari', 'Makine_Saatleri', 'Bakim_Durumlari', 'Servisler'].forEach((ad) =>
    assert.deepStrictEqual(d(o.g.aynaSatirlari_(ad)), [], ad));
  assert.strictEqual(o.sayfalar.Servisler, undefined);
  assert.strictEqual(o.sayfalar.Makineler, undefined);
  assert.strictEqual(o.sayfalar.Is_Makineleri, undefined);
});

test('yalniz Makineler varsa hesaplanan sekmeler kurulur, eksik sekmeler basligiyla acilir', () => {
  const o = kur();
  o.sekme('Makineler', [{ makine_id: 'M001', ad: 'Traktör', tur: 'Traktör', sayac: 'saat', aktif: 'Evet', muayene_bitis: '2020-01-01' }]);
  assert.deepStrictEqual(d(o.g.aynaSatirlari_('Makine_Saatleri')), [{ anahtar: 'M001',
    veri: { son_saat: null, son_saat_tarihi: '', tahmini_saat: null, sira: 0 } }]);
  assert.deepStrictEqual(d(o.g.aynaSatirlari_('Bakim_Durumlari')).map((s) => s.anahtar), ['muayene|M001|']);
  o.g.MAKINE_SEKMELERI.forEach((ad) => assert.deepStrictEqual(d(o.sayfalar[ad].d[0]), o.B[ad], ad));
});

test('bilinmeyen sekme hata verir', () => {
  assert.throws(() => kur().g.aynaSatirlari_('Kayitlar'), /bilinmeyen_sekme/);
});

test('kisiKimligiGarantile_ bosluklari bir kez doldurur', () => {
  const o = kur();
  assert.strictEqual(o.g.kisiKimligiGarantile_(), 1);
  const once = o.sayfalar.Soforler.d.map((r) => r.slice());
  assert.strictEqual(o.oku('Soforler', 1, 'kisi_id'), 'uuid-1');
  assert.strictEqual(o.g.kisiKimligiGarantile_(), 0);
  assert.deepStrictEqual(o.sayfalar.Soforler.d, once);
});

test('sozluk sekmelerinde tekrar anahtar: son satir kalir (JS sozlukleri gibi), sira korunur', () => {
  const o = kur();
  o.sekme('Is_Turleri', [
    { is_turu: 'İlaçlama', kisaltma: 'İL' }, { is_turu: 'Sürüm', kisaltma: 'SR' }, { is_turu: 'İlaçlama', kisaltma: 'İ2' }
  ]);
  o.sekme('Girdiler', [{ girdi_adi: 'Gübre', birim: 'kg' }, { girdi_adi: 'Gübre', birim: 'ton' }]);
  assert.deepStrictEqual(d(o.g.aynaSatirlari_('Is_Turleri')), [
    { anahtar: 'Sürüm', veri: { is_turu: 'Sürüm', kisaltma: 'SR', girdi_gerekir: '', sira: 1 } },
    { anahtar: 'İlaçlama', veri: { is_turu: 'İlaçlama', kisaltma: 'İ2', girdi_gerekir: '', sira: 2 } }
  ]);
  assert.deepStrictEqual(d(o.g.aynaSatirlari_('Girdiler')), [{ anahtar: 'Gübre', veri: { girdi_adi: 'Gübre', birim: 'ton',
    kategori: '', doz_bugday: '', doz_aycicegi: '', doz_kanola: '', aktif: '', sira: 1 } }]);
});

// ---- yonetici sekmeleri (hesaplanan ve hassas) ----

const gunOnce = (g, n) => vm_(g, `new Date(Date.now() - ${n} * 86400000)`);

function makineliKur() {
  const o = kur();
  const makine = (id, ek) => Object.assign({ makine_id: id, ad: 'Ad ' + id, tur: 'Traktör', sayac: 'saat', durum: 'Çalışıyor',
    aktif: 'Evet', foto: 'data:foto', ic_not: 'GIZLI', seri_no: 'GIZLI', plaka: 'GIZLI' }, ek);
  o.sekme('Makineler', [
    makine('M002', { marka: 'MF', model: 5455 }), makine('M001', { muayene_bitis: '2020-01-01' }), makine('', {}),
    makine('M003', { tur: 'Ekipman', ekipman_turu: 'Silaj', sayac: 'dekar' })
  ]);
  o.sekme('Saat_Okumalari', [
    { okuma_id: 'O1', makine_id: 'M002', zaman: gunOnce(o.g, 90), saat: 100 },
    { okuma_id: 'O2', makine_id: 'M002', zaman: gunOnce(o.g, 70), saat: 470.5 },
    { okuma_id: 'O3', makine_id: 'M002', zaman: gunOnce(o.g, 1), saat: 9000, gecersiz: 'Evet' }
  ]);
  o.sekme('Bakim_Planlari', [
    { plan_id: 'P0001', makine_id: 'M002', bakim_adi: 'Yağ', aralik_saat: 400, onayli: 'Evet', aktif: 'Evet' },
    { plan_id: 'P0002', makine_id: 'M002', bakim_adi: 'Filtre', aralik_ay: 1, onayli: 'Evet', aktif: 'Evet' },
    { plan_id: 'P0003', makine_id: 'M003', bakim_adi: 'Gres', aralik_dekar: 100, onayli: 'Evet', aktif: 'Evet' },
    { plan_id: 'P0004', makine_id: 'M001', bakim_adi: 'Hiç okunmadı', aralik_saat: 250, onayli: 'Evet', aktif: 'Evet' }
  ]);
  o.sekme('Bakim_Anlatimlari', [{ plan_id: 'P0001', gerekenler: 'yağ' }]);
  o.sekme('Is_Emirleri', [{ is_id: 'IE-1', tarla: 'Dere', is_turu: 'İlaçlama', alan_da: 350, durum: 'Tamamlandı', tamamlanma_zamani: gunOnce(o.g, 2) }]);
  o.sekme('Is_Makineleri', [{ is_id: 'IE-1', sofor: 'Ali', traktor_id: 'M002', ekipman_id: 'M003' }]);
  o.sekme('Is_Hizlari', [{ is_turu: 'İlaçlama', dekar_saat: 35 }]);
  o.sekme('Servisler', [
    { servis_id: 'S002', ad: 'Usta', tur: 'Usta', telefon: "'0500 000 00 00", sofor_gorebilir: 'Hayır', not: 'n', kisiler: 'Kisi|0500 000 00 01|usta' },
    { servis_id: '', ad: 'Kimliksiz' }, { servis_id: 'S001', ad: 'Bayi', telefon: 5000000000 }
  ]);
  ['Bakim_Kayitlari', 'Makine_Belgeleri'].forEach((ad) => o.sekme(ad, []));
  return o;
}
const cikar = (veri, ...alanlar) => { const v = Object.assign({}, veri); alanlar.forEach((a) => delete v[a]); return v; };

test('new tabs keys whitelist: hesaplanan ve hassas sekmeler yalniz tanimli alanlari tasir', () => {
  const o = makineliKur();
  assert.deepStrictEqual(d(o.g.AYNA_HESAPLI_SEKMELER), ['Saat_Sorulari', 'Makine_Saatleri', 'Bakim_Durumlari']);
  assert.deepStrictEqual(d(o.g.AYNA_HASSAS_SEKMELER), ['Servisler', 'Tarla_Kadastro']);
  const alanlar = {
    Saat_Sorulari: ['son_saat', 'son_saat_tarihi', 'bakima_kalan_saat', 'sira'],
    Makine_Saatleri: ['son_saat', 'son_saat_tarihi', 'tahmini_saat', 'sira'],
    Bakim_Durumlari: ['anlatim', 'makine_id', 'tur', 'plan_id', 'ad', 'durum', 'kalan_saat', 'kalan_gun', 'kalan_dekar',
      'aralik_saat', 'aralik_ay', 'aralik_dekar', 'bitis', 'gun', 'sira']
  };
  Object.keys(alanlar).forEach((ad) => {
    const satirlar = d(o.g.aynaSatirlari_(ad));
    assert.ok(satirlar.length, ad);
    satirlar.forEach((s) => assert.deepStrictEqual(Object.keys(s.veri).filter((k) => !alanlar[ad].includes(k)), [], ad));
  });
  // Tam liste: 035 api.ayna_hassas_yaz.
  const hassas = { Servisler: ['servis_id', 'ad', 'tur', 'telefon', 'sofor_gorebilir', 'not', 'kisiler', 'sira'],
    Tarla_Kadastro: ['tarla_id', 'ada', 'parsel', 'sira'] };
  Object.keys(hassas).forEach((ad) => {
    const satirlar = d(o.g.aynaSatirlari_(ad));
    assert.ok(satirlar.length, ad);
    satirlar.forEach((s) => assert.deepStrictEqual(Object.keys(s.veri).sort(), hassas[ad].slice().sort(), ad));
  });
  Object.keys(o.g.AYNA_SEKMELERI).concat(d(o.g.AYNA_HESAPLI_SEKMELER)).forEach((ad) => o.g.aynaSatirlari_(ad).forEach((s) =>
    assert.deepStrictEqual(Object.keys(s.veri).filter((k) => YASAK.includes(k)), [], ad)));
});

test('ham sekmelerin yeni sutunlari deger turunu korur', () => {
  const o = makineliKur();
  assert.deepStrictEqual(d(o.g.aynaSatirlari_('Makineler'))[0].veri, { makine_id: 'M002', ad: 'Ad M002', tur: 'Traktör',
    durum: 'Çalışıyor', aktif: 'Evet', sayac: 'saat', ekipman_turu: '', marka: 'MF', model: 5455, sira: 0 });
  assert.strictEqual(d(o.g.aynaSatirlari_('Is_Turleri'))[0].veri.girdi_gerekir, 'Evet');
  const girdi = d(o.g.aynaSatirlari_('Girdiler'))[0].veri;
  assert.deepStrictEqual([girdi.kategori, girdi.doz_bugday, girdi.doz_kanola, girdi.aktif], ['k', 5, '', 'Evet']);
});

test('Makine_Saatleri matches the list', () => {
  const o = makineliKur();
  const liste = d(o.g.eylemMakineListesi_()).makineler;
  const satirlar = d(o.g.aynaSatirlari_('Makine_Saatleri'));
  assert.deepStrictEqual(satirlar.map((s) => [s.anahtar, cikar(s.veri, 'sira')]), liste.map((m) =>
    [m.makine_id, { son_saat: m.son_saat, son_saat_tarihi: m.son_saat_tarihi, tahmini_saat: m.tahmini_saat }]));
  assert.deepStrictEqual(satirlar.map((s) => s.veri.tahmini_saat), [480.5, null, null]);
  assert.deepStrictEqual([satirlar[1].veri.son_saat, satirlar[1].veri.son_saat_tarihi], [null, '']);
});

test('Bakim_Durumlari matches yaklasanlar', () => {
  const o = makineliKur();
  const satirlar = d(o.g.aynaSatirlari_('Bakim_Durumlari'));
  assert.deepStrictEqual(satirlar.map((s) => cikar(s.veri, 'sira', 'gun')), d(o.g.eylemMakineListesi_()).yaklasanlar);
  assert.strictEqual(satirlar.length, 5);
  assert.deepStrictEqual(satirlar.map((s) => s.veri.sira), [0, 1, 2, 3, 4]);
  assert.ok(satirlar.every((s) => s.veri.gun === o.g.aynaIstanbulGunu_()));
  assert.ok(satirlar.some((s) => s.anahtar === 'muayene|M001|' && s.veri.bitis === '2020-01-01'));
  assert.strictEqual(satirlar.filter((s) => s.anahtar === 'bakim|M002|P0001')[0].veri.anlatim, true);
});

test('Servisler liste yanitiyla ayni', () => {
  const o = makineliKur();
  const satirlar = d(o.g.aynaSatirlari_('Servisler'));
  assert.deepStrictEqual(satirlar.map((s) => cikar(s.veri, 'sira')), d(o.g.eylemMakineListesi_()).servisler);
  assert.deepStrictEqual(satirlar.map((s) => [s.anahtar, s.veri.telefon]), [['S002', '0500 000 00 00'], ['S001', '5000000000']]);
  assert.deepStrictEqual(satirlar[0].veri.kisiler, [{ ad: 'Kisi', telefon: '0500 000 00 01', rol: 'usta' }]);
});

test('Tarla_Kadastro: metin degerler, pasif tarla da var, tekrar tarla_id ilk satir (tarlaKadastroBul_ gibi)', () => {
  const o = kur();
  o.sekme('Tarlalar', [
    { tarla_id: 'T001', ad: 'Dere', parsel: 12, ada: 101, aktif: 'Hayır' }, { ad: 'Kimliksiz', ada: 5 },
    { tarla_id: 'T002', ad: 'Bos' }, { tarla_id: 'T001', ad: 'Tekrar', ada: 9, parsel: 9 }
  ]);
  assert.deepStrictEqual(d(o.g.aynaSatirlari_('Tarla_Kadastro')), [
    { anahtar: 'T001', veri: { tarla_id: 'T001', ada: '101', parsel: '12', sira: 0 } },
    { anahtar: 'T002', veri: { tarla_id: 'T002', ada: '', parsel: '', sira: 2 } }
  ]);
});

test('memo shares reads: uc hesaplanan sekme her makine sekmesini bir kez okur', () => {
  const o = makineliKur();
  const okunan = {};
  ['Saat_Okumalari', 'Makineler', 'Bakim_Planlari', 'Bakim_Kayitlari', 'Is_Emirleri', 'Is_Makineleri', 'Is_Hizlari', 'Ayarlar'].forEach((ad) => {
    const asil = o.sayfalar[ad].getRange;
    okunan[ad] = 0;
    o.sayfalar[ad].getRange = function (...a) { okunan[ad]++; return asil.apply(this, a); };
  });
  const uret = () => d(['Saat_Sorulari', 'Makine_Saatleri', 'Bakim_Durumlari'].map((ad) => o.g.aynaSatirlari_(ad)));
  const kapali = uret();
  assert.ok(okunan.Saat_Okumalari > 1);
  Object.keys(okunan).forEach((ad) => { okunan[ad] = 0; });
  o.g.aynaBellekAc_();
  assert.deepStrictEqual(uret(), kapali);
  assert.deepStrictEqual(uret(), kapali); // paylasilan satirlar degistirilmedi
  Object.keys(okunan).forEach((ad) => assert.ok(okunan[ad] <= 1, ad + ' ' + okunan[ad]));
  assert.strictEqual(okunan.Saat_Okumalari, 1);
  o.g.aynaBellekKapat_();
  o.g.makineSatirlari_('Saat_Okumalari');
  assert.strictEqual(okunan.Saat_Okumalari, 2);
});

test('bellek kapaliyken deger saklanmaz; her acilista bos baslar', () => {
  const { g } = ortamKur();
  let n = 0;
  const al = () => g.aynaBellek_('x', () => ++n);
  assert.deepStrictEqual([al(), al()], [1, 2]);
  g.aynaBellekAc_();
  assert.deepStrictEqual([al(), al()], [3, 3]);
  g.aynaBellekKapat_();
  assert.strictEqual(al(), 4);
  g.aynaBellekAc_();
  assert.strictEqual(al(), 5);
  g.aynaBellekKapat_();
});

test('ic ice acilis: ic kapanis bellegi ve acilis zamanini bozmaz', () => {
  const { g } = ortamKur();
  let n = 0;
  const al = () => g.aynaBellek_('x', () => ++n);
  g.aynaBellekAc_();
  const ms = g.aynaBellekMs_();
  assert.strictEqual(al(), 1);
  g.aynaBellekAc_();
  assert.strictEqual(al(), 1);
  g.aynaBellekKapat_();
  assert.deepStrictEqual([al(), g.aynaBellekMs_()], [1, ms]);
  g.aynaBellekKapat_();
  assert.strictEqual(al(), 2);
});
