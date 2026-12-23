// Sheet'e dokunan eylemlerin bellekteki sahte bir Sheet ile uctan uca denemesi.
const test = require('node:test');
const assert = require('node:assert');
const vm = require('vm');
const { sahteSayfa, ortamKur } = require('./sahte-sheet');

function kur() {
  const ortam = ortamKur();
  const { g, sekme } = ortam;
  sekme('Tarlalar', [
    { tarla_id: 'T001', ad: 'Dere', alan_da: 10, aktif: 'Evet' },
    { tarla_id: 'T002', ad: 'Tepe', alan_da: 20, aktif: 'Evet' }
  ], 2);
  sekme('Is_Emirleri', [
    { is_id: 'IE-0001', planlanan_tarih: '2026-01-01', tarla: 'Dere', girdi_1: 'Ilac', doz_1: 2, alan_da: 10, durum: 'Yapılacak' },
    { is_id: 'IE-0002', planlanan_tarih: '2026-01-01', tarla: 'Dere', alan_da: 10, durum: 'Tamamlandı' }
  ], 2);
  sekme('Girdiler', [{ girdi_adi: 'Ilac', birim: 'L', doz_bugday: 3 }, { girdi_adi: 'Eski', birim: 'L', aktif: 'Hayır' }]);
  sekme('Is_Turleri', [{ is_turu: 'İlaçlama', girdi_gerekir: 'Evet' }]);
  ['Kayitlar', 'Konumlar', 'Ayarlar'].forEach((ad) => sekme(ad, []));
  sekme('Soforler', [{ ad: 'Hakkı', telefon: '05000000000', token: 'gizli-token', aktif: 'Evet' }, { ad: 'Eski Şoför', aktif: 'Hayır' }]);
  const isler = () => JSON.parse(JSON.stringify(g.eylemDurum_({ baslangic: '2000-01-01', bitis: '2999-01-01' }, { rol: 'yonetici', ad: 'Y' }).is_emirleri));
  return Object.assign({ isler }, ortam);
}

const KARE = { type: 'Polygon', coordinates: [[[26.6, 40.4], [26.601, 40.4], [26.601, 40.401], [26.6, 40.401], [26.6, 40.4]]] };

test('kodu henuz yazilmamis is emirleri durum yanitinda tarlasini bulur', () => {
  const { isler } = kur();
  assert.deepStrictEqual(isler().map((i) => i.tarla_id), ['T001', 'T001']);
});

test('tarla_duzenle: ad ve sinir degisince is emirleri, toplam ve kayit guncellenir', () => {
  const { g, sayfalar, oku, isler } = kur();
  const y = g.tarlaDuzenleIsle_({ tarla_id: 'T001', ad: 'Yeni Dere', geometri: KARE, istemci_islem_id: 'a1' }, { ad: 'Y' });
  assert.strictEqual(y.ok, true);
  assert.strictEqual(y.guncellenen_is, 1);
  assert.strictEqual(oku('Tarlalar', 1, 'kaynak_ad'), 'Dere');
  assert.strictEqual(sayfalar.Tarlalar.d[0][14], 'kaynak_ad');
  assert.strictEqual(oku('Is_Emirleri', 1, 'tarla'), 'Yeni Dere');
  assert.strictEqual(oku('Is_Emirleri', 2, 'tarla'), 'Yeni Dere');
  assert.strictEqual(oku('Is_Emirleri', 1, 'alan_da'), y.alan_da);
  assert.strictEqual(oku('Is_Emirleri', 2, 'alan_da'), 10);
  assert.ok(String(oku('Is_Emirleri', 1, 'toplam_ozet')).includes('x ' + y.alan_da + ' da'));
  assert.deepStrictEqual(isler().map((i) => i.tarla_id), ['T001', 'T001']);
  assert.strictEqual(sayfalar.Kayitlar.d.length, 2);
});

test('Tarlalar sekmesinde elle ad degisikligi is emirlerini koparmaz', () => {
  const { g, sayfalar, oku, isler } = kur();
  sayfalar.Tarlalar.d[1][1] = 'Elle Ad';
  g.onEdit({ range: sayfalar.Tarlalar.getRange(2, 2), oldValue: 'Dere' });
  assert.strictEqual(oku('Is_Emirleri', 1, 'tarla'), 'Elle Ad');
  assert.strictEqual(oku('Tarlalar', 1, 'kaynak_ad'), 'Dere');
  assert.deepStrictEqual(isler().map((i) => i.tarla_id), ['T001', 'T001']);
});

test('is emrinde tarla degisince kod ve alan yenilenir', () => {
  const { g, B, sayfalar, oku } = kur();
  g.isEmriKodlariniDoldur_();
  const sutun = B.Is_Emirleri.indexOf('tarla') + 1;
  sayfalar.Is_Emirleri.d[1][sutun - 1] = 'Tepe';
  g.onEdit({ range: sayfalar.Is_Emirleri.getRange(2, sutun) });
  assert.strictEqual(oku('Is_Emirleri', 1, 'tarla_id'), 'T002');
  assert.strictEqual(oku('Is_Emirleri', 1, 'alan_da'), 20);
});

const istek = (ek) => Object.assign({
  tarla_idler: ['T001', 'T002'], planlanan_tarih: '2030-03-05', is_turu: 'İlaçlama', alt_tur: '=1+1',
  girdiler: [{ ad: 'Ilac', doz: '' }], plan_notu: 'not', istemci_islem_id: 'b1'
}, ek);

test('is_secenekleri: pasif girdi gelmez', () => {
  const { g } = kur();
  const s = JSON.parse(JSON.stringify(g.eylemIsSecenekleri_()));
  assert.deepStrictEqual(s.girdiler.map((x) => x.ad), ['Ilac']);
  assert.deepStrictEqual(s.is_turleri, [{ is_turu: 'İlaçlama', girdi_gerekir: true }]);
});

test('is_olustur: tarla basina bir satir; doz tarlanin mahsulunden; ayni istek ikinci kez acmaz', () => {
  const { g, sayfalar, oku, isler } = kur();
  sayfalar.Tarlalar.d[1][2] = 'Buğday';
  const yazilan = () => sayfalar.Is_Emirleri.d.length - 1;
  const y = g.isOlusturIsle_(istek(), { ad: 'Y' });
  assert.strictEqual(JSON.stringify(y), JSON.stringify({ ok: true, adet: 2 }));
  assert.strictEqual(yazilan(), 4);
  assert.strictEqual(oku('Is_Emirleri', 3, 'is_id'), 'IE-0003');
  assert.strictEqual(oku('Is_Emirleri', 3, 'doz_1'), 3);
  assert.strictEqual(oku('Is_Emirleri', 4, 'doz_1'), '');
  assert.strictEqual(oku('Is_Emirleri', 3, 'toplam_ozet'), 'Ilac 3 L/da x 10 da = 30 L');
  assert.strictEqual(oku('Is_Emirleri', 3, 'alt_tur'), "'=1+1");
  assert.strictEqual(oku('Is_Emirleri', 4, 'tarla_id'), 'T002');
  const yeni = isler().filter((i) => i.is_id === 'IE-0004')[0];
  assert.strictEqual(yeni.planlanan_tarih, '2030-03-05');
  assert.strictEqual(yeni.tarla_id, 'T002');
  assert.strictEqual(g.kayitVarMi_('b1'), true);
});

test('is_olustur: gecersiz istek hic satir yazmaz', () => {
  const { g, sayfalar } = kur();
  const hata = (ek) => g.isOlusturIsle_(istek(ek), { ad: 'Y' }).hata;
  assert.strictEqual(hata({ planlanan_tarih: '2030-02-31' }), 'tarih_gecersiz');
  assert.strictEqual(hata({ is_turu: 'Yok' }), 'is_turu_gecersiz');
  assert.strictEqual(hata({ girdiler: [{ ad: 'Eski' }] }), 'girdi_gecersiz');
  assert.strictEqual(hata({ girdiler: [{ ad: 'Ilac', doz: -1 }] }), 'doz_gecersiz');
  assert.strictEqual(hata({ tarla_idler: [] }), 'tarla_gerekli');
  assert.strictEqual(hata({ tarla_idler: ['T001', 'T999'] }), 'tarla_bulunamadi');
  assert.strictEqual(sayfalar.Is_Emirleri.d.length, 3);
});

test('is_iptal: yalniz baslanmamis is; tumu=1 listesinde iptal gorunur', () => {
  const { g, oku, isler } = kur();
  assert.strictEqual(g.isIptalIsle_({ is_id: 'IE-0002' }, { ad: 'Y' }).hata, 'is_baslamis');
  assert.strictEqual(g.isIptalIsle_({ is_id: 'IE-0001' }, { ad: 'Y' }).ok, true);
  assert.strictEqual(oku('Is_Emirleri', 1, 'durum'), 'İptal');
  const tumu = g.eylemDurum_({ tumu: '1' }, { rol: 'yonetici', ad: 'Y' }).is_emirleri;
  assert.strictEqual(tumu.length, 2);
  assert.strictEqual(isler().length, 2);
});

test('tarih araligi: yoneticide aralikta gorunur, sofor bitis tarihini gormez', () => {
  const { g, B, sayfalar, oku } = kur();
  assert.strictEqual(g.isOlusturIsle_(istek({ bitis_tarihi: '2030-03-04' }), { ad: 'Y' }).hata, 'bitis_gecersiz');
  assert.strictEqual(g.isOlusturIsle_(istek({ bitis_tarihi: '2030-03-12' }), { ad: 'Y' }).ok, true);
  assert.strictEqual(sayfalar.Is_Emirleri.d[0][B.Is_Emirleri.indexOf('bitis_tarihi')], 'bitis_tarihi');
  assert.ok(oku('Is_Emirleri', 3, 'bitis_tarihi'));
  const gunde = (gun) => g.eylemDurum_({ baslangic: gun, bitis: gun }, { rol: 'yonetici', ad: 'Y' }).is_emirleri;
  assert.strictEqual(gunde('2030-03-08').length, 2);
  assert.strictEqual(gunde('2030-03-08')[0].bitis_tarihi, '2030-03-12');
  assert.strictEqual(gunde('2030-03-13').length, 0);
  const sofor = g.eylemDurum_({}, { rol: 'sofor', ad: 'S' }).is_emirleri;
  assert.ok(sofor.every((i) => !('bitis_tarihi' in i)));
});

test('tek gunluk iste bitis tarihi bos kalir', () => {
  const { g, oku } = kur();
  g.isOlusturIsle_(istek({ bitis_tarihi: '2030-03-05' }), { ad: 'Y' });
  assert.strictEqual(oku('Is_Emirleri', 3, 'bitis_tarihi'), '');
});

const Y = { rol: 'yonetici', ad: 'Y' };

test('birlikte acilan isler ayni grupta gorunur; sofore grup gitmez', () => {
  const { g } = kur();
  g.isOlusturIsle_(istek(), Y);
  const tumu = g.eylemDurum_({ tumu: '1' }, Y).is_emirleri;
  const grup = (id) => tumu.filter((i) => i.is_id === id)[0].grup_id;
  assert.strictEqual(grup('IE-0003'), 'b1');
  assert.strictEqual(grup('IE-0004'), 'b1');
  assert.strictEqual(grup('IE-0001'), '');
  assert.ok(g.eylemDurum_({}, { rol: 'sofor', ad: 'S' }).is_emirleri.every((i) => !('grup_id' in i)));
});

test('is_guncelle: yalniz gonderilen alan degisir, bireysel degisiklik korunur', () => {
  const { g, sayfalar, oku } = kur();
  sayfalar.Tarlalar.d[1][2] = 'Buğday';
  g.isOlusturIsle_(istek(), Y);
  // Tek isin notu ayrica degisir.
  assert.strictEqual(g.isGuncelleIsle_({ is_id: 'IE-0004', plan_notu: 'yalniz bu', istemci_islem_id: 'g1' }, Y).adet, 1);
  assert.strictEqual(oku('Is_Emirleri', 3, 'plan_notu'), 'not');
  // Grup tarihi degisince notlar oldugu gibi kalir.
  const y = g.isGuncelleIsle_({ is_idler: ['IE-0003', 'IE-0004'], planlanan_tarih: '2030-04-01', bitis_tarihi: '2030-04-09', istemci_islem_id: 'g2' }, Y);
  assert.strictEqual(JSON.stringify(y), JSON.stringify({ ok: true, adet: 2, atlanan: 0 }));
  assert.strictEqual(oku('Is_Emirleri', 3, 'plan_notu'), 'not');
  assert.strictEqual(oku('Is_Emirleri', 4, 'plan_notu'), 'yalniz bu');
  const isler = g.eylemDurum_({ tumu: '1' }, Y).is_emirleri.filter((i) => i.grup_id === 'b1');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(isler.map((i) => [i.planlanan_tarih, i.bitis_tarihi]))),
    [['2030-04-01', '2030-04-09'], ['2030-04-01', '2030-04-09']]);
});

test('is_guncelle: bos doz isin dozunu korur, yeni girdi mahsulden dolar, toplam yenilenir', () => {
  const { g, sayfalar, oku } = kur();
  sayfalar.Tarlalar.d[1][2] = 'Buğday';
  g.isOlusturIsle_(istek({ girdiler: [] }), Y);
  g.isGuncelleIsle_({ is_idler: ['IE-0003', 'IE-0004'], girdiler: [{ ad: 'Ilac', doz: '' }], istemci_islem_id: 'g3' }, Y);
  assert.strictEqual(oku('Is_Emirleri', 3, 'doz_1'), 3);
  assert.strictEqual(oku('Is_Emirleri', 4, 'doz_1'), '');
  assert.strictEqual(oku('Is_Emirleri', 3, 'toplam_ozet'), 'Ilac 3 L/da x 10 da = 30 L');
  g.isGuncelleIsle_({ is_id: 'IE-0003', girdiler: [{ ad: 'Ilac', doz: 5 }], istemci_islem_id: 'g4' }, Y);
  g.isGuncelleIsle_({ is_idler: ['IE-0003', 'IE-0004'], girdiler: [{ ad: 'Ilac', doz: '' }], istemci_islem_id: 'g5' }, Y);
  assert.strictEqual(oku('Is_Emirleri', 3, 'doz_1'), 5);
});

test('is_guncelle ve toplu iptal baslanan ise dokunmaz; gecersiz istek hic yazmaz', () => {
  const { g, oku } = kur();
  const hata = (p) => g.isGuncelleIsle_(Object.assign({ is_id: 'IE-0001', istemci_islem_id: 'g6' }, p), Y).hata;
  assert.strictEqual(hata({}), 'degisiklik_yok');
  assert.strictEqual(hata({ planlanan_tarih: '' }), 'tarih_gecersiz');
  assert.strictEqual(hata({ bitis_tarihi: '2025-01-01' }), 'bitis_gecersiz');
  assert.strictEqual(hata({ girdiler: [{ ad: 'Yok' }] }), 'girdi_gecersiz');
  assert.strictEqual(hata({ is_id: 'IE-9999', plan_notu: 'x' }), 'is_bulunamadi');
  const y = g.isGuncelleIsle_({ is_idler: ['IE-0001', 'IE-0002'], plan_notu: 'x', istemci_islem_id: 'g7' }, Y);
  assert.strictEqual(JSON.stringify(y), JSON.stringify({ ok: true, adet: 1, atlanan: 1 }));
  assert.strictEqual(oku('Is_Emirleri', 2, 'plan_notu'), '');
  const iptal = g.isIptalIsle_({ is_idler: ['IE-0001', 'IE-0002'], istemci_islem_id: 'g8' }, Y);
  assert.strictEqual(JSON.stringify(iptal), JSON.stringify({ ok: true, adet: 1, atlanan: 1 }));
  assert.strictEqual(oku('Is_Emirleri', 2, 'durum'), 'Tamamlandı');
});

test('basla ve tamamla: cevrimdisi gonderimde dokunulan an kaydedilir, uydurma zaman yok sayilir', () => {
  const { g, oku } = kur();
  const S = { rol: 'sofor', ad: 'Hakkı' };
  const ms = (v) => new Date(v).getTime();
  const saatOnce = Date.now() - 2 * 3600000;
  g.baslaIsle_({ is_id: 'IE-0001', istemci_islem_id: 'z1', istemci_zamani: saatOnce - 3600000 }, S);
  assert.strictEqual(ms(oku('Is_Emirleri', 1, 'baslama_zamani')), saatOnce - 3600000);
  g.tamamlaIsle_({ is_id: 'IE-0001', istemci_islem_id: 'z2', istemci_zamani: saatOnce }, S);
  assert.strictEqual(ms(oku('Is_Emirleri', 1, 'tamamlanma_zamani')), saatOnce);
  // Kayitlar sunucuya ulasma zamanini tutar (geri al suresi buna gore).
  assert.ok(Math.abs(ms(oku('Kayitlar', 2, 'zaman') + 'Z') - Date.now()) < 120000);

  // Gelecek ya da 7 gunden eski zaman: sunucu saati kullanilir.
  for (const [no, zaman] of [['IE-0001', Date.now() + 3600000], ['IE-0001', Date.now() - 8 * 24 * 3600000], ['IE-0001', 'abc']]) {
    g.geriAlIsle_({ is_id: no, istemci_islem_id: 'g' + Math.random() }, { rol: 'yonetici', ad: 'Y' });
    g.tamamlaIsle_({ is_id: no, istemci_islem_id: 'z' + Math.random(), istemci_zamani: zaman }, S);
    assert.ok(Math.abs(ms(oku('Is_Emirleri', 1, 'tamamlanma_zamani')) - Date.now()) < 120000);
  }
});

// ---- Tamamlama havasi (04 bolum 4.9) ----
// Istanbul saatiyle "yyyy-MM-ddTHH:00" (havaSaati_ bicimi).
const istSaat = (ms) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':00';
};

function havaKur(yanitFn) {
  const k = kur();
  const istekler = [];
  const loglar = [];
  const eskiBicim = k.g.Utilities.formatDate;
  k.g.Utilities.formatDate = (d, tz, bicim) => (bicim === "yyyy-MM-dd'T'HH:00" ? istSaat(d.getTime()) : eskiBicim(d, tz, bicim));
  k.g.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) };
  k.g.Logger = { log: (m) => loglar.push(m) };
  k.g.UrlFetchApp = {
    fetch(url) {
      istekler.push(url);
      const y = yanitFn(url);
      return { getResponseCode: () => y.kod, getContentText: () => JSON.stringify(y.govde) };
    }
  };
  return Object.assign(k, { istekler, loglar });
}

const saatlik = (saat) => ({
  hourly: {
    time: ['2000-01-01T00:00', saat], temperature_2m: [0, 18.44], relative_humidity_2m: [0, 61.6], precipitation: [0, 0.04],
    weather_code: [0, 2], wind_speed_10m: [0, 12.6], wind_direction_10m: [0, 316], wind_gusts_10m: [0, 25.2]
  }
});

test('havaSatiri_: saatin degerleri Turkce ve yuvarlanmis; saat yoksa null', () => {
  const { g } = kur();
  const saat = '2026-12-09T15:00';
  assert.deepStrictEqual(JSON.parse(JSON.stringify(g.havaSatiri_(saatlik(saat), saat))),
    ['Parçalı bulutlu', 18.4, 13, 'KB', 25, 0, 62]);
  assert.strictEqual(g.havaSatiri_(saatlik(saat), '2026-12-09T16:00'), null);
  assert.strictEqual(g.havaSatiri_({}, saat), null);
  assert.strictEqual(g.havaKodMetni_(1234), 'Bilinmiyor');
});

test('tamamla: dokunulan saatin havasi Evrese noktasindan alinip yaziliyor; yalniz yonetici goruyor', () => {
  // Cevrimdisi: 3 saat once basildi, ama gun degismeden. Sofor yalniz bugun tamamlanani
  // gorur; sahte formatDate gunu UTC'ye gore hesaplar (aksi halde 00:00-03:00 UTC'de liste bos).
  const dokunma = Math.max(Date.now() - 3 * 3600000, new Date().setUTCHours(0, 0, 0, 0));
  const { g, oku, isler, istekler, sayfalar } = havaKur(() => ({ kod: 200, govde: saatlik(istSaat(Math.round(dokunma / 3600000) * 3600000)) }));
  const S = { rol: 'sofor', ad: 'Hakkı' };
  const y = g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'h1', istemci_zamani: dokunma }, S);
  assert.strictEqual(JSON.stringify(y), '{"ok":true}');
  assert.strictEqual(istekler.length, 1);
  assert.ok(istekler[0].includes('latitude=40.66528&longitude=26.88028'));
  assert.ok(istekler[0].includes('start_date=' + istSaat(Math.round(dokunma / 3600000) * 3600000).slice(0, 10)));
  assert.ok(!/Dere|IE-0001|Hak/.test(istekler[0]));
  assert.strictEqual(oku('Is_Emirleri', 1, 'hava_durumu'), 'Parçalı bulutlu');
  assert.strictEqual(oku('Is_Emirleri', 1, 'hava_ruzgar_kmh'), 13);
  assert.strictEqual(oku('Is_Emirleri', 1, 'hava_nem_yuzde'), 62);
  assert.strictEqual(sayfalar.Is_Emirleri.d[0][g.BASLIKLAR.Is_Emirleri.indexOf('hava_nem_yuzde')], 'hava_nem_yuzde');
  assert.deepStrictEqual(isler()[0].hava, { durum: 'Parçalı bulutlu', sicaklik_c: 18.4, ruzgar_kmh: 13, ruzgar_yonu: 'KB',
    hamle_kmh: 25, yagis_mm: 0, nem_yuzde: 62 });
  assert.strictEqual(isler()[1].hava, null);
  const sofor = JSON.parse(JSON.stringify(g.eylemDurum_({}, S).is_emirleri));
  assert.ok(sofor.length > 0 && sofor.every((i) => !('hava' in i)));

  // Ayni istek tekrar gelirse ya da is zaten tamamsa hava yeniden alinmaz.
  g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'h1' }, S);
  g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'h2' }, S);
  assert.strictEqual(istekler.length, 1);

  // Geri al havayi siler.
  assert.strictEqual(JSON.stringify(g.yaziEylemi_('geri_al', { is_id: 'IE-0001', istemci_islem_id: 'h3' }, { rol: 'yonetici', ad: 'Y' })), '{"ok":true}');
  assert.strictEqual(oku('Is_Emirleri', 1, 'hava_durumu'), '');
  assert.strictEqual(oku('Is_Emirleri', 1, 'hava_sicaklik_c'), '');
});

test('tamamla: Open-Meteo hatasi tamamlamayi bozmaz, hava bos kalir', () => {
  for (const yanit of [{ kod: 500, govde: {} }, { kod: 200, govde: { hourly: { time: [] } } }]) {
    const { g, oku, loglar } = havaKur(() => yanit);
    const y = g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'e1' }, { rol: 'sofor', ad: 'Hakkı' });
    assert.strictEqual(y.ok, true);
    assert.strictEqual(oku('Is_Emirleri', 1, 'durum'), 'Tamamlandı');
    assert.ok(!oku('Is_Emirleri', 1, 'hava_durumu'));
    assert.strictEqual(loglar.length, 1);
  }
});

const isaretle = (g, ek) => g.isIsaretleIsle_(Object.assign({ is_id: 'IE-0001', durum: 'Tamamlandı', sofor: 'Hakkı', tarih: '2026-01-05', istemci_islem_id: 'i' + Math.random() }, ek), Y);
const HAKKI = { rol: 'sofor', ad: 'Hakkı' };

test('is_isaretle: yonetici sofor adina tamamlar, uygun olmayani atlar', () => {
  const { g, oku } = kur();
  const y = isaretle(g, { is_id: undefined, is_idler: ['IE-0001', 'IE-0002'] });
  assert.strictEqual(JSON.stringify(y), JSON.stringify({ ok: true, adet: 1, atlanan: 1, _havaIsleri: ['IE-0001'] }));
  assert.strictEqual(oku('Is_Emirleri', 1, 'durum'), 'Tamamlandı');
  assert.strictEqual(oku('Is_Emirleri', 1, 'ilerleme_yuzde'), 100);
  assert.strictEqual(oku('Is_Emirleri', 1, 'tamamlayan'), 'Hakkı');
  assert.strictEqual(oku('Is_Emirleri', 1, 'tamamlanma_zamani').toISOString(), '2026-01-05T12:00:00.000Z');
  assert.deepStrictEqual([oku('Kayitlar', 1, 'eylem'), oku('Kayitlar', 1, 'sofor')], ['yonetici_tamamla', 'Hakkı']);
});

test('is_isaretle: gecersiz istek hic yazmaz', () => {
  const { g, oku } = kur();
  const hata = (ek) => isaretle(g, ek).hata;
  assert.strictEqual(hata({ durum: 'İptal' }), 'durum_gecersiz');
  assert.strictEqual(hata({ sofor: 'Eski Şoför' }), 'sofor_gecersiz');
  assert.strictEqual(hata({ tarih: '2999-01-01' }), 'tarih_gecersiz');
  assert.strictEqual(hata({ tarih: '2026-02-30' }), 'tarih_gecersiz');
  assert.strictEqual(hata({ saat: '25:00' }), 'saat_gecersiz');
  assert.strictEqual(hata({ is_id: 'IE-0002' }), 'uygun_is_yok');
  assert.strictEqual(oku('Is_Emirleri', 1, 'durum'), 'Yapılacak');
  assert.strictEqual(isaretle(g, { durum: 'Başlandı', saat: '08:30' }).adet, 1);
  assert.strictEqual(oku('Is_Emirleri', 1, 'baslayanlar'), 'Hakkı');
  assert.strictEqual(oku('Is_Emirleri', 1, 'baslama_zamani').toISOString(), '2026-01-05T08:30:00.000Z');
  assert.strictEqual(hata({ tarih: '2026-01-04' }), 'baslamadan_once');
  assert.strictEqual(oku('Is_Emirleri', 1, 'durum'), 'Başlandı');
});

test('is_isaretle: bugun saatsiz isaretleme gelecege yazmaz', () => {
  const { g, oku } = kur();
  const bugun = g.Utilities.formatDate(new Date(), 'Europe/Istanbul', 'yyyy-MM-dd');
  assert.strictEqual(isaretle(g, { tarih: bugun }).ok, true);
  assert.ok(oku('Is_Emirleri', 1, 'tamamlanma_zamani').getTime() <= Date.now());
});

test('tamamlanan ise gec gelen basla ve yarim dokunmaz', () => {
  const { g, oku } = kur();
  isaretle(g);
  const b = g.baslaIsle_({ is_id: 'IE-0001', istemci_islem_id: 'l1' }, HAKKI);
  const y = g.yarimIsle_({ is_id: 'IE-0001', yuzde: 50, istemci_islem_id: 'l2' }, HAKKI);
  assert.deepStrictEqual([b.ok, b.zatenTamam, y.ok, y.zatenTamam], [true, true, true, true]);
  assert.strictEqual(oku('Is_Emirleri', 1, 'durum'), 'Tamamlandı');
  assert.strictEqual(oku('Is_Emirleri', 1, 'ilerleme_yuzde'), 100);
});

test('geri_al: sofor yonetici kaydini geri alamaz, yonetici alir', () => {
  const { g, oku } = kur();
  isaretle(g, { durum: 'Başlandı' });
  isaretle(g);
  assert.strictEqual(g.geriAlIsle_({ is_id: 'IE-0001', istemci_islem_id: 'u1' }, HAKKI).hata, 'yetkisiz');
  assert.strictEqual(g.geriAlIsle_({ is_id: 'IE-0001', istemci_islem_id: 'u2' }, Y).ok, true);
  assert.deepStrictEqual([oku('Is_Emirleri', 1, 'durum'), oku('Is_Emirleri', 1, 'tamamlayan'), oku('Is_Emirleri', 1, 'tamamlanma_zamani')], ['Başlandı', '', '']);
  const ayri = kur();
  isaretle(ayri.g, { durum: 'Başlandı' });
  ayri.g.geriAlIsle_({ is_id: 'IE-0001', istemci_islem_id: 'u3' }, Y);
  assert.deepStrictEqual([ayri.oku('Is_Emirleri', 1, 'durum'), ayri.oku('Is_Emirleri', 1, 'baslayanlar'), ayri.oku('Is_Emirleri', 1, 'baslama_zamani')], ['Yapılacak', '', '']);
  // Art arda geri al bir onceki adima iner.
  g.geriAlIsle_({ is_id: 'IE-0001', istemci_islem_id: 'u4' }, Y);
  assert.deepStrictEqual([oku('Is_Emirleri', 1, 'durum'), oku('Is_Emirleri', 1, 'baslayanlar')], ['Yapılacak', '']);
});

test('arsiv: kayit kaynagi ve sofor adlari yalniz yoneticiye', () => {
  const { g } = kur();
  const S_isler = () => g.eylemDurum_({}, HAKKI).is_emirleri;
  const is = () => g.eylemDurum_({ tumu: '1' }, Y).is_emirleri.filter((i) => i.is_id === 'IE-0001')[0];
  g.baslaIsle_({ is_id: 'IE-0001', istemci_islem_id: 'k1' }, HAKKI);
  isaretle(g, { tarih: g.Utilities.formatDate(new Date(), 'Europe/Istanbul', 'yyyy-MM-dd') });
  assert.deepStrictEqual([is().baslama_kaynagi, is().tamamlama_kaynagi], ['sofor', 'yonetici']);
  g.geriAlIsle_({ is_id: 'IE-0001', istemci_islem_id: 'k2' }, Y);
  assert.deepStrictEqual([is().baslama_kaynagi, is().tamamlama_kaynagi], ['sofor', '']);
  assert.ok(S_isler().every((i) => !('baslama_kaynagi' in i) && !('tamamlama_kaynagi' in i)));
  const s = JSON.stringify(g.eylemIsSecenekleri_());
  assert.deepStrictEqual(JSON.parse(s).soforler, ['Hakkı']);
  assert.ok(!s.includes('gizli-token') && !s.includes('05000000000'));
});

const yeniIsSatiri = (B, sayfalar, isId = '') => {
  const r = B.Is_Emirleri.map(() => '');
  r[B.Is_Emirleri.indexOf('is_id')] = isId;
  r[B.Is_Emirleri.indexOf('tarla')] = 'Dere';
  sayfalar.Is_Emirleri.d.push(r);
  return sayfalar.Is_Emirleri.d.length;
};

test('onEdit: is numarasi kilit altinda verilir; beklerken API\'nin yazdigi numara tekrarlanmaz', () => {
  const { g, B, sayfalar, oku, kilit, olaylar } = kur();
  const satirNo = yeniIsSatiri(B, sayfalar);
  kilit.beklerken = () => yeniIsSatiri(B, sayfalar, 'IE-0003');
  g.onEdit({ range: sayfalar.Is_Emirleri.getRange(satirNo, B.Is_Emirleri.indexOf('tarla') + 1) });
  assert.strictEqual(oku('Is_Emirleri', satirNo - 1, 'is_id'), 'IE-0004');
  assert.deepStrictEqual(olaylar.slice(0, 3), ['kilit', 'flush', 'birak']);
});

test('onEdit: kilit alinamazsa numara verilmez (sonraki duzenlemede verilir)', () => {
  const { g, B, sayfalar, oku, kilit } = kur();
  const satirNo = yeniIsSatiri(B, sayfalar);
  const duzenle = () => g.onEdit({ range: sayfalar.Is_Emirleri.getRange(satirNo, B.Is_Emirleri.indexOf('tarla') + 1) });
  kilit.musait = false;
  duzenle();
  assert.strictEqual(oku('Is_Emirleri', satirNo - 1, 'is_id'), '');
  kilit.musait = true;
  duzenle();
  assert.strictEqual(oku('Is_Emirleri', satirNo - 1, 'is_id'), 'IE-0003');
});

test('is_olustur: satirlar kilit birakilmadan once Sheet\'e islenir', () => {
  const { g, olaylar } = kur();
  g.isOlusturIsle_(istek(), Y);
  assert.strictEqual(olaylar[olaylar.length - 1], 'flush');
});

// Beyaz liste (docs/features/01 §1.5). Bu listeye alan eklemek bilincli bir gizlilik kararidir.
const IZINLI = {
  tarlaYaniti: ['ok', 'surum', 'tarlalar'],
  tarla: ['tarla_id', 'ad', 'koy', 'mahsul', 'alan_da', 'merkez', 'yol_tarifi_url', 'geometri'],
  durumYaniti: ['ok', 'sunucu_zamani', 'yenileme_saniye', 'kullanici_adi', 'is_emirleri', 'konumlar', 'okuma_kaynagi'],
  isEmri: ['is_id', 'tarla_id', 'planlanan_tarih', 'is_turu', 'kisaltma', 'alt_tur', 'alan_da', 'girdiler', 'plan_notu',
    'durum', 'ilerleme_yuzde', 'baslayanlar', 'baslama_zamani', 'tamamlayan', 'tamamlanma_zamani', 'sofor_notu', 'su_lt_da'],
  girdi: ['ad', 'doz', 'birim', 'toplam'],
  konum: ['sofor', 'enlem', 'boylam', 'zaman'],
  profil: ['ad'],
  ayarlarim: ['ok', 'ad', 'telefon', 'foto'],
  // Yonetici okumalari (kopyayla ayni anahtarlar, docs/features/13).
  makineListesi: ['ok', 'makineler', 'servisler', 'ekipman_turleri', 'yaklasanlar', 'yonetici_okuma_kaynagi'],
  bakimOzet: ['ok', 'sayi', 'yonetici_okuma_kaynagi'],
  isSecenekleri: ['ok', 'is_turleri', 'girdiler', 'soforler', 'makineler', 'yonetici_okuma_kaynagi'],
  tarlaIsleri: ['ok', 'isler', 'kadastro', 'yonetici_okuma_kaynagi'],
  makineFotolari: ['ok', 'fotolar']
};
const anahtarlar = (nesne, izinli, ad) => assert.deepStrictEqual(Object.keys(nesne).sort(), izinli.slice().sort(), ad);

test('beyaz liste: sofor yanitlarinda yalniz izinli alanlar var, gizli degerler sizmiyor', () => {
  const { g, B, sayfalar } = kur();
  const hucreYaz = (sekme, i, alan, deger) => { sayfalar[sekme].d[i][B[sekme].indexOf(alan)] = deger; };
  hucreYaz('Tarlalar', 1, 'ic_not', 'GIZLI-NOT');
  hucreYaz('Tarlalar', 1, 'ada', 'GIZLI-ADA');
  hucreYaz('Tarlalar', 1, 'parsel', 'GIZLI-PARSEL');
  const ekle = (sekme, o) => { sayfalar[sekme] = sahteSayfa(sekme, [B[sekme], B[sekme].map((k) => (o[k] === undefined ? '' : o[k]))]); };
  ekle('Soforler', { ad: 'Hakki', telefon: 'GIZLI-TEL', token: 'GIZLI-TOKEN', aktif: 'Evet', link: 'GIZLI-LINK', kod: 'GIZLI-KOD' });
  ekle('Konumlar', { sofor: 'Hakki', enlem: 40.4, boylam: 26.6, dogruluk_m: 'GIZLI-DOGRULUK', zaman: new Date().toISOString() });
  g.Utilities.DigestAlgorithm = { MD5: 'md5' };
  g.Utilities.computeDigest = () => [];
  g.Utilities.base64EncodeWebSafe = () => 'surum';
  const sofor = { rol: 'sofor', ad: 'Hakki' };
  const duz = (x) => JSON.parse(JSON.stringify(x));

  const tarlalar = duz(g.eylemTarlalar_(sofor));
  const durum = duz(g.eylemDurum_({ tumu: '1', baslangic: '2000-01-01' }, sofor));
  const profiller = duz(g.eylemSoforProfilleri_());

  anahtarlar(tarlalar, IZINLI.tarlaYaniti, 'tarlalar yaniti');
  anahtarlar(durum, IZINLI.durumYaniti, 'durum yaniti');
  assert.strictEqual(durum.okuma_kaynagi, 'sheet'); // Ayarlar'da yoksa varsayilan
  assert.ok(tarlalar.tarlalar.length && durum.is_emirleri.length && durum.konumlar.length && profiller.profiller.length);
  tarlalar.tarlalar.forEach((t) => anahtarlar(t, IZINLI.tarla, 'tarla'));
  durum.is_emirleri.forEach((i) => anahtarlar(i, IZINLI.isEmri, 'is emri'));
  durum.is_emirleri.forEach((i) => i.girdiler.forEach((x) => anahtarlar(x, IZINLI.girdi, 'girdi')));
  durum.konumlar.forEach((k) => anahtarlar(k, IZINLI.konum, 'konum'));
  profiller.profiller.forEach((p) => anahtarlar(p, IZINLI.profil, 'profil'));
  assert.ok(!JSON.stringify([tarlalar, durum, profiller]).includes('GIZLI'));

  // Kendi ayarlari: yalniz kendi satiri; telefonunu gorur, baskasininkini ve token/kodu gormez.
  sayfalar.Soforler.d.push(B.Soforler.map((k) => ({ ad: 'Baska', telefon: 'BASKA-TEL', token: 'BASKA-TOKEN', aktif: 'Evet' }[k] || '')));
  const ayarlarim = duz(g.eylemAyarlarim_({ token: 'GIZLI-TOKEN' }));
  anahtarlar(ayarlarim, IZINLI.ayarlarim, 'ayarlarim');
  assert.strictEqual(ayarlarim.telefon, 'GIZLI-TEL');
  assert.ok(!/BASKA|GIZLI-(TOKEN|KOD|LINK)/.test(JSON.stringify(ayarlarim)));
});

test('durum: okuma_kaynagi Ayarlar degerini tasir (sofor ve yonetici)', () => {
  const { g, sekme } = kur();
  sekme('Ayarlar', [{ anahtar: 'okuma_kaynagi', deger: 'golge' }]);
  assert.strictEqual(g.eylemDurum_({}, { rol: 'sofor', ad: 'Hakkı' }).okuma_kaynagi, 'golge');
  assert.strictEqual(g.eylemDurum_({ tumu: '1' }, { rol: 'yonetici', ad: 'Y' }).okuma_kaynagi, 'golge');
});

test('dar canli sekme: ilk API istegi eksik sutunlari ekler, durum bozulmaz (yayin sonrasi menu adimi atlansa da)', () => {
  const { g, B, sayfalar } = kur();
  // Yayindan onceki canli Is_Emirleri: 26 sutunluk sayfa, su_lt_da'ya kadar baslik.
  const eskiGenislik = B.Is_Emirleri.indexOf('su_lt_da') + 1;
  const dar = sahteSayfa('Is_Emirleri', sayfalar.Is_Emirleri.d.map((r) => r.slice(0, eskiGenislik)), true);
  let eklenen = 0;
  const ekle = dar.insertColumnsAfter;
  dar.insertColumnsAfter = (sonra, adet) => { eklenen += adet; ekle(sonra, adet); };
  sayfalar.Is_Emirleri = dar;
  assert.ok(B.Is_Emirleri.length > 26);
  assert.throws(() => g.eylemDurum_({}, HAKKI), /disinda/);

  const bellek = {};
  g.CacheService = { getScriptCache: () => ({ get: (k) => bellek[k] || null, put: (k, v) => { bellek[k] = v; } }) };
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => (k === 'YONETICI_TOKEN' ? 'yonetici-anahtari-123' : null) }) };
  g.ContentService = { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ s, setMimeType() { return this; } }) };
  g.Logger = { log() {} };
  const istek = (token) => JSON.parse(g.istekIsle_({ parameter: { action: 'durum', token } }, 'GET').s);

  const y = istek('gizli-token');
  assert.strictEqual(y.ok, true);
  assert.ok(y.is_emirleri.length > 0);
  assert.strictEqual(dar.getMaxColumns(), B.Is_Emirleri.length);
  assert.strictEqual(istek('yonetici-anahtari-123').ok, true);
  assert.strictEqual(eklenen, B.Is_Emirleri.length - 26); // ikinci istek onbellekten, yeniden eklemez
});

// ---- Ilaclama: dekara su (su_lt_da) ----
test('is_olustur: ilaclamada su_lt_da yazilir, virgul kabul, durum yanitinda gelir', () => {
  const { g, oku, isler } = kur();
  assert.strictEqual(g.isOlusturIsle_(istek({ su_lt_da: '20,5' }), Y).ok, true);
  assert.strictEqual(oku('Is_Emirleri', 3, 'su_lt_da'), 20.5);
  assert.strictEqual(isler().filter((i) => i.is_id === 'IE-0003')[0].su_lt_da, 20.5);
  const sofor = JSON.parse(JSON.stringify(g.eylemDurum_({}, { rol: 'sofor', ad: 'S' }).is_emirleri));
  assert.ok(sofor.every((i) => 'su_lt_da' in i));
});

test('is_olustur: su bos birakilabilir, ilaclama disinda yazilmaz', () => {
  const { g, sayfalar, oku } = kur();
  g.isOlusturIsle_(istek(), Y);
  assert.strictEqual(oku('Is_Emirleri', 3, 'su_lt_da'), '');
  sayfalar.Is_Turleri.d.push(['Gübreleme', 'Hayır', '']);
  g.isOlusturIsle_(istek({ is_turu: 'Gübreleme', girdiler: [], su_lt_da: 20, istemci_islem_id: 'b2' }), Y);
  assert.strictEqual(oku('Is_Emirleri', 5, 'is_turu'), 'Gübreleme');
  assert.strictEqual(oku('Is_Emirleri', 5, 'su_lt_da'), '');
});

test('is_olustur: gecersiz su hic satir yazmaz', () => {
  const { g, sayfalar } = kur();
  assert.strictEqual(g.isOlusturIsle_(istek({ su_lt_da: 'abc' }), Y).hata, 'su_gecersiz');
  assert.strictEqual(g.isOlusturIsle_(istek({ su_lt_da: -1 }), Y).hata, 'su_gecersiz');
  assert.strictEqual(sayfalar.Is_Emirleri.d.length, 3);
});

test('is_guncelle: su yalniz gonderilince degisir; gecersiz su reddedilir', () => {
  const { g, oku } = kur();
  g.isOlusturIsle_(istek({ su_lt_da: 20 }), Y);
  g.isGuncelleIsle_({ is_id: 'IE-0003', plan_notu: 'yeni', istemci_islem_id: 's1' }, Y);
  assert.strictEqual(oku('Is_Emirleri', 3, 'su_lt_da'), 20);
  g.isGuncelleIsle_({ is_idler: ['IE-0003', 'IE-0004'], su_lt_da: '15', istemci_islem_id: 's2' }, Y);
  assert.strictEqual(oku('Is_Emirleri', 3, 'su_lt_da'), 15);
  assert.strictEqual(oku('Is_Emirleri', 4, 'su_lt_da'), 15);
  g.isGuncelleIsle_({ is_id: 'IE-0003', su_lt_da: '', istemci_islem_id: 's3' }, Y);
  assert.strictEqual(oku('Is_Emirleri', 3, 'su_lt_da'), '');
  assert.strictEqual(g.isGuncelleIsle_({ is_id: 'IE-0003', su_lt_da: 'x', istemci_islem_id: 's4' }, Y).hata, 'su_gecersiz');
});

test('is_guncelle: ilaclama olmayan ise su yazilmaz', () => {
  const { g, sayfalar, oku } = kur();
  sayfalar.Is_Turleri.d.push(['Gübreleme', 'Hayır', '']);
  g.isOlusturIsle_(istek({ is_turu: 'Gübreleme', girdiler: [] }), Y);
  g.isGuncelleIsle_({ is_id: 'IE-0003', su_lt_da: 30, istemci_islem_id: 's5' }, Y);
  assert.strictEqual(oku('Is_Emirleri', 3, 'su_lt_da'), '');
});

test('durum: Sheet e elle yazilan su degeri sayiya cevrilir, anlamsizsa bos gider', () => {
  const { g, sayfalar, B, isler } = kur();
  const k = B.Is_Emirleri.indexOf('su_lt_da');
  sayfalar.Is_Emirleri.d[1][k] = '20,5';
  sayfalar.Is_Emirleri.d[2][k] = '20 lt';
  assert.strictEqual(isler()[0].su_lt_da, 20.5);
  assert.strictEqual(isler()[1].su_lt_da, '');
  sayfalar.Is_Emirleri.d[2][k] = vm.runInContext('new Date(2026, 4, 20)', g);
  assert.strictEqual(isler()[1].su_lt_da, '');
});

// Yapistirma: aralik birden cok satir ve sutun kapsar.
const yapistir = (g, B, sayfalar, satirlar, kolonlar) => {
  const ilk = sayfalar.Is_Emirleri.d.length + 1;
  satirlar.forEach((o) => sayfalar.Is_Emirleri.d.push(B.Is_Emirleri.map((k) => (o[k] === undefined ? '' : o[k]))));
  const sutun = B.Is_Emirleri.indexOf(kolonlar[0]) + 1;
  const genislik = B.Is_Emirleri.indexOf(kolonlar[kolonlar.length - 1]) + 2 - sutun;
  g.onEdit({ range: sayfalar.Is_Emirleri.getRange(ilk, sutun, satirlar.length, genislik) });
  return ilk - 1; // d dizisindeki ilk indeks
};

test('onEdit: yapistirilan her satir numara, alan ve kod alir; kilit bir kez alinir', () => {
  const { g, B, sayfalar, oku, olaylar } = kur();
  const i = yapistir(g, B, sayfalar, [{ tarla: 'Dere' }, { tarla: 'Tepe' }, {}], ['tarla']);
  assert.deepStrictEqual([oku('Is_Emirleri', i, 'is_id'), oku('Is_Emirleri', i + 1, 'is_id')], ['IE-0003', 'IE-0004']);
  assert.deepStrictEqual([oku('Is_Emirleri', i, 'alan_da'), oku('Is_Emirleri', i + 1, 'alan_da')], [10, 20]);
  assert.deepStrictEqual([oku('Is_Emirleri', i, 'tarla_id'), oku('Is_Emirleri', i + 1, 'tarla_id')], ['T001', 'T002']);
  assert.strictEqual(oku('Is_Emirleri', i + 2, 'is_id'), '', 'bos satira numara verilmez');
  assert.strictEqual(olaylar.filter((o) => o === 'kilit').length, 1);
});

test('onEdit: tarihten baslayan satir yapistirmasinda doz ve toplam dolar, elle doz korunur', () => {
  const { g, B, sayfalar, oku } = kur();
  sayfalar.Tarlalar.d[1][B.Tarlalar.indexOf('mahsul')] = 'Buğday';
  sayfalar.Tarlalar.d[2][B.Tarlalar.indexOf('mahsul')] = 'Buğday';
  const i = yapistir(g, B, sayfalar,
    [{ tarla: 'Dere', girdi_1: 'Ilac' }, { tarla: 'Tepe', girdi_1: 'Ilac', doz_1: 5 }],
    ['planlanan_tarih', 'girdi_1']);
  assert.deepStrictEqual([oku('Is_Emirleri', i, 'doz_1'), oku('Is_Emirleri', i + 1, 'doz_1')], [3, 5]);
  assert.strictEqual(oku('Is_Emirleri', i, 'toplam_ozet'), 'Ilac 3 L/da x 10 da = 30 L');
  assert.strictEqual(oku('Is_Emirleri', i + 1, 'toplam_ozet'), 'Ilac 5 L/da x 20 da = 100 L');
});

test('onEdit: baslik satirini da kapsayan yapistirma veri satirlarini isler, basliga yazmaz', () => {
  const { g, B, sayfalar, oku } = kur();
  yeniIsSatiri(B, sayfalar);
  const baslik = sayfalar.Is_Emirleri.d[0].slice();
  const sutun = B.Is_Emirleri.indexOf('tarla') + 1;
  g.onEdit({ range: sayfalar.Is_Emirleri.getRange(1, sutun, sayfalar.Is_Emirleri.d.length, 1) });
  assert.strictEqual(oku('Is_Emirleri', 3, 'is_id'), 'IE-0003');
  assert.deepStrictEqual(sayfalar.Is_Emirleri.d[0].slice(0, baslik.length), baslik);
});

// Open-Meteo sahtesi: istenen gunun 24 saati, her saat ayni degerler.
const tumGun = (url) => {
  const gun = url.match(/start_date=([\d-]+)/)[1];
  const time = Array.from({ length: 24 }, (_, s) => gun + 'T' + String(s).padStart(2, '0') + ':00');
  const dolu = (v) => time.map(() => v);
  return { kod: 200, govde: { hourly: { time, temperature_2m: dolu(9.5), relative_humidity_2m: dolu(80), precipitation: dolu(0.6),
    weather_code: dolu(61), wind_speed_10m: dolu(22), wind_direction_10m: dolu(180), wind_gusts_10m: dolu(40) } } };
};

test('is_isaretle: yonetici sofor adina tamamlayinca hava yazilir; ayni gun bir kez cekilir; eski gun arsivden', () => {
  const { g, oku, istekler } = havaKur(tumGun);
  g.isOlusturIsle_(istek(), Y); // IE-0003, IE-0004
  const y = g.yaziEylemi_('is_isaretle', { is_idler: ['IE-0001', 'IE-0002', 'IE-0003', 'IE-0004'], durum: 'Tamamlandı',
    sofor: 'Hakkı', tarih: '2026-01-05', saat: '10:00', istemci_islem_id: 'm1' }, Y);
  assert.strictEqual(JSON.stringify(y), JSON.stringify({ ok: true, adet: 3, atlanan: 1 }));
  assert.strictEqual(istekler.length, 1);
  assert.ok(istekler[0].startsWith('https://historical-forecast-api.open-meteo.com/'));
  for (const i of [1, 3, 4]) assert.strictEqual(oku('Is_Emirleri', i, 'hava_durumu'), 'Yağmurlu');
  assert.ok(!oku('Is_Emirleri', 2, 'hava_durumu'), 'zaten tamam olan eski ise hava yazilmaz');
  assert.strictEqual(oku('Is_Emirleri', 1, 'hava_ruzgar_yonu'), 'G');

  // Baslandi isareti hava cekmez; geri al havayi siler.
  g.yaziEylemi_('geri_al', { is_id: 'IE-0003', istemci_islem_id: 'm2' }, Y);
  assert.strictEqual(oku('Is_Emirleri', 3, 'hava_durumu'), '');
  g.yaziEylemi_('is_isaretle', { is_id: 'IE-0003', durum: 'Başlandı', sofor: 'Hakkı', tarih: '2026-01-05', istemci_islem_id: 'm3' }, Y);
  assert.strictEqual(istekler.length, 1);
});

test('havaUrl_: son 80 gun normal adres, daha eskisi arsiv adresi', () => {
  const { g } = kur();
  const simdi = new Date('2026-12-10T09:00:00Z');
  assert.ok(g.havaUrl_('2026-12-01', simdi).startsWith('https://api.open-meteo.com/'));
  assert.ok(g.havaUrl_('2026-09-21', simdi).startsWith('https://api.open-meteo.com/'));
  assert.ok(g.havaUrl_('2026-09-20', simdi).startsWith('https://historical-forecast-api.open-meteo.com/'));
});

test('beyaz liste: makineli iste sofora yalniz makine kimligi, adi ve turu gider', () => {
  const { g, B, sayfalar, sekme } = kur();
  sayfalar.Is_Emirleri.d[1][B.Is_Emirleri.indexOf('planli_makineler')] = 'M001';
  sekme('Makineler', [{ makine_id: 'M001', ad: 'Mavi', tur: 'Traktör', durum: 'Çalışıyor', marka: 'GIZLI', model: 'GIZLI', seri_no: 'GIZLI', plaka: 'GIZLI', ic_not: 'GIZLI', kitapcik_id: 'GIZLI', ruhsat_dosya_id: 'GIZLI', sigorta_bitis: 'GIZLI' }]);
  sekme('Is_Makineleri', [{ is_id: 'IE-0001', sofor: 'Hakki', traktor_id: 'M001' }, { is_id: 'IE-0001', sofor: 'Baska', traktor_id: 'M001' }]);
  const durum = JSON.parse(JSON.stringify(g.eylemDurum_({ baslangic: '2000-01-01' }, { rol: 'sofor', ad: 'Hakki' })));
  anahtarlar(durum, IZINLI.durumYaniti.concat('makineler'), 'durum yaniti');
  const is = durum.is_emirleri.filter((i) => i.is_id === 'IE-0001')[0];
  anahtarlar(is, IZINLI.isEmri.concat('planli_makineler', 'makinem'), 'makineli is');
  anahtarlar(is.makinem, ['traktor_id', 'ekipman_id'], 'secim');
  anahtarlar(durum.makineler[0], ['makine_id', 'ad', 'tur'], 'makine');
  assert.ok(!JSON.stringify(durum).includes('GIZLI'));

  // Saat sorulacak traktorde (12.5) yalniz soru icin gereken alanlar eklenir.
  sayfalar.Makineler.d[1][B.Makineler.indexOf('sayac')] = 'saat';
  sekme('Saat_Okumalari', []);
  sekme('Bakim_Planlari', []);
  sekme('Bakim_Kayitlari', []);
  const sorulu = JSON.parse(JSON.stringify(g.eylemDurum_({ baslangic: '2000-01-01' }, { rol: 'sofor', ad: 'Hakki' })));
  anahtarlar(sorulu.makineler[0], ['makine_id', 'ad', 'tur', 'saat_sor', 'son_saat', 'son_saat_tarihi'], 'sorulan makine');
  assert.ok(!JSON.stringify(sorulu).includes('GIZLI'));
});

test('beyaz liste: yonetici okumalari yonetici_okuma_kaynagi tasir (yoksa ya da bossa sheet)', () => {
  const { g, sekme } = kur();
  const Y = { rol: 'yonetici', ad: 'Y' };
  const yanitlar = () => ({
    makineListesi: g.eylemMakineListesi_(), bakimOzet: g.eylemBakimOzet_(), isSecenekleri: g.eylemIsSecenekleri_(),
    tarlaIsleri: g.eylemTarlaIsleri_({ tarla_id: 'T001' }, Y)
  });
  const dene = (beklenen) => Object.entries(yanitlar()).forEach(([ad, y]) => {
    anahtarlar(y, IZINLI[ad], ad);
    assert.strictEqual(y.yonetici_okuma_kaynagi, beklenen, ad);
  });
  dene('sheet');
  sekme('Ayarlar', [{ anahtar: 'yonetici_okuma_kaynagi', deger: '' }]);
  dene('sheet');
  sekme('Ayarlar', [{ anahtar: 'yonetici_okuma_kaynagi', deger: 'supabase' }]);
  dene('supabase');
  anahtarlar(g.eylemMakineFotolari_(), IZINLI.makineFotolari, 'makine_fotolari');
});
