// Mock ornek verisi ana sayfanin her durumunu gostermeli (onizleme). Ayri dosya: ornek veri ortak durumu degistirir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOCK_DEPO as S } from '../../../web/js/finans/veri-mock.js';
import { defterVeri } from '../../../web/js/finans/defter/veri-defter-mock.js';
import { raporVeri } from '../../../web/js/finans/rapor/veri-rapor-mock.js';
import { ornekHarcamaYukle } from '../../../web/js/finans/defter/ornek-harcama.js';
import { Bicim } from '../../../web/js/finans/ortak/bicim.js';

test('ornek veri her durumu gosterir', async () => {
  ornekHarcamaYukle();
  ornekHarcamaYukle(); // ikinci cagri bir sey eklemez
  const bugun = Bicim.bugunIso();
  const s = await raporVeri.anaSayfa(1, bugun);
  assert.ok(s.harcama.kalemler.length >= 8, `ana kalem: ${s.harcama.kalemler.length}`);
  assert.ok(s.harcama.yatirim > 0);
  assert.ok(S.alimlar.some((a) => a.odeme_kanali === 'kart') && S.alimlar.some((a) => a.odeme_kanali === 'kooperatif'));
  const borclar = (await defterVeri.yukumlulukler({ yon: 'borc' })).map((y) => y.muhatap_ad);
  assert.ok(borclar.includes('Banka B') && borclar.includes('Kooperatif C'), 'kart/kooperatif borcu bankada ve kooperatifte');
  assert.ok(s.odemeler.some((o) => o.gecikti), 'gecikmis borc yok');
  assert.ok(s.odemeler.length > 10, `yaklasan satir: ${s.odemeler.length}`);
  assert.ok(s.alacaklar.some((a) => !a.gecikti), '30 gun icinde alacak yok');
  assert.ok((await defterVeri.gelirleriListele(1)).some((g) => g.tur === 'destek'));
  assert.equal(S.alimlar.filter((a) => a.odeme_kanali === 'kart').length, 1);
  const adlar = S.muhataplar.map((m) => m.ad);
  assert.ok(['Bayi A', 'Banka B', 'Kooperatif C'].every((a) => adlar.includes(a)));
  assert.equal(new Set(adlar).size, adlar.length, `ayni adli kisi iki kez: ${adlar.filter((a, i) => adlar.indexOf(a) !== i)}`);
});
