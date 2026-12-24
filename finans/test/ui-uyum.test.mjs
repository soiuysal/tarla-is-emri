// Arayuz ile veritabani/veri katmani arasindaki uyum denetimleri (mock'un gizledigi hatalari yakalar).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { veri as mock, MOCK_DEPO } from '../../web/js/finans/veri-mock.js';
import { veriOrtak as mockOrtak } from '../../web/js/finans/ortak/veri-ortak-mock.js';
import { defterVeri as mockDefter, mockYukumlulukler } from '../../web/js/finans/defter/veri-defter-mock.js';
import { raporVeri as mockRapor } from '../../web/js/finans/rapor/veri-rapor-mock.js';
import { nakitListesi, cariSirala } from '../../web/js/finans/rapor/durum-hesap.js';
import { YONTEMLER as DEFTER_YONTEMLERI } from '../../web/js/finans/defter/kaydet-hesap.js';
import { PANELLER } from '../../web/js/finans/ortak/gezinti.js';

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
    assert.ok(existsSync(gercek), `dosya yok: ${y}`);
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

const kiraKisiti = () => [...oku('finans/supabase/migrations/024_kira_defter.sql').match(/add constraint kira_odemeleri_yontem_check\s+check \(yontem in \(([^)]*)\)\)/)[1].matchAll(/'(\w+)'/g)].map((x) => x[1]);

test('kira ve alim odeme yontemleri veritabani kisitlariyla uyumlu (I4)', () => {
  // Eski Kira sekmesi 024 kisitinin tamamini sunmali: eksik yontem, duzenlemede sessizce nakite doner.
  assert.deepEqual(arayuzYontemleri('web/js/finans/ekran-kira.js').sort(), kiraKisiti().sort());
  for (const y of Object.keys(DEFTER_YONTEMLERI)) assert.ok(kisit('finans/supabase/migrations/002_alim_odeme.sql', 'odemeler').includes(y), `odeme: ${y} kisitta yok`);
});

test('eski adresler yonlenir', () => {
  const k = oku('web/js/finans/ortak/kabuk.js');
  assert.ok(!/ekran-ozet|ekran-odemeler|ekran-durum/.test(k), 'kabuk eski ekran yolunu tasiyor');
  for (const r of [/durum:\s*'ana'/, /ozet:\s*'ana'/, /odemeler:\s*'nakit'/, /alimlar:\s*'harcama'/, /girdiler:\s*'kalemler'/]) assert.match(k, r, 'yonlendirme haritasi eksik');
  for (const d of ['web/js/finans/ekran-ozet.js', 'web/js/finans/ekran-odemeler.js', 'web/js/finans/rapor/ekran-durum.js']) assert.ok(!existsSync(new URL(`../../${d}`, import.meta.url)), `${d} silinmeli`);
});

test('gezinti: alt cubuk Ozet / Paneller, "+ Kaydet" yok, her ekran bir panel kutusunda', () => {
  const k = oku('web/js/finans/ortak/kabuk.js');
  assert.match(k, /const ALT_BAR = \['ana', 'paneller'\];/);
  assert.match(k, /const ANA_EKRAN = 'ana';/);
  assert.ok(!/kaydet-dugmesi|kaydetAc/.test(k), 'kabuk + Kaydet tasiyor');
  assert.ok(!oku('web/finans.html').includes('kaydet-dugmesi'), 'finans.html + Kaydet tasiyor');
  const ekranlarBlogu = k.slice(k.indexOf('export const EKRANLAR = ['), k.indexOf('];', k.indexOf('export const EKRANLAR = [')));
  const kodlar = [...ekranlarBlogu.matchAll(/\{ kod: '(\w+)'/g)].map((m) => m[1]).filter((x) => x !== 'ana');
  const paneldeki = PANELLER.flatMap((p) => p.ekranlar.map((e) => e.kod));
  assert.deepEqual([...kodlar].sort(), [...paneldeki].sort(), 'EKRANLAR ile PANELLER ayni ekranlari tasimali');
  const html = oku('web/finans.html');
  for (const p of PANELLER) assert.ok(html.includes(`<symbol id="${p.ikon}"`), `${p.ikon} simgesi finans.html'de yok`);
  assert.ok(html.includes('id="geri-baglantisi"'), 'ust cubukta geri baglantisi yok');
  assert.match(html, /<header class="ust-cubuk">\s*<a id="geri-baglantisi"[^]*?href="#ik-geri"[^]*?src="icons\/logo-mark\.svg"[^]*?id="ekran-adi"[^]*?id="sezon-secici"[^]*?<\/header>/, 'ust cubuk sirasi: geri, logo karesi, ekran adi, sezon');
  assert.ok(html.includes('<symbol id="ik-geri"'), 'geri simgesi yok');
  const ustBar = [...html.matchAll(/<header class="ust-cubuk">[^]*?<\/header>/g)].map((m) => m[0]).join('');
  assert.ok(ustBar.includes('id="sezon-secici"'));
  assert.ok(!ustBar.includes('cikis-dugmesi'), 'Cikis ust cubukta olmamali (Paneller altinda)');
  assert.match(k, /class: 'cihazdan-cikis'[^]*?onayIste\([^]*?await cikis\(\)/, 'cikis Paneller altinda ve onayli olmali');
  assert.match(oku('web/js/finans/ortak/oturum.js'), /signOut\(\{ scope: 'local' \}\)/, 'cikis yalniz bu cihazi kapatmali');
  assert.match(oku('web/js/finans/rapor/ekran-ana.js'), /ad: 'Özet',/);
  assert.match(k, /kod: 'ana', ad: 'Özet'/);
  assert.match(k, /if \(kod !== aktifKod\) acikKatmanlariKapat\(\);/, 'rota degisince acik sayfalar kapanmali');
  assert.ok(!/kaydetAc|pesinFormu/.test(oku('web/js/finans/defter/kaydet.js') + oku('web/js/finans/defter/kaydet-form.js')));
});

test('form sayfalari disari tiklayinca kapanmaz, genis ekranda ortada acilir', () => {
  for (const d of ['harcama-gir', 'gelir-gir', 'kaydet']) {
    const k = oku(`web/js/finans/defter/${d}.js`);
    assert.match(k, /sayfaKur\(/, `${d} ortak alt sayfayi kullanmali`);
    assert.ok(!/e\.target === arka/.test(k), `${d} disari tiklayinca kapaniyor`);
  }
  assert.ok(!/e\.target === arka|arka\.addEventListener/.test(oku('web/js/finans/defter/alt-sayfa.js')));
  assert.match(oku('web/css/finans-defter.css'), /@media \(min-width:601px\) \{\s*\.kaydet-arka \{ align-items:center;/);
});

test('mock sezonGaranti: onceki sezonu bir kez olusturur', async () => {
  const id = await mockOrtak.sezonGaranti('2025-09-01');
  assert.equal(await mockOrtak.sezonGaranti('2026-03-01'), id);
  assert.equal((await mockOrtak.sezonlariListele()).find((s) => s.id === id).ad, '2025-2026');
  assert.equal(await mockOrtak.sezonGaranti('2026-12-23'), 1);
  MOCK_DEPO.sezonlar = MOCK_DEPO.sezonlar.filter((s) => s.id !== id);
});

test('ana sayfa tek veri cagrisiyla yuklenir (V1)', () => {
  const a = oku('web/js/finans/rapor/ekran-ana.js');
  const cagrilar = [...a.matchAll(/\b(raporVeri|veriOrtak|defterVeri|veri)\.(\w+)\(/g)].map((m) => m[0]);
  assert.deepEqual(cagrilar, ['raporVeri.anaSayfa(']);
});

test('mock kira sozlesmesi sezonunu saklar (ana sayfa dogru sezonda sayar)', async () => {
  const once = (await mockRapor.anaSayfa(1, '2026-12-18')).harcama.kalemler.find((x) => x.ana_kalem === 'Kira')?.tutar ?? 0;
  const id = await mock.kiraSozlesmesiEkle(2, { muhatap_id: 3, tur: 'kira', anlasilan_tutar: 5000, baslangic: '2027-09-01', bitis: '2028-08-31' }, [{ tarla_id: 1, hisse_orani: 1 }]);
  assert.equal(MOCK_DEPO.kira.find((k) => k.id === id).sezon_id, 2);
  const sonra = (await mockRapor.anaSayfa(1, '2026-12-18')).harcama.kalemler.find((x) => x.ana_kalem === 'Kira')?.tutar ?? 0;
  assert.equal(sonra, once);
  await mock.kiraSozlesmesiIptal(id);
});

test('mock odeme iptali alim borcunu geri getirir (I5/I7)', async () => {
  const acik = (await mock.alimlariListele(1)).filter((a) => a.borc > 0 && a.odeme_sekli === 'nakit');
  assert.ok(acik.length >= 1);
  const alim = acik.find((a) => a.odenen > 0) || acik[0];
  const [o] = await mock.odemeleriListele(alim.alim_id);
  assert.ok(o, 'mock veride odemesi olan nakit alim yok');
  await mock.odemeIptal(o.id);
  const sonra = (await mock.alimlariListele(1)).find((a) => a.alim_id === alim.alim_id);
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
    kira_odemeleri: kiraKisiti(),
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
  const alimNo = Number(once.kod.split(':')[1]);
  const eskiBorc = (await mock.alimlariListele(1)).find((a) => a.alim_id === alimNo).borc; // eski Alimlar sekmesinin gordugu kalan
  await mockDefter.odemeKaydet({ yon: 'cikis', tarih: '2026-12-15', yontem: 'havale', muhatap_id: bayi, kapatmalar: [{ kod: once.kod, tutar: 1000 }] });
  const sonra = (await mockDefter.yukumlulukler({ muhatapId: bayi, yon: 'borc' })).find((y) => y.kod === once.kod);
  assert.equal(sonra.kalan, once.kalan - 1000);
  const yeniBorc = (await mock.alimlariListele(1)).find((a) => a.alim_id === alimNo).borc;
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

test('cari kisi sirasi', async () => {
  const r = (muhatap_id, muhatap_ad, o) => ({ muhatap_id, muhatap_ad, birim: 'TL', mahsul: null, borc: 0, alacak: 0, gecikmis_borc: 0, gecikmis_alacak: 0, ...o });
  const sirali = cariSirala([
    r(1, 'Zeki', { borc: 500 }), r(2, 'Ayşe', { borc: 900 }), r(3, 'Bora', { alacak: 100, gecikmis_alacak: 100 }),
    r(4, 'Çiğdem', { borc: 900 }), r(null, 'Kişi seçilmemiş', { borc: 50, gecikmis_borc: 50 }),
    r(2, 'Ayşe', { birim: 'kg', mahsul: 'Buğday', borc: 12000 }), r(5, 'Dilek', { birim: 'kg', mahsul: 'Arpa', alacak: 300 })]);
  assert.deepEqual(sirali.map((p) => p.ad), ['Bora', 'Kişi seçilmemiş', 'Ayşe', 'Çiğdem', 'Zeki', 'Dilek']);
  assert.deepEqual(sirali.map((p) => p.gecikti), [true, true, false, false, false, false]);
  const ayse = sirali.find((p) => p.muhatapId === 2);
  assert.equal(ayse.odenecek, 900);
  assert.deepEqual(ayse.kg, [{ miktar: 12000, mahsul: 'Buğday', yon: 'borc' }]);
  assert.deepEqual(sirali.find((p) => p.muhatapId === 5).kg, [{ miktar: 300, mahsul: 'Arpa', yon: 'alacak' }]);
  assert.equal(sirali.filter((p) => p.muhatapId === null).length, 1);
});

test('mock islemIptal odemeyi iptal eder ve borcu yeniden acar', async () => {
  const bayi = 1;
  const y = (await mockDefter.yukumlulukler({ muhatapId: bayi, yon: 'borc' })).find((x) => x.kod.startsWith('alim:') && x.birim === 'TL');
  const no = await mockDefter.odemeKaydet({ yon: 'cikis', tarih: '2026-12-15', yontem: 'nakit', muhatap_id: bayi, kapatmalar: [{ kod: y.kod, tutar: 10 }] });
  const hareket = (await mockDefter.hareketler({ muhatapId: bayi })).filter((h) => h.islem_no === no);
  assert.equal(hareket.length, 1);
  assert.ok((await mockDefter.hareketler({ muhatapId: bayi })).every((h) => h.muhatap_id === bayi));
  const arada = (await mockDefter.yukumlulukler({ muhatapId: bayi })).find((x) => x.kod === y.kod).kalan;
  await mockDefter.islemIptal(no);
  const sonra = (await mockDefter.yukumlulukler({ muhatapId: bayi })).find((x) => x.kod === y.kod).kalan;
  assert.equal(sonra, arada + 10);
  assert.equal((await mockDefter.hareketler({ muhatapId: bayi })).filter((h) => h.islem_no === no).length, 0);
});

test('Satislar paneli kismi tahsilattan sonra Durum ile ayni kalani verir', async () => {
  const sid = await mock.satisEkle(1, { mahsul: 'Arpa', tarih: '2026-12-02', alici_id: 6, miktar_ton: 10, birim_fiyat: 7000, stopaj_yuzde: 2, diger_kesinti: 0, beklenen_tahsilat: '2027-01-15' });
  await mockDefter.odemeKaydet({ yon: 'giris', tarih: '2026-12-10', yontem: 'havale', muhatap_id: 6, kapatmalar: [{ kod: `satis:${sid}`, tutar: 25000 }] });
  const s = (await mock.satislariListele(1)).find((x) => x.id === sid);
  const y = mockYukumlulukler().find((x) => x.kod === `satis:${sid}`);
  assert.equal(s.tahsil_edilen, 25000);
  assert.equal(s.kalan, y.kalan);
  assert.equal(s.kalan, s.net_tutar - 25000);
  assert.equal(s.tahsil_tarihi, null);
});

test('veri.js satislariListele tahsil_edilen ve kalan dondurur; Satislar karti kalani toplar', () => {
  const v = oku('web/js/finans/veri.js');
  const govde = v.slice(v.indexOf('async satislariListele('), v.indexOf('async satisEkle('));
  assert.match(govde, /from\('satis_tahsilatlari'\)/);
  assert.match(govde, /\.eq\('iptal', false\)[\s\S]*tahsil_edilen[\s\S]*kalan/);
  const ekran = oku('web/js/finans/ekran-satislar.js');
  assert.match(ekran, /reduce\(\(s, x\) => s \+ x\.kalan, 0\)/);
});

test('Cari son hareketler: Duzenle + Iptal et dar ekranda kendi satirinda (nakit-kalem-islem)', () => {
  assert.match(oku('web/js/finans/rapor/ekran-cari.js'), /class: 'nakit-kalem-islem'/);
  assert.match(oku('web/css/finans-rapor.css'), /@media \(max-width: 600px\)[^@]*\.nakit-kalem-islem \{ grid-column: 1 \/ -1; justify-self: end; \}/);
});

test('Harcama ayrintisi: tum iptaller islem_no uzerinden (pesin kayitta tek tek odeme iptali yok)', () => {
  const e = oku('web/js/finans/defter/ekran-harcama.js');
  assert.match(e, /a\.islem_no \? defterVeri\.islemIptal\(a\.islem_no\) : veri\.alimIptal/);
  assert.match(e, /a\.islem_no \? null : el\('button'/);
});
