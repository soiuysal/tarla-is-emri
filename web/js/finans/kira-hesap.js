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
