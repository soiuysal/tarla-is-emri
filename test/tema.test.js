// Renkler tek yerden degisir: web/css/tema.css. Calistirma: node --test "test/*.test.js"
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const oku = (f) => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');
const HEX = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g;
const renkler = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '').split('{').slice(1)
  .flatMap((blok) => blok.split('}')[0].match(HEX) || []);

const STILLER = ['css/ortak.css', 'css/sofor.css', 'css/isler.css', 'css/konum.css', 'css/tarlalar.css', 'css/makineler.css', 'css/ust-cubuk.css', 'css/kabuk.css', 'css/yonetici.css', 'css/tarlalar-yonetici.css', 'css/isler-yonetici.css', 'css/cks-yonetici.css', 'css/finans-ortak.css', 'css/finans-rapor.css', 'css/finans-defter.css'];
for (const dosya of [...STILLER, 'css/hava.css']) {
  test(dosya + ': renk kodu yok, hepsi tema degiskeni', () => {
    const kalan = renkler(oku(dosya)).filter((r) => !(dosya === 'css/hava.css' && HAVA_GRAFIK.includes(r)));
    assert.deepStrictEqual(kalan, []);
  });
}
// Hava grafigi serileri (veri gorsellestirme) kendi paletini korur.
const HAVA_GRAFIK = ['#191919', '#666666', '#e7e7e7', '#c2c2c2', '#f47230', '#257de0', '#ec4647', '#00b894', '#7e57c2'];

test('kullanilan her tema degiskeni tanimli', () => {
  const tanimli = new Set((oku('css/tema.css') + STILLER.map(oku).join('') + oku('css/hava.css')).match(/--[a-z-]+(?=\s*:)/g));
  const kullanilan = (STILLER.map(oku).join('') + oku('css/hava.css')).match(/(?<=var\()--[a-z-]+/g);
  assert.deepStrictEqual(kullanilan.filter((d) => !tanimli.has(d)), []);
});

test('tema.css her sayfada diger stillerin onunde ve onbellekte', () => {
  for (const sayfa of ['index.html', 'hava.html', 'finans.html']) {
    const html = oku(sayfa);
    assert.ok(html.includes('css/tema.css'), sayfa);
    assert.ok(html.indexOf('css/tema.css') < html.indexOf('.css">', html.indexOf('css/tema.css') + 12), sayfa);
  }
  assert.ok(oku('sw.js').includes("'css/tema.css'"));
  assert.ok(oku('sw.js').includes("'icons/ikonlar.svg'"));
});

test('ikonlar: kullanilan her ikon sprite icinde var', () => {
  const var_ = new Set([...oku('icons/ikonlar.svg').matchAll(/<symbol id="([a-z-]+)"/g)].map((m) => m[1]));
  const kaynak = ['index.html', 'js/arayuz/bicim.js', 'js/konum/konum-arayuz.js', 'js/tarlalar/olcum.js'].map(oku).join('\n');
  const istenen = [...kaynak.matchAll(/ikonlar\.svg#([a-z-]+)|ikonHtml\('([a-z-]+)'/g)].map((m) => m[1] || m[2]);
  assert.ok(istenen.length >= 8);
  assert.deepStrictEqual(istenen.filter((a) => !var_.has(a)), []);
});

test('logo kendi renkleriyle gosterilir (filtre deseni yok eder)', () => {
  const css = STILLER.map(oku).join('') + oku('css/tema.css');
  assert.ok(!/logo-filtre|#ust-logo\s*\{[^}]*filter\s*:/.test(css));
  assert.ok(/#ust-logo\s*\{[^}]*background:\s*var\(--logo-zemin\)/.test(css));
});
