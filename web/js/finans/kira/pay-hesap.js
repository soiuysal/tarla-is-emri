// Kira payi: yazilan metin <-> oran, ve tarla alanindan kira alani (saf fonksiyonlar).

/** '' -> 1 (tum tarla), '1/4' -> 0.25, '0,25' -> 0.25; anlasilmazsa ya da 0-1 disindaysa null. */
export function payCoz(metin) {
  const m = String(metin ?? '').trim().replace(/,/g, '.');
  if (m === '') return 1;
  const kesir = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(m);
  const oran = kesir ? Number(kesir[1]) / Number(kesir[2]) : /^\d*\.?\d+$/.test(m) ? Number(m) : NaN;
  if (!(oran > 0 && oran <= 1)) return null;
  return Math.round(oran * 10000) / 10000 || null;
}

/** 0.25 -> '1/4', 0.3333 -> '1/3', 0.36 -> '0,36', 1 -> '1'. */
export function payMetni(oran) {
  const o = Number(oran);
  if (o > 0.9999) return '1';
  for (let payda = 2; payda <= 16; payda++) {
    const pay = Math.round(o * payda);
    if (pay > 0 && Math.abs(pay / payda - o) < 0.00006) return `${pay}/${payda}`;
  }
  return String(Math.round(o * 10000) / 10000).replace('.', ',');
}

export function kiraAlani(alanDa, oran) {
  return Math.round((Number(alanDa) || 0) * oran * 100) / 100;
}
