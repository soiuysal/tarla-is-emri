import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, sor } from './yardimci.mjs';

test('bileşenli oran: yillik_yuzde = pay × kredi + (1 − pay) × mevduat, finansman_orani bunu kullanır', async () => {
  const db = await yeniVeritabani();
  await db.exec(`insert into finansman_oranlari (gecerli_tarih, kredi_yuzde, mevduat_yuzde, kredi_payi_yuzde)
                 values ('2026-10-01', 15, 40, 60)`);
  const [r] = await sor(db, "select yillik_yuzde::float y, finansman_orani('2026-11-01')::float f from finansman_oranlari");
  assert.equal(r.y, 25);   // 0,6×15 + 0,4×40
  assert.equal(r.f, 25);
});

test('bileşenler ya hep birlikte ya hiç: kısmi giriş reddedilir', async () => {
  const db = await yeniVeritabani();
  await assert.rejects(db.exec(`insert into finansman_oranlari (gecerli_tarih, yillik_yuzde, kredi_yuzde)
                                values ('2026-10-01', 20, 15)`), /finansman_oranlari_bilesen_ck|check/i);
});

test('kredi payı 0–100 aralığında olmalı', async () => {
  const db = await yeniVeritabani();
  await assert.rejects(db.exec(`insert into finansman_oranlari (gecerli_tarih, kredi_yuzde, mevduat_yuzde, kredi_payi_yuzde)
                                values ('2026-10-01', 15, 40, 120)`), /check/i);
});

test('eski tek oranlı satır olduğu gibi çalışır; bileşen güncellenirse yillik_yuzde yeniden hesaplanır', async () => {
  const db = await yeniVeritabani();
  await db.exec("insert into finansman_oranlari (gecerli_tarih, yillik_yuzde) values ('2026-10-01', 25)");
  assert.equal((await sor(db, "select finansman_orani('2026-11-01')::float f"))[0].f, 25);
  await db.exec("update finansman_oranlari set kredi_yuzde = 10, mevduat_yuzde = 30, kredi_payi_yuzde = 50 where gecerli_tarih = '2026-10-01'");
  assert.equal((await sor(db, "select yillik_yuzde::float y from finansman_oranlari"))[0].y, 20);
});
