// Kalemler (V10): harcamalardan dogan kalem katalogu. Liste, fiyat gecmisi ve Duzenle; alimi olan kalemin birimi ve stoklusu kilitli.
// Yeni kalem burada eklenmez: "Harcama gir" icinde yerinde sorulur.
import { el, bosalt, iletisim, alan, tablo, bildirim, hataKutusu } from '../ortak/ui.js';
import { Bicim } from '../ortak/bicim.js';
import { veri } from '../veri.js';
import { defterVeri } from './veri-defter.js';
import { KILIT_IPUCU, birimKilitli, birimSecenekleri, guncelFiyat } from './harcama-liste-hesap.js';

export const ekran = {
  ad: 'Kalemler',
  async goster(kap) {
    bosalt(kap).append(el('div', { class: 'yukleniyor' }, 'Yükleniyor…'));
    let girdiler, kategoriler;
    try { ({ girdiler, kategoriler } = await defterVeri.harcamaFormuVerisi()); }
    catch (e) { bosalt(kap).append(hataKutusu(e)); return; }
    const yenile = () => ekran.goster(kap);
    bosalt(kap).append(
      el('div', { class: 'baslik-satiri' }, el('h2', {}, 'Kalemler')),
      girdiler.length
        ? tablo(['Kalem', 'Ne için', 'Birim', 'Stoklu', 'Güncel fiyat', 'Tarih', ''], girdiler.map((g) => {
          const f = guncelFiyat(g);
          return [
            el('a', { href: '#', onclick: (e) => { e.preventDefault(); gecmis(g).catch((x) => bildirim(x.message, 'hata')); } }, g.ad),
            g.kategori || '-', g.birim, g.stoklu ? 'Evet' : 'Hayır',
            f ? `${Bicim.paraStr(f.fiyat)} / ${f.birim}` : '-', f ? Bicim.tarihStr(f.tarih) : '-',
            el('button', { type: 'button', class: 'dugme kucuk', onclick: () => duzenle(g, yenile, kategoriler) }, 'Düzenle')];
        }), { sagaYasla: [4] })
        : el('p', { class: 'bos' }, 'Henüz kalem yok. Kalemler, "Harcama gir" ile eklenir.'),
      el('p', { class: 'ipucu' }, 'Güncel fiyat, kalemin en son alımındaki KDV dahil birim fiyattır (tahmindir). Fiyat geçmişi için kalemin adına dokun.'));
  },
};

async function gecmis(g) {
  const liste = await veri.fiyatGecmisi(g.id);
  iletisim(`Fiyat geçmişi — ${g.ad}`, liste.length
    ? tablo(['Tarih', 'Kimden', 'Birim fiyat'], liste.map((r) => [Bicim.tarihStr(r.tarih), r.muhatap_ad, `${Bicim.paraStr(r.birim_fiyat)} / ${r.birim || g.birim}`]), { sagaYasla: [2] })
    : el('p', { class: 'bos' }, 'Bu kalem için henüz alım yok.'), [{ ad: 'Kapat', tur: 'birincil' }]);
}

function duzenle(g, yenile, kategoriler = []) {
  const kilit = birimKilitli(g);
  const ad = el('input', { type: 'text', value: g.ad });
  const adlar = kategoriler.map((c) => c.ad);
  if (g.kategori && !adlar.includes(g.kategori)) adlar.unshift(g.kategori);
  const tur = el('select', {}, el('option', { value: '' }, '— seç —'), ...adlar.map((a) => el('option', { value: a }, a)));
  tur.value = g.kategori || '';
  const stoklu = el('input', { type: 'checkbox', checked: !!g.stoklu, disabled: kilit });
  const birim = el('select', { disabled: kilit });
  const birimleriYaz = () => {
    const liste = birimSecenekleri(stoklu.checked, g.birim);
    const secili = liste.includes(birim.value) ? birim.value : (liste.includes(g.birim) ? g.birim : liste[0]);
    birim.replaceChildren(...liste.map((b) => el('option', { value: b }, b)));
    birim.value = secili;
  };
  stoklu.addEventListener('change', birimleriYaz);
  birimleriYaz();
  iletisim('Kalemi düzenle', el('div', {}, alan('Ad', ad),
    alan('Ne için', tur),
    alan('Birim', birim, kilit ? KILIT_IPUCU : undefined),
    el('label', { class: 'hg-onay' }, stoklu, ' Depoya girsin (sayımla izlenir)')), [
    { ad: 'Vazgeç' },
    { ad: 'Kaydet', tur: 'birincil', tikla: async () => {
      if (!ad.value.trim()) throw new Error('Kalemin adını yaz.');
      await veri.girdiGuncelle(g.id, { ad: ad.value.trim(), kategori: tur.value || null, birim: birim.value, stoklu: stoklu.checked, ambalaj_miktari: g.ambalaj_miktari ?? null });
      bildirim('Kaydedildi.'); await yenile();
    } },
  ]);
}
