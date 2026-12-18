// Durum: ana ekran. Dort kart (sezon gelen/giden, odenecek, alinacak), onumuzdeki 3 ay, panel satirlari, yedek satiri.
import { el } from '../ortak/ui.js';
import { raporVeri } from './veri-rapor.js';
import { veriOrtak } from '../ortak/veri-ortak.js';
import { durum } from '../ortak/durum.js';
import { Bicim } from '../ortak/bicim.js';
import { durumOzeti, panelSatiri, yedekSatiri } from './durum-hesap.js';

const kart = (etiket, deger, hedef) => el('a', { class: 'kart durum-kart', href: '#' + hedef }, el('span', { class: 'etiket' }, etiket), el('span', { class: 'deger' }, deger));

/** Kasa: eksi ise "açık" kelimesi de yazilir (durum yalniz renkle belirtilmez). */
const kasaStr = (v) => (v < 0 ? `${Bicim.paraStr(-v)} açık` : Bicim.paraStr(v));

function aylar3(ucAy) {
  return el('section', { class: 'durum-bolum' }, el('h2', {}, 'Önümüzdeki 3 ay'),
    ucAy.length ? el('ul', { class: 'durum-aylar' }, ucAy.map((a) => el('li', {},
      el('strong', {}, Bicim.ayStr(a.ay)),
      el('span', {}, `Gelen ${Bicim.paraStr(a.gelen)}`), el('span', {}, `Giden ${Bicim.paraStr(a.giden)}`),
      el('span', { class: a.kumulatif < 0 ? 'durum-acik' : '' }, `Kasa ${kasaStr(a.kumulatif)}`))))
      : el('p', { class: 'bos' }, 'Bu sezonda önümüzdeki aylar yok.'));
}

export const ekran = {
  ad: 'Durum',
  async goster(kap) {
    const bugun = Bicim.bugunIso();
    const [aylar, cari, panel, yedek] = await Promise.all([
      raporVeri.nakitAylik(durum.sezonId, bugun), raporVeri.cari(bugun), raporVeri.panelOzeti(bugun), veriOrtak.sonYedek()]);
    const o = durumOzeti({ aylar, cari, bugun });
    const ye = yedekSatiri(yedek, Date.now());
    const yedekEl = el('p', { class: ye.uyari ? 'uyari' : 'ipucu durum-yedek' }, ye.metin);
    if (!o.gelen && !o.giden && !cari.length && !panel.length) {
      kap.append(el('p', { class: 'bos' }, 'Henüz kayıt yok. Sağ alttaki + Kaydet ile ilk ödemeyi gir.'), yedekEl);
      return;
    }
    kap.append(
      el('div', { class: 'kart-satiri' },
        kart('Bu sezon gelen', Bicim.paraStr(o.gelen), 'nakit'), kart('Bu sezon giden', Bicim.paraStr(o.giden), 'nakit'),
        kart('Ödenecek', Bicim.paraStr(o.odenecek), 'cari'), kart('Alınacak', Bicim.paraStr(o.alinacak), 'cari')),
      aylar3(o.ucAy),
      panel.length ? el('section', { class: 'durum-bolum' }, el('h2', {}, 'Paneller'),
        panel.map(panelSatiri).map((p) => el('a', { class: 'panel-satiri', href: '#' + p.hedef }, p.metin))) : null,
      yedekEl);
  },
};
