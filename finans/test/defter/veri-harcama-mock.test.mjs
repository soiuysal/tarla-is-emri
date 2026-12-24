// Harcama ve gelir mock'u: 030/031'deki kurallarin ayni iletilerle yansimasi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOCK_DEPO as S, veri } from '../../../web/js/finans/veri-mock.js';
import { defterVeri, mockYukumlulukler, mockHareketler } from '../../../web/js/finans/defter/veri-defter-mock.js';

const muhatap = (ad, tur) => { const m = { id: ++S.sonId, ad, tur }; S.muhataplar.push(m); return m.id; };
const bayi = muhatap('Bayi A', 'tedarikci'), banka = muhatap('Banka B', 'kurum'), koop = muhatap('Kooperatif C', 'kurum');
const GUBRE = 2, MAZOT = 4;
const iki = (ekstra = {}) => ({
  tarih: '2026-11-01', muhatap_id: bayi, odeme_sekli: 'nakit',
  kalemler: [{ kategori_id: GUBRE, aciklama: 'Üre', tutar: 6000 }, { kategori_id: MAZOT, aciklama: 'Mazot', tutar: 4000 }], ...ekstra,
});
const alim = (id) => S.alimlar.find((a) => a.id === id);
const borc = (id) => mockYukumlulukler().find((y) => y.kod === `alim:${id}`);

test('kart borcu bankaya yazilir, satici alimda kalir', async () => {
  const id = await defterVeri.harcamaKaydet(iki({ odeme_sekli: 'vadeli', vade_tarihi: '2027-07-15', odeme_kanali: 'kart', alacakli_id: banka }));
  assert.equal(alim(id).muhatap_id, bayi);
  assert.equal(alim(id).odeme_sekli, 'vadeli');
  const y = borc(id);
  assert.equal(y.muhatap_id, banka);
  assert.equal(y.muhatap_ad, 'Banka B');
  assert.equal(y.kalan, 10000);
  const f = await defterVeri.harcamaFormuVerisi();
  assert.equal(f.son_kosullar.find((k) => k.muhatap_id === bayi).alacakli_id, banka);
});

test('kanal kurallari: SQL ile ayni iletiler', async () => {
  const vadeli = { odeme_sekli: 'vadeli', vade_tarihi: '2027-07-15' };
  const once = S.alimlar.length;
  await assert.rejects(defterVeri.harcamaKaydet(iki({ ...vadeli, odeme_kanali: 'kart' })), /Kartın ya da kooperatifin kim olduğunu seç/);
  await assert.rejects(defterVeri.harcamaKaydet(iki({ odeme_sekli: 'nakit', odeme_kanali: 'kart', alacakli_id: banka })), /vadeli/);
  await assert.rejects(defterVeri.harcamaKaydet(iki({ ...vadeli, odeme_kanali: 'senet', alacakli_id: banka })), /Ödeme kanalı geçersiz/);
  await assert.rejects(defterVeri.harcamaKaydet(iki({ ...vadeli, alacakli_id: banka })), /Kartın ya da kooperatifin/);
  await assert.rejects(defterVeri.harcamaKaydet(iki({ ...vadeli, odeme_kanali: 'kart', alacakli_id: banka, pesin: { yontem: 'nakit' } })), /Peşin ödemede/);
  assert.equal(S.alimlar.length, once);
  const id = await defterVeri.harcamaKaydet(iki({ odeme_sekli: undefined, vade_tarihi: '2027-07-15', odeme_kanali: 'kooperatif', alacakli_id: koop }));
  assert.equal(alim(id).odeme_kanali, 'kooperatif');
  assert.equal(borc(id).muhatap_id, koop);
});

test('pesin iki kalem: acik borc yok, odeme ayni islem_no', async () => {
  const id = await defterVeri.harcamaKaydet(iki({ pesin: { yontem: 'havale' } }));
  const a = alim(id);
  assert.ok(a.islem_no);
  const o = S.odemeler.filter((x) => x.alim_id === id);
  assert.equal(o.length, 1);
  assert.equal(o[0].tutar, 10000);
  assert.equal(o[0].islem_no, a.islem_no);
  assert.ok(!mockYukumlulukler().some((y) => y.kod === `alim:${id}` && y.kalan > 0));
  assert.ok(mockHareketler().some((h) => h.islem_no === a.islem_no && h.yon === 'cikis' && h.miktar === 10000));
  await assert.rejects(defterVeri.harcamaKaydet(iki({ pesin: { yontem: 'senet' } })), /Ödeme şekli geçersiz\./);
  await defterVeri.islemIptal(a.islem_no);
  assert.equal(alim(id).iptal, true);
});

test('duzelt: vadeli -> pesin reddedilir, eski kalir', async () => {
  const a = await defterVeri.harcamaKaydet(iki({ odeme_sekli: 'vadeli', vade_tarihi: '2027-03-01' }));
  const once = S.alimlar.length;
  await assert.rejects(defterVeri.harcamaDuzelt(a, iki({ pesin: { yontem: 'nakit' } })), /kalan borcu "Öde" ile kapat/);
  assert.equal(alim(a).iptal, false);
  assert.equal(S.alimlar.length, once);
  await assert.rejects(defterVeri.harcamaDuzelt(99999, iki()), /Alım bulunamadı\./);
});

test('duzelt: pesin -> vadeli iptal edip yeniden yazar', async () => {
  const a = await defterVeri.harcamaKaydet(iki({ pesin: { yontem: 'havale' } }));
  const b = await defterVeri.harcamaDuzelt(a, iki({ odeme_sekli: 'vadeli', vade_tarihi: '2027-03-01' }));
  assert.equal(alim(a).iptal, true);
  assert.ok(S.odemeler.filter((o) => o.alim_id === a).every((o) => o.iptal));
  assert.equal(alim(b).odeme_sekli, 'vadeli');
  assert.equal(alim(b).duzeltilen_alim_id, a);
  assert.equal(borc(b).kalan, 10000);
});

test('duzelt: vadeli -> vadeli odemeleri tasir, odenenin altina inmez', async () => {
  const a = await defterVeri.harcamaKaydet(iki({ odeme_sekli: 'vadeli', vade_tarihi: '2027-03-01' }));
  S.odemeler.push({ id: ++S.sonId, alim_id: a, tarih: '2026-11-05', tutar: 3000, yontem: 'havale', iptal: false });
  const b = await defterVeri.harcamaDuzelt(a, iki({ odeme_sekli: 'vadeli', vade_tarihi: '2027-04-01', odeme_kanali: 'kart', alacakli_id: banka }));
  assert.equal(S.odemeler.find((o) => o.alim_id === b).tutar, 3000);
  assert.equal(alim(b).odeme_kanali, 'kart');
  assert.equal(borc(b).kalan, 7000);
  const kucuk = iki({ odeme_sekli: 'vadeli', vade_tarihi: '2027-04-01', kalemler: [{ kategori_id: GUBRE, tutar: 1000 }] });
  await assert.rejects(defterVeri.harcamaDuzelt(b, kucuk), /3\.000,00 TL ödenmiş; yeni toplam 1\.000,00 TL bundan az olamaz\./);
  assert.equal(alim(b).iptal, false);
});

test('duzelt: eski nakit alim (islem_no yok) nakit olarak duzeltilir, odemeler tasinir', async () => {
  const a = await defterVeri.harcamaKaydet(iki());
  assert.equal(alim(a).islem_no, null);
  S.odemeler.push({ id: ++S.sonId, alim_id: a, tarih: '2026-11-01', tutar: 10000, yontem: 'nakit', iptal: false });
  const k = await defterVeri.harcamaGetir({ alimId: a });
  assert.equal(k.pesin, null);
  assert.equal(k.odeme_sekli, 'nakit');
  const b = await defterVeri.harcamaDuzelt(a, iki({ kalemler: [{ kategori_id: GUBRE, tutar: 10000 }] }));
  assert.equal(alim(a).iptal, true);
  assert.equal(alim(b).odeme_sekli, 'nakit');
  assert.equal(S.odemeler.find((o) => o.alim_id === b && !o.iptal).tutar, 10000);
  await assert.rejects(defterVeri.harcamaDuzelt(b, iki({ kalemler: [{ kategori_id: GUBRE, tutar: 500 }] })), /10\.000,00 TL ödenmiş/);
});

test('pasif girdi: form verisinde yok, girdileriGetir ile gelir', async () => {
  const g = { id: ++S.sonId, ad: 'Eski ilaç', kategori: 'İlaç', birim: 'L', stoklu: true, aktif: false };
  S.girdiler.push(g);
  assert.equal((await defterVeri.harcamaFormuVerisi()).girdiler.some((x) => x.id === g.id), false);
  assert.deepEqual(await defterVeri.girdileriGetir([g.id]), [{ id: g.id, ad: 'Eski ilaç', kategori: 'İlaç', birim: 'L', stoklu: true, ambalaj_miktari: null }]);
  assert.deepEqual(await defterVeri.girdileriGetir([]), []);
});

test('harcamaGetir: pesin, kalemler ve islem_no ile', async () => {
  const a = await defterVeri.harcamaKaydet(iki({ pesin: { yontem: 'havale' }, not: 'deneme' }));
  const g = await defterVeri.harcamaGetir({ alimId: a });
  assert.equal(g.pesin.yontem, 'havale');
  assert.equal(g.kalemler.length, 2);
  assert.equal(g.odenen, 10000);
  assert.equal(g.not, 'deneme');
  assert.equal(g.kalemler[0].tutar, 6000);
  const g2 = await defterVeri.harcamaGetir({ islemNo: alim(a).islem_no });
  assert.equal(g2.alim_id, a);
  const v = await defterVeri.harcamaKaydet(iki({ odeme_sekli: 'vadeli', vade_tarihi: '2027-03-01' }));
  assert.equal((await defterVeri.harcamaGetir({ alimId: v })).pesin, null);
  await defterVeri.islemIptal(alim(a).islem_no);
  await assert.rejects(defterVeri.harcamaGetir({ alimId: a }), /Alım bulunamadı/);
});

test('harcamaFormuVerisi: son uc fiyat, iptal sayilmaz, ana kalem', async () => {
  const girdi = { id: ++S.sonId, ad: 'Üre Deneme', kategori: 'Gübre', birim: 'kg', stoklu: true };
  S.girdiler.push(girdi);
  const al = (tarih, fiyat, ekstra = {}) => defterVeri.harcamaKaydet({
    tarih, muhatap_id: bayi, odeme_sekli: 'vadeli', vade_tarihi: '2027-07-15',
    kalemler: [{ girdi_id: girdi.id, kategori_id: GUBRE, miktar: 100, birim: 'kg', birim_fiyat: fiyat, tutar: 100 * fiyat }], ...ekstra });
  await al('2026-09-01', 10); await al('2026-10-01', 11); await al('2026-10-15', 12);
  await al('2026-11-01', 13, { odeme_kanali: 'kart', alacakli_id: banka });
  const iptal = await al('2026-11-10', 99); alim(iptal).iptal = true;
  const j = await defterVeri.harcamaFormuVerisi();
  const u = j.girdiler.find((g) => g.ad === 'Üre Deneme');
  assert.deepEqual(u.son_fiyatlar.map((s) => s.birim_fiyat), [13, 12, 11]);
  assert.equal(u.son_fiyatlar[0].muhatap_ad, 'Bayi A');
  assert.equal(u.alimi_var, true);
  assert.equal(j.girdiler.find((g) => g.ad === 'Mazot').alimi_var, S.kalemler.some((k) => k.girdi_id === 3 && !alim(k.alim_id).iptal));
  assert.equal(j.kategoriler.find((c) => c.ad === 'Gübre').ana_kalem, 'Gübre');
  assert.equal(j.kategoriler.find((c) => c.ad === 'Makine ve ekipman yatırımı').ana_kalem, 'Yatırım');
  assert.equal(j.kategoriler.find((c) => c.ad === 'Yemek ve iaşe').ana_kalem, 'İşçilik');
  assert.ok(j.muhataplar.find((m) => m.ad === 'Bayi A'));
  assert.ok(Array.isArray(j.mahsuller));
});

test('gelir: defterde gerceklesen giris, yukumluluk olusturmaz, iptal', async () => {
  const once = mockYukumlulukler().length;
  const g = await defterVeri.gelirKaydet({ tur: 'destek', alt_tur: 'Fark ödemesi', sezon_id: 1, tarih: '2026-12-05', tutar: 25000, muhatap_id: koop, aciklama: null, yontem: 'havale' });
  assert.ok(g.id && g.islem_no);
  const h = mockHareketler().find((x) => x.kaynak === 'gelir' && x.kaynak_id === g.id);
  assert.equal(h.yon, 'giris'); assert.equal(h.durum, 'gerceklesen'); assert.equal(h.miktar, 25000);
  assert.equal(h.aciklama, 'Fark ödemesi'); assert.equal(h.yukumluluk, null);
  assert.equal(mockYukumlulukler().length, once);
  const d = await defterVeri.gelirKaydet({ tur: 'diger', sezon_id: 1, tarih: '2026-12-06', tutar: 5, yontem: 'nakit' });
  assert.equal(mockHareketler().find((x) => x.kaynak_id === d.id && x.kaynak === 'gelir').aciklama, 'Diğer gelir');
  await defterVeri.gelirGuncelle(g.id, { tur: 'destek', alt_tur: 'Fark ödemesi', sezon_id: 1, tarih: '2026-12-07', tutar: 26000, yontem: 'havale' });
  const liste = await defterVeri.gelirleriListele(1);
  assert.equal(liste.find((x) => x.id === g.id).tutar, 26000);
  assert.ok(liste.findIndex((x) => x.id === d.id) > liste.findIndex((x) => x.id === g.id)); // yeni once (tarih azalan)
  assert.equal(await defterVeri.islemIptal(g.islem_no), 1);
  assert.ok(!(await defterVeri.gelirleriListele(1)).some((x) => x.id === g.id));
  assert.ok(!mockHareketler().some((x) => x.kaynak === 'gelir' && x.kaynak_id === g.id));
});

test('gelir kontrolleri', async () => {
  const t = { tur: 'destek', sezon_id: 1, tarih: '2026-12-05', tutar: 10, yontem: 'nakit' };
  await assert.rejects(defterVeri.gelirKaydet({ ...t, tur: 'baska' }), /Gelir türü geçersiz/);
  await assert.rejects(defterVeri.gelirKaydet({ ...t, tutar: 0 }), /Tutar sıfırdan büyük olmalı/);
  await assert.rejects(defterVeri.gelirKaydet({ ...t, yontem: 'senet' }), /Ödeme şekli geçersiz/);
  await assert.rejects(defterVeri.gelirKaydet({ ...t, tarih: '' }), /Tarih gerekli/);
  await assert.rejects(defterVeri.gelirGuncelle(99999, t), /Gelir bulunamadı/);
});

test('Harcama listesi ozeti: aciklamasiz girdi ve kategori satirlari adlariyla gorunur', async () => {
  const id = await defterVeri.harcamaKaydet({ tarih: '2026-11-02', muhatap_id: bayi, odeme_sekli: 'nakit',
    kalemler: [{ girdi_id: 2, kategori_id: GUBRE, aciklama: null, tutar: 100 }, { kategori_id: 10, aciklama: null, tutar: 50 }], pesin: { yontem: 'nakit' } });
  const a = (await veri.alimlariListele(1)).find((x) => x.alim_id === id);
  assert.equal(a.ozet, `${S.girdiler.find((g) => g.id === 2).ad}, Nakliye`);
});

test('ornek veri: Üre %46 icin Bayi A fiyat gecmisi var ("geçen sefer")', async () => {
  const ure = (await defterVeri.harcamaFormuVerisi()).girdiler.find((g) => g.id === 2);
  assert.ok(ure.son_fiyatlar.length >= 2);
  assert.ok(ure.son_fiyatlar.some((f) => f.muhatap_ad === 'Bayi A'));
});

test('Harcama listesi: alim satiri islem_no tasir (pesin: dolu, vadeli: null); odeme satiri da', async () => {
  const p = await defterVeri.harcamaKaydet(iki({ pesin: { yontem: 'nakit' } }));
  const v = await defterVeri.harcamaKaydet(iki({ odeme_sekli: 'vadeli', vade_tarihi: '2027-07-15' }));
  const liste = await veri.alimlariListele(1);
  const pesin = liste.find((x) => x.alim_id === p), vadeli = liste.find((x) => x.alim_id === v);
  assert.ok(pesin.islem_no);
  assert.equal(vadeli.islem_no, null);
  assert.equal((await veri.odemeleriListele(p))[0].islem_no, pesin.islem_no);
});

test('Pesin harcamayi islem_no ile iptal etmek alimi ve odemesini birlikte iptal eder', async () => {
  const id = await defterVeri.harcamaKaydet(iki({ pesin: { yontem: 'nakit' } }));
  const no = (await veri.alimlariListele(1)).find((x) => x.alim_id === id).islem_no;
  assert.equal(await defterVeri.islemIptal(no), 2);
  assert.equal(alim(id).iptal, true);
  assert.equal((await veri.odemeleriListele(id)).length, 0);
});

test('Kalemler fiyat gecmisi: stoklu olmayan kalem de gorunur, alim birimi basina, iptal edilen alim yok', async () => {
  const k = (tutar) => ({ tarih: '2026-11-03', muhatap_id: bayi, odeme_sekli: 'nakit', pesin: { yontem: 'nakit' },
    kalemler: [{ girdi_id: 5, kategori_id: GUBRE, aciklama: null, miktar: 10, birim: 'da', tutar }] });
  const a = await defterVeri.harcamaKaydet(k(5000));
  const b = await defterVeri.harcamaKaydet(k(6000));
  const g = (await veri.fiyatGecmisi(5)).filter((x) => [a, b].includes(x.alim_id));
  assert.deepEqual(g.map((x) => [x.birim_fiyat, x.birim, x.muhatap_ad]), [[600, 'da', 'Bayi A'], [500, 'da', 'Bayi A']]);
  assert.equal(g[0].birim_fiyat, (await defterVeri.harcamaFormuVerisi()).girdiler.find((x) => x.id === 5).son_fiyatlar[0].birim_fiyat); // listedeki "Güncel fiyat" ile ayni
  await defterVeri.islemIptal(alim(b).islem_no);
  assert.ok(!(await veri.fiyatGecmisi(5)).some((x) => x.alim_id === b));
});

test('girdiEkle: ayni ad ikinci kez eklenirse Turkce ileti (girdiler.ad unique)', async () => {
  const g = await veri.girdiEkle({ ad: 'Deneme kalemi', kategori: 'Genel', birim: 'adet', stoklu: false });
  assert.ok(g.id);
  await assert.rejects(veri.girdiEkle({ ad: 'Deneme kalemi', kategori: 'Genel', birim: 'adet', stoklu: false }), /^Error: Bu adla bir kalem zaten var\. Listede görünmüyorsa Kalemler ekranında Kullanılmayanlar'a bak\.$/);
});
