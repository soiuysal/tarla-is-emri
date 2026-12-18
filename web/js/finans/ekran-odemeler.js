// Odemeler: ustte borc yaslandirma, altta vade takvimi (borclu alimlar, vadeye gore), "Odeme gir".
import { el, bosalt, iletisim, alan, tablo, bildirim, vadeRozeti, ODEME_SEKLI_AD } from './ortak/ui.js';
import { veri } from './veri.js';
import { Bicim } from './ortak/bicim.js';

const KOVA_AD = { vadesiz: 'Vadesiz', gecikmis: 'Gecikmiş', '0-14 gun': '0–14 gün', '15-60 gun': '15–60 gün', '60+ gun': '60+ gün' };
const KOVA_RENK = { gecikmis: 'kirmizi', '0-14 gun': 'sari' };
const YONTEMLER = { nakit: 'Nakit', havale: 'Havale/EFT', kart: 'Kart', cek: 'Çek' };

export const ekran = {
  ad: 'Ödemeler',
  async goster(kap) {
    const ciz = async () => {
      // Borc sezon sinirini asar: yaslandirma gibi vade takvimi de tum sezonlardaki borclari gosterir.
      const [kovalar, borclular] = await Promise.all([veri.borcYaslandirma(Bicim.bugunIso()), veri.borcluAlimlariListele()]);
      const toplam = borclular.reduce((s, a) => s + a.borc, 0);
      bosalt(kap).append(
        el('h2', {}, 'Borç yaşlandırma'),
        el('div', { class: 'kart-satiri' }, kovalar.map((k) => el('div', { class: 'kart ' + (KOVA_RENK[k.kova] || '') },
          el('div', { class: 'etiket' }, `${KOVA_AD[k.kova] || k.kova} · ${k.alim_sayisi} alım`), el('div', { class: 'deger' }, Bicim.paraStr(k.borc))))),
        el('h2', {}, 'Vade takvimi'),
        borclular.length
          ? tablo(['Vade', 'Muhatap', 'Açıklama', 'Şekil', 'Kalan borç', ''],
            [...borclular.map((a) => [
              el('span', {}, a.vade_tarihi ? Bicim.tarihStr(a.vade_tarihi) + ' ' : 'Vadesiz ', vadeRozeti(a.vade_durumu)), a.muhatap_ad, a.ozet || '-',
              ODEME_SEKLI_AD[a.odeme_sekli], Bicim.paraStr(a.borc),
              el('button', { type: 'button', class: 'dugme kucuk birincil', onclick: () => odemeFormu(a, ciz) }, 'Ödeme gir')]),
            [el('strong', {}, 'Toplam'), '', '', '', el('strong', {}, Bicim.paraStr(toplam)), '']], { sagaYasla: [4] })
          : el('p', { class: 'bos' }, 'Ödenecek borç yok.'));
    };
    await ciz();
  },
};

function odemeFormu(a, yenile) {
  const tarih = el('input', { type: 'date', value: Bicim.bugunIso() });
  const tutar = el('input', { type: 'number', step: '0.01', min: '0.01', value: a.borc });
  const yontem = el('select', {}, Object.entries(YONTEMLER).map(([k, v]) => el('option', { value: k }, v)));
  const not = el('input', { type: 'text' });
  iletisim(`Ödeme gir — ${a.muhatap_ad}`, el('div', {},
    el('p', {}, `Kalan borç: ${Bicim.paraStr(a.borc)}`),
    alan('Tarih', tarih), alan('Tutar (TL)', tutar), alan('Yöntem', yontem), alan('Not', not)), [
    { ad: 'Vazgeç' },
    { ad: 'Kaydet', tur: 'birincil', tikla: async () => {
      const t = Number(tutar.value);
      if (!(t > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
      await veri.odemeEkle(a.alim_id, tarih.value, t, yontem.value, not.value);
      await yenile();
      bildirim('Ödeme kaydedildi.');
    } },
  ]);
}
