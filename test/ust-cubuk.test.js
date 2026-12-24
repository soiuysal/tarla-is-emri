// Her sayfanin ust cubugu ayni (docs/features/11-ui-guidelines.md 11.10).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const oku = (f) => fs.readFileSync(path.join(__dirname, '..', 'web', f), 'utf8');

test('her sayfa ortak ust cubuk stilini yukler', () => {
  for (const s of ['index.html', 'hava.html', 'finans.html']) assert.ok(oku(s).includes('href="css/ust-cubuk.css"'), s);
});

test('ayri sayfalarda her cubuk: geri tusu, logo karesi, baslik', () => {
  for (const s of ['hava.html', 'finans.html']) {
    const cubuklar = oku(s).match(/<header[^]*?<\/header>/g) || [];
    assert.ok(cubuklar.length > 0, s);
    for (const c of cubuklar) {
      assert.match(c, /^<header class="ust-cubuk">[^]*class="uc-geri"[^]*class="uc-logo" src="icons\/logo-mark\.svg"[^]*class="uc-baslik"/, s);
    }
  }
});

test('cubugun olculeri baska stil dosyasinda ezilmez', () => {
  for (const f of ['kabuk.css', 'hava.css', 'finans-ortak.css', 'tarlalar-yonetici.css']) {
    assert.ok(!/(\.td-ust|\.td-geri|\.ust-cubuk|#ust-bar\.kabuklu)\s*\{/.test(oku('css/' + f)), f);
  }
});
