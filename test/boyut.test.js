// Dosya boyu siniri (docs/features/README.md "Doors"): kaynak dosyalar en fazla
// 400 satir. Henuz bolunmemis dosyalar IZINLI'dadir; liste yalniz kuculur.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const KOK = path.join(__dirname, '..');
const SINIR = 400;
const IZINLI = [
  'web/js/uygulama/app.js',
  'web/js/arayuz/arayuz.js',
  'web/js/makineler/yonetici-makineler.js',
  'web/js/tarlalar/tarla-detay.js',
  'web/js/isler/yonetici-faaliyet.js',
  'web/css/style.css'
];

function kaynaklar() {
  const sonuc = [];
  ['web/js', 'web/css', 'apps-script'].forEach((kok) => {
    fs.readdirSync(path.join(KOK, kok), { recursive: true }).forEach((goreli) => {
      const yol = path.posix.join(kok, goreli.split(path.sep).join('/'));
      if (/(^|\/)(vendor|node_modules|test)(\/|$)/.test(yol) || yol.startsWith('web/js/finans/')) return;
      if (!/\.(js|gs|css)$/.test(yol)) return;
      sonuc.push(yol);
    });
  });
  return sonuc;
}

const satirSayisi = (yol) => fs.readFileSync(path.join(KOK, yol), 'utf8').split('\n').length;

test('kaynak dosyalari 400 satiri gecmez', () => {
  const dosyalar = kaynaklar();
  assert.ok(dosyalar.length > 60, `yalniz ${dosyalar.length} dosya bulundu`);
  const asan = dosyalar.filter((f) => satirSayisi(f) > SINIR && !IZINLI.includes(f));
  assert.deepStrictEqual(asan, []);
});

test('IZINLI listesinde gereksiz dosya yok', () => {
  const gereksiz = IZINLI.filter((f) => !fs.existsSync(path.join(KOK, f)) || satirSayisi(f) <= SINIR);
  assert.deepStrictEqual(gereksiz, []);
});
