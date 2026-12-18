// Satis hesaplari: brut / stopaj / net (veritabanindaki hesapli sutunlarla ayni formul), tahsilat tarihi, dogrulama.
import { Bicim } from './ortak/bicim.js';

const yuvarla = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function satisHesapla({ miktar_ton, birim_fiyat, stopaj_yuzde = 0, diger_kesinti = 0 }) {
  const ham = (Number(miktar_ton) || 0) * (Number(birim_fiyat) || 0);
  const brut = yuvarla(ham);
  const stopaj = yuvarla(ham * (Number(stopaj_yuzde) || 0) / 100);
  return { brut, stopaj, net: yuvarla(brut - stopaj - (Number(diger_kesinti) || 0)) };
}

export const TAHSILAT_SECENEKLERI = { pesin: 'Peşin (aynı gün)', '15gun': '15 gün sonra', '1ay': '1 ay sonra', '2ay': '2 ay sonra', tarih: 'Belirli tarih…' };

/** secenek: 'pesin' | '15gun' | '1ay' | '2ay' */
export function tahsilatTarihiHesapla(tarih, secenek) {
  if (!tarih) return '';
  if (secenek === '15gun') return new Date(Date.parse(tarih) + 15 * 86400000).toISOString().slice(0, 10);
  if (secenek === '1ay') return Bicim.ayEkle(tarih, 1);
  if (secenek === '2ay') return Bicim.ayEkle(tarih, 2);
  return tarih;
}

/** 'tahsil' | 'bekliyor' | 'gecikti' (beklenen tarih gecmis ve para gelmemis) */
export function tahsilatDurumu(s, bugun) {
  if (s.tahsil_tarihi) return 'tahsil';
  return bugun > s.beklenen_tahsilat ? 'gecikti' : 'bekliyor';
}

export function satisTaslagiDogrula(t) {
  const hatalar = [];
  const ekle = (m) => { if (!hatalar.includes(m)) hatalar.push(m); };
  if (!t.mahsul) ekle('Mahsul seçilmeli.');
  if (!t.alici_id) ekle('Alıcı seçilmeli.');
  if (!t.tarih) ekle('Satış tarihi gerekli.');
  if (!(Number(t.miktar_ton) > 0)) ekle('Ton sıfırdan büyük olmalı.');
  if (t.birim_fiyat === '' || t.birim_fiyat == null || !(Number(t.birim_fiyat) >= 0)) ekle('Ton fiyatı girilmeli.');
  const stopaj = Number(t.stopaj_yuzde) || 0;
  if (stopaj < 0 || stopaj > 100) ekle('Stopaj yüzdesi 0 ile 100 arasında olmalı.');
  if ((Number(t.diger_kesinti) || 0) < 0) ekle('Kesinti negatif olamaz.');
  if (!t.beklenen_tahsilat) ekle('Tahsilat tarihi gerekli.');
  else if (t.tarih && t.beklenen_tahsilat < t.tarih) ekle('Tahsilat tarihi satış tarihinden önce olamaz.');
  if (!hatalar.length && satisHesapla(t).net < 0) ekle('Kesintiler brüt tutarı aşamaz.');
  return { gecerli: hatalar.length === 0, hatalar };
}
