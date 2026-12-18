// Muhatap secici: mevcut listeden secim ya da yerinde yeni muhatap ekleme (veriOrtak.muhatapEkle).
import { el, alan } from './ortak/ui.js';
import { veriOrtak } from './ortak/veri-ortak.js';

const TUR_AD = { tedarikci: 'Tedarikçi', mal_sahibi: 'Mal sahibi', sofor: 'Şoför', isci: 'İşçi', kurum: 'Kurum', diger: 'Diğer', alici: 'Alıcı', hissedar: 'Hissedar' };

/**
 * varsayilanTur: yeni muhatap bu turle onerilir; sure: listeyi suzer.
 * Doner: {alan: Node, degerAl(): Promise<id|null>, secici: HTMLSelectElement}
 * "Yeni…" secilirse ad ve tur alanlari acilir; degerAl() muhatabi olusturup id'sini verir.
 */
export async function muhatapSecici(muhataplar, varsayilanTur, suz = () => true, etiket = 'Muhatap') {
  const YENI = '__yeni__';
  const secici = el('select', {}, [el('option', { value: '' }, '— seç —'), ...muhataplar.filter(suz).map((m) => el('option', { value: m.id }, m.ad)), el('option', { value: YENI }, '+ Yeni ekle…')]);
  const ad = el('input', { type: 'text', placeholder: 'Ad' });
  const tur = el('select', {}, Object.entries(TUR_AD).map(([k, v]) => el('option', { value: k, selected: k === varsayilanTur }, v)));
  const yeniKap = el('div', { class: 'iki-sutun', hidden: true }, alan('Yeni muhatap adı', ad), alan('Tür', tur));
  secici.addEventListener('change', () => { yeniKap.hidden = secici.value !== YENI; });
  return {
    secici,
    alan: el('div', {}, alan(etiket, secici), yeniKap),
    async degerAl() {
      if (secici.value === YENI) {
        if (!ad.value.trim()) throw new Error('Yeni muhatabın adını yaz.');
        const m = await veriOrtak.muhatapEkle(ad.value.trim(), tur.value);
        // ayni form tekrar kaydedilirse ikinci kez olusturulmasin
        secici.insertBefore(el('option', { value: m.id }, m.ad), secici.lastChild); secici.value = m.id; yeniKap.hidden = true;
        return m.id;
      }
      return secici.value ? Number(secici.value) : null;
    },
  };
}
