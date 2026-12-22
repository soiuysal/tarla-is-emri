// Tarla detayi kadastro: bir tarlanin birden cok parseli (docs/features/03-fields.md 3.4).
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const baglam = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'tarlalar', 'tarla-detay-urun.js'), 'utf8'), baglam);
const U = vm.runInContext('TarlaDetayUrun', baglam);

test('tamamiMi: 1 m2 alti fark tapunun tamami sayilir', () => {
  assert.strictEqual(U.tamamiMi({ tapu_alani_m2: 7515.22, kullanilan_alan_m2: 7515 }), true);
  assert.strictEqual(U.tamamiMi({ tapu_alani_m2: '28669', kullanilan_alan_m2: '7166' }), false);
  assert.strictEqual(U.tamamiMi({ tapu_alani_m2: null, kullanilan_alan_m2: null }), false);
  assert.strictEqual(U.tamamiMi({ tapu_alani_m2: 100, kullanilan_alan_m2: null }), false);
});

test('toplamTapu: bos olanlar atlanir', () => {
  assert.strictEqual(U.toplamTapu([{ tapu_alani_m2: 100 }, { tapu_alani_m2: null }, { tapu_alani_m2: '50.5' }]), 150.5);
  assert.strictEqual(U.toplamTapu([]), 0);
});

test('parselOzeti: bos, tek ve cok parsel', () => {
  assert.strictEqual(U.parselOzeti([], 0), 'Bilgi girilmemiş');
  const tek = { mahalle: 'Keşanoğlu', koy: 'Evreşe', ilce: 'Gelibolu', ada: '143', parsel: '36' };
  assert.strictEqual(U.parselOzeti([tek], 25), 'Keşanoğlu Mah. · Evreşe · Gelibolu · Ada 143 · Parsel 36 · 25 hissedar');
  const iki = [Object.assign({}, tek, { kullanilan_alan_m2: 7515 }), { ada: '143', parsel: '37', kullanilan_alan_m2: '4785' }];
  assert.strictEqual(U.parselOzeti(iki, 0), '2 parsel · 143/36, 143/37 · toplam 12,3 da');
});
