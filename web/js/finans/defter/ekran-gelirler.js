// Sezonun gelir listesi (destek, diger gelir): her satirda "Duzenle" ve "Iptal et". Paneller > Satış ve destek > Gelirler (#gelirler).
import { el, bosalt, tablo, bildirim, hataKutusu, onayIste } from '../ortak/ui.js';
import { Bicim } from '../ortak/bicim.js';
import { durum } from '../ortak/durum.js';
import { veriOrtak } from '../ortak/veri-ortak.js';
import { defterVeri } from './veri-defter.js';
import { YONTEMLER } from './kaydet-hesap.js';
import { GELIR_TURLERI } from './gelir-hesap.js';
import { gelirGirAc, gelirDuzenleAc } from './gelir-gir.js';

export const ekran = {
  ad: 'Gelirler',
  async goster(kap) {
    bosalt(kap).append(el('div', { class: 'yukleniyor' }, 'Yükleniyor…'));
    let gelirler, muhataplar;
    try { [gelirler, muhataplar] = await Promise.all([defterVeri.gelirleriListele(durum.sezonId), veriOrtak.muhatapListele()]); }
    catch (e) { bosalt(kap).append(hataKutusu(e)); return; }
    const ad = new Map(muhataplar.map((m) => [m.id, m.ad]));
    const yenile = () => ekran.goster(kap);
    const toplam = gelirler.reduce((s, g) => Math.round((s + g.tutar) * 100) / 100, 0);
    const iptalEt = async (g) => {
      if (!(await onayIste(`${Bicim.tarihStr(g.tarih)} tarihli ${Bicim.paraStr(g.tutar)} gelir iptal edilsin mi? Kayıt silinmez, iptal edildi olarak saklanır.`, 'İptal et'))) return;
      try { await defterVeri.islemIptal(g.islem_no); bildirim('Gelir iptal edildi.'); await yenile(); }
      catch (e) { bildirim(e.message || 'İptal edilemedi.', 'hata'); }
    };
    bosalt(kap).append(
      el('div', { class: 'baslik-satiri' }, el('h2', {}, 'Gelirler'),
        el('button', { type: 'button', class: 'dugme birincil', onclick: () => gelirGirAc(yenile) }, '+ Gelir gir')),
      gelirler.length
        ? el('div', {}, el('p', { class: 'ipucu' }, `Bu sezon gelen: ${Bicim.paraStr(toplam)}`),
          tablo(['Tarih', 'Ne geldi', 'Kimden', 'Nereye', 'Tutar', ''], gelirler.map((g) => [
            Bicim.tarihStr(g.tarih), g.alt_tur || GELIR_TURLERI[g.tur], g.muhatap_id ? (ad.get(g.muhatap_id) || '') : '', YONTEMLER[g.yontem] || g.yontem, Bicim.paraStr(g.tutar),
            el('span', {},
              el('button', { type: 'button', class: 'dugme kucuk', onclick: () => gelirDuzenleAc(g, yenile).catch((e) => bildirim(e.message, 'hata')) }, 'Düzenle'), ' ',
              el('button', { type: 'button', class: 'dugme kucuk tehlike', onclick: () => iptalEt(g) }, 'İptal et'))]), { sagaYasla: [4] }))
        : el('p', { class: 'bos' }, 'Bu sezon için henüz gelir girilmedi.'));
  },
};
