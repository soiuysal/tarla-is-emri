// Kira: odeme durumu etiketi ve form dogrulamalari (saf fonksiyonlar, tarayicisiz test edilir).

const YONTEMLER = ['nakit', 'havale', 'urunle'];

/** Ozet satirindan (kira_ozeti) durum etiketi. Ayri bir "odendi" kaydi yok: odemelerden hesaplanir. */
export function kiraDurumu(k) {
  if (k.anlasilan_tutar == null || k.kalan == null) return { ad: 'Belirsiz', renk: '' };
  if (Number(k.kalan) <= 0) return { ad: 'Ödendi', renk: 'yesil' };
  if (Number(k.odenen) > 0) return { ad: 'Kısmen', renk: 'sari' };
  return { ad: 'Ödenmedi', renk: 'kirmizi' };
}

/** Hata metni ya da null. */
export function kiraSozlesmesiDogrula(s) {
  if (!['kira', 'muvafakatname'].includes(s.tur)) return 'Sözleşme türü geçersiz.';
  if (s.baslangic && s.bitis && s.bitis < s.baslangic) return 'Bitiş tarihi başlangıçtan önce olamaz.';
  return null;
}

export function kiraOdemesiDogrula(o) {
  if (!o.tarih) return 'Tarih girilmeli.';
  if (!(Number(o.tutar) > 0)) return 'Tutar sıfırdan büyük olmalı.';
  if (!YONTEMLER.includes(o.yontem)) return 'Ödeme yöntemi geçersiz.';
  return null;
}

const sayi = (x) => Number(x) || 0;
// Tutari tam bilinen satir: anlasilan var ve hicbir sozlesmesi belirsiz degil (kira_ozeti.kalan null degil).
const bilinen = (k) => k.anlasilan_tutar != null && k.kalan != null;

/** Mal sahibi satiri icin dekar basi kira (TL/da); tutar belirsiz ya da alan yoksa null. */
export function dekarBasiKira(k) {
  const alan = sayi(k.kira_alani_da);
  return bilinen(k) && alan > 0 ? sayi(k.anlasilan_tutar) / alan : null;
}

/** Kira listesinin alt satirlari: toplamlar ve ortalamalar. Ortalamalar yalniz tutari bilinen satirlardan. */
export function kiraListesiOzeti(liste) {
  const topla = (alanAdi, l = liste) => l.reduce((s, k) => s + sayi(k[alanAdi]), 0);
  const bilinenler = liste.filter(bilinen);
  const bilinenAlan = topla('kira_alani_da', bilinenler);
  const bilinenTutar = topla('anlasilan_tutar', bilinenler);
  return {
    alan: topla('kira_alani_da'),
    anlasilan: topla('anlasilan_tutar'),
    odenen: topla('odenen'),
    kalan: liste.some((k) => k.kalan != null) ? topla('kalan', liste.filter((k) => k.kalan != null)) : null,
    ortalamaAlan: liste.length ? topla('kira_alani_da') / liste.length : null,
    ortalamaKira: bilinenler.length ? bilinenTutar / bilinenler.length : null,
    dekarBasi: bilinenAlan > 0 ? bilinenTutar / bilinenAlan : null,
    belirsizSayi: liste.length - bilinenler.length,
  };
}
