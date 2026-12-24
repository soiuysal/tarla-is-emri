const test = require('node:test');
const assert = require('node:assert');
const vm = require('vm');
const { ortamKur } = require('./sahte-sheet');

const SIMDI = '2026-12-11T20:00:00';
const ONCEKI = '2026-12-10T20:00:00';
const is = (ek) => Object.assign({ is_id: 'IE-1', tarla: 'Dere', is_turu: 'İlaçlama', durum: 'Tamamlandı', ilerleme_yuzde: 100,
  tamamlayan: 'Hakkı', tamamlanma: '2026-12-11T14:32:00', planlanan: '2026-12-11', alan_da: 10, baslayanlar: 'Hakkı' }, ek);
const kayit = (ek) => Object.assign({ zaman: '2026-12-11T14:32:05', is_id: 'IE-1', eylem: 'tamamla' }, ek);
const olustur = (isler, kayitlar) => ortamKur().g.gunSonuRaporuOlustur_(isler, kayitlar, ONCEKI, SIMDI);

test('tamamlanan, suren ve bekleyen isler tek raporda', () => {
  const r = olustur([
    is(),
    is({ is_id: 'IE-2', tarla: 'Tepe', durum: 'Yarım kaldı', ilerleme_yuzde: 50 }),
    is({ is_id: 'IE-3', durum: 'Yapılacak', alan_da: 12.5 }),
    is({ is_id: 'IE-4', durum: 'Yapılacak', planlanan: '2026-12-20' })
  ], [kayit(), kayit({ is_id: 'IE-2', eylem: 'yarim' })]);
  assert.strictEqual(r.konu, 'Gün sonu: 1 iş tamamlandı (11 Aralık)');
  assert.ok(r.govde.includes('- Hakkı: Dere, İlaçlama (14:32)'));
  assert.ok(r.govde.includes('- Hakkı: Tepe, İlaçlama (%50)'));
  assert.ok(r.govde.includes('BEKLEYEN: 1 iş, 12.5 da'));
});

test('hareket yoksa rapor yok: eski yarim is tek basina mail dogurmaz', () => {
  assert.strictEqual(olustur([is({ durum: 'Yarım kaldı' })], [kayit({ zaman: '2026-12-08T10:00:00', eylem: 'yarim' })]), null);
  assert.strictEqual(olustur([is({ durum: 'Yapılacak' })], []), null);
});

test('geri alinan tamamlama raporlanmaz', () => {
  assert.strictEqual(olustur([is({ durum: 'Yapılacak' })], [kayit(), kayit({ eylem: 'geri_al' })]), null);
});

test('rapordan sonra gec ulasan tamamlama sonraki rapora girer, gunuyle', () => {
  const r = olustur([is({ tamamlanma: '2026-12-10T19:00:00' })], [kayit({ zaman: '2026-12-11T07:00:00' })]);
  assert.ok(r.govde.includes('(10.12 19:00)'));
});

test('onceki raporda yer alan tamamlama tekrar gelmez', () => {
  assert.strictEqual(olustur([is()], [kayit({ zaman: ONCEKI })]), null);
});

test('yalniz baslanan is de rapor dogurur', () => {
  const r = olustur([is({ durum: 'Başlandı', ilerleme_yuzde: '' })], [kayit({ eylem: 'basla' })]);
  assert.strictEqual(r.konu, 'Gün sonu: 1 iş sürüyor (11 Aralık)');
});

function gonderimOrtami(mailHatasi) {
  const o = ortamKur();
  const ozellik = {};
  const giden = [];
  o.g.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => ozellik[k] || null, setProperty: (k, v) => { ozellik[k] = v; } }) };
  o.g.MailApp = { sendEmail: (...a) => { if (mailHatasi) throw new Error('kota'); giden.push(a); } };
  o.kilit.waitLock = () => {};
  const simdi = new Date().toISOString().slice(0, 19);
  o.sekme('Is_Emirleri', [{ is_id: 'IE-1', tarla: 'Dere', is_turu: 'İlaçlama', durum: 'Tamamlandı', tamamlayan: 'Hakkı' }]);
  o.sekme('Kayitlar', [{ zaman: simdi, is_id: 'IE-1', eylem: 'tamamla' }]);
  o.sekme('Tarlalar', []);
  o.sekme('Girdiler', []);
  o.sekme('Ayarlar', [{ anahtar: 'yonetici_eposta', deger: 'y@ornek.test' }]);
  return Object.assign({ ozellik, giden }, o);
}

test('gonderim: mail gider ve isaret ilerler', () => {
  const o = gonderimOrtami(false);
  o.g.gunSonuRaporuGonder();
  assert.strictEqual(o.giden.length, 1);
  assert.strictEqual(o.giden[0][0].to, 'y@ornek.test');
  assert.ok(o.giden[0][0].htmlBody.includes('Gün sonu raporu'));
  assert.ok(o.ozellik.GUN_SONU_SON_RAPOR);
});

test('gonderim: mail hatasinda isaret ilerlemez', () => {
  const o = gonderimOrtami(true);
  assert.throws(() => o.g.gunSonuRaporuGonder(), /kota/);
  assert.strictEqual(o.ozellik.GUN_SONU_SON_RAPOR, undefined);
});

const duz = (x) => JSON.parse(JSON.stringify(x));

test('pano verisi: yuzdeler, sofor ozeti, girdi toplami, kalan is turleri', () => {
  const g = ortamKur().g;
  const r = g.gunSonuRaporuOlustur_([
    is({ girdi_1: 'Ilac', doz_1: 0.25, alan_da: 30 }),
    is({ is_id: 'IE-2', tamamlanma: '2026-12-11T09:10:00', girdi_1: 'Ilac', doz_1: 1, alan_da: 10, girdi_6: 'Ilac', doz_6: 1 }),
    is({ is_id: 'IE-3', durum: 'Yapılacak', is_turu: 'Ekim', alan_da: 60 }),
    is({ is_id: 'IE-4', durum: 'İptal' })
  ], [kayit(), kayit({ is_id: 'IE-2' })], ONCEKI, SIMDI, { Ilac: 'L' });
  const v = duz(r.veri);
  assert.deepStrictEqual(v.bugun, { yuzde: 40, biten: 40, toplam: 100 });
  assert.strictEqual(v.sezonBiten, 2);
  const html = g.gunSonuHtml_(r.veri, null, false);
  assert.match(html, /Sezonda tamamlanan: 2 iş/);
  assert.doesNotMatch(html, /Sezon toplamı/);
  assert.deepStrictEqual(v.soforler, [{ ad: 'Hakkı', sayi: 2, da: 40, ilk: '09:10', son: '14:32' }]);
  assert.deepStrictEqual(v.girdiler, [{ ad: 'Ilac', miktar: 27.5, birim: 'L' }]);
  assert.deepStrictEqual(v.kalan, [{ is_turu: 'Ekim', sayi: 1, da: 60 }]);
});

test('html: adlar kacirilir; harita ve hava yoksa bolumleri de yok', () => {
  const g = ortamKur().g;
  const r = g.gunSonuRaporuOlustur_([is({ tarla: '<b>Dere' })], [kayit()], ONCEKI, SIMDI, {});
  const html = g.gunSonuHtml_(r.veri, null, false);
  assert.ok(html.includes('&lt;b&gt;Dere'));
  assert.ok(!html.includes('<b>Dere'));
  assert.ok(!html.includes('cid:harita'));
  assert.ok(!html.includes('Hava (Evreşe)'));
  const tam = g.gunSonuHtml_(r.veri, [{ ad: 'Bugün', durum: 'Açık', enAz: 6, enCok: 13, ruzgar: 14, yon: 'KD', yagis: 0 }], true);
  assert.ok(tam.includes('cid:harita'));
  assert.ok(tam.includes('Hava (Evreşe)'));
});

test('harita noktalari: sinirsiz tarla atlanir, suren isi olan tarla sari, nokta sayisi sinirli', () => {
  const g = ortamKur().g;
  const halka = Array.from({ length: 400 }, (_, n) => [26 + n / 10000, 40 + n / 10000]);
  const n = duz(g.gunSonuHaritaNoktalari_(
    [{ tarla_id: 'T1', hal: 'biten' }, { tarla_id: 'T1', hal: 'suren' }, { tarla_id: 'T2', hal: 'bekleyen' }],
    [{ tarla_id: 'T1', geometri: JSON.stringify({ type: 'Polygon', coordinates: [halka] }), merkez_enlem: 40, merkez_boylam: 26 },
      { tarla_id: 'T2', geometri: '', merkez_enlem: '', merkez_boylam: '' }]));
  assert.strictEqual(n.length, 1);
  assert.strictEqual(n[0].hal, 'suren');
  assert.ok(n[0].halkalar[0].length <= 25);
  assert.deepStrictEqual(n[0].halkalar[0][0], [40, 26]);
});

test('harita ve hava hata verse de mail gider', () => {
  const o = gonderimOrtami(false);
  o.g.Maps = undefined;
  o.g.UrlFetchApp = { fetch: () => { throw new Error('ag'); } };
  o.g.gunSonuRaporuGonder();
  assert.strictEqual(o.giden.length, 1);
});

test('ornek gonderim isareti degistirmez', () => {
  const o = gonderimOrtami(false);
  o.g.SpreadsheetApp.getUi = () => ({ alert() {} });
  o.g.gunSonuOrnekGonder();
  assert.strictEqual(o.giden.length, 1);
  assert.ok(o.giden[0][0].subject.startsWith('ÖRNEK'));
  assert.strictEqual(o.ozellik.GUN_SONU_SON_RAPOR, undefined);
});

// Canli tablo Europe/Berlin, betik Europe/Istanbul: Kayitlar'a yazilan Istanbul saati
// hucrede Berlin saati olarak tarihe cevrilir.
test('Kayitlar saati tablonun saat dilimiyle okunur: 19:00 hareketi ayni aksam raporlanir', () => {
  const o = gonderimOrtami(false);
  const fark = { 'Europe/Berlin': 1, 'Europe/Istanbul': 3 };
  o.g.Utilities.formatDate = (d, tz, bicim) => new Date(d.getTime() + fark[tz] * 3600000).toISOString().slice(0, bicim.length > 12 ? 19 : 10);
  const asil = o.g.SpreadsheetApp.getActiveSpreadsheet;
  o.g.SpreadsheetApp.getActiveSpreadsheet = () => Object.assign(asil(), { getSpreadsheetTimeZone: () => 'Europe/Berlin' });
  // Bir saat onceki hareket (Istanbul saatiyle yazilip Berlin saati sanilmis).
  const hucre = vm.runInContext('new Date(' + (Date.now() - 3600000 + 2 * 3600000) + ')', o.g);
  o.sekme('Kayitlar', [{ zaman: hucre, is_id: 'IE-1', eylem: 'tamamla' }]);
  o.ozellik.GUN_SONU_SON_RAPOR = new Date(Date.now() - 86400000 + 3 * 3600000).toISOString().slice(0, 19);
  o.g.gunSonuRaporuGonder();
  assert.strictEqual(o.giden.length, 1);
});

test('gecmis tarihe isaretlenen is bugunun sayilarina girmez, ayri bolumde tarihiyle gelir', () => {
  const g = ortamKur().g;
  const eski = is({ is_id: 'IE-9', tamamlanma: '2026-11-18T12:00:00', alan_da: 30, hava_durumu: 'Kapalı', hava_sicaklik_c: 18.7, hava_ruzgar_kmh: 23 });
  const r = g.gunSonuRaporuOlustur_([is({ alan_da: 10 }), eski], [kayit(), kayit({ is_id: 'IE-9', eylem: 'yonetici_tamamla' })], ONCEKI, SIMDI, {});
  const v = duz(r.veri);
  assert.strictEqual(v.tamamlanan.length, 1);
  assert.strictEqual(v.gecmis.length, 1);
  assert.strictEqual(v.bitenDa, 10);
  assert.deepStrictEqual(v.soforler, [{ ad: 'Hakkı', sayi: 1, da: 10, ilk: '14:32', son: '14:32' }]);
  assert.ok(r.govde.includes('GEÇMİŞ TARİHLİ'));
  assert.ok(r.govde.includes('(18.11.2026 12:00)'));
  const html = g.gunSonuHtml_(r.veri, null, false);
  assert.match(html, /Geçmiş tarihli işler/);
  assert.match(html, /18\.11\.2026 12:00<br>Kapalı, 18,7 °C, rüzgar 23 km\/sa/);
});

test('yalniz gecmis tarihli is varsa da rapor gider', () => {
  const r = olustur([is({ tamamlanma: '2026-11-18T12:00:00' })], [kayit({ eylem: 'yonetici_tamamla' })]);
  assert.strictEqual(r.konu, 'Gün sonu: 1 geçmiş iş işlendi (11 Aralık)');
});
