const test = require('node:test');
const assert = require('node:assert');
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
  o.sekme('Ayarlar', [{ anahtar: 'yonetici_eposta', deger: 'y@ornek.test' }]);
  return Object.assign({ ozellik, giden }, o);
}

test('gonderim: mail gider ve isaret ilerler', () => {
  const o = gonderimOrtami(false);
  o.g.gunSonuRaporuGonder();
  assert.strictEqual(o.giden.length, 1);
  assert.strictEqual(o.giden[0][0], 'y@ornek.test');
  assert.ok(o.ozellik.GUN_SONU_SON_RAPOR);
});

test('gonderim: mail hatasinda isaret ilerlemez', () => {
  const o = gonderimOrtami(true);
  assert.throws(() => o.g.gunSonuRaporuGonder(), /kota/);
  assert.strictEqual(o.ozellik.GUN_SONU_SON_RAPOR, undefined);
});
