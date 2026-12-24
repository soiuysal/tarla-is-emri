// Paranin maliyeti oraninin aciklama cumleleri (saf; tarayici ve Node'da calisir).
import { Bicim } from '../ortak/bicim.js';

export const yuzde = (n) => `%${Bicim.sayiStr(n, 1)}`;

/** Oranin nasil hesaplandigini anlatan cumleler (m: veri.paraMaliyeti cevabi). */
export function maliyetAciklamasi(m) {
  const mevduat = `Mevduat faizi: ${yuzde(m.mevduatNet)}. Para bankada kalsaydı 32 günlük hesapta faiziyle yenilenirdi. TCMB'nin 3 aya kadar vadeli TL mevduat ortalaması ${yuzde(m.mevduatBrut)}, her yenilemede ${yuzde(m.stopaj)} stopaj düşüldü (${Bicim.tarihStr(m.hafta)} haftası).`;
  if (!(m.krediPayi > 0)) return ['Bu sezon kredi yok, yalnız mevduat faizi kullanılıyor.', mevduat];
  return [
    `Kredi payı: ${yuzde(m.krediPayi)}. Bu sezon ${Bicim.paraStr(m.krediTutari)} kredi kullandın, ${Bicim.paraStr(m.odenen)} ödeme yaptın.`,
    `Kredi faizi: ${yuzde(m.krediFaizi)}. Bu sezonki kredilerinin ortalaması.`,
    mevduat,
    `Hesap: ${yuzde(m.krediPayi)} × ${yuzde(m.krediFaizi)} + ${yuzde(100 - m.krediPayi)} × ${yuzde(m.mevduatNet)} = ${yuzde(m.yillik)}`,
  ];
}
