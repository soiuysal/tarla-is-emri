// Kapi basina eylem tablosu (kapi mimarisi): tablo, eski EYLEM_ROLLER /
// EYLEM_YONTEM / yazma switch'iyle birebir ayni kalmali. Cevrimdisi kuyrukta
// bekleyen eski eylem adlari yayindan sonra da calismali.
const test = require('node:test');
const assert = require('node:assert');
const vm = require('vm');
const { ortamKur } = require('./sahte-sheet');

// 2026-12-13 itibariyla Api.gs'ten birebir kopya.
const ROLLER = {
  tarlalar: ['sofor', 'yonetici'], durum: ['sofor', 'yonetici'], basla: ['sofor'], yarim: ['sofor'], tamamla: ['sofor'],
  geri_al: ['sofor', 'yonetici'], not_ekle: ['sofor'], is_makine: ['sofor'], saat_gir: ['sofor'], sofor_makineler: ['sofor'],
  konum: ['sofor'], ayarlarim: ['sofor'], ayar_telefon: ['sofor'], ayar_foto: ['sofor'], ayar_kod: ['sofor'],
  sofor_listesi: ['yonetici'], sofor_kod_yenile: ['yonetici'], sofor_ekle: ['yonetici'], sofor_guncelle: ['yonetici'],
  ozet: ['yonetici'], gecmis: ['yonetici'], tarla_ekle: ['yonetici'], tarla_guncelle: ['yonetici'], tarla_duzenle: ['yonetici'],
  mahsul_yenile: ['yonetici'], tarla_isleri: ['yonetici'], is_secenekleri: ['yonetici'], is_olustur: ['yonetici'],
  is_iptal: ['yonetici'], is_guncelle: ['yonetici'], is_isaretle: ['yonetici'], makine_listesi: ['yonetici'],
  bakim_ozet: ['yonetici'], makine_detay: ['yonetici'], bakim_anlatim: ['sofor', 'yonetici'], bakim_resim: ['sofor', 'yonetici'],
  makine_fotolari: ['yonetici'],
  makine_kaydet: ['yonetici'], makine_foto: ['yonetici'], makine_ruhsat: ['yonetici'], makine_kilavuz: ['yonetici'],
  servis_kaydet: ['yonetici'], saat_ekle: ['yonetici'], saat_gecersiz: ['yonetici'], bakim_plani_kaydet: ['yonetici'],
  bakim_kaydi_ekle: ['sofor', 'yonetici'], bakim_kaydi_gecersiz: ['yonetici'],
  oturum_koprusu: ['sofor', 'yonetici']
};
const YONTEM = {
  tarlalar: 'GET', durum: 'GET', ozet: 'GET', gecmis: 'GET', tarla_isleri: 'GET', is_secenekleri: 'GET',
  is_olustur: 'POST', is_iptal: 'POST', is_guncelle: 'POST', is_isaretle: 'POST',
  basla: 'POST', yarim: 'POST', tamamla: 'POST', geri_al: 'POST', not_ekle: 'POST', is_makine: 'POST', saat_gir: 'POST', konum: 'POST',
  tarla_ekle: 'POST', tarla_guncelle: 'POST', tarla_duzenle: 'POST', mahsul_yenile: 'POST',
  sofor_makineler: 'GET', sofor_profilleri: 'GET', sofor_girisi: 'POST',
  ayarlarim: 'GET', ayar_telefon: 'POST', ayar_foto: 'POST', ayar_kod: 'POST',
  sofor_listesi: 'GET', sofor_kod_yenile: 'POST', sofor_ekle: 'POST', sofor_guncelle: 'POST',
  makine_listesi: 'GET', bakim_ozet: 'GET', makine_detay: 'GET', bakim_anlatim: 'GET', bakim_resim: 'GET', makine_fotolari: 'GET',
  makine_kaydet: 'POST', makine_foto: 'POST', makine_ruhsat: 'POST', makine_kilavuz: 'POST', servis_kaydet: 'POST', saat_ekle: 'POST', saat_gecersiz: 'POST',
  bakim_plani_kaydet: 'POST', bakim_kaydi_ekle: 'POST', bakim_kaydi_gecersiz: 'POST',
  oturum_koprusu: 'POST'
};
// Eski kilitliEylem_ switch'indeki 32 yazma eylemi.
const YAZAR = ['basla', 'yarim', 'tamamla', 'geri_al', 'not_ekle', 'konum', 'ayar_telefon', 'ayar_foto', 'ayar_kod',
  'sofor_kod_yenile', 'sofor_ekle', 'sofor_guncelle', 'tarla_ekle', 'tarla_guncelle', 'tarla_duzenle', 'mahsul_yenile',
  'is_olustur', 'is_iptal', 'is_guncelle', 'is_isaretle', 'is_makine', 'saat_gir', 'makine_kaydet', 'makine_foto',
  'makine_ruhsat', 'makine_kilavuz', 'servis_kaydet', 'saat_ekle', 'saat_gecersiz', 'bakim_plani_kaydet',
  'bakim_kaydi_ekle', 'bakim_kaydi_gecersiz'];

const tablo = () => ortamKur().g.eylemTablosu_();

test('tablo eski rol ve yontemlerle birebir ayni', () => {
  const t = tablo();
  assert.deepStrictEqual(Object.keys(t).sort(), Object.keys(YONTEM).sort());
  Object.keys(ROLLER).forEach((ad) => {
    assert.deepStrictEqual(Array.from(t[ad].roller), ROLLER[ad], ad);
  });
  Object.keys(YONTEM).forEach((ad) => assert.strictEqual(t[ad].yontem, YONTEM[ad], ad));
  Object.keys(t).forEach((ad) => assert.strictEqual(typeof t[ad].isle, 'function', ad));
});

test('yazar bayragi eski yazma listesiyle ayni', () => {
  const t = tablo();
  assert.strictEqual(YAZAR.length, 32);
  assert.deepStrictEqual(Object.keys(t).filter((ad) => t[ad].yazar === true).sort(), YAZAR.slice().sort());
});

test('giris eylemleri kimliksiz', () => {
  const t = tablo();
  assert.strictEqual(t.sofor_profilleri.kimliksiz, true);
  assert.strictEqual(t.sofor_girisi.kimliksiz, true);
  assert.deepStrictEqual(Object.keys(t).filter((ad) => t[ad].kimliksiz).sort(), ['sofor_girisi', 'sofor_profilleri']);
});

test('ayni ad iki kapida olursa hata', () => {
  const { g } = ortamKur();
  vm.runInContext("var _eski = konumEylemleri_; konumEylemleri_ = function () { var t = _eski(); t.durum = t.konum; return t; };", g);
  assert.throws(() => g.eylemTablosu_(), /cift_eylem: durum/);
});
