// Kopya koruma: her yazma eylemi, kopyaya ne yaptigini acikca soylemeli (13-copy.md).
// Yeni bir yazma eylemi AYNA_EYLEM_SEKMELERI'ne (hangi sekmeleri iter) ya da
// AYNA_ETKISIZ_EYLEMLER'e (kopyalanan sutunlara dokunmaz) eklenmeden bu test kirmizi kalir;
// aksi halde Supabase okuyuculari degisikligi 5 dakika gec gorur.
const test = require('node:test');
const assert = require('node:assert');
const { ortamKur } = require('./sahte-sheet');

function ortam() {
  const { g } = ortamKur();
  const tablo = g.eylemTablosu_();
  const yazarlar = Object.keys(tablo).filter((ad) => tablo[ad].yazar).sort();
  return { g, tablo, yazarlar };
}

test('her yazma eylemi kopya haritasinda ya da etkisiz listesinde', () => {
  const { g, yazarlar } = ortam();
  const eksik = yazarlar.filter((ad) => !(ad in g.AYNA_EYLEM_SEKMELERI) && g.AYNA_ETKISIZ_EYLEMLER.indexOf(ad) === -1);
  assert.deepEqual(eksik, [], 'Yeni yazma eylemi: AynaItme.gs AYNA_EYLEM_SEKMELERI ya da AYNA_ETKISIZ_EYLEMLER');
});

test('bir eylem iki listede birden olamaz', () => {
  const { g } = ortam();
  const ikisi = g.AYNA_ETKISIZ_EYLEMLER.filter((ad) => ad in g.AYNA_EYLEM_SEKMELERI);
  assert.deepEqual(ikisi, []);
});

test('listelerde artik var olmayan ya da yazmayan eylem yok', () => {
  const { g, tablo } = ortam();
  const adlar = Object.keys(g.AYNA_EYLEM_SEKMELERI).concat(Array.from(g.AYNA_ETKISIZ_EYLEMLER));
  const fazla = adlar.filter((ad) => !tablo[ad] || !tablo[ad].yazar);
  assert.deepEqual(fazla, []);
});

test('haritadaki her sekme kopyalanan bir sekme', () => {
  const { g } = ortam();
  const tum = Array.from(g.aynaTumSekmeler_());
  Object.keys(g.AYNA_EYLEM_SEKMELERI).forEach((ad) => {
    g.AYNA_EYLEM_SEKMELERI[ad].forEach((s) => assert.ok(tum.indexOf(s) > -1, ad + ' -> ' + s));
  });
});
