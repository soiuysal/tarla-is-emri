// Sahte veri: yalniz localhost'ta ve ?mock=1 iken yuklenir (veri.js). Gercek arayuzle ayni imza.
// Maliyet raporu rakamlari SQL testlerindeki elle hesapli ornek sezondan alinmistir (ornek veri).
import { Bicim } from './ortak/bicim.js';
import { satisHesapla } from './satis-hesap.js';
import { kiraAlani } from './kira/pay-hesap.js';
import { birimNormal } from './ortak/birim.js';
import { kalemAdi, fiyatGecmisiSatirlari, KALEM_VAR_MESAJI } from './defter/harcama-liste-hesap.js';

const gunFarki = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const gunEkle = (iso, n) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
const yuvarla = (n) => Math.round(n * 100) / 100;
/** SQL tl_yaz: 12345.5 -> '12.345,50' (hata iletilerinde). */
export const tlYaz = (n) => { const [t, k] = Math.abs(yuvarla(n)).toFixed(2).split('.'); return `${t.replace(/\B(?=(\d{3})+$)/g, '.')},${k}`; };
const krediBorcu = (k) => yuvarla(k.tutar + (k.vade_tarihi ? yuvarla(k.tutar * k.faiz_yillik_yuzde / 100 * gunFarki(k.kullanim_tarihi, k.vade_tarihi) / 365) : 0));
const satisSutunlari = (x) => { const h = satisHesapla(x); return { brut_tutar: h.brut, stopaj_tutari: h.stopaj, net_tutar: h.net }; };

const tahsilTarihi = (x) => {
  const t = S.satisTahsilatlari.filter((o) => o.satis_id === x.id && !o.iptal);
  return t.length && t.reduce((s, o) => s + o.tutar, 0) >= satisSutunlari(x).net_tutar ? t.map((o) => o.tarih).sort().pop() : null;
};

const mockTarlalari = (k) => k.tarlalar.map(({ ozel_alan_da, ...x }) => {
  const t = S.tarlalar.find((y) => y.id === x.tarla_id);
  return { ...x, ad: t?.ad || '-', ozel_alan: ozel_alan_da != null, kira_alani_da: ozel_alan_da ?? kiraAlani(t?.alan_da, x.hisse_orani) };
});

export const KATEGORILER = [
  ['Tohum', 'Girdi'], ['Gübre', 'Girdi'], ['İlaç', 'Girdi'], ['Mazot', 'Girdi'],
  ['İşçilik - şoför/operatör', 'Personel', true], ['İşçilik - yevmiyeli', 'Personel', true], ['Yemek ve iaşe', 'Personel'],
  ['Makine bakım-onarım ve yedek parça', 'Makine'], ['Biçerdöver ve hizmet alımı', 'Hizmet'], ['Nakliye', 'Hizmet'],
  ['TARSİM ve sigorta', 'Genel'], ['Kredi faizi ve banka masrafı', 'Finans', false, false], ['Elektrik/su/telefon', 'Genel'],
  ['Vergi/harç/aidat', 'Genel'], ['Makine ve ekipman yatırımı', 'Yatırım', false, false], ['Kira', 'Kira', false, false], ['Diğer', 'Genel'],
  ['Yaprak gübresi', 'Girdi'],
].map(([ad, ust, personel, girer], i) => ({ id: i + 1, ad, ust_kategori: ust, personel_mi: !!personel, maliyete_girer: girer !== false }));
const kat = (ad) => KATEGORILER.find((k) => k.ad === ad).id;

const S = {
  sezonlar: [{ id: 1, ad: '2026-2027', baslangic: '2026-09-01', bitis: '2027-08-31' }],
  muhataplar: [
    { id: 1, ad: 'Tarım Kredi Kooperatifi', tur: 'tedarikci' }, { id: 2, ad: 'Ahmet', tur: 'sofor' },
    { id: 3, ad: 'Mehmet Yılmaz', tur: 'mal_sahibi' }, { id: 4, ad: 'Ali Kaya', tur: 'mal_sahibi' }, { id: 5, ad: 'Batuhan', tur: 'sofor' }, { id: 6, ad: 'Trakya Birlik', tur: 'alici' },
    { id: 7, ad: 'Bayi A', tur: 'tedarikci' },
  ],
  girdiler: [
    { id: 1, ad: 'DAP 18-46-0', kategori: 'Gübre', birim: 'kg', stoklu: true },
    { id: 2, ad: 'Üre %46', kategori: 'Gübre', birim: 'kg', stoklu: true },
    { id: 3, ad: 'Mazot', kategori: 'Mazot', birim: 'L', stoklu: true },
    { id: 4, ad: 'Buğday tohumu', kategori: 'Tohum', birim: 'kg', stoklu: true },
    { id: 5, ad: 'Biçerdöver hizmeti', kategori: 'Hizmet', birim: 'da', stoklu: false },
  ],
  dozlar: {}, // girdi_id -> {mahsul: dekara doz}
  alimlar: [], kalemler: [], odemeler: [], sayimlar: [], hareketler: [],
  kira: [
    { id: 1, muhatap_id: 3, tur: 'kira', anlasilan_tutar: 100000, baslangic: '2026-09-01', bitis: '2027-08-31', tarlalar: [{ tarla_id: 1, hisse_orani: 0.5 }, { tarla_id: 3, hisse_orani: 1 }, { tarla_id: 4, hisse_orani: 0.25 }], odemeler: [{ id: 1, tarih: '2026-10-10', tutar: 40000, yontem: 'havale', islem_no: 'a0000000-0000-4000-8000-000000000001' }] },
    { id: 2, muhatap_id: 4, tur: 'muvafakatname', anlasilan_tutar: null, baslangic: '2026-09-01', bitis: gunEkle(Bicim.bugunIso(), 30), tarlalar: [{ tarla_id: 4, hisse_orani: 0.25 }, { tarla_id: 5, hisse_orani: 1, ozel_alan_da: 3 }], odemeler: [] },
  ],
  // 1 ve 2 numara diger mock ekranlarin da tarlalari.
  tarlalar: [
    { id: 1, ad: 'Alasdere', mahsul: 'Buğday', alan_da: 120, yonetim_turu: 'icar' }, { id: 2, ad: 'Sogutdere', mahsul: 'Ayçiçeği', alan_da: 60, yonetim_turu: 'icar' },
    { id: 3, ad: 'Tarla A', mahsul: 'Buğday', alan_da: 30, yonetim_turu: 'icar' }, { id: 4, ad: 'Tarla B', mahsul: 'Kanola', alan_da: 40, yonetim_turu: 'musterek' },
    { id: 5, ad: 'Tarla C', mahsul: 'Buğday', alan_da: 8, yonetim_turu: 'icar' }, { id: 6, ad: 'Tarla D', mahsul: 'Buğday', alan_da: 25, yonetim_turu: 'kendi_yeri' },
  ],
  oranlar: [{ gecerliTarih: '2026-10-01', yillikYuzde: 25 }],
  satis: [{ mahsul: 'Buğday', tarih: '2027-07-10' }, { mahsul: 'Ayçiçeği', tarih: '2027-09-15' }],
  krediler: [
    { id: 90, banka: 'Ziraat Bankası', tutar: 1000000, faiz_yillik_yuzde: 25, kullanim_tarihi: '2026-10-01', vade_tarihi: '2027-07-01', masraf_tutari: 5000, kullanim_amaci: 'Gübre ve tohum alımı', notlar: null, iptal: false },
    { id: 91, banka: 'Halkbank', tutar: 500000, faiz_yillik_yuzde: 32, kullanim_tarihi: '2026-11-15', vade_tarihi: null, masraf_tutari: 0, kullanim_amaci: 'İlaç ve mazot', notlar: null, iptal: false },
  ],
  satislar: [
    { id: 95, mahsul: 'Kanola', tarih: '2026-12-01', alici_id: 6, miktar_ton: 10, birim_fiyat: 21000, stopaj_yuzde: 1, diger_kesinti: 0, beklenen_tahsilat: '2026-12-16', tahsil_tarihi: null, notlar: 'Örnek satış', iptal: false },
  ],
  krediOdemeleri: [],
  satisTahsilatlari: [],
  gelirler: [],
  sonId: 100,
};
export const MOCK_DEPO = S;
export const mockAlimOzeti = (a) => ozetSatiri(a); // defter mock'u icin (Gorev 11)

function vadeFaizi(a) {
  if (a.odeme_sekli !== 'vadeli') return 0;
  const toplam = S.kalemler.filter((k) => k.alim_id === a.id).reduce((s, k) => s + k.tutar, 0);
  return yuvarla(toplam * a.faiz_yillik_yuzde / 100 * gunFarki(a.tarih, a.vade_tarihi) / 365);
}
const kalemToplami = (a) => S.kalemler.filter((k) => k.alim_id === a.id).reduce((s, k) => s + k.tutar, 0);
const odenen = (a) => S.odemeler.filter((o) => o.alim_id === a.id && !o.iptal).reduce((s, o) => s + o.tutar, 0);

function ozetSatiri(a) {
  const kt = kalemToplami(a), vf = vadeFaizi(a), od = odenen(a), tot = kt + vf;
  const borc = a.odeme_sekli === 'urunle' ? 0 : Math.max(0, yuvarla(tot - od));
  const bugun = Bicim.bugunIso();
  let durum = 'bekliyor';
  if (a.odeme_sekli !== 'urunle' && tot - od <= 0) durum = 'odendi';
  else if (!a.vade_tarihi) durum = 'vadesiz';
  else if (a.vade_tarihi < bugun) durum = 'gecikti';
  else if (gunFarki(bugun, a.vade_tarihi) <= 14) durum = 'yaklasiyor';
  return { alim_id: a.id, tarih: a.tarih, sezon_id: 1, muhatap_id: a.muhatap_id, odeme_sekli: a.odeme_sekli, vade_tarihi: a.vade_tarihi,
    kalem_toplami: kt, vade_faizi: vf, odenecek_toplam: tot, odenen: od, borc, urun_borcu_kg: a.urun_borcu_kg ?? null, vade_durumu: durum };
}

function stokMiktari(girdiId) {
  const giris = S.kalemler.filter((k) => k.girdi_id === girdiId).reduce((s, k) => s + (k.taban_miktar || 0), 0);
  const hareket = S.hareketler.filter((h) => h.girdi_id === girdiId).reduce((s, h) => s + h.miktar, 0);
  return giris + hareket;
}
function ortalamaMaliyet(girdiId) {
  const k = S.kalemler.filter((x) => x.girdi_id === girdiId && x.taban_miktar);
  const miktar = k.reduce((s, x) => s + x.taban_miktar, 0);
  return miktar ? k.reduce((s, x) => s + x.tutar, 0) / miktar : 0;
}

function ekle(a, kalemler) {
  const id = ++S.sonId;
  S.alimlar.push({ id, iptal: false, faiz_yillik_yuzde: 0, ...a });
  for (const k of kalemler) S.kalemler.push({ id: ++S.sonId, alim_id: id, ...k });
  return id;
}
// Baslangic verisi
ekle({ tarih: '2026-11-20', muhatap_id: 1, odeme_sekli: 'vadeli', vade_tarihi: '2027-05-20', faiz_yillik_yuzde: 25 },
  [{ girdi_id: 1, kategori_id: kat('Gübre'), aciklama: 'DAP 18-46-0, buğday ekimi', miktar: 10, birim: 'ton', taban_miktar: 10000, birim_fiyat: 49000, tutar: 490000, mahsul: 'Buğday' }]);
const a2 = ekle({ tarih: '2026-11-16', muhatap_id: 2, odeme_sekli: 'nakit' },
  [{ kategori_id: kat('İşçilik - şoför/operatör'), personel_id: 2, aciklama: 'Şoför ücreti – ekim dönemi', miktar: 6, birim: 'gün', birim_fiyat: 3000, tutar: 18000, mahsul: 'Buğday' }]);
S.odemeler.push({ id: ++S.sonId, alim_id: a2, tarih: '2026-11-16', tutar: 18000, yontem: 'nakit', islem_no: 'a0000000-0000-4000-8000-000000000002' });
const a3 = ekle({ tarih: '2026-11-25', muhatap_id: 1, odeme_sekli: 'nakit' },
  [{ girdi_id: 4, kategori_id: kat('Tohum'), aciklama: 'Buğday tohumu', miktar: 5000, birim: 'kg', taban_miktar: 5000, birim_fiyat: 20, tutar: 100000, mahsul: 'Buğday' }]);
S.odemeler.push({ id: ++S.sonId, alim_id: a3, tarih: '2026-11-25', tutar: 60000, yontem: 'havale', islem_no: 'a0000000-0000-4000-8000-000000000003' });
// "Üre %46" gecmisi (Bayi A, Harcama gir bicimi: aciklama yok): "geçen sefer" ve fiyat gecmisi ornekte gorunsun.
for (const [no, tarih, ton, fiyat] of [[4, '2026-09-20', 2, 18500], [5, '2026-10-18', 3, 19000]]) {
  const id = ekle({ tarih, muhatap_id: 7, odeme_sekli: 'nakit' },
    [{ girdi_id: 2, kategori_id: kat('Gübre'), aciklama: null, miktar: ton, birim: 'ton', taban_miktar: ton * 1000, birim_fiyat: fiyat, tutar: ton * fiyat, mahsul: 'Buğday' }]);
  S.odemeler.push({ id: ++S.sonId, alim_id: id, tarih, tutar: ton * fiyat, yontem: 'havale', islem_no: `a0000000-0000-4000-8000-00000000000${no}` });
}

/** alim_kalemleri satiri, PostgREST gomulu adlariyla (girdiler(ad), gider_kategorileri(ad)). */
const kalemGomulu = (k) => ({ ...k, gider_kategorileri: { ad: KATEGORILER.find((c) => c.id === k.kategori_id)?.ad },
  girdiler: k.girdi_id ? { ad: S.girdiler.find((g) => g.id === k.girdi_id)?.ad } : null });

export const veri = {
  async alimlariListele() {
    return S.alimlar.filter((a) => !a.iptal).map((a) => ({
      ...ozetSatiri(a),
      muhatap_ad: S.muhataplar.find((m) => m.id === a.muhatap_id)?.ad || '-',
      ozet: S.kalemler.filter((k) => k.alim_id === a.id).map((k) => kalemAdi(kalemGomulu(k))).filter(Boolean).join(', '),
      kategori_idleri: S.kalemler.filter((k) => k.alim_id === a.id && k.kategori_id != null).map((k) => k.kategori_id),
      odeme_kanali: a.odeme_kanali ?? null, alacakli_id: a.alacakli_id ?? null, islem_no: a.islem_no ?? null,
    })).sort((a, b) => b.tarih.localeCompare(a.tarih));
  },
  async alimKalemleri(alimId) {
    return S.kalemler.filter((k) => k.alim_id === alimId).map(kalemGomulu);
  },
  async alimIptal(id) { S.alimlar.find((a) => a.id === id).iptal = true; },
  async odemeleriListele(alimId) { return S.odemeler.filter((o) => o.alim_id === alimId && !o.iptal).map((o) => ({ ...o, notlar: o.notlar || null, islem_no: o.islem_no ?? null })); },
  async odemeIptal(odemeId) { S.odemeler.find((o) => o.id === odemeId).iptal = true; },
  async odemeEkle(alimId, tarih, tutar, yontem, not) {
    if (!['nakit', 'havale', 'kart', 'cek', 'mahsup'].includes(yontem)) throw new Error('Geçersiz ödeme yöntemi.');
    const a = S.alimlar.find((x) => x.id === alimId);
    if (a.odeme_sekli === 'urunle') throw new Error('Ürünle alıma nakit ödeme girilemez.');
    const kalan = kalemToplami(a) + vadeFaizi(a) - odenen(a);
    if (tutar > kalan + 0.0001) throw new Error('Ödeme, kalan borcu aşıyor.');
    S.odemeler.push({ id: ++S.sonId, alim_id: alimId, tarih, tutar, yontem, notlar: not || null });
  },

  async girdiEkle(g) {
    if (S.girdiler.some((x) => x.ad === g.ad)) throw new Error(KALEM_VAR_MESAJI); // girdiler.ad unique
    const y = { id: ++S.sonId, ad: g.ad, kategori: g.kategori || null, birim: g.birim, stoklu: !!g.stoklu }; S.girdiler.push(y); return { ...y };
  },
  /** SQL girdi_dogrula (028): birim listeden, stoklu ise kg/L/adet; alimi olan girdinin birimi/stoklusu degismez. */
  async girdiGuncelle(girdiId, g) {
    const x = S.girdiler.find((y) => y.id === girdiId);
    if (!x) throw new Error('Girdi bulunamadı.');
    const birim = birimNormal(g.birim), stoklu = !!g.stoklu, birimDegisti = birim !== birimNormal(x.birim);
    if (birimDegisti && !['kg', 'L', 'adet', 'da', 'saat'].includes(birim)) throw new Error('Birim listeden seçilmeli (kg, L, adet, da, saat).');
    if (stoklu && !['kg', 'L', 'adet'].includes(birim) && (birimDegisti || !x.stoklu)) throw new Error('Stoklu girdinin birimi kg, L ya da adet olmalı.');
    if ((birimDegisti || stoklu !== x.stoklu) && (S.kalemler.some((k) => k.girdi_id === girdiId) || S.hareketler.some((h) => h.girdi_id === girdiId))) {
      throw new Error('Bu girdinin alımı var; birimi değiştirilemez.');
    }
    Object.assign(x, { ad: g.ad, kategori: g.kategori || null, birim: birimDegisti ? birim : x.birim, stoklu, ambalaj_miktari: g.ambalaj_miktari ?? null, ...(g.aktif === undefined ? {} : { aktif: !!g.aktif }) });
  },
  async girdiKullan(girdiId) { S.girdiler.find((g) => g.id === girdiId).aktif = true; },
  async pasifGirdiler() { return S.girdiler.filter((g) => g.aktif === false).map(({ id, ad, kategori }) => ({ id, ad, kategori })).sort((a, b) => a.ad.localeCompare(b.ad, 'tr')); },
  async girdiDozlari(girdiId) { return { ...S.dozlar[girdiId] }; },
  async girdiDozKaydet(girdiId, dozlar) { S.dozlar[girdiId] = { ...S.dozlar[girdiId], ...dozlar }; },
  async fiyatGecmisi(girdiId) {
    const satirlar = S.kalemler.filter((k) => k.girdi_id === girdiId).map((k) => ({ k, a: S.alimlar.find((x) => x.id === k.alim_id) })).filter((x) => x.a && !x.a.iptal)
      .map(({ k, a }) => ({ ...k, tarih: a.tarih, muhatap_id: a.muhatap_id }));
    return fiyatGecmisiSatirlari(satirlar, Object.fromEntries(S.muhataplar.map((m) => [m.id, m.ad])));
  },

  async stokOzeti() {
    return S.girdiler.filter((g) => g.stoklu && (g.aktif !== false || stokMiktari(g.id) !== 0)).map((g) => {
      const miktar = stokMiktari(g.id), ort = ortalamaMaliyet(g.id);
      return { girdi_id: g.id, ad: g.ad, birim: g.birim, miktar, ortalama_maliyet: ort, deger: miktar * ort };
    });
  },
  async sayimKaydet(girdiId, tarih, sayilan, acilis, birimMaliyet) {
    if (acilis && birimMaliyet == null) throw new Error('Açılış sayımında birim maliyet gerekli.');
    const beklenen = stokMiktari(girdiId);
    if (acilis) { S.hareketler.push({ girdi_id: girdiId, miktar: sayilan }); return { tur: 'acilis', miktar: sayilan, tutar: 0, dagilim: [] }; }
    const fark = beklenen - sayilan;
    if (fark > 0) {
      S.hareketler.push({ girdi_id: girdiId, miktar: -fark });
      const tutar = fark * ortalamaMaliyet(girdiId);
      return { tur: 'kullanim', miktar: fark, tutar, dagilim: [{ mahsul: 'Buğday', miktar: fark * 0.8, tutar: tutar * 0.8 }, { mahsul: 'Ayçiçeği', miktar: fark * 0.2, tutar: tutar * 0.2 }] };
    }
    if (fark < 0) { S.hareketler.push({ girdi_id: girdiId, miktar: -fark }); return { tur: 'duzeltme', miktar: -fark, tutar: 0, dagilim: [] }; }
    return { tur: 'yok', miktar: 0, tutar: 0, dagilim: [] };
  },

  async kiraOzeti(sezonId) {
    const gruplar = {};
    for (const k of S.kira.filter((x) => (x.sezon_id ?? 1) === (sezonId ?? 1))) (gruplar[k.muhatap_id] ||= []).push(k);
    const bugun = Bicim.bugunIso();
    return Object.entries(gruplar).map(([mid, liste]) => {
      const tutarlar = liste.map((k) => k.anlasilan_tutar);
      const od = liste.reduce((s, k) => s + k.odemeler.filter((o) => !o.iptal).reduce((x, o) => x + o.tutar, 0), 0);
      const bitis = liste.map((k) => k.bitis).sort()[0];
      return { sezon_id: sezonId ?? 1, muhatap_id: Number(mid), sahip: S.muhataplar.find((m) => m.id === Number(mid)).ad,
        kira_alani_da: yuvarla(liste.reduce((s, k) => s + mockTarlalari(k).reduce((x, t) => x + t.kira_alani_da, 0), 0)), anlasilan_tutar: tutarlar.reduce((s, t) => s + (t || 0), 0) || null,
        odenen: od, kalan: tutarlar.includes(null) ? null : tutarlar.reduce((s, t) => s + t, 0) - od, en_yakin_bitis: bitis,
        bitis_uyarisi: gunFarki(bugun, bitis) <= 60 };
    });
  },
  async kiraSozlesmeleri(sezonId, muhatapId) { return structuredClone(S.kira.filter((k) => k.muhatap_id === muhatapId && (k.sezon_id ?? 1) === sezonId)).map((k) => ({ ...k, tarlalar: mockTarlalari(k), odemeler: k.odemeler.filter((o) => !o.iptal) })); },
  async kiraOdemeIptal(odemeId) { for (const k of S.kira) { const o = k.odemeler.find((x) => x.id === odemeId); if (o) o.iptal = true; } },
  async tarlalariListele() { return structuredClone(S.tarlalar); },
  async kiraSozlesmesiEkle(sezonId, s, tarlalar) {
    if (!tarlalar.length) throw new Error('En az bir tarla seçilmeli.');
    const id = ++S.sonId;
    S.kira.push({ id, sezon_id: sezonId, muhatap_id: s.muhatap_id, tur: s.tur, anlasilan_tutar: s.anlasilan_tutar ?? null, baslangic: s.baslangic, bitis: s.bitis,
      tarlalar: structuredClone(tarlalar), odemeler: [] });
    return id;
  },
  async kiraTarlaEkle(kiraId, tarlaId, oran) {
    const k = S.kira.find((x) => x.id === kiraId), sezon = k.sezon_id ?? 1;
    const ayniTarla = S.kira.filter((x) => (x.sezon_id ?? 1) === sezon).flatMap((x) => x.tarlalar.filter((t) => t.tarla_id === tarlaId).map((t) => ({ ...t, kisi: x.muhatap_id })));
    if (ayniTarla.some((t) => t.kisi === k.muhatap_id)) throw new Error('Bu kişi bu tarlada zaten var.');
    if (ayniTarla.reduce((s, t) => s + t.hisse_orani, 0) + oran > 1.005) throw new Error("Kira paylarının toplamı 1'i geçiyor.");
    k.tarlalar.push({ tarla_id: tarlaId, hisse_orani: oran });
  },
  async kiraTarlaCikar(kiraId, tarlaId) {
    const k = S.kira.find((x) => x.id === kiraId);
    if (k.tarlalar.length === 1) {
      if (k.odemeler.some((o) => !o.iptal)) throw new Error('Bu, ödemesi olan sözleşmenin son tarlası; çıkarmak için önce ödemeleri iptal et.');
      S.kira = S.kira.filter((x) => x !== k);
      return 'iptal';
    }
    k.tarlalar = k.tarlalar.filter((t) => t.tarla_id !== tarlaId);
    return 'cikti';
  },
  async kiraTutariniGuncelle(kiraId, tutar) {
    const k = S.kira.find((x) => x.id === kiraId), od = k.odemeler.filter((o) => !o.iptal).reduce((s, o) => s + o.tutar, 0);
    if (tutar != null && od > tutar) throw new Error(`${tlYaz(od)} TL ödenmiş; anlaşılan tutar ${tlYaz(tutar)} TL bundan az olamaz.`);
    k.anlasilan_tutar = tutar;
  },
  async kiraOdemeEkle(kiraId, tarih, tutar, yontem) {
    if (!['havale', 'nakit', 'urunle'].includes(yontem)) throw new Error('Geçersiz ödeme yöntemi.');
    const k = S.kira.find((x) => x.id === kiraId);
    const toplam = k.odemeler.filter((o) => !o.iptal).reduce((s, o) => s + o.tutar, 0);
    if (k.anlasilan_tutar != null && toplam + tutar > k.anlasilan_tutar) throw new Error('Ödeme, anlaşılan kirayı aşıyor.');
    k.odemeler.push({ id: ++S.sonId, tarih, tutar, yontem });
  },
  async kiraSozlesmesiGuncelle(kiraId, s) {
    Object.assign(S.kira.find((k) => k.id === kiraId), { tur: s.tur, baslangic: s.baslangic || null, bitis: s.bitis || null, notlar: s.notlar || null });
  },
  async kiraSozlesmesiIptal(kiraId) { S.kira = S.kira.filter((k) => k.id !== kiraId); },
  async kiraOdemeGuncelle(odemeId, o) {
    if (!['havale', 'nakit', 'urunle'].includes(o.yontem)) throw new Error('Geçersiz ödeme yöntemi.');
    const k = S.kira.find((x) => x.odemeler.some((p) => p.id === odemeId));
    const diger = k.odemeler.filter((p) => !p.iptal && p.id !== odemeId).reduce((s, p) => s + p.tutar, 0);
    if (k.anlasilan_tutar != null && diger + o.tutar > k.anlasilan_tutar) throw new Error('Ödeme, anlaşılan kirayı aşıyor.');
    Object.assign(k.odemeler.find((p) => p.id === odemeId), { tarih: o.tarih, tutar: o.tutar, yontem: o.yontem });
  },

  // Ornek sezon (SQL testlerindeki elle hesapli rakamlar); bugun verilirse "bugune kadar" degerleri
  async mahsulMaliyeti(sezonId, bugun) {
    const b = !!bugun;
    return [
      { mahsul: 'Ayçiçeği', alan_da: 50, alan_icar_da: 0, ortak_tl: b ? 46000 : 48266.09, kira_tl: 0, kira_firsat_tl: 0, vade_faizi_tl: 4958.9, firsat_maliyeti_tl: b ? 94.52 : 307.19, tl_da_kendi: b ? 920 : 965.32, tl_da_icar: null },
      { mahsul: 'Buğday', alan_da: 150, alan_icar_da: 50, ortak_tl: b ? 62434.24 : 67660.27, kira_tl: 15000, kira_firsat_tl: b ? 1366.44 : 2804.79, vade_faizi_tl: 0, firsat_maliyeti_tl: b ? 3434.24 : 8660.27, tl_da_kendi: b ? 416.23 : 451.07, tl_da_icar: b ? 749.5 : 807.17 },
    ];
  },
  async stoktaBekleyenPara(sezonId, bugun) { return bugun ? 1890.41 : 5835.62; },
  async kategoriOzeti() {
    const m = {};
    for (const k of S.kalemler) {
      const a = S.alimlar.find((x) => x.id === k.alim_id);
      if (a.iptal) continue;
      const c = KATEGORILER.find((x) => x.id === k.kategori_id);
      m[c.ad] = { kategori: c.ad, ust_kategori: c.ust_kategori, tutar: (m[c.ad]?.tutar || 0) + k.tutar };
    }
    return Object.values(m).sort((a, b) => a.kategori.localeCompare(b.kategori, 'tr'));
  },
  async personelOzeti() {
    const m = {};
    for (const k of S.kalemler) {
      const a = S.alimlar.find((x) => x.id === k.alim_id);
      const c = KATEGORILER.find((x) => x.id === k.kategori_id);
      if (a.iptal || !c.personel_mi) continue;
      const o = ozetSatiri(a);
      const anahtar = k.personel_id + c.ad;
      const onceki = m[anahtar] || { personel_id: k.personel_id, ad: S.muhataplar.find((x) => x.id === k.personel_id).ad, kategori: c.ad, tutar: 0, odenen: 0 };
      onceki.tutar += k.tutar;
      onceki.odenen += k.tutar * (o.odenecek_toplam > 0 ? Math.min(1, o.odenen / o.odenecek_toplam) : 0);
      m[anahtar] = onceki;
    }
    return Object.values(m);
  },
  async vadeKiyasi(alimId) {
    const a = S.alimlar.find((x) => x.id === alimId);
    if (a.odeme_sekli !== 'vadeli') throw new Error('Vade kıyası yalnızca vadeli alımlarda yapılır.');
    const kt = kalemToplami(a), tot = kt + vadeFaizi(a), satis = '2027-07-10';
    const f = (tutar, bas) => (gunFarki(bas, satis) > 0 ? yuvarla(tutar * 0.25 * gunFarki(bas, satis) / 365) : 0);
    const vadeli = vadeFaizi(a) + f(tot, a.vade_tarihi), pesin = f(kt, a.tarih);
    return { vadeli_ek_maliyet: vadeli, pesin_ek_maliyet: pesin, fark: yuvarla(vadeli - pesin) };
  },

  async finansmanAyariniAl() { return { oranlar: structuredClone(S.oranlar), satisTarihleri: structuredClone(S.satis), mahsuller: ['Ayçiçeği', 'Buğday', 'Kanola'] }; },
  async finansmanAyariniKaydet(sezonId, oranlar, satis) {
    for (const o of oranlar) {
      const m = S.oranlar.find((x) => x.gecerliTarih === o.gecerliTarih);
      if (m && m.yillikYuzde !== o.yillikYuzde) throw new Error('Geçmiş oran değiştirilemez; yeni bir tarihle satır ekle.');
      if (!m) S.oranlar.push({ krediYuzde: null, mevduatYuzde: null, krediPayiYuzde: null, ...o });
    }
    S.satis = satis.filter((s) => s.tarih).map((s) => ({ ...s }));
  },
  async kredileriListele() { return structuredClone(S.krediler.filter((k) => !k.iptal)).sort((a, b) => b.kullanim_tarihi.localeCompare(a.kullanim_tarihi)); },
  async krediEkle(k) {
    const yeni = { id: ++S.sonId, banka: k.banka, tutar: k.tutar, faiz_yillik_yuzde: k.faiz_yillik_yuzde, kullanim_tarihi: k.kullanim_tarihi, vade_tarihi: k.vade_tarihi || null,
      masraf_tutari: k.masraf_tutari || 0, kullanim_amaci: k.kullanim_amaci || null, notlar: k.notlar || null, iptal: false };
    S.krediler.push(yeni); return yeni.id;
  },
  /** SQL krediler_odenen_koru (029): borc (tutar + faiz) odenenin altina inemez. */
  async krediGuncelle(krediId, k) {
    const x = S.krediler.find((y) => y.id === krediId);
    const yeni = { ...x, banka: k.banka, tutar: k.tutar, faiz_yillik_yuzde: k.faiz_yillik_yuzde, kullanim_tarihi: k.kullanim_tarihi, vade_tarihi: k.vade_tarihi || null,
      masraf_tutari: k.masraf_tutari || 0, kullanim_amaci: k.kullanim_amaci || null, notlar: k.notlar || null };
    const od = S.krediOdemeleri.filter((o) => o.kredi_id === krediId && !o.iptal).reduce((s, o) => s + o.tutar, 0);
    if (od > krediBorcu(yeni) + 0.0001) throw new Error(`${tlYaz(od)} TL ödenmiş; yeni borç ${tlYaz(krediBorcu(yeni))} TL bundan az olamaz.`);
    const adAnahtari = (b) => String(b).trim().toLowerCase();
    if (adAnahtari(yeni.banka) !== adAnahtari(x.banka)) delete yeni.muhatap_id; // SQL 029: banka adi degisirse yeniden baglanir
    Object.assign(x, yeni);
    if (!('muhatap_id' in yeni)) delete x.muhatap_id;
  },
  async krediIptal(krediId) { const k = S.krediler.find((x) => x.id === krediId); if (k) k.iptal = true; },

  async satislariListele() {
    return structuredClone(S.satislar.filter((x) => !x.iptal)).map((x) => {
      const h = satisSutunlari(x);
      const tahsil_edilen = yuvarla(S.satisTahsilatlari.filter((o) => o.satis_id === x.id && !o.iptal).reduce((s, o) => s + o.tutar, 0));
      return { ...x, ...h, tahsil_tarihi: tahsilTarihi(x), tahsil_edilen, kalan: yuvarla(h.net_tutar - tahsil_edilen), alici_ad: S.muhataplar.find((m) => m.id === x.alici_id)?.ad || '-' };
    }).sort((a, b) => b.tarih.localeCompare(a.tarih));
  },
  async satisEkle(sezonId, s) {
    const yeni = { id: ++S.sonId, mahsul: s.mahsul, tarih: s.tarih, alici_id: s.alici_id, miktar_ton: s.miktar_ton, birim_fiyat: s.birim_fiyat, stopaj_yuzde: s.stopaj_yuzde || 0,
      diger_kesinti: s.diger_kesinti || 0, beklenen_tahsilat: s.beklenen_tahsilat, tahsil_tarihi: null, notlar: s.notlar || null, iptal: false };
    S.satislar.push(yeni); return yeni.id;
  },
  /** SQL satislar_odenen_koru (029): net tutar tahsil edilenin altina inemez. */
  async satisGuncelle(satisId, s) {
    const x = S.satislar.find((y) => y.id === satisId);
    const yeni = { ...x, mahsul: s.mahsul, tarih: s.tarih, alici_id: s.alici_id, miktar_ton: s.miktar_ton, birim_fiyat: s.birim_fiyat, stopaj_yuzde: s.stopaj_yuzde || 0,
      diger_kesinti: s.diger_kesinti || 0, beklenen_tahsilat: s.beklenen_tahsilat, notlar: s.notlar || null };
    const tahsil = S.satisTahsilatlari.filter((t) => t.satis_id === satisId && !t.iptal).reduce((a, t) => a + t.tutar, 0), net = satisSutunlari(yeni).net_tutar;
    if (tahsil > net + 0.0001) throw new Error(`${tlYaz(tahsil)} TL tahsil edilmiş; yeni net tutar ${tlYaz(net)} TL bundan az olamaz.`);
    Object.assign(x, yeni);
  },
  /** SQL satis_tahsil_et ile ayni: tarih verilirse kalan alacak o gun tahsil edilir, null ise tahsilatlar iptal edilir. */
  async satisTahsilEt(satisId, tarih) {
    const x = S.satislar.find((s) => s.id === satisId);
    if (!x) return;
    const aktif = S.satisTahsilatlari.filter((t) => t.satis_id === satisId && !t.iptal);
    if (!tarih) { aktif.forEach((t) => { t.iptal = true; }); return; }
    const kalan = yuvarla(satisSutunlari(x).net_tutar - aktif.reduce((s, t) => s + t.tutar, 0));
    if (kalan > 0) S.satisTahsilatlari.push({ id: ++S.sonId, satis_id: satisId, tarih, tutar: kalan, yontem: 'havale', iptal: false });
  },
  async satisIptal(satisId) { const x = S.satislar.find((s) => s.id === satisId); if (x) x.iptal = true; },
};
