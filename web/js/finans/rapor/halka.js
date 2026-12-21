// Ana sayfa halkasi: inline SVG (grafik kutuphanesi yok) ve her dilimi tutar ve yuzdeyle listeleyen aciklama.
// Geometri ana-sayfa-hesap.js'de (halkaYollari, halkaAyiricilari); renkler finans-rapor.css .halka-renk-* (tema degiskenleri).
import { el } from '../ortak/ui.js';
import { Bicim } from '../ortak/bicim.js';
import { halkaYollari, halkaAyiricilari } from './ana-sayfa-hesap.js';

const NS = 'http://www.w3.org/2000/svg';
const R = 60, KALINLIK = 18; // viewBox 0 0 120 120 (halkaYollari JSDoc)
const RENKLER = ['a', 'b', 'c', 'd', 'e', 'f'];

function svgEl(ad, ozellikler = {}, ...cocuklar) {
  const e = document.createElementNS(NS, ad);
  for (const [k, v] of Object.entries(ozellikler)) e.setAttribute(k, String(v));
  for (const c of cocuklar) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}

/** Renk siraya gore sabit (en buyuk dilim hep ilk renk); "Diğer" hep gri. */
const renkSinifi = (d, i) => 'halka-renk-' + (d.ad === 'Diğer' ? 'diger' : RENKLER[i] || 'diger');
const yuzdeStr = (d) => `%${d.yuzde}`;

/**
 * dilimler: halkaDilimleri sonucu (bos olmamali). sec(ad): dilim ya da aciklama satiri dokununca cagrilir.
 * Aciklama grafigin tek okunma yolu olmasin diye her dilimi ad, tutar ve yuzdeyle listeler (dokunma hedefi 48 px).
 */
export function halkaCiz(dilimler, sec) {
  const yollar = halkaYollari(dilimler, { r: R, kalinlik: KALINLIK });
  const svg = svgEl('svg', {
    viewBox: `0 0 ${2 * R} ${2 * R}`, class: 'halka-svg', role: 'img',
    'aria-label': 'Harcama dağılımı: ' + dilimler.map((d) => `${d.ad} ${yuzdeStr(d)}`).join(', '),
  });
  const yolListesi = yollar.map((y, i) => {
    const d = dilimler[i];
    const yol = svgEl('path', { d: y.d, class: `halka-dilim ${renkSinifi(d, i)}`, fill: 'none', 'stroke-width': KALINLIK },
      svgEl('title', {}, `${d.ad}: ${Bicim.paraStr(d.tutar)} (${yuzdeStr(d)})`));
    yol.addEventListener('click', () => sec(d.ad));
    svg.append(yol);
    return yol;
  });
  for (const a of halkaAyiricilari(dilimler, { r: R, kalinlik: KALINLIK })) svg.append(svgEl('line', { ...a, class: 'halka-ayirici' }));

  const satirlar = dilimler.map((d, i) => el('button', { type: 'button', class: 'halka-satir', onclick: () => sec(d.ad) },
    el('span', { class: `halka-kare ${renkSinifi(d, i)}`, 'aria-hidden': 'true' }),
    el('span', { class: 'halka-ad' }, d.ad),
    el('span', { class: 'halka-tutar' }, Bicim.paraStr(d.tutar)),
    el('span', { class: 'halka-yuzde' }, yuzdeStr(d))));
  const kutu = el('div', { class: 'halka-kutu' }, svg, el('ul', { class: 'halka-aciklama' }, satirlar.map((s) => el('li', {}, s))));

  // Fareyle dilimin uzerine gelince aciklama satiri, satirin uzerine gelince (ya da klavyeyle odaklaninca) dilim vurgulanir.
  const vurgula = (n) => {
    kutu.classList.toggle('vurgu-var', n !== null);
    yolListesi.forEach((y, i) => y.classList.toggle('vurgulu', i === n));
    satirlar.forEach((s, i) => s.classList.toggle('vurgulu', i === n));
  };
  const bagla = (oge, i, ac, kapa) => { oge.addEventListener(ac, () => vurgula(i)); oge.addEventListener(kapa, () => vurgula(null)); };
  yolListesi.forEach((y, i) => bagla(y, i, 'mouseenter', 'mouseleave'));
  satirlar.forEach((s, i) => { bagla(s, i, 'mouseenter', 'mouseleave'); bagla(s, i, 'focus', 'blur'); });
  return kutu;
}
