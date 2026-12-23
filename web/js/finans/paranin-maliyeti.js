// "Paranin maliyeti": otomatik hesaplanan yillik oranin satiri (Maliyet) ve mahsullerin tahmini satis tarihleri (Satislar).
import { el, bosalt, alan, bildirim, hataKutusu } from './ortak/ui.js';
import { veri } from './veri.js';
import { durum } from './ortak/durum.js';
import { maliyetAciklamasi, yuzde } from './rapor/para-maliyeti-metin.js';

/** Maliyet ekranindaki tek satir; dokununca hesap acilir. */
export function maliyetSatiri(m) {
  if (!m) return el('p', { class: 'ipucu' }, 'Paranın maliyeti: TCMB mevduat faizi henüz gelmedi.');
  return el('details', { class: 'para-maliyeti' },
    el('summary', {}, 'Paranın maliyeti: ', el('strong', {}, `yılda ${yuzde(m.yillik)}`)),
    ...maliyetAciklamasi(m).map((c) => el('p', { class: 'ipucu' }, c)),
    el('p', { class: 'ipucu' }, 'Kredi ve ödeme girdikçe oran değişebilir. Her ödemede o günün mevduat faizi kullanılır.'));
}

export function satisTarihleriFormu(ayar) {
  const satis = (ayar.mahsuller?.length ? ayar.mahsuller : [...new Set(ayar.satisTarihleri.map((s) => s.mahsul))])
    .map((m) => ({ mahsul: m, tarih: ayar.satisTarihleri.find((s) => s.mahsul === m)?.tarih || '' }));
  const hataKap = el('div', {});
  return el('div', {},
    el('p', { class: 'ipucu' }, 'Her mahsulün tahmini satış (para eline geçme) tarihi. Mahsul maliyetindeki paranın maliyeti bu tarihe kadar işler. Satışı girdikçe gerçek tarihle değiştirilir.'),
    satis.length
      ? el('div', { class: 'kart-satiri' }, satis.map((s) => alan(s.mahsul, el('input', { type: 'date', value: s.tarih, onchange: (e) => { s.tarih = e.target.value; } }))))
      : el('p', { class: 'bos' }, 'Tarlalarda mahsul tanımlı değil.'),
    hataKap,
    el('button', { type: 'button', class: 'dugme birincil', onclick: async () => {
      bosalt(hataKap);
      try {
        await veri.satisTarihleriniKaydet(durum.sezonId, satis);
        ayar.satisTarihleri = satis.filter((s) => s.tarih).map((s) => ({ ...s }));
        bildirim('Tahmini satış tarihleri kaydedildi.');
      } catch (e) { hataKap.append(hataKutusu(e)); }
    } }, 'Kaydet'));
}
