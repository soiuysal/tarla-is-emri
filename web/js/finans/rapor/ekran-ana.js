// Ana sayfa (v2-a): tek veri cagrisi (raporVeri.anaSayfa). Sezon harcamasi, halka ve aciklamasi, yatirim satiri,
// yaklasan odemeler ve alacaklar ("Öde" / "Tahsil et"), "+ Harcama gir" / "+ Gelir gir" ve yedek satiri.
import { el, bosalt, bildirim } from '../ortak/ui.js';
import { Bicim } from '../ortak/bicim.js';
import { durum } from '../ortak/durum.js';
import { raporVeri } from './veri-rapor.js';
import { halkaCiz } from './halka.js';
import { halkaDilimleri, halkaHedefi, yaklasanGrupla, harcamaAltSatiri } from './ana-sayfa-hesap.js';
import { yedekSatiri } from './durum-hesap.js';
import { odemeAc } from '../defter/kaydet.js';
import { harcamaGirAc } from '../defter/harcama-gir.js';
import { gelirGirAc } from '../defter/gelir-gir.js';

const hataBildir = (e) => bildirim(e?.message || 'Açılamadı.', 'hata');

/** Halka dokunusu: Harcama paneli secilen ana kalemle acilir (suzgec yalniz bu yoldan korunur, bkz. kabuk). */
function dilimSec(ad) {
  const h = halkaHedefi(ad);
  if (h.ekran === 'harcama') { durum.harcamaKalemi = h.kalem; durum.harcamaKalemiKoru = true; }
  location.hash = '#' + h.ekran;
}

function harcamaBolumu(h) {
  const dilimler = halkaDilimleri(h.kalemler);
  const bolum = el('section', { class: 'ana-bolum' });
  if (!dilimler.length) bolum.append(el('p', { class: 'bos' }, 'Bu sezon henüz harcama yok.'));
  else {
    bolum.append(
      el('div', { class: 'ana-toplam' }, el('h2', {}, 'Bu sezon harcama'), el('strong', { class: 'ana-tutar' }, Bicim.paraStr(h.toplam))),
      el('p', { class: 'ana-alt' }, harcamaAltSatiri(h)),
      halkaCiz(dilimler, dilimSec));
  }
  if (h.yatirim > 0) bolum.append(el('p', { class: 'ipucu ana-yatirim' }, `Yatırım (makine) bu sezon: ${Bicim.paraStr(h.yatirim)} — grafiğe dahil değil`));
  return bolum;
}

/** borc: true = odemeler ("Öde"), false = alacaklar ("Tahsil et"). */
function yaklasanBolumu({ borc, satirlar, tarihsiz, bugun, yenile }) {
  const satir = (y) => el('li', { class: 'nakit-kalem' },
    el('div', { class: 'nakit-kalem-metin' },
      el('strong', {}, y.muhatap_ad || 'Kişi seçilmemiş'),
      el('span', {}, [y.aciklama, y.vade_tarihi ? Bicim.tarihStr(y.vade_tarihi) : null].filter(Boolean).join(' · ')),
      y.gecikti ? el('span', { class: 'nakit-gecikti' }, 'Gecikti') : null),
    el('span', { class: 'nakit-tutar' }, Bicim.paraStr(y.kalan)),
    el('button', { type: 'button', class: 'buton buton-ikincil', onclick: () => odemeAc({ yon: borc ? 'cikis' : 'giris', muhatapId: y.muhatap_id, kod: y.kod }, yenile) },
      borc ? 'Öde' : 'Tahsil et'));
  const tumu = el('a', { class: 'ana-tumu', href: borc ? '#cari' : '#nakit' }, 'Tümü ›',
    tarihsiz > 0 ? el('small', {}, ` +${tarihsiz} tarihsiz`) : null);
  return el('section', { class: 'ana-bolum' },
    el('div', { class: 'ana-bolum-ust' }, el('h2', {}, borc ? 'Yaklaşan ödemeler' : 'Yaklaşan alacaklar'), tumu),
    satirlar.length
      ? yaklasanGrupla(satirlar, bugun).map((g) => [g.baslik ? el('h3', { class: 'ana-grup' }, g.baslik) : null,
        el('ul', { class: 'nakit-liste' }, g.satirlar.map(satir))])
      : el('p', { class: 'ipucu' }, borc ? 'Önümüzdeki 30 günde ödenecek bir şey yok.' : 'Önümüzdeki 30 günde alınacak bir şey yok.'));
}

export const ekran = {
  ad: 'Ana sayfa',
  async goster(kap) {
    const bugun = Bicim.bugunIso();
    const v = await raporVeri.anaSayfa(durum.sezonId, bugun);
    const yenile = async () => { bosalt(kap); await ekran.goster(kap); };
    const ye = yedekSatiri(v.son_yedek, Date.now());
    kap.append(
      harcamaBolumu(v.harcama),
      yaklasanBolumu({ borc: true, satirlar: v.odemeler, tarihsiz: v.tarihsiz.borc, bugun, yenile }),
      yaklasanBolumu({ borc: false, satirlar: v.alacaklar, tarihsiz: v.tarihsiz.alacak, bugun, yenile }),
      el('div', { class: 'ana-dugmeler' },
        el('button', { type: 'button', class: 'buton buton-birincil', onclick: () => harcamaGirAc({}, yenile).catch(hataBildir) }, '+ Harcama gir'),
        el('button', { type: 'button', class: 'buton buton-ikincil', onclick: () => gelirGirAc(yenile).catch(hataBildir) }, '+ Gelir gir')),
      el('p', { class: ye.uyari ? 'uyari' : 'ipucu ana-yedek' }, ye.metin));
  },
};
