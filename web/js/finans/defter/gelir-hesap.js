// "Gelir gir" saf yardimcilari: destek onerileri, taslak, dogrulama, kisinin acik alacagi. Tarayici ve Node'da calisir.
import { YONTEMLER } from './kaydet-hesap.js';

export const DESTEK_ONERILERI = ['Mazot-gübre desteği', 'Alan bazlı destek', 'Fark ödemesi', 'Diğer'];
export const GELIR_TURLERI = { destek: 'Destek geldi', diger: 'Diğer gelir' };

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
  if (!t.alt_tur) h.push(t.tur === 'destek' ? 'Hangi destek olduğunu yaz.' : 'Ne için geldiğini yaz.');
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
