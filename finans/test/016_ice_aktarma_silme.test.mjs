import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, sor } from './yardimci.mjs';

test('sunucu anahtari ice aktarmayi ayni tarlaya iki kez calistirabilir', async () => {
  const db = await yeniVeritabani();
  await db.exec('set role service_role');
  const aktar = (mahsul) => sor(db, 'select mahsul_ice_aktar(2027, $1::jsonb)',
    [JSON.stringify([{ tarla_id: 'T1', ad: 'Deneme', alan_da: 10, mahsul }])]);
  await aktar('Arpa');
  await aktar('Kanola');
  assert.deepEqual(await sor(db, 'select mahsul from tarla_mahsul_gecmisi'), [{ mahsul: 'Kanola' }]);
});
