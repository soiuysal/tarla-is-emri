// Rapor testlerinin ortak veri seti (plan Task 7): sezon 2026-2027, bugun = 2026-12-15.
// Test dosyasi degildir (adi .test.mjs ile bitmez), kosucu atlar.
import { sor } from '../yardimci.mjs';

export const BUGUN = '2026-12-15';

export async function fiksturKur(db) {
  const [bayi] = await sor(db, "insert into muhataplar (ad, tur) values ('Bayi A', 'tedarikci') returning id");
  const [sahip] = await sor(db, "insert into muhataplar (ad, tur) values ('Sahip B', 'mal_sahibi') returning id");
  const [alici] = await sor(db, "insert into muhataplar (ad, tur) values ('Alıcı C', 'diger') returning id");
  const [kat] = await sor(db, "select id from gider_kategorileri where ad = 'Mazot'");
  const [onceki] = await sor(db, "select sezon_garanti('2026-03-01') as id");
  const [sezon] = await sor(db, "select sezon_garanti('2026-12-01') as id");

  const alim = async (taslak) => {
    const [r] = await sor(db, 'select alim_kaydet($1::jsonb) as id', [JSON.stringify({
      muhatap_id: bayi.id, ...taslak,
      kalemler: [{ kategori_id: kat.id, aciklama: 'Kalem', tutar: taslak.tutar }],
    })]);
    return r.id;
  };
  const ode = (alimId, tarih, tutar, yontem) =>
    sor(db, 'select alim_odemesi_ekle($1, $2, $3, $4, null, null)', [alimId, tarih, tutar, yontem]);

  const a1 = await alim({ tarih: '2026-12-01', odeme_sekli: 'vadeli', vade_tarihi: '2027-01-20', tutar: 30000 });
  await ode(a1, '2026-12-05', 10000, 'havale');
  const a2 = await alim({ tarih: '2026-11-05', odeme_sekli: 'nakit', tutar: 5000 });
  await ode(a2, '2026-11-05', 5000, 'nakit');
  const a3 = await alim({ tarih: '2026-10-01', odeme_sekli: 'urunle', urun_borcu_adi: 'Buğday', urun_borcu_kg: 2000, tutar: 16000 });
  const a4 = await alim({ tarih: '2026-07-10', odeme_sekli: 'vadeli', vade_tarihi: '2026-08-20', tutar: 7000 });

  const [k1] = await sor(db,
    'insert into kira_sozlesmeleri (muhatap_id, sezon_id, tur, anlasilan_tutar) values ($1, $2, $3, $4) returning id',
    [sahip.id, sezon.id, 'kira', 100000]);
  await sor(db, "select kira_odemesi_ekle($1, '2026-10-10', 40000, 'havale', null, null)", [k1.id]);
  await sor(db, "select kira_odemesi_ekle($1, '2026-11-01', 10000, 'urunle', null, null)", [k1.id]);

  const [kr1] = await sor(db,
    `insert into krediler (banka, tutar, faiz_yillik_yuzde, kullanim_tarihi, vade_tarihi, masraf_tutari)
     values ('Banka D', 100000, 20, '2026-12-01', '2027-06-01', 500) returning id`);

  const [s1] = await sor(db,
    `insert into satislar (sezon_id, mahsul, tarih, alici_id, miktar_ton, birim_fiyat, stopaj_yuzde, diger_kesinti, beklenen_tahsilat)
     values ($1, 'Buğday', '2026-11-20', $2, 10, 8500, 2, 0, '2027-01-10') returning id`, [sezon.id, alici.id]);
  await sor(db, "select satis_tahsilati_ekle($1, '2026-12-10', 30000, 'havale', null, null)", [s1.id]);

  return { bayi: bayi.id, sahip: sahip.id, alici: alici.id, kategori: kat.id, sezon: sezon.id, onceki: onceki.id,
    a1, a2, a3, a4, k1: k1.id, kr1: kr1.id, s1: s1.id };
}
