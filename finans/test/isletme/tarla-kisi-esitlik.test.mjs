// Tarla ve sofor yazmalari: Apps Script ve veritabani ayni yaniti ve ayni satirlari verir (03, 05).
import test from 'node:test';
import assert from 'node:assert/strict';
import { sor } from '../yardimci.mjs';
import { yazmaOrtami, ISLEM } from './yazma-ortam.mjs';

const ort = await yazmaOrtami({ sheetHazirla: (o) => {
  const [b, ...s] = o.sayfalar.Soforler.d;
  s.forEach((r) => { r[b.indexOf('kod')] = '0427'; });
} });
ort.tarlalar = true;
const { o, db, adim, vt } = ort;
o.g.veritabaniIstegi_ = () => null; // urun kaydi tarla-finans testinde
const Y = 'Yonetici', H = 'Hakkı', FOTO = 'data:image/jpeg;base64,' + 'A'.repeat(100);
const kare = (e = 40.61, b = 26.81, k = 0.002) => ({ type: 'Polygon', coordinates: [[[b, e], [b + k, e], [b + k, e + k], [b, e + k], [b, e]]] });

test('tarla_ekle: alan ve merkez sunucuda, tekrar gelen istek ayni tarlayi verir', async () => {
  const id = ISLEM(), p = { ad: ' Yeni Tarla ', koy: 'Evreşe', mahsul: '', geometri: kare(), istemci_islem_id: id };
  const r = await adim(Y, 'tarla_ekle', p, { ok: true, tarla_id: 'T004' });
  assert.ok(r.alan_da > 30);
  assert.deepEqual(await adim(Y, 'tarla_ekle', p, { tekrar: true }), { ...r, tekrar: true });
  const hatalar = [[{ istemci_islem_id: null }, 'islem_id_gerekli'], [{ ad: ' ' }, 'ad_gerekli'], [{ ad: 'x'.repeat(81) }, 'ad_gecersiz'], [{ ad: 'YENİ tarla' }, 'ad_mevcut'], [{ ad: 'KUYU BAŞI' }, 'ad_mevcut'],
    [{ koy: 'x'.repeat(61) }, 'alan_gecersiz'], [{ mahsul: 'x'.repeat(41) }, 'alan_gecersiz'], [{ geometri: undefined }, 'geometri_hatali'], [{ geometri: { type: 'Point' } }, 'geometri_hatali'],
    [{ geometri: { type: 'Polygon', coordinates: [[[26, 95], [26, 40], [27, 40]]] } }, 'koordinat_gecersiz'], [{ geometri: { type: 'Polygon', coordinates: [[[26, 40], ['a', 40], [27, 40]]] } }, 'koordinat_gecersiz'],
    [{ geometri: { type: 'Polygon', coordinates: [[[26, 40], [26, 40], [27, 40], [26, 40]]] } }, 'koseler_yetersiz'], [{ geometri: { type: 'Polygon', coordinates: [[]] } }, 'koseler_yetersiz'],
    [{ geometri: { type: 'Polygon', coordinates: [[[26, 40], [26.01, 40.01], [26.01, 40], [26, 40.01]]] } }, 'kendini_kesiyor']];
  for (const [ek, hata] of hatalar) await adim(Y, 'tarla_ekle', { ...p, ad: 'Bambaşka', istemci_islem_id: ISLEM(), ...ek }, { ok: false, hata });
});

test('tarla_duzenle: ad islere tasinir; sinir acik islerin alanini yeniler, bitenlerinkini degil', async () => {
  await adim(Y, 'tarla_duzenle', { tarla_id: 'T001', ad: 'Kuyubaşı' }, { ok: true, guncellenen_is: 0 });
  const r = await adim(Y, 'tarla_duzenle', { tarla_id: 'T001', geometri: kare(40.6, 26.8, 0.003) }, { ok: true });
  assert.ok(r.guncellenen_is > 0);
  await adim(Y, 'tarla_duzenle', { tarla_id: 'T004', ad: 'Yeni tarla', geometri: kare(40.62, 26.82, 0.001) }); // uygulamada cizilen: kaynak degismez
  await adim(Y, 'tarla_duzenle', { tarla_id: 'T002', ad: 'Dere 2' });
  await adim(Y, 'tarla_duzenle', { tarla_id: 'T002', ad: 'Dere' });                                         // kaynak adi ilk ad kalir
  for (const [p, hata] of [[{}, 'tarla_gerekli'], [{ tarla_id: 'T9', ad: 'x' }, 'tarla_bulunamadi'], [{ tarla_id: 'T001' }, 'degisiklik_yok'], [{ tarla_id: 'T001', ad: '' }, 'ad_gerekli'],
    [{ tarla_id: 'T001', ad: 'x'.repeat(81) }, 'ad_gecersiz'], [{ tarla_id: 'T001', ad: 'dere' }, 'ad_mevcut'], [{ tarla_id: 'T001', geometri: { type: 'x' } }, 'geometri_hatali'],
    [{ tarla_id: 'T001', ad: 'x', istemci_islem_id: null }, 'islem_id_gerekli']]) await adim(Y, 'tarla_duzenle', p, { ok: false, hata });
});

test('tarla_guncelle: yalniz uygulamada cizilen tarla; ada ve parsel finansin kadastro kaydina gider', async () => {
  await adim(Y, 'tarla_guncelle', { tarla_id: 'T004', koy: 'Koca', ada: '12', parsel: ' 3 ' }, { ok: true });
  assert.deepEqual(await sor(db, "select k.ada, k.parsel from tarla_kadastro k join tarlalar t on t.id = k.tarla_id where t.tarla_id = 'T004'"), [{ ada: '12', parsel: '3' }]);
  await adim(Y, 'tarla_guncelle', { tarla_id: 'T004', parsel: '4' });
  assert.deepEqual(await sor(db, "select k.ada, k.parsel from tarla_kadastro k join tarlalar t on t.id = k.tarla_id where t.tarla_id = 'T004'"), [{ ada: '12', parsel: '4' }]);
  for (const [p, hata] of [[{}, 'tarla_gerekli'], [{ tarla_id: 'T004' }, 'degisiklik_yok'], [{ tarla_id: 'T004', ada: 'x'.repeat(21) }, 'alan_gecersiz'], [{ tarla_id: 'T9', koy: 'x' }, 'tarla_bulunamadi'],
    [{ tarla_id: 'T001', koy: 'x' }, 'tarla_kaynakli']]) await adim(Y, 'tarla_guncelle', p, { ok: false, hata });
});

test('sofor kendi ayarlari', async () => {
  await adim(H, 'ayar_telefon', { telefon: ' +90 500 000 00 00 ' }, { ok: true });
  await adim(H, 'ayar_telefon', { telefon: '' });
  await adim(H, 'ayar_foto', { foto: FOTO }, { ok: true });
  await adim(H, 'ayar_foto', { foto: '' });
  await adim(H, 'ayar_kod', { eski_kod: '0427', yeni_kod: '0001' }, { ok: true });
  for (const [e, p, hata] of [['ayar_telefon', {}, 'eksik_parametre'], ['ayar_telefon', { telefon: 'abc' }, 'telefon_gecersiz'], ['ayar_foto', {}, 'foto_gecersiz'], ['ayar_foto', { foto: 'x' }, 'foto_gecersiz'],
    ['ayar_kod', { eski_kod: '0001', yeni_kod: '12' }, 'yeni_kod_gecersiz'], ['ayar_kod', { eski_kod: '0427', yeni_kod: '0002' }, 'kod_yanlis'], ['ayar_kod', { yeni_kod: '0002' }, 'kod_yanlis']]) await adim(H, e, p, { ok: false, hata });
  assert.deepEqual(await vt(Y, 'ayar_telefon', { telefon: '' }), { ok: false, hata: 'yetkisiz' });
});

test('yonetici: sofor ekle, guncelle, kod yenile', async () => {
  await adim(Y, 'sofor_ekle', { ad: ' Can Öz ', telefon: '0500', not: 'n' }, { ok: true });
  await adim(Y, 'sofor_guncelle', { ad: 'Can Öz', telefon: '0501', not: '' }, { ok: true });
  await adim(Y, 'sofor_kod_yenile', { ad: 'Can Öz' }, { ok: true });
  for (const [e, p, hata] of [['sofor_ekle', {}, 'ad_gecersiz'], ['sofor_ekle', { ad: '1a' }, 'ad_gecersiz'], ['sofor_ekle', { ad: 'x'.repeat(41) }, 'ad_gecersiz'], ['sofor_ekle', { ad: 'HAKKI' }, 'ad_kullanimda'],
    ['sofor_ekle', { ad: 'eski' }, 'ad_kullanimda'], ['sofor_ekle', { ad: 'Yeni', telefon: 5 }, 'eksik_parametre'], ['sofor_ekle', { ad: 'Yeni', telefon: 'x' }, 'telefon_gecersiz'], ['sofor_ekle', { ad: 'Yeni', not: 'x'.repeat(301) }, 'not_cok_uzun'],
    ['sofor_guncelle', { ad: 'Yok' }, 'sofor_bulunamadi'], ['sofor_guncelle', { ad: 'Eski' }, 'sofor_bulunamadi'], ['sofor_guncelle', { ad: 'Ali', not: null }, 'eksik_parametre'],
    ['sofor_kod_yenile', { ad: 'Eski' }, 'sofor_bulunamadi'], ['sofor_kod_yenile', {}, 'sofor_bulunamadi']]) await adim(Y, e, p, { ok: false, hata });
});
