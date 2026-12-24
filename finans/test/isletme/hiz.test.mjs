// Hiz siniri: 5.000 is ve 20.000 kayitla soforun listesi 25 ms, yazmalar 3 ms (2026-12-24, bos makine).
// Sinir 500 ms: takim yuk altinda kosar; satir basina izin denetimi geri gelirse sure 2 saniyeyi asar. Digerleri yalniz olculur;
// yoneticinin butun isleri (`tumu`) ve tarla_isleri is sayisiyla uzar (1.000 is yaklasik 0,25 sn).
import test from 'node:test';
import assert from 'node:assert/strict';
import { sor } from '../yardimci.mjs';
import { vtOrtam, d } from './isletme-ortam.mjs';

const { db, oku } = await vtOrtam({ vt: true });
const C = "(select ciftlik_id from isletme.ciftlikler where kod = 'pilot')";
const olc = async (f, tekrar = 5) => { const sureler = []; for (let i = 0; i < tekrar; i++) { const t = performance.now(); await f(i); sureler.push(performance.now() - t); } return sureler.sort((a, b) => a - b)[tekrar >> 1]; };

test('5.000 is, 20.000 kayit: durum ve tamamla hizli', async (t) => {
  await sor(db, `insert into isletme.is_emirleri (ciftlik_id, is_id, sira, planlanan_tarih, bitis_tarihi, tarla_id, tarla_adi, is_turu, alan_da, durum, tamamlayan, tamamlanma_zamani)
    select t.ciftlik_id, 'HZ-' || n, 10000 + n, current_date - n % 700, current_date - n % 700, t.tarla_id, t.ad, 'Ekim', 10, case when n <= 40 then 'Yapılacak' else 'Tamamlandı' end,
      case when n <= 40 then '' else 'Hakkı' end, case when n <= 40 then null else now() - make_interval(days => 3 + n % 700) end
    from generate_series(1, 5000) n join lateral (select * from isletme.tarlalar where ciftlik_id = ${C} and aktif order by sira limit 1) t on true`);
  await sor(db, `insert into isletme.kayitlar (ciftlik_id, zaman, konu_id, sofor, eylem, onceki_durum, yeni_durum)
    select ${C}, now() - make_interval(days => 3 + n % 700), 'HZ-' || (n % 5000 + 1), 'Hakkı', case when n % 2 = 0 then 'basla' else 'tamamla' end, '', '' from generate_series(1, 20000) n`);
  await db.exec('analyze');
  const sonuc = {
    durum_aralik: await olc(() => oku('Yonetici', "durum(p_baslangic => to_char(current_date - 7, 'YYYY-MM-DD'), p_bitis => to_char(current_date, 'YYYY-MM-DD'))")),
    tarlalar: await olc(() => oku('Hakkı', 'tarlalar()'), 1),
    makine_listesi: await olc(() => oku('Yonetici', 'makine_listesi()'), 1),
    bakim_ozet: await olc(() => oku('Yonetici', 'bakim_ozet()'), 1),
    is_secenekleri: await olc(() => oku('Yonetici', 'is_secenekleri()'), 1),
    tarla_isleri: await olc(() => oku('Yonetici', "tarla_isleri('T002')"), 1),
    gecmis: await olc(() => oku('Yonetici', "gecmis('HZ-50')"), 1),
    durum: await olc(() => oku('Hakkı', 'durum()')),
    durum_yonetici: await olc(() => oku('Yonetici', 'durum(p_tumu => true)'), 1),
    basla: await olc(async (i) => assert.equal((await oku('Hakkı', 'yaz($1, $2)', ['basla', JSON.stringify({ is_id: 'HZ-' + (i + 1), istemci_islem_id: 'b' + i })])).ok, true)),
    tamamla: await olc(async (i) => assert.equal((await oku('Hakkı', 'yaz($1, $2)', ['tamamla', JSON.stringify({ is_id: 'HZ-' + (i + 1), istemci_islem_id: 't' + i })])).ok, true)),
    geri_al: await olc(async (i) => assert.equal(d(await oku('Hakkı', 'yaz($1, $2)', ['geri_al', JSON.stringify({ is_id: 'HZ-' + (i + 1), istemci_islem_id: 'g' + i })])).ok, true)),
  };
  t.diagnostic(JSON.stringify(sonuc));
  for (const k of ['durum', 'durum_aralik', 'basla', 'tamamla', 'geri_al']) assert.ok(sonuc[k] < 500, k + ' ' + sonuc[k]);
});
