// "+ Kaydet" formunun saf hesabi: odemeyi acik kalemlere dagitma ve taslak dogrulama. Tarayici ve Node'da calisir.

export const YONTEMLER = { nakit: 'Nakit', havale: 'Havale/EFT', kart: 'Kart', cek: 'Çek' };

const yuvarla = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

/** acik: [{kod, kalan, vade_tarihi}]. En eski vadeden baslar, vadesizler sona (sonra kod). Artan, hicbir kaleme sigmayan kisimdir. */
export function dagit(tutar, acik) {
  let kalan = yuvarla(Number(tutar) || 0);
  const sirali = [...acik].sort((a, b) => (a.vade_tarihi || '9999-99-99').localeCompare(b.vade_tarihi || '9999-99-99') || String(a.kod).localeCompare(String(b.kod)));
  const kapatmalar = [];
  for (const k of sirali) {
    if (kalan <= 0) break;
    const pay = yuvarla(Math.min(kalan, Number(k.kalan)));
    if (pay > 0) { kapatmalar.push({ kod: k.kod, tutar: pay }); kalan = yuvarla(kalan - pay); }
  }
  return { kapatmalar, artan: kalan };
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
