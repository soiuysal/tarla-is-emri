// Parcalara bolunmus ekranlar (giris dosyasi + kur(B) parcalari): parcalarin
// kullandigi her B.x ya giristeki B nesnesinde ya da bir dosyanin disa
// actiklarinda olmali; yoksa ekran tarayicida ilk dokunusta hata verir.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const oku = (f) => fs.readFileSync(path.join(__dirname, '..', 'web', 'js', f), 'utf8');
const GRUPLAR = {
  'makineler/yonetici-makineler.js': ['makineler/yonetici-makine-liste.js', 'makineler/yonetici-makine-detay.js', 'makineler/yonetici-makine-bakim.js'],
  'tarlalar/tarla-detay.js': ['tarlalar/tarla-detay-urun.js', 'tarlalar/tarla-detay-yonetim.js', 'tarlalar/tarla-detay-sinir.js', 'tarlalar/tarla-detay-kisiler.js', 'tarlalar/tarla-detay-isler.js', 'tarlalar/tarla-detay-not.js'],
  'isler/yonetici-faaliyet.js': ['isler/yonetici-faaliyet-suzgec.js', 'isler/yonetici-faaliyet-harita.js', 'isler/yonetici-faaliyet-liste.js']
};

const anahtarlar = (govde) => [...govde.matchAll(/(?:^|[{,])\s*(\w+)\s*:/g)].map((m) => m[1]);

for (const [giris, parcalar] of Object.entries(GRUPLAR)) {
  test(giris + ': kullanilan her B.x saglanir', () => {
    const g = oku(giris);
    const saglanan = new Set();
    const baslangic = g.match(/var B = \{([\s\S]*?)\n\s*\};/);
    assert.ok(baslangic, 'B nesnesi bulunamadi');
    anahtarlar(baslangic[1].replace(/\/\/.*$/gm, '')).forEach((a) => saglanan.add(a));
    const disa = g.match(/Object\.assign\(B, \{([^}]*)\}/);
    assert.ok(disa, 'Object.assign(B, {...}) bulunamadi');
    anahtarlar(disa[1]).forEach((a) => saglanan.add(a));
    for (const p of parcalar) {
      const son = oku(p).match(/return \{([^}]*)\};\n  \}\n\};\s*$/);
      assert.ok(son, p + ' kur(B) donusu bulunamadi');
      anahtarlar(son[1]).forEach((a) => saglanan.add(a));
    }
    const eksik = new Set();
    for (const f of [giris, ...parcalar]) {
      for (const m of oku(f).matchAll(/\bB\.(\w+)/g)) if (!saglanan.has(m[1])) eksik.add(f + ': B.' + m[1]);
    }
    assert.deepStrictEqual([...eksik], []);
  });
}

// kur(B) calisirken B henuz doldurulmamistir (Object.assign sonra calisir):
// parcanin ust duzeyi B.x okumamali, yalniz islev tanimlamali.
test('parcalarin ust duzeyi B okumaz', () => {
  const ihlal = [];
  for (const parcalar of Object.values(GRUPLAR)) {
    for (const p of parcalar) {
      oku(p).split('\n').forEach((satir, i) => {
        if (/^    (?![ }]|function |return |\/\/)/.test(satir) && /\bB\./.test(satir)) ihlal.push(p + ':' + (i + 1));
      });
    }
  }
  assert.deepStrictEqual(ihlal, []);
});
