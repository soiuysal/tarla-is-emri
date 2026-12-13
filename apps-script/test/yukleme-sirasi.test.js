// Apps Script dosyalari canlida push sirasiyla yuklenir; hicbir dosya baska bir
// dosyanin genel degiskenini yukleme aninda kullanmamali (kapi mimarisi).
const test = require('node:test');
const assert = require('node:assert');
const { ortamKur } = require('./sahte-sheet');

test('gs dosyalari kapi klasorleri dahil ozyinelemeli yuklenir, test klasoru haric', () => {
  const { dosyalar } = ortamKur();
  assert.ok(dosyalar.length >= 39, `yalniz ${dosyalar.length} dosya yuklendi`);
  assert.ok(dosyalar.every((f) => !f.startsWith('test') && !f.includes('node_modules')));
});

test('gs dosyalari ters sirada yuklenince de API calisir', () => {
  const { g, sekme, dosyalar } = ortamKur({ sira: 'ters' });
  const sirali = dosyalar.slice().sort();
  assert.strictEqual(dosyalar[0], sirali[sirali.length - 1]);

  sekme('Tarlalar', [{ tarla_id: 'T001', ad: 'Dere', alan_da: 10, aktif: 'Evet' }]);
  ['Is_Emirleri', 'Girdiler', 'Is_Turleri', 'Kayitlar', 'Konumlar', 'Ayarlar', 'Soforler'].forEach((ad) => sekme(ad, []));
  const bellek = {};
  g.CacheService = { getScriptCache: () => ({ get: (k) => bellek[k] || null, put: (k, v) => { bellek[k] = v; } }) };
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => (k === 'YONETICI_TOKEN' ? 'yonetici-anahtari-123' : null) }) };
  g.ContentService = { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ s, setMimeType() { return this; } }) };
  g.Logger = { log() {} };

  const y = JSON.parse(g.doGet({ parameter: { action: 'durum', token: 'yonetici-anahtari-123' } }).s);
  assert.strictEqual(y.ok, true);
});
