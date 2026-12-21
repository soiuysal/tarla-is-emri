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

test('saat, dekar ya da bakim durumunu degistiren eylemler iki hesaplanan sekmeyi iter', () => {
  const { g, yazarlar } = ortam();
  const itenler = yazarlar.filter((ad) => (g.AYNA_EYLEM_SEKMELERI[ad] || []).indexOf('Bakim_Durumlari') > -1);
  assert.deepEqual(itenler, ['bakim_kaydi_ekle', 'bakim_kaydi_gecersiz', 'bakim_plani_kaydet', 'geri_al', 'is_guncelle',
    'is_iptal', 'is_isaretle', 'is_makine', 'makine_kaydet', 'saat_ekle', 'saat_gecersiz', 'saat_gir', 'servis_kaydet', 'tamamla']);
  itenler.forEach((ad) => assert.ok(g.AYNA_EYLEM_SEKMELERI[ad].indexOf('Makine_Saatleri') > -1, ad));
});

test('hassas sekmeler: servis_kaydet ve uc tarla duzenleme eylemi', () => {
  const { g } = ortam();
  const itenler = (sekme) => Object.keys(g.AYNA_EYLEM_SEKMELERI).filter((ad) => g.AYNA_EYLEM_SEKMELERI[ad].indexOf(sekme) > -1).sort();
  assert.deepEqual(itenler('Servisler'), ['servis_kaydet']);
  assert.deepEqual(itenler('Tarla_Kadastro'), ['tarla_duzenle', 'tarla_ekle', 'tarla_guncelle']);
});

test('elle duzenleme haritasindaki her hedef kopyalanan bir sekme', () => {
  const { g } = ortam();
  const tum = Array.from(g.aynaTumSekmeler_());
  Object.keys(g.AYNA_DUZENLEME_SEKMELERI).forEach((ad) => {
    assert.ok(g.BASLIKLAR[ad], ad);
    g.AYNA_DUZENLEME_SEKMELERI[ad].forEach((s) => assert.ok(tum.indexOf(s) > -1, ad + ' -> ' + s));
  });
});
