// Kredi hesaplari (kaydetmeden, ekranda gostermek icin). Tarayici ve Node'da calisir.
const yuvarla = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const gunFarki = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/** Vadeye kadar tahmini faiz = tutar × faiz × gun / 365. Vade yoksa faiz ve toplam null (belirsiz). */
export function krediMaliyeti(k) {
  const masraf = Number(k.masraf_tutari) || 0;
  if (!k.vade_tarihi) return { faiz: null, masraf, toplam: null };
  const faiz = yuvarla(Number(k.tutar) * (Number(k.faiz_yillik_yuzde) / 100) * gunFarki(k.kullanim_tarihi, k.vade_tarihi) / 365);
  return { faiz, masraf, toplam: yuvarla(faiz + masraf) };
}

/** Iptal edilmemis kredilerin tutara gore agirlikli ortalama faizi (yillik %); kredi yoksa null. */
export function ortalamaKrediFaizi(krediler) {
  const gecerli = krediler.filter((k) => !k.iptal);
  const toplam = gecerli.reduce((s, k) => s + Number(k.tutar), 0);
  if (!(toplam > 0)) return null;
  return yuvarla(gecerli.reduce((s, k) => s + Number(k.tutar) * Number(k.faiz_yillik_yuzde), 0) / toplam);
}

export function krediTaslagiDogrula(t) {
  const hatalar = [];
  if (!String(t.banka ?? '').trim()) hatalar.push('Banka / kuruluş adı gerekli.');
  if (!(Number(t.tutar) > 0)) hatalar.push('Kredi tutarı sıfırdan büyük olmalı.');
  if (t.faiz_yillik_yuzde === '' || t.faiz_yillik_yuzde == null || !(Number(t.faiz_yillik_yuzde) >= 0)) hatalar.push('Faiz oranı girilmeli.');
  if (!t.kullanim_tarihi) hatalar.push('Kullanım tarihi gerekli.');
  else if (t.vade_tarihi && t.vade_tarihi < t.kullanim_tarihi) hatalar.push('Vade tarihi kullanım tarihinden önce olamaz.');
  if ((Number(t.masraf_tutari) || 0) < 0) hatalar.push('Masraf negatif olamaz.');
  return { gecerli: hatalar.length === 0, hatalar };
}
