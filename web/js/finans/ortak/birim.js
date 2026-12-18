// Birim yardimcisi. Kurallar SQL birim_normal / birim_carpani (migration 028) ile ayni;
// ortak ornekler: finans/test/birim-ornekleri.mjs.
export const TABAN_BIRIMLERI = ['kg', 'L', 'adet', 'da', 'saat'];
export const STOK_BIRIMLERI = ['kg', 'L', 'adet'];
export const PAKET_BIRIMLERI = ['çuval', 'bidon', 'kutu', 'paket'];

const TAKMA_AD = {
  lt: 'L', l: 'L', litre: 'L', kilo: 'kg', kg: 'kg', ton: 'ton', ad: 'adet', adet: 'adet',
  'çuval': 'çuval', bidon: 'bidon', kutu: 'kutu', paket: 'paket',
};

// Bilinmeyen birim oldugu gibi (kenar bosluksuz) kalir.
export function birimNormal(s) {
  if (s === null || s === undefined) return null;
  const t = String(s).trim();
  return TAKMA_AD[t.toLowerCase()] || t;
}

// 1 alim birimi kac taban birim eder? Cevrilemezse null.
export function birimCarpani(birim, taban, paketBoyu) {
  const b = birimNormal(birim);
  const t = birimNormal(taban);
  if (b === null || t === null) return null;
  if (b === t) return 1;
  if (b === 'ton' && t === 'kg') return 1000;
  if (PAKET_BIRIMLERI.includes(b)) return paketBoyu > 0 ? Number(paketBoyu) : null;
  return null;
}

const HEPSI = ['kg', 'ton', 'L', 'adet', 'da', 'saat', ...PAKET_BIRIMLERI];
const ALIM = {
  kg: ['kg', 'ton', 'çuval', 'paket'],
  L: ['L', 'bidon', 'kutu', 'paket'],
  adet: ['adet', 'kutu', 'paket'],
};

export function alimBirimleri(taban) {
  const t = birimNormal(taban);
  return (ALIM[t] || HEPSI).slice();
}

export function stokMiktari(miktar, birim, taban, paketBoyu) {
  const c = birimCarpani(birim, taban, paketBoyu);
  if (c === null || miktar === null || miktar === undefined || miktar === '') return null;
  return Number(miktar) * c;
}
