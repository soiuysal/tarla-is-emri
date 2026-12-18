// Ozet: sezon sayilari, yaklasan vadeler, stok degeri ve son yedek uyarisi.
import { el, bosalt, tablo } from './ortak/ui.js';
import { veri } from './veri.js';
import { veriOrtak } from './ortak/veri-ortak.js';
import { durum } from './ortak/durum.js';
import { Bicim } from './ortak/bicim.js';

const kart = (etiket, deger, tur = '') => el('div', { class: 'kart ' + tur }, el('div', { class: 'etiket' }, etiket), el('div', { class: 'deger' }, deger));

export const ekran = {
  ad: 'Özet',
  async goster(kap) {
    const [alimlar, borclular, stok, yedek] = await Promise.all([
      veri.alimlariListele(durum.sezonId), veri.borcluAlimlariListele(), veri.stokOzeti(), veriOrtak.sonYedek()]);
    const toplamAlim = alimlar.reduce((s, a) => s + a.kalem_toplami, 0);
    const odenen = alimlar.reduce((s, a) => s + a.odenen, 0);
    const kalan = borclular.reduce((s, a) => s + a.borc, 0); // borc sezon sinirini asar (tum sezonlar)
    const yaklasan = borclular.filter((a) => a.borc > 0 && a.vade_durumu === 'yaklasiyor').sort((a, b) => a.vade_tarihi.localeCompare(b.vade_tarihi));
    const stokDegeri = stok.reduce((s, g) => s + g.deger, 0);
    const yedekYasi = yedek ? (Date.now() - Date.parse(yedek)) / 3600000 : null;

    bosalt(kap).append(
      yedekYasi === null
        ? el('div', { class: 'uyari' }, 'Henüz yedek alınmamış. Haftalık yedek kurulana kadar verini düzenli dışa aktar.')
        : yedekYasi > 192 ? el('div', { class: 'uyari' }, `Son yedek ${Math.floor(yedekYasi / 24)} gün önce alındı (haftalık yedek gecikmiş). Yedek betiğini kontrol et.`) : el('p', { class: 'ipucu' }, `Son yedek: ${yedekYasi < 48 ? Math.max(0, Math.round(yedekYasi)) + ' saat' : Math.floor(yedekYasi / 24) + ' gün'} önce.`),
      el('div', { class: 'kart-satiri' },
        kart('Toplam alım (KDV dahil)', Bicim.paraStr(toplamAlim)), kart('Ödenen', Bicim.paraStr(odenen)),
        kart('Kalan borç (tüm sezonlar, vade faizi dahil)', Bicim.paraStr(kalan), kalan > 0 ? 'sari' : ''), kart('Stok değeri', Bicim.paraStr(stokDegeri))),
      el('h2', {}, 'Yaklaşan vadeler (14 gün)'),
      yaklasan.length
        ? tablo(['Vade', 'Muhatap', 'Açıklama', 'Kalan borç'], yaklasan.map((a) => [Bicim.tarihStr(a.vade_tarihi), a.muhatap_ad, a.ozet || '-', Bicim.paraStr(a.borc)]), { sagaYasla: [3] })
        : el('p', { class: 'bos' }, 'Önümüzdeki 14 günde vadesi gelen borç yok.'));
  },
};
