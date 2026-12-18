// Kisi seciciyi baglama gore suzer (personel, tedarikci, alici, mal sahibi). Saf; tarayici ve Node'da calisir.

const BAGLAM = {
  personel: { turler: ['sofor', 'isci'], varsayilanTur: 'sofor' },
  tedarikci: { turler: ['tedarikci', 'kurum', 'diger'], varsayilanTur: 'tedarikci' },
  alici: { turler: ['alici', 'kurum', 'diger', 'tedarikci'], varsayilanTur: 'alici' },
  mal_sahibi: { turler: ['mal_sahibi'], varsayilanTur: 'mal_sahibi' },
};

/** baglam: 'personel' | 'tedarikci' | 'alici' | 'mal_sahibi' -> { suz(m) -> boolean, varsayilanTur } */
export function kisiSuzgeci(baglam) {
  const b = BAGLAM[baglam];
  if (!b) throw new Error(`Bilinmeyen kişi bağlamı: ${baglam}`);
  return { suz: (m) => b.turler.includes(m.tur), varsayilanTur: b.varsayilanTur };
}
