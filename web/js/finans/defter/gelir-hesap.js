// "Gelir gir" saf yardimcilari: destek onerileri, taslak, dogrulama, kisinin acik alacagi. Tarayici ve Node'da calisir.
import { YONTEMLER } from './kaydet-hesap.js';

/** Bakanligin bitkisel uretim destekleri: Tebliğ 2024/39 (RG 31.12.2024), 2025-2027 uretim yillari. Mazot ve gubre artik temel destegin icinde. */
export const DESTEKLER = ['Temel destek', 'Planlı üretim desteği', 'Sertifikalı tohum kullanım desteği', 'Sertifikalı fidan kullanım desteği',
  'Organik tarım desteği', 'İyi tarım uygulamaları desteği', 'Katı organik-organomineral gübre desteği', 'Biyolojik ve biyoteknik mücadele desteği'];
export const DIGER_DESTEK = 'Diğer';
export const GELIR_TURLERI = { destek: 'Destek geldi', diger: 'Diğer gelir' };

/** Kayitli destek adi -> listedeki secim; listede yoksa "Diğer" ve elle yazilan metin. */
export function destekSecimi(altTur) {
  if (!altTur) return { secim: '', metin: '' };
  return DESTEKLER.includes(altTur) ? { secim: altTur, metin: '' } : { secim: DIGER_DESTEK, metin: altTur };
}

/**
 * Formdaki sezonlar, yeniden eskiye: kayitlilar ve bugunun sezonundan `geri` kadar onceki. Destek bir yil geriden gelir,
 * onceki sezon veritabaninda olmayabilir: degeri 'yeni:<baslangic>' olur, kayitta sezonGaranti ile olusur.
 */
export function sezonSecenekleri(sezonlar, bugun, geri = 2) {
  const l = (sezonlar || []).map((s) => ({ deger: String(s.id), ad: s.ad, baslangic: s.baslangic }));
  const yil = Number(bugun.slice(0, 4)) - (Number(bugun.slice(5, 7)) >= 9 ? 0 : 1);
  for (let y = yil; y >= yil - geri; y--) {
    const ad = `${y}-${y + 1}`;
    if (!l.some((s) => s.ad === ad)) l.push({ deger: `yeni:${y}-09-01`, ad, baslangic: `${y}-09-01` });
  }
  return l.sort((a, b) => b.baslangic.localeCompare(a.baslangic));
}

/** f: form degerleri (tutar sayi ya da null). Doner: veri katmaninin bekledigi gelir taslagi. */
export function gelirTaslagi(f) {
  return {
    tur: f.tur, alt_tur: (f.alt_tur || '').trim() || null, sezon_id: f.sezon_id ?? null, tarih: f.tarih || null,
    tutar: f.tutar ?? null, muhatap_id: f.muhatap_id ?? null, aciklama: null, yontem: f.yontem || null,
  };
}

/** Doner: hata iletileri dizisi (bos ise gecerli). */
export function gelirDogrula(t) {
  const h = [];
  if (!GELIR_TURLERI[t.tur]) h.push('Gelirin türünü seç.');
  if (!t.alt_tur) h.push(t.tur === 'destek' ? 'Hangi destek olduğunu seç ya da yaz.' : 'Ne için geldiğini yaz.');
  if (!t.sezon_id) h.push('Hangi sezonun olduğunu seç.');
  if (!t.tarih) h.push('Tarihi seç.');
  if (!(Number(t.tutar) > 0)) h.push('Tutar sıfırdan büyük olmalı.');
  if (!YONTEMLER[t.yontem]) h.push('Paranın nereye geldiğini seç.');
  return h;
}

/** Kisinin acik TL alacaklarinin toplami (yon 'alacak', kalan > 0). */
export function acikAlacakToplami(yukumlulukler, muhatapId) {
  if (muhatapId == null) return 0;
  const t = (yukumlulukler || []).filter((y) => y.yon === 'alacak' && y.muhatap_id === muhatapId && (y.birim ?? 'TL') === 'TL' && y.kalan > 0)
    .reduce((s, y) => s + Number(y.kalan), 0);
  return Math.round(t * 100) / 100;
}
