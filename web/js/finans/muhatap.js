// Muhatap secici: mevcut listeden secim ya da yerinde yeni muhatap ekleme (veriOrtak.muhatapEkle).
import { el, alan } from './ortak/ui.js';
import { veriOrtak } from './ortak/veri-ortak.js';

export const TUR_AD = { tedarikci: 'Tedarikçi', mal_sahibi: 'Mal sahibi', sofor: 'Şoför', isci: 'İşçi', kurum: 'Kurum', diger: 'Diğer', alici: 'Alıcı', hissedar: 'Hissedar' };

/**
 * varsayilanTur: yeni kisi bu turle onerilir; suz: listeyi suzer; secenek.hepsiniGoster: "Hepsini goster" secenegi ekler;
 * secenek.secili: acilista secili kisi id'si (suzgecin disindaysa liste otomatik genisler).
 * Doner: {alan: Node, degerAl(): Promise<id|null>, secici: HTMLSelectElement, suzgecDegistir(suz, varsayilanTur), sec(id), eksik()}
 * "+ Yeni kisi…" secilirse ad ve tur alanlari acilir; degerAl() kisiyi olusturup id'sini verir.
 */
export async function muhatapSecici(muhataplar, varsayilanTur, suz = () => true, etiket = 'Muhatap', secenek = {}) {
  const YENI = '__yeni__', HEPSI = '__hepsi__';
  const secici = el('select');
  const ad = el('input', { type: 'text', placeholder: 'Ad' });
  const tur = el('select', {}, Object.entries(TUR_AD).map(([k, v]) => el('option', { value: k }, v)));
  const yeniKap = el('div', { class: 'iki-sutun', hidden: true }, alan('Yeni kişinin adı', ad), alan('Tür', tur));
  let gecerliSuz = suz, hepsi = false;
  const doldur = (secili = '') => {
    const liste = hepsi ? muhataplar : muhataplar.filter(gecerliSuz);
    // replaceChildren null'u "null" metni olarak ekler; bos secenek diziye hic girmesin.
    secici.replaceChildren(el('option', { value: '' }, '— seç —'), ...liste.map((m) => el('option', { value: m.id }, m.ad)),
      ...(secenek.hepsiniGoster && !hepsi ? [el('option', { value: HEPSI }, 'Hepsini göster')] : []), el('option', { value: YENI }, '+ Yeni kişi…'));
    secici.value = secili;
    if (secici.value !== String(secili)) secici.value = '';
    yeniKap.hidden = true;
  };
  tur.value = varsayilanTur;
  if (secenek.secili != null && !muhataplar.filter(gecerliSuz).some((m) => m.id === secenek.secili)) hepsi = true;
  doldur(secenek.secili ?? '');
  secici.addEventListener('change', () => {
    if (secici.value === HEPSI) { hepsi = true; doldur(); return; }
    yeniKap.hidden = secici.value !== YENI;
  });
  return {
    secici,
    alan: el('div', {}, alan(etiket, secici), yeniKap),
    suzgecDegistir(yeniSuz, yeniTur) { gecerliSuz = yeniSuz; hepsi = false; tur.value = yeniTur; doldur(); },
    /** Kayittan once denetim: "+ Yeni kisi" secili ve ad bossa ileti, degilse null. */
    eksik() { return secici.value === YENI && !ad.value.trim() ? 'Yeni kişinin adını yaz.' : null; },
    /** Kisiyi koddan secer (on doldurma); suzgecin disindaysa liste genisler. */
    sec(id) {
      if (id == null || id === '') return;
      if (!muhataplar.filter(gecerliSuz).some((m) => m.id === Number(id))) hepsi = true;
      doldur(Number(id));
    },
    async degerAl() {
      if (secici.value === YENI) {
        if (!ad.value.trim()) throw new Error('Yeni kişinin adını yaz.');
        const m = await veriOrtak.muhatapEkle(ad.value.trim(), tur.value);
        muhataplar.push(m); // ayni form tekrar kaydedilirse ikinci kez olusturulmasin
        secici.insertBefore(el('option', { value: m.id }, m.ad), secici.lastChild); secici.value = m.id; yeniKap.hidden = true;
        return m.id;
      }
      return secici.value && secici.value !== HEPSI ? Number(secici.value) : null;
    },
  };
}
