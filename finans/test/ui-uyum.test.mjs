// Arayuz ile veritabani/veri katmani arasindaki uyum denetimleri (mock'un gizledigi hatalari yakalar).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { veri as mock } from '../../web/js/finans/veri-mock.js';
import { veriOrtak as mockOrtak } from '../../web/js/finans/ortak/veri-ortak-mock.js';
import { defterVeri as mockDefter } from '../../web/js/finans/defter/veri-defter-mock.js';
import { raporVeri as mockRapor } from '../../web/js/finans/rapor/veri-rapor-mock.js';
import { nakitListesi } from '../../web/js/finans/rapor/durum-hesap.js';
import { YONTEMLER as DEFTER_YONTEMLERI } from '../../web/js/finans/defter/kaydet-hesap.js';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const oku = (g) => readFileSync(join(KOK, g), 'utf8');

test('sezonGaranti tarihsiz cagrilamaz; uygulama bugunun tarihini gecirir (C1)', async () => {
  await assert.rejects(() => mockOrtak.sezonGaranti(), /tarih gerekli/);
  assert.match(oku('web/js/finans/ortak/kabuk.js'), /sezonGaranti\(Bicim\.bugunIso\(\)\)/);
});

test('kabuk her ekran modulu icin literal yol kullanir', () => {
  const kaynak = oku('web/js/finans/ortak/kabuk.js');
  const yollar = [...kaynak.matchAll(/modul:\s*(.+?)\s*[,}]/g)].map((m) => m[1]);
  assert.ok(yollar.length >= 9, 'ekran tablosu bos');
  for (const y of yollar) {
    assert.match(y, /^'\.{1,2}\/[^']+\.js'$/, `literal degil: ${y}`);
    const gercek = join(KOK, 'web/js/finans/ortak', y.slice(1, -1));
    // Task 14 modulu (ekran-cari) henuz yok; onun yalniz yol bicimi denetlenir.
    if (!/ekran-cari\.js/.test(y)) assert.ok(existsSync(gercek), `dosya yok: ${y}`);
  }
});

const CIFTLER = [['web/js/finans/veri.js', mock], ['web/js/finans/ortak/veri-ortak.js', mockOrtak], ['web/js/finans/defter/veri-defter.js', mockDefter], ['web/js/finans/rapor/veri-rapor.js', mockRapor]];
for (const [dosya, sahteNesne] of CIFTLER) {
  test(`${dosya} ve mock'u ayni yontemleri sunar`, () => {
    const gercek = [...oku(dosya).matchAll(/^  async (\w+)\(/gm)].map((m) => m[1]).sort();
    assert.deepEqual(Object.keys(sahteNesne).sort(), gercek);
  });
}

const kisit = (dosya, tablo) => {
  const m = oku(dosya).match(new RegExp(`create table ${tablo} \\([\\s\\S]*?yontem text not null check \\(yontem in \\(([^)]*)\\)\\)`));
  return [...m[1].matchAll(/'(\w+)'/g)].map((x) => x[1]);
};
const arayuzYontemleri = (dosya) => {
  const m = oku(dosya).match(/const YONTEMLER = \{([^}]*)\}/);
  return [...m[1].matchAll(/(\w+):\s*'/g)].map((x) => x[1]);
};

test('kira ve alim odeme yontemleri veritabani kisitlariyla uyumlu (I4)', () => {
  for (const y of arayuzYontemleri('web/js/finans/ekran-kira.js')) assert.ok(kisit('finans/supabase/migrations/005_kira.sql', 'kira_odemeleri').includes(y), `kira: ${y} kisitta yok`);
  for (const y of arayuzYontemleri('web/js/finans/ekran-odemeler.js')) assert.ok(kisit('finans/supabase/migrations/002_alim_odeme.sql', 'odemeler').includes(y), `odeme: ${y} kisitta yok`);
});

test('mock borclu alimlar tum borclari verir ve odeme iptali borcu geri getirir (I5/I7)', async () => {
  const once = await mock.borcluAlimlariListele();
  assert.ok(once.length >= 2 && once.every((a) => a.borc > 0 && a.odeme_sekli !== 'urunle'));
  const alim = once.find((a) => a.odeme_sekli === 'nakit');
  const [o] = await mock.odemeleriListele(alim.alim_id);
  await mock.odemeIptal(o.id);
  const sonra = (await mock.borcluAlimlariListele()).find((a) => a.alim_id === alim.alim_id);
  assert.equal(sonra.borc, alim.borc + o.tutar);
});

test('mock krediler ve satislar: ekleme, iptal ve tahsilat (hesapli sutunlar SQL ile ayni)', async () => {
  const once = await mock.kredileriListele();
  const id = await mock.krediEkle({ banka: 'Test Bank', tutar: 100000, faiz_yillik_yuzde: 20, kullanim_tarihi: '2026-12-01' });
  assert.equal((await mock.kredileriListele()).length, once.length + 1);
  await mock.krediIptal(id);
  assert.equal((await mock.kredileriListele()).length, once.length);

  const sid = await mock.satisEkle(1, { mahsul: 'Buğday', tarih: '2027-07-15', alici_id: 6, miktar_ton: 100, birim_fiyat: 8500, stopaj_yuzde: 2, diger_kesinti: 3000, beklenen_tahsilat: '2027-08-14' });
  const s = (await mock.satislariListele(1)).find((x) => x.id === sid);
  assert.deepEqual([s.brut_tutar, s.stopaj_tutari, s.net_tutar], [850000, 17000, 830000]);
  assert.equal(s.alici_ad, 'Trakya Birlik');
  await mock.satisTahsilEt(sid, '2027-08-20');
  assert.equal((await mock.satislariListele(1)).find((x) => x.id === sid).tahsil_tarihi, '2027-08-20');
  await mock.satisTahsilEt(sid, null);
  assert.equal((await mock.satislariListele(1)).find((x) => x.id === sid).tahsil_tarihi, null);
});

test('defter odeme yontemleri dort odeme tablosunun kisitlariyla uyumlu', () => {
  const kisitlar = {
    odemeler: kisit('finans/supabase/migrations/002_alim_odeme.sql', 'odemeler'),
    kira_odemeleri: [...oku('finans/supabase/migrations/024_kira_defter.sql').match(/add constraint kira_odemeleri_yontem_check\s+check \(yontem in \(([^)]*)\)\)/)[1].matchAll(/'(\w+)'/g)].map((x) => x[1]),
    kredi_odemeleri: kisit('finans/supabase/migrations/021_kredi_defter.sql', 'kredi_odemeleri'),
    satis_tahsilatlari: kisit('finans/supabase/migrations/022_urun_defter.sql', 'satis_tahsilatlari'),
  };
  for (const [tablo, izinli] of Object.entries(kisitlar)) {
    assert.ok(izinli.length >= 4, `${tablo}: kisit okunamadi`);
    for (const y of Object.keys(DEFTER_YONTEMLERI)) assert.ok(izinli.includes(y), `${tablo}: ${y} kisitta yok`);
  }
});

test('mock odeme Cari kalanini dusurur', async () => {
  const bayi = 1; // Tarim Kredi: acik alimlari var
  const once = (await mockDefter.yukumlulukler({ muhatapId: bayi, yon: 'borc' })).find((y) => y.kod.startsWith('alim:'));
  const eskiBorc = (await mock.borcluAlimlariListele()).find((a) => `alim:${a.alim_id}` === once.kod).borc;
  await mockDefter.odemeKaydet({ yon: 'cikis', tarih: '2026-12-15', yontem: 'havale', muhatap_id: bayi, kapatmalar: [{ kod: once.kod, tutar: 1000 }] });
  const sonra = (await mockDefter.yukumlulukler({ muhatapId: bayi, yon: 'borc' })).find((y) => y.kod === once.kod);
  assert.equal(sonra.kalan, once.kalan - 1000);
  const yeniBorc = (await mock.borcluAlimlariListele()).find((a) => `alim:${a.alim_id}` === once.kod).borc;
  assert.equal(yeniBorc, eskiBorc - 1000);
});

test('nakit ekrani kg kaydi listelemez', async () => {
  const bugun = '2026-12-18', sezon = { baslangic: '2026-09-01', bitis: '2027-08-31' };
  const y = (kod, o) => ({ kod, birim: 'TL', kalan: 100, yon: 'borc', vade_tarihi: null, ...o });
  const liste = [y('a', { vade_tarihi: '2027-01-10' }), y('b', { birim: 'kg', vade_tarihi: '2026-12-01' }), y('c', { vade_tarihi: '2026-11-01' }),
    y('d'), y('e', { vade_tarihi: '2027-09-05' }), y('f', { kalan: 0, vade_tarihi: '2026-12-20' }), y('g', { vade_tarihi: '2026-12-20' }), y('h', { birim: 'kg' })];
  const r = nakitListesi(liste, sezon, bugun);
  assert.deepEqual(r.tarihli.map((x) => x.kod), ['c', 'g', 'a']);
  assert.deepEqual(r.tarihli.map((x) => x.gecikti), [true, false, false]);
  assert.deepEqual(r.tarihsiz.map((x) => x.kod), ['d']);
  const mockListe = nakitListesi(await mockDefter.yukumlulukler({ sadeceAcik: true }), { baslangic: '2000-01-01', bitis: '2099-12-31' }, bugun);
  assert.ok([...mockListe.tarihli, ...mockListe.tarihsiz].every((x) => x.birim === 'TL'));
  // onceki sezonun gecikmisi, bugunun sezonunda gorunur; baska sezonda gorunmez
  assert.equal(nakitListesi([y('c', { vade_tarihi: '2026-11-01' })], { baslangic: '2027-09-01', bitis: '2028-08-31' }, bugun).tarihli.length, 0);
});
