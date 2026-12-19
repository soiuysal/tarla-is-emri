// Ana sayfa mock'u: 032'deki V2 kurallari (harcama kaynaklari, odenen payi, yaklasanlar).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOCK_DEPO as S } from '../../../web/js/finans/veri-mock.js';
import { defterVeri } from '../../../web/js/finans/defter/veri-defter-mock.js';
import { raporVeri } from '../../../web/js/finans/rapor/veri-rapor-mock.js';
import { halkaDilimleri } from '../../../web/js/finans/rapor/ana-sayfa-hesap.js';
import { Bicim } from '../../../web/js/finans/ortak/bicim.js';

const BUGUN = '2026-12-19';
const muhatap = (ad, tur) => { const m = { id: ++S.sonId, ad, tur }; S.muhataplar.push(m); return m.id; };
const bayi = muhatap('Bayi A', 'tedarikci'), banka = muhatap('Banka B', 'kurum');
const GUBRE = 2, YATIRIM = 15;
const sayfa = () => raporVeri.anaSayfa(1, BUGUN);
const kalem = (s, ad) => s.harcama.kalemler.find((k) => k.ana_kalem === ad)?.tutar ?? 0;
const alimYap = (kat, tutar, ekstra = {}) => defterVeri.harcamaKaydet({ tarih: '2026-11-01', muhatap_id: bayi, odeme_sekli: 'vadeli', vade_tarihi: '2027-06-01',
  kalemler: [{ kategori_id: kat, tutar }], ...ekstra });

test('sekil ve toplam = kaynaklarin toplami', async () => {
  const s = await sayfa();
  assert.deepEqual(Object.keys(s).sort(), ['alacaklar', 'harcama', 'odemeler', 'son_yedek', 'tarihsiz']);
  assert.deepEqual(Object.keys(s.harcama).sort(), ['kalemler', 'odenecek', 'odenen', 'toplam', 'yatirim']);
  const kalemlerToplami = s.harcama.kalemler.reduce((t, k) => t + k.tutar, 0);
  assert.ok(Math.abs(kalemlerToplami - s.harcama.toplam) < 0.01);
  assert.ok(Math.abs(s.harcama.odenecek - (s.harcama.toplam - s.harcama.odenen)) < 0.01);
  assert.ok(s.harcama.kalemler.every((k) => k.tutar > 0 && k.ana_kalem !== 'Yatırım'));
  for (let i = 1; i < s.harcama.kalemler.length; i++) assert.ok(s.harcama.kalemler[i - 1].tutar >= s.harcama.kalemler[i].tutar);
  assert.ok(kalem(s, 'Kira') >= 100000, 'kira sozlesmesi sayilir');
  assert.ok(typeof s.son_yedek === 'string' || s.son_yedek === null);
});

test('alim kalemi ana kaleme, yatirim ayri doner', async () => {
  const once = await sayfa();
  await alimYap(GUBRE, 10000);
  await alimYap(YATIRIM, 5000);
  const s = await sayfa();
  assert.equal(kalem(s, 'Gübre') - kalem(once, 'Gübre'), 10000);
  assert.equal(s.harcama.yatirim - once.harcama.yatirim, 5000);
  assert.equal(s.harcama.toplam - once.harcama.toplam, 10000);
  assert.equal(s.harcama.odenecek - once.harcama.odenecek, 10000);
});

test('vade faizi Faiz ve banka; odenen kalem + faiz payina dagilir', async () => {
  const once = await sayfa();
  const id = await alimYap(GUBRE, 10000, { tarih: '2026-11-01', vade_tarihi: '2027-05-01', faiz_yillik_yuzde: 25 });
  const faiz = Math.round(10000 * 0.25 * 181 / 365 * 100) / 100;
  S.odemeler.push({ id: ++S.sonId, alim_id: id, tarih: '2026-12-01', tutar: 5000, yontem: 'havale', iptal: false });
  const s = await sayfa();
  assert.equal(kalem(s, 'Gübre') - kalem(once, 'Gübre'), 10000);
  assert.ok(Math.abs(kalem(s, 'Faiz ve banka') - kalem(once, 'Faiz ve banka') - faiz) < 0.01);
  assert.ok(Math.abs(s.harcama.odenen - once.harcama.odenen - 5000) < 0.01);
});

test('kira odenen sozlesme tutarini asmaz', async () => {
  const k = S.kira[0];
  const once = await sayfa();
  k.odemeler.push({ id: ++S.sonId, tarih: '2026-12-01', tutar: 500000, yontem: 'havale', iptal: false });
  const s = await sayfa();
  k.odemeler.pop();
  assert.equal(s.harcama.odenen - once.harcama.odenen, k.anlasilan_tutar - 40000);
});

test('kredi maliyeti ana paradan sonra odenmis sayilir', async () => {
  const k = { id: ++S.sonId, banka: 'Banka B', tutar: 100000, faiz_yillik_yuzde: 12, kullanim_tarihi: '2026-12-01', vade_tarihi: '2027-03-01', masraf_tutari: 100, kullanim_amaci: null, notlar: null, iptal: false };
  const once = await sayfa();
  S.krediler.push(k);
  const maliyet = Math.round(100000 * 0.12 * 90 / 365 * 100) / 100 + 100;
  const s = await sayfa();
  assert.ok(Math.abs(kalem(s, 'Faiz ve banka') - kalem(once, 'Faiz ve banka') - maliyet) < 0.01);
  assert.ok(Math.abs(s.harcama.odenen - once.harcama.odenen) < 0.01);
  S.krediOdemeleri.push({ id: ++S.sonId, kredi_id: k.id, tarih: '2026-12-10', tutar: 100000, yontem: 'havale', iptal: false });
  assert.ok(Math.abs((await sayfa()).harcama.odenen - once.harcama.odenen) < 0.01);
  S.krediOdemeleri.push({ id: ++S.sonId, kredi_id: k.id, tarih: '2026-12-11', tutar: 1000, yontem: 'havale', iptal: false });
  assert.ok(Math.abs((await sayfa()).harcama.odenen - once.harcama.odenen - 1000) < 0.01);
  k.iptal = true;
});

test('yaklasanlar: gecikmis once, 30 gun siniri, kart borcu bankada, tarihsizler sayilir', async () => {
  const once = await sayfa();
  const gec = await alimYap(GUBRE, 111, { vade_tarihi: '2026-12-10' });
  const yakin = await alimYap(GUBRE, 222, { vade_tarihi: '2027-01-10', odeme_kanali: 'kart', alacakli_id: banka });
  const uzak = await alimYap(GUBRE, 333, { vade_tarihi: '2027-03-10' });
  const kira = { id: ++S.sonId, muhatap_id: 3, tur: 'kira', anlasilan_tutar: 321, baslangic: '2026-09-01', bitis: '2027-08-31', kira_alani_da: 1, odemeler: [] };
  S.kira.push(kira);
  const s = await sayfa();
  const kod = (id) => `alim:${id}`;
  const yol = s.odemeler.map((x) => x.kod);
  assert.ok(yol.includes(kod(gec)) && yol.includes(kod(yakin)) && !yol.includes(kod(uzak)));
  assert.ok(yol.indexOf(kod(gec)) < yol.indexOf(kod(yakin)));
  const g = s.odemeler.find((x) => x.kod === kod(gec)), y = s.odemeler.find((x) => x.kod === kod(yakin));
  assert.equal(g.gecikti, true);
  assert.equal(y.gecikti, false);
  assert.equal(y.muhatap_ad, 'Banka B');
  assert.equal(y.kalan, 222);
  for (let i = 1; i < s.odemeler.length; i++) assert.ok(s.odemeler[i - 1].vade_tarihi <= s.odemeler[i].vade_tarihi);
  assert.equal(s.tarihsiz.borc - once.tarihsiz.borc, 1);
  assert.ok(!yol.includes(`kira:${kira.id}`));
  S.kira.pop();
});

test('alacak yaklasanlari satislardan gelir', async () => {
  const alici = S.satislar[0].alici_id;
  const id = ++S.sonId;
  S.satislar.push({ id, mahsul: 'Arpa', tarih: '2026-12-01', alici_id: alici, miktar_ton: 1, birim_fiyat: 1000, stopaj_yuzde: 0, diger_kesinti: 0, beklenen_tahsilat: '2026-12-30', tahsil_tarihi: null, notlar: null, iptal: false });
  const s = await sayfa();
  const a = s.alacaklar.find((x) => x.kod === `satis:${id}`);
  assert.equal(a.kalan, 1000);
  assert.equal(a.gecikti, false);
  S.satislar.find((x) => x.id === id).iptal = true;
});

test('bugun verilmezse Istanbul bugunu kullanilir', async () => {
  const s = await raporVeri.anaSayfa(1);
  assert.ok(Bicim.bugunIso());
  assert.ok(Array.isArray(s.odemeler));
});

test('baska sezonun alimi ve kirasi sezon toplamina girmez; yaklasanlar tum sezonlardan', async () => {
  const once = await sayfa();
  const eski = await alimYap(GUBRE, 7777, { tarih: '2025-11-01', vade_tarihi: '2027-01-05' });
  const k = { id: ++S.sonId, muhatap_id: 3, tur: 'kira', anlasilan_tutar: 55555, sezon_id: 999, baslangic: '2025-09-01', bitis: '2026-08-31', kira_alani_da: 10, odemeler: [] };
  S.kira.push(k);
  const s = await sayfa();
  S.kira.pop();
  assert.notEqual(S.alimlar.find((a) => a.id === eski).sezon_id, 1);
  assert.equal(s.harcama.toplam, once.harcama.toplam);
  assert.equal(s.harcama.odenecek, once.harcama.odenecek);
  assert.ok(s.odemeler.some((x) => x.kod === `alim:${eski}`), 'yaklasanlar tum sezonlar');
  const bu = await alimYap(GUBRE, 100, { tarih: '2026-11-02' });
  assert.equal(S.alimlar.find((a) => a.id === bu).sezon_id, 1);
});

test('verisi olmayan sezon halka dilimi vermez', async () => {
  const s = await raporVeri.anaSayfa(998, BUGUN);
  assert.deepEqual(halkaDilimleri(s.harcama.kalemler), []);
});

test('urunle alim toplamda sayilir, odenecek TL borcuna girmez (032)', async () => {
  const once = await sayfa();
  await alimYap(GUBRE, 40000, { odeme_sekli: 'urunle', vade_tarihi: null, urun_borcu_adi: 'Buğday', urun_borcu_kg: 5000 });
  const s = await sayfa();
  assert.equal(s.harcama.toplam - once.harcama.toplam, 40000);
  assert.equal(s.harcama.odenen, once.harcama.odenen);
  assert.equal(s.harcama.odenecek, once.harcama.odenecek);
});
