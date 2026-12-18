// "+ Kaydet" formunun saf hesabi: odemeyi acik kalemlere dagitma ve taslak dogrulama. Tarayici ve Node'da calisir.

export const YONTEMLER = { nakit: 'Nakit', havale: 'Havale/EFT', kart: 'Kart', cek: 'Çek' };

// Odeme tablolarinin yontem kisitlari (check): odemeler, kira_odemeleri, kredi_odemeleri, satis_tahsilatlari.
const KAYNAK_YONTEMLERI = {
  alim: ['nakit', 'havale', 'kart', 'cek', 'mahsup'],
  kira: ['nakit', 'havale', 'kart', 'cek', 'urunle'],
  kredi: ['nakit', 'havale', 'kart', 'cek'],
  satis: ['nakit', 'havale', 'kart', 'cek'],
};

/** Duzenleme formunda sunulacak yontemler: islemin satir kaynaklarinin ortak yontemleri; mevcut yontem hep listelenir. */
export function yontemSecenekleri(kaynaklar, mevcut = null) {
  const liste = (kaynaklar || []).map((k) => KAYNAK_YONTEMLERI[k]).filter(Boolean);
  const ortak = liste.length ? liste[0].filter((y) => liste.every((l) => l.includes(y))) : ['nakit', 'havale', 'kart', 'cek'];
  return mevcut && !ortak.includes(mevcut) ? [...ortak, mevcut] : ortak;
}

const yuvarla = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * acik: [{kod, kalan, vade_tarihi}]. En eski vadeden baslar, vadesizler sona (sonra kod). Artan, hicbir kaleme sigmayan kisimdir.
 * oncelikliKod verilirse (Nakit/Cari'den secilerek acilan kalem) once o kapatilir, kalani ayni siraya dagilir.
 */
export function dagit(tutar, acik, oncelikliKod = null) {
  let kalan = yuvarla(Number(tutar) || 0);
  const sirali = [...acik].sort((a, b) => (a.vade_tarihi || '9999-99-99').localeCompare(b.vade_tarihi || '9999-99-99') || String(a.kod).localeCompare(String(b.kod)));
  const ilk = oncelikliKod == null ? -1 : sirali.findIndex((k) => k.kod === oncelikliKod);
  if (ilk > 0) sirali.unshift(...sirali.splice(ilk, 1));
  const kapatmalar = [];
  for (const k of sirali) {
    if (kalan <= 0) break;
    const pay = yuvarla(Math.min(kalan, Number(k.kalan)));
    if (pay > 0) { kapatmalar.push({ kod: k.kod, tutar: pay }); kalan = yuvarla(kalan - pay); }
  }
  return { kapatmalar, artan: kalan };
}

/** Kime/Kimden secicisinde kisisi olmayan acik kalemlerin secenek degeri (odeme_kaydet'e muhatap_id: null gider). */
export const KISI_YOK = 'yok';

/** acik: acik TL kalemler; muhataplar: [{id, ad}]. Doner [[deger, ad]]; kisisiz kalem varsa sona "Kişi seçilmemiş". */
export function kisiSecenekleri(acik, muhataplar) {
  const liste = muhataplar.filter((m) => acik.some((y) => y.muhatap_id === m.id)).map((m) => [m.id, m.ad]);
  return acik.some((y) => y.muhatap_id == null) ? [...liste, [KISI_YOK, 'Kişi seçilmemiş']] : liste;
}

/** Secicinin degerine (KISI_YOK, kisi id metni ya da '') gore listelenecek kalemler. */
export function kisininKalemleri(acik, deger) {
  if (deger === KISI_YOK) return acik.filter((y) => y.muhatap_id == null);
  const id = Number(deger);
  return id ? acik.filter((y) => y.muhatap_id === id) : [];
}

/** Secicinin degeri -> taslagin muhatap_id'si. */
export const secilenMuhatap = (deger) => (deger === KISI_YOK ? null : Number(deger) || null);

/** Nakit/Cari'den gelen { muhatapId, kod } icin secilecek deger (secenekler arasinda yoksa null). */
export function baslangicKisisi(acik, secenekler, { muhatapId, kod } = {}) {
  const var_ = (d) => secenekler.some(([s]) => String(s) === d);
  if (muhatapId != null && var_(String(muhatapId))) return String(muhatapId);
  const y = kod ? acik.find((x) => x.kod === kod) : null;
  if (!y) return null;
  const d = y.muhatap_id == null ? KISI_YOK : String(y.muhatap_id);
  return var_(d) ? d : null;
}

const YONTEM_GECERLI = (y) => Object.prototype.hasOwnProperty.call(YONTEMLER, y);

/** t: {yon, tarih, yontem, kapatmalar, artan} */
export function odemeTaslagiDogrula(t) {
  const hatalar = [];
  const giris = t.yon === 'giris';
  if (!t.tarih) hatalar.push('Tarih gerekli.');
  if (!YONTEM_GECERLI(t.yontem)) hatalar.push('Ödeme şekli seçilmeli.');
  if (!(t.kapatmalar || []).length) hatalar.push(giris ? 'En az bir alacak seç.' : 'En az bir borç seç.');
  else if (Number(t.artan) > 0) hatalar.push(giris ? 'Tutar seçilen alacaklardan fazla.' : 'Tutar seçilen borçlardan fazla. Fazlası için peşin harcama gir.');
  return { gecerli: hatalar.length === 0, hatalar };
}

/** t: {tarih, yontem, kategori_id, personel_id, tutar}; kategoriler: [{id, personel_mi}] */
export function pesinTaslagiDogrula(t, kategoriler = []) {
  const hatalar = [];
  if (!t.tarih) hatalar.push('Tarih gerekli.');
  if (!YONTEM_GECERLI(t.yontem)) hatalar.push('Ödeme şekli seçilmeli.');
  if (!t.kategori_id) hatalar.push('Ne için ödendiğini seç.');
  if (!(Number(t.tutar) > 0)) hatalar.push('Tutar sıfırdan büyük olmalı.');
  if (t.kategori_id && !t.personel_id && kategoriler.find((c) => Number(c.id) === Number(t.kategori_id))?.personel_mi) hatalar.push('Bu gider için kişiyi seç.');
  return { gecerli: hatalar.length === 0, hatalar };
}
