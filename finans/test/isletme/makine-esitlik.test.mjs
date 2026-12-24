// Makine yazmalari (12-machinery): Apps Script ve veritabani ayni yaniti, ayni satirlari ve ayni bakim listesini verir.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sor } from '../yardimci.mjs';
import { yazmaOrtami, ISLEM } from './yazma-ortam.mjs';
import { servis, KISI } from './isletme-ortam.mjs';

const ort = await yazmaOrtami();
ort.makineler = true;
const { o, db, adim, vt } = ort;
const Y = 'Yonetici', H = 'Hakkı', G = o.gun;

test('is_makine: soforun secimi, plandaki tek makine, gecersizler', async () => {
  await adim(H, 'is_makine', { is_id: 'IE-10', traktor_id: 'M001' }, { ok: true });
  await adim(H, 'is_makine', { is_id: 'IE-10', ekipman_id: 'M004' });   // romork ekipman sayilir; traktor kalir
  await adim('Ali', 'is_makine', { is_id: 'IE-15', ekipman_id: 'M002' });
  for (const [p, hata] of [[{ is_id: 'IE-404', traktor_id: 'M001' }, 'is_bulunamadi'], [{ is_id: 'IE-10' }, 'makine_gecersiz'], [{ is_id: 'IE-10', traktor_id: 'M002' }, 'makine_gecersiz'],
    [{ is_id: 'IE-10', ekipman_id: 'M003' }, 'makine_gecersiz'], [{ is_id: 'IE-10', traktor_id: 'M006' }, 'makine_gecersiz']]) await adim(H, 'is_makine', p, { hata });
});

test('saat_gir (sofor) ve saat_ekle (yonetici): kucuk, sicrama, emin, gecersiz', async () => {
  await adim(H, 'saat_gir', { makine_id: 'M001', saat: '120,5' }, { ok: true });               // ilk okuma
  await adim(H, 'saat_gir', { makine_id: 'M001', saat: 119 }, { hata: 'saat_kucuk' });
  await adim(H, 'saat_gir', { makine_id: 'M001', saat: 145 }, { hata: 'saat_sicrama' });
  await adim(H, 'saat_gir', { makine_id: 'M001', saat: 145, emin: true }, { ok: true });
  await adim(H, 'saat_gir', { makine_id: 'M001', saat: 146, istemci_zamani: Date.now() - 86400000 }); // son okumadan geriye dusmez
  await adim(H, 'saat_gir', { makine_id: 'M002', saat: 5 }, { hata: 'sayac_yok' });
  await adim(H, 'saat_gir', { makine_id: 'M006', saat: 5 }, { hata: 'makine_bulunamadi' });     // satilmis
  for (const saat of ['1.250', '-5', 'x', '', null, '1234567']) await adim(H, 'saat_gir', { makine_id: 'M001', saat }, { hata: 'saat_gecersiz' });
  const r = await adim(Y, 'saat_ekle', { makine_id: 'M003', saat: 480 }, { ok: true });
  assert.equal(r.okuma_id, 'O00008');
  await adim(Y, 'saat_ekle', { makine_id: 'M003', saat: 900 }, { hata: 'saat_sicrama' });
  await adim(Y, 'saat_ekle', { makine_id: 'M005', saat: 1 }, { hata: 'sayac_yok' });
  await adim(Y, 'saat_ekle', { makine_id: 'M999', saat: 1 }, { hata: 'makine_bulunamadi' });
  await adim(Y, 'saat_gecersiz', { okuma_id: r.okuma_id }, { ok: true });
  await adim(Y, 'saat_gecersiz', { okuma_id: 'O9' }, { hata: 'okuma_bulunamadi' });
});

test('makine_kaydet: yeni, duzenle, hatalar', async () => {
  const m = { ad: 'Yeni traktör', tur: 'Traktör', marka: 'NH', model: ' 5455 ', model_yili: 2010, satin_alma_yili: '2015', seri_no: '00123', plaka: '17 X 1', sigorta_bitis: G(20),
    servis_id: 'S002', kitapcik: 'https://drive.google.com/file/d/abcdefghij_klmnopqrstu/view', ic_not: 'not', parca_kodlari: '5.90', ekipman_turu: 'yazilmaz', ilk_saat: '10,5' };
  assert.equal((await adim(Y, 'makine_kaydet', m, { ok: true })).makine_id, 'M008');
  await adim(Y, 'makine_kaydet', { ...m, makine_id: 'M008', ad: 'YENİ TRAKTÖR', durum: 'Serviste', aktif: 'Hayır', model_yili: '', servis_id: '', kitapcik: '', ilk_saat: 99 });
  await adim(Y, 'makine_kaydet', { ad: 'Çapa 2', tur: 'Ekipman', ekipman_turu: 'Çapa' });
  await adim(Y, 'makine_kaydet', { ad: 'Dorse', tur: 'Römork' });
  const hatalar = [[{ makine_id: 'M999' }, 'makine_bulunamadi'], [{ ad: ' ' }, 'ad_gerekli'], [{ ad: 'x'.repeat(81) }, 'ad_gecersiz'], [{ ad: ' mf 5455' }, 'ad_mevcut'], [{ ad: 'A', tur: 'Kamyon' }, 'tur_gecersiz'],
    [{ ad: 'A', sayac: 'km' }, 'sayac_gecersiz'], [{ ad: 'A', durum: 'x' }, 'durum_gecersiz'], [{ ad: 'A', ic_not: 'x'.repeat(501) }, 'metin_uzun'], [{ ad: 'A', model_yili: 1949 }, 'yil_gecersiz'],
    [{ ad: 'A', satin_alma_yili: '20' }, 'yil_gecersiz'], [{ ad: 'A', muayene_bitis: '1.1.2027' }, 'tarih_gecersiz'], [{ ad: 'A', servis_id: 'S9' }, 'servis_gecersiz'],
    [{ ad: 'A', kitapcik: 'kisa' }, 'kitapcik_gecersiz'], [{ ad: 'A', ilk_saat: '1.250' }, 'saat_gecersiz']];
  for (const [ek, hata] of hatalar) await adim(Y, 'makine_kaydet', { ...m, ...ek }, { ok: false, hata });
});

test('makine_foto; ruhsat ve kilavuz kaldirma', async () => {
  const foto = 'data:image/jpeg;base64,' + 'A'.repeat(200);
  await adim(Y, 'makine_foto', { makine_id: 'M001', foto }, { ok: true });
  await adim(Y, 'makine_foto', { makine_id: 'M001', foto: '' });
  for (const [p, hata] of [[{ makine_id: 'M001' }, 'foto_gecersiz'], [{ makine_id: 'M001', foto: 'http://x' }, 'foto_gecersiz'], [{ makine_id: 'M001', foto: 'data:image/jpeg;base64,' + 'A'.repeat(40001) }, 'foto_gecersiz'],
    [{ makine_id: 'M9', foto: '' }, 'makine_bulunamadi']]) await adim(Y, 'makine_foto', p, { hata });
  // Dosyanin kendisi Drive'da: bu iki eylem yalniz gecitten, dosya kimligiyle gelir.
  const gecit = (eylem, p) => servis(db, 'eylem_adina', { p_ciftlik_kod: 'pilot', p_token_ozet: null, p_kisi: KISI.Yonetici, p_eylem: eylem, p_params: { istemci_islem_id: ISLEM(), ...p } });
  assert.deepEqual(await vt(Y, 'makine_ruhsat', { makine_id: 'M001', dosya_id: 'x' }), { ok: false, hata: 'bilinmeyen_eylem' });
  assert.deepEqual(await gecit('makine_ruhsat', { makine_id: 'M001', dosya_id: 'dosya1' }), { ok: true });
  assert.deepEqual(await gecit('makine_ruhsat', { makine_id: 'M999', dosya_id: 'dosya1' }), { ok: false, hata: 'makine_bulunamadi' });
  assert.deepEqual(await gecit('makine_kilavuz', { makine_id: 'M001', dosya_id: 'dosya2', dosya_adi: ' Kitap.PDF ' }), { ok: true });
  assert.deepEqual(await gecit('makine_kilavuz', { makine_id: 'M001', dosya_id: 'dosya3', dosya_adi: '' }), { ok: true });
  assert.deepEqual(await sor(db, 'select belge_id, ad, aktif from isletme.makine_belgeleri order by sira'), [{ belge_id: 'B0001', ad: 'Kitap', aktif: true }, { belge_id: 'B0002', ad: 'Kılavuz', aktif: true }]);
  assert.deepEqual(await gecit('makine_kilavuz', { makine_id: 'M003', belge_id: 'B0001' }), { ok: false, hata: 'belge_bulunamadi' });
  assert.deepEqual(await gecit('makine_kilavuz', { makine_id: 'M001', belge_id: 'B0001' }), { ok: true });
  assert.deepEqual(await sor(db, "select ruhsat_dosya_id as r from isletme.makineler where makine_id = 'M001'"), [{ r: 'dosya1' }]);
  // Karsilastirma surerken iki taraf ayni kalsin.
  await sor(db, "delete from isletme.makine_belgeleri");
  await sor(db, "update isletme.makineler set ruhsat_dosya_id = '' where makine_id = 'M001'");
  await sor(db, "delete from isletme.kayitlar where eylem in ('makine_ruhsat', 'makine_kilavuz')");
});

test('servis_kaydet: kisiler, telefon, hatalar', async () => {
  const s = { ad: 'Lastikçi Can', tur: 'Lastikçi', telefon: '0500 111 11 11', sofor_gorebilir: 'Evet', not: 'öğlen kapalı', kisiler: [{ ad: ' Can|x ', telefon: '+90 500 1', rol: 'usta' }, {}, { ad: 'Ece' }] };
  assert.equal((await adim(Y, 'servis_kaydet', s, { ok: true })).servis_id, 'S003');
  await adim(Y, 'servis_kaydet', { servis_id: 'S003', ad: 'Can', tur: 'Usta' });
  const hatalar = [[{ servis_id: 'S9' }, 'servis_bulunamadi'], [{ ad: '' }, 'ad_gerekli'], [{ ad: 'usta' }, 'ad_mevcut'], [{ tur: 'x' }, 'tur_gecersiz'], [{ telefon: 'abc' }, 'telefon_gecersiz'],
    [{ not: 'x'.repeat(501) }, 'metin_uzun'], [{ kisiler: Array(11).fill({ ad: 'a' }) }, 'cok_kisi'], [{ kisiler: [{ telefon: '0500 000 00 00' }] }, 'ad_gerekli'], [{ kisiler: [{ ad: 'a', telefon: '12' }] }, 'telefon_gecersiz']];
  for (const [ek, hata] of hatalar) await adim(Y, 'servis_kaydet', { ...s, ...ek }, { ok: false, hata });
});

test('bakim_plani_kaydet: yeni, duzenle, onayla, hatalar', async () => {
  const p = { makine_id: 'M003', bakim_adi: 'Yakıt filtresi', aralik_saat: 500, ilk_saat: '50', aralik_ay: 12, kaynak: 's. 45' };
  assert.equal((await adim(Y, 'bakim_plani_kaydet', p, { ok: true })).plan_id, 'P0011');
  await adim(Y, 'bakim_plani_kaydet', { plan_id: 'P0005', onayla: true });
  await adim(Y, 'bakim_plani_kaydet', { plan_id: 'P0011', bakim_adi: 'Filtre 2', aralik_saat: 400 });    // kaynak, onay ve aktiflik korunur
  await adim(Y, 'bakim_plani_kaydet', { plan_id: 'P0011', bakim_adi: 'Filtre 2', aralik_ay: 6, aktif: 'Hayır', onayli: 'Hayır', kaynak: '' });
  await adim(Y, 'bakim_plani_kaydet', { makine_id: 'M002', bakim_adi: 'Bıçak 2', aralik_dekar: 100 });
  const hatalar = [[{ plan_id: 'P9' }, 'plan_bulunamadi'], [{ plan_id: 'P0011', makine_id: 'M001' }, 'makine_degisemez'], [{ makine_id: 'M999' }, 'makine_bulunamadi'], [{ bakim_adi: '' }, 'ad_gerekli'],
    [{ bakim_adi: 'x'.repeat(121) }, 'metin_uzun'], [{ aralik_saat: 0 }, 'aralik_gecersiz'], [{ aralik_ay: '1,5' }, 'aralik_gecersiz'], [{ aralik_dekar: 5 }, 'aralik_gecersiz'],
    [{ aralik_saat: '', aralik_ay: '' }, 'aralik_gerekli'], [{ kaynak: 'x'.repeat(81) }, 'metin_uzun'], [{ onayla: true }, 'plan_bulunamadi']];
  for (const [ek, hata] of hatalar) await adim(Y, 'bakim_plani_kaydet', { ...p, ...ek }, { ok: false, hata });
});

test('bakim_kaydi_ekle ve gecersiz: saat okumaya donusur ve birlikte iptal olur', async () => {
  const k = { makine_id: 'M003', tarih: G(0), saat: '490', plan_idler: ['P0001', 'P0002'], yapilanlar: 'yağ', yapan: 'Kendimiz', not: 'n' };
  const r = await adim(H, 'bakim_kaydi_ekle', k, { ok: true });                             // sofor de girer
  assert.equal(r.kayit_id, 'B0001');
  await adim(Y, 'bakim_kaydi_ekle', { ...k, saat: 495, tarih: G(-1) });                      // son okumadan eski gun: okuma eklenmez
  await adim(Y, 'bakim_kaydi_ekle', { ...k, saat: 5000 }, { hata: 'saat_sicrama' });
  await adim(Y, 'bakim_kaydi_ekle', { ...k, saat: 5000, emin: true });
  await adim(Y, 'bakim_kaydi_ekle', { makine_id: 'M002', tarih: G(-3), plan_idler: ['P0004'] });
  await adim(Y, 'bakim_kaydi_gecersiz', { kayit_id: 'B0003' }, { ok: true });
  await adim(Y, 'bakim_kaydi_gecersiz', { kayit_id: 'B9' }, { hata: 'kayit_bulunamadi' });
  const hatalar = [[{ makine_id: 'M999' }, 'makine_bulunamadi'], [{ tarih: G(1) }, 'tarih_gecersiz'], [{ tarih: '' }, 'tarih_gecersiz'], [{ saat: 'x' }, 'saat_gecersiz'], [{ makine_id: 'M002', plan_idler: [] }, 'saat_gecersiz'],
    [{ plan_idler: ['P0004'] }, 'plan_gecersiz'], [{ plan_idler: ['P0011'] }, 'plan_gecersiz'], [{ not: 'x'.repeat(501) }, 'metin_uzun'], [{ plan_idler: [], yapilanlar: ' ' }, 'icerik_gerekli'], [{ yapan: 'x' }, 'yapan_gecersiz']];
  for (const [ek, hata] of hatalar) await adim(Y, 'bakim_kaydi_ekle', { ...k, saat: 5001, ...ek }, { ok: false, hata });
  await adim(H, 'bakim_kaydi_gecersiz', { kayit_id: 'B0001' }, { hata: 'yetkisiz' });
  assert.deepEqual(ort.gunluk, []);
});
