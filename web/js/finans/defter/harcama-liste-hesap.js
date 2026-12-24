// Harcama paneli ve Kalemler icin saf yardimcilar (ekranlar ince kalsin): ana kalem suzgeci, kanal rozeti, birim kilidi.
import { Bicim } from '../ortak/bicim.js';
import { TABAN_BIRIMLERI, STOK_BIRIMLERI } from '../ortak/birim.js';

export const KALEM_VAR_MESAJI = 'Bu adla bir kalem zaten var. Listede görünmüyorsa Kalemler ekranında Kullanılmayanlar\'a bak.';
export const KILIT_IPUCU = 'Alımı olan kalemin birimi değişmez.';
/** Is emrinde kullanilan kategoriler (goc 042 ile ayni liste, test baglar): yalniz bunlarin adi, birimi ve dozu uygulamaya gider. */
export const IS_KATEGORILERI = ['Tohum', 'Gübre', 'Yaprak gübresi', 'İlaç', 'Herbisit', 'Fungisit', 'İnsektisit'];
export const DOZ_MAHSULLERI = ['Buğday', 'Ayçiçeği', 'Kanola'];
export const isteKullanilir = (kategori) => IS_KATEGORILERI.includes(kategori);
/** Dekara doz kutusu: bos = 0 (doz yok), gecersiz ya da eksi = null. */
export function dozOku(metin) {
  if (String(metin ?? '').trim() === '') return 0;
  const n = Bicim.sayiyiOku(metin);
  return n === null || n < 0 ? null : n;
}
const ANA_SIRA = ['Tohum', 'Gübre', 'İlaç', 'Mazot', 'İşçilik', 'Makine ve bakım', 'Hizmet ve nakliye', 'Faiz ve banka', 'Yatırım', 'Kira', 'Genel'];

/**
 * Alim satirinin gorunen adi: aciklama, yoksa girdinin adi, yoksa gider kategorisinin adi ("Harcama gir" girdi
 * satirlarinda aciklama gondermez; kategori satirlarinda kategori adini aciklama olarak gonderir). k: alim_kalemleri satiri, gomulu girdiler(ad) ve gider_kategorileri(ad) ile.
 */
export const kalemAdi = (k) => k?.aciklama || k?.girdiler?.ad || k?.gider_kategorileri?.ad || null;

/** Alimin ana kalemleri: satirlarinin kategorilerinden (alim.kategori_idleri). Kategorisi bilinmeyen 'Genel' sayilir. */
export function anaKalemleri(alim, kategoriler = []) {
  const ana = new Map(kategoriler.map((k) => [k.id, k.ana_kalem || 'Genel']));
  const kume = new Set((alim.kategori_idleri || []).map((id) => ana.get(id) ?? 'Genel'));
  return [...kume];
}

/** Suzgec dugmeleri: listede gecen ana kalemler (sabit sira) + secili olan (listede olmasa da). */
export function anaKalemSecenekleri(liste, kategoriler, secili = null) {
  const var_ = new Set(liste.flatMap((a) => anaKalemleri(a, kategoriler)));
  if (secili) var_.add(secili);
  const sira = (x) => { const i = ANA_SIRA.indexOf(x); return i < 0 ? ANA_SIRA.length : i; };
  return [...var_].sort((a, b) => sira(a) - sira(b) || a.localeCompare(b, 'tr'));
}

/** anaKalem bossa hepsi. */
export function harcamaSuz(liste, kategoriler, anaKalem) {
  return anaKalem ? liste.filter((a) => anaKalemleri(a, kategoriler).includes(anaKalem)) : liste;
}

/** "Kartla · Banka B" / "Kooperatif · Kooperatif C"; kanal yoksa null. adlar: Map(id -> ad). */
export function kanalRozeti(alim, adlar) {
  if (!alim.odeme_kanali) return null;
  const ad = adlar.get(alim.alacakli_id);
  const on = alim.odeme_kanali === 'kart' ? 'Kartla' : 'Kooperatif';
  return ad ? `${on} · ${ad}` : on;
}

/** Kalem duzenlemede birim ve stoklu kilidi (alimi olan kalem). */
export const birimKilitli = (girdi) => !!girdi.alimi_var;

/** Birim listesi: stoklu ise kg/L/adet, degilse tum taban birimleri; kilitli kalemin eski birimi de listede kalir. */
export function birimSecenekleri(stoklu, mevcut = null) {
  const liste = [...(stoklu ? STOK_BIRIMLERI : TABAN_BIRIMLERI)];
  if (mevcut && !liste.includes(mevcut)) liste.push(mevcut);
  return liste;
}

/** Kalemler listesi satirinda "guncel fiyat": son alimin birim fiyati (formu verisinin son_fiyatlar[0]). */
export function guncelFiyat(girdi) {
  const f = (girdi.son_fiyatlar || [])[0];
  return f && f.birim_fiyat != null ? { fiyat: f.birim_fiyat, tarih: f.tarih, birim: f.birim || girdi.birim } : null;
}

/** "vade 15.07.2027": yalniz vadeli (kart ve kooperatif dahil) alimda vade tarihi varsa; yoksa null. */
export function vadeMetni(alim) {
  return alim.odeme_sekli === 'vadeli' && alim.vade_tarihi ? `vade ${Bicim.tarihStr(alim.vade_tarihi)}` : null;
}

/**
 * Kalem fiyat gecmisi (Kalemler ekrani): son_fiyatlar ile ayni kural (coalesce(birim_fiyat, round(tutar/miktar, 2)), alim birimi basina),
 * fiyati olmayan satir atlanir; yeniden eskiye. satirlar: {alim_id, id, tarih, muhatap_id, miktar, birim, birim_fiyat, tutar}; muhatap: {id: ad}.
 */
export function fiyatGecmisiSatirlari(satirlar, muhatap = {}) {
  const sayi = (v) => (v == null ? null : Number(v));
  return satirlar.map((k) => {
    const miktar = sayi(k.miktar), fiyat = sayi(k.birim_fiyat) ?? (miktar ? Math.round(Number(k.tutar) / miktar * 100) / 100 : null);
    return { alim_id: k.alim_id, kalem_id: k.id, tarih: k.tarih, muhatap_id: k.muhatap_id, muhatap_ad: muhatap[k.muhatap_id] || '-', birim: k.birim ?? null, birim_fiyat: fiyat };
  }).filter((r) => r.birim_fiyat != null)
    .sort((a, b) => b.tarih.localeCompare(a.tarih) || b.alim_id - a.alim_id || b.kalem_id - a.kalem_id);
}
