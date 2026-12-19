// Alim taslagi: dogrulama ve vade/firsat on hesabi (kaydetmeden). Tarayici ve Node'da calisir.
// Hesaplar sunucudaki SQL fonksiyonlariyla (vade_faizi, firsat_hesapla, vade_kiyasi) ayni formulu kullanir.

const yuvarla = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const gunFarki = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

export function kalemTutariHesapla(miktar, birimFiyat) {
  return yuvarla((Number(miktar) || 0) * (Number(birimFiyat) || 0));
}

export const VADE_GEREKLI_MESAJI = 'Vade tarihi gerekli.';

/** kategoriler: [{id, personel_mi}] — personel kategorisi icin personel secimini zorunlu kilar. */
export function taslagiDogrula(taslak, kategoriler = []) {
  const hatalar = [];
  const ekle = (m) => { if (!hatalar.includes(m)) hatalar.push(m); };
  const kalemler = taslak.kalemler || [];
  if (!kalemler.length) ekle('En az bir kalem girilmeli.');
  for (const k of kalemler) {
    if (!k.kategori_id) ekle('Kategori seçilmeli.');
    else if (kategoriler.find((c) => Number(c.id) === Number(k.kategori_id))?.personel_mi && !k.personel_id) ekle('Personel seçilmeli.');
    if (k.girdi_stoklu && !(Number(k.taban_miktar) > 0)) ekle('Stoklu girdide taban miktar (kg/l) girilmeli.');
    const tutarGirilmis = k.miktar != null && k.birim_fiyat != null; // yalniz tutari bilinen kalem (orn. toplu ucret) serbest
    if (tutarGirilmis && Math.abs((Number(k.tutar) || 0) - kalemTutariHesapla(k.miktar, k.birim_fiyat)) > 0.01) ekle('Kalem tutarı miktar × birim fiyata eşit olmalı.');
  }
  if (taslak.odeme_sekli === 'vadeli') {
    if (!taslak.vade_tarihi) ekle(VADE_GEREKLI_MESAJI);
    else if (taslak.vade_tarihi < taslak.tarih) ekle('Vade tarihi alım tarihinden önce olamaz.');
  }
  return { gecerli: hatalar.length === 0, hatalar };
}

/** Vade faizi = kalem toplami × yillik faiz × (vade - alim)/365 (sabit, odenecek tutara eklenir). */
export function vadeFaiziHesapla(kalemToplami, faizYuzde, alimTarihi, vadeTarihi) {
  const gun = gunFarki(alimTarihi, vadeTarihi);
  return yuvarla(kalemToplami * (Number(faizYuzde) || 0) / 100 * Math.max(0, gun) / 365);
}

/** Firsat maliyeti = tutar × oran × max(0, bitis - baslangic)/365. */
export function firsatMaliyeti(tutar, oranYuzde, baslangic, bitis) {
  const gun = gunFarki(baslangic, bitis);
  return gun > 0 ? yuvarla(tutar * oranYuzde / 100 * gun / 365) : 0;
}

/** Paranin maliyeti: kredi payi kadar kredi faizi, kalan icin mevduat faizi (DB tetikleyicisiyle ayni, 3 haneye yuvarlanir). */
export function birlesikOran(krediYuzde, mevduatYuzde, krediPayiYuzde) {
  const pay = krediPayiYuzde / 100;
  return Math.round((pay * krediYuzde + (1 - pay) * mevduatYuzde + Number.EPSILON) * 1000) / 1000;
}

/** Tarihe gecerli oran (gecerliTarih <= tarih olan en son satir); yoksa null. */
export function oranAl(oranlar, tarih) {
  let sonuc = null;
  for (const o of [...(oranlar || [])].sort((a, b) => a.gecerliTarih.localeCompare(b.gecerliTarih))) {
    if (o.gecerliTarih <= tarih) sonuc = Number(o.yillikYuzde);
  }
  return sonuc;
}

/**
 * Vade kiyasi on izlemesi (spec kural 13): vadeli ek maliyet = vade faizi + (odenecek toplamin vadeden satisa firsat maliyeti);
 * pesin ek maliyet = kalem toplaminin alim tarihinden satisa firsat maliyeti. Kalem mahsulune gore satis tarihi secilir;
 * mahsulsuz kalemde en gec satis tarihi kullanilir. Oran ya da satis tarihi yoksa ya da alim vadeli degilse null.
 */
export function vadeKiyasiOnizleme(taslak, oranlar, satisTarihleri) {
  if (taslak.odeme_sekli !== 'vadeli' || !taslak.vade_tarihi) return null;
  const satislar = (satisTarihleri || []).filter((s) => s.tarih);
  if (!satislar.length) return null;
  const enGec = satislar.map((s) => s.tarih).sort().at(-1);
  const oranVade = oranAl(oranlar, taslak.vade_tarihi), oranAlim = oranAl(oranlar, taslak.tarih);
  if (oranVade === null || oranAlim === null) return null;
  let vadeli = 0, pesin = 0;
  for (const k of taslak.kalemler || []) {
    const tutar = Number(k.tutar) || 0;
    const satis = satislar.find((s) => s.mahsul === k.mahsul)?.tarih || enGec;
    const faiz = vadeFaiziHesapla(tutar, taslak.faiz_yillik_yuzde, taslak.tarih, taslak.vade_tarihi);
    vadeli += faiz + firsatMaliyeti(tutar + faiz, oranVade, taslak.vade_tarihi, satis);
    pesin += firsatMaliyeti(tutar, oranAlim, taslak.tarih, satis);
  }
  vadeli = yuvarla(vadeli); pesin = yuvarla(pesin);
  return { vadeli, pesin, fark: yuvarla(vadeli - pesin) };
}
