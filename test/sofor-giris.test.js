// SoforGiris.avatarSlug: Turkce karakter sadelestirme (saf fonksiyon).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function yukle() {
  const ctx = vm.createContext({ console });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'kullanicilar', 'sofor-giris.js'), 'utf8'), ctx, { filename: 'sofor-giris.js' });
  return ctx.SoforGiris;
}

test('avatarSlug: Turkce karakterleri sadelestirir, kucuk harfe cevirir, bosluklari tire yapar', () => {
  const S = yukle();
  assert.strictEqual(S.avatarSlug('Hüsnü'), 'husnu');
  assert.strictEqual(S.avatarSlug('Şükrü Öztürk'), 'sukru-ozturk');
  assert.strictEqual(S.avatarSlug('İsmail Çınar'), 'ismail-cinar');
});
