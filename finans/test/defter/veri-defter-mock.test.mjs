// Defter mock'u gercek gorunumlerin kurallariyla ayni satirlari uretmeli (rapor mock'u buna dayanir).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defterVeri, mockYukumlulukler, mockHareketler } from '../../../web/js/finans/defter/veri-defter-mock.js';
import { MOCK_DEPO as S } from '../../../web/js/finans/veri-mock.js';

test('kredi kalani faizi icerir ve banka kisi olarak baglidir', async () => {
  const y = mockYukumlulukler('2026-12-18').find((x) => x.kod === 'kredi:90');
  assert.equal(y.toplam, 1186986.3);
  assert.ok(y.muhatap_id && y.muhatap_ad === 'Ziraat Bankası');
  assert.equal(S.muhataplar.find((m) => m.id === y.muhatap_id).tur, 'kurum');
  assert.ok((await defterVeri.yukumlulukler({ muhatapId: y.muhatap_id, yon: 'borc' })).some((x) => x.kod === 'kredi:90'));
});

test('nakit alim yukumlulugunun vadesi alim tarihidir; TL satirda mahsul yok', () => {
  const nakit = S.alimlar.find((a) => a.odeme_sekli === 'nakit' && !a.iptal);
  const y = mockYukumlulukler().find((x) => x.kod === `alim:${nakit.id}`);
  assert.equal(y.vade_tarihi, nakit.tarih);
  assert.ok(mockHareketler().filter((h) => h.kaynak === 'alim_odeme').every((h) => h.mahsul === null));
});

test('kapanan kalem kapandi sayilir', () => {
  const kapali = mockYukumlulukler().find((x) => x.kalan <= 0);
  assert.ok(kapali, 'kapali kalem yok');
  assert.equal(kapali.vade_durumu, 'kapandi');
});

test('bos aciklama Alim olur; kg satiri yalniz kg doluysa', async () => {
  S.alimlar.push({ id: 9001, iptal: false, tarih: '2026-12-01', muhatap_id: 1, odeme_sekli: 'urunle', urun_borcu_kg: 0, vade_tarihi: null });
  S.alimlar.push({ id: 9002, iptal: false, tarih: '2026-12-01', muhatap_id: 1, odeme_sekli: 'nakit', vade_tarihi: null });
  const y = mockYukumlulukler();
  assert.ok(!y.some((x) => x.kod === 'alim:9001'));
  assert.equal(y.find((x) => x.kod === 'alim:9002').aciklama, 'Alım');
});
