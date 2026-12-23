// Defter formlarinin sayfasi (Harcama gir, Gelir gir, Öde / Tahsil et): telefonda altta, genis ekranda ortada.
// Disari tiklayinca KAPANMAZ (Iso, 2026-12-23): yarim dolu form yanlislikla silinmesin; "×" ya da kayit kapatir.
import { el, katmanAc } from '../ortak/ui.js';

/** Doner: {sayfa, kapat, baslik(metin)}. Sayfa bos acilir, icerigi cagiran doldurur. */
export function sayfaKur(baslikMetni) {
  const sayfa = el('div', { class: 'kaydet-sayfa', role: 'dialog', 'aria-modal': 'true', 'aria-label': baslikMetni });
  const kapat = katmanAc(el('div', { class: 'kaydet-arka' }, sayfa));
  const baslik = (m = baslikMetni) => el('div', { class: 'kaydet-ust' }, el('h3', {}, m),
    el('button', { type: 'button', class: 'kaydet-kapat', 'aria-label': 'Kapat', onclick: kapat }, '×'));
  return { sayfa, kapat, baslik };
}
