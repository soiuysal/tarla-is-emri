// Girdi katalogu: ad, kategori, birim, stoklu mu, guncel (son alim) fiyat; satirdan fiyat gecmisi.
import { el, bosalt, iletisim, alan, tablo, bildirim } from './ortak/ui.js';
import { veri } from './veri.js';
import { Bicim } from './ortak/bicim.js';

export const ekran = {
  ad: 'Girdiler',
  async goster(kap) {
    const ciz = (girdiler) => {
      bosalt(kap).append(
        el('div', { class: 'arac-cubugu' }, el('button', { type: 'button', class: 'dugme birincil', onclick: () => yeniGirdi(yenile) }, '+ Yeni girdi')),
        girdiler.length
          ? tablo(['Girdi', 'Kategori', 'Birim', 'Stoklu', 'Güncel fiyat', 'Tarih'], girdiler.map((g) => [
            el('a', { href: '#', onclick: (e) => { e.preventDefault(); gecmis(g); } }, g.ad), g.kategori || '-', g.birim, g.stoklu ? 'Evet' : 'Hayır',
            g.guncel_fiyat != null ? `${Bicim.paraStr(g.guncel_fiyat)} / ${g.birim}` : '-', g.fiyat_tarihi ? Bicim.tarihStr(g.fiyat_tarihi) : '-']), { sagaYasla: [4] })
          : el('p', { class: 'bos' }, 'Henüz girdi yok.'),
        el('p', { class: 'ipucu' }, 'Güncel fiyat, o girdinin en son alımındaki KDV dahil birim fiyattır (tahmindir). Fiyat geçmişi için satırdaki girdi adına dokun.'));
    };
    const yenile = async () => ciz(await veri.girdileriListele());
    ciz(await veri.girdileriListele());
  },
};

async function gecmis(g) {
  const liste = await veri.fiyatGecmisi(g.id);
  iletisim(`Fiyat geçmişi — ${g.ad}`, liste.length
    ? tablo(['Tarih', 'Tedarikçi', 'Birim fiyat'], liste.map((r) => [Bicim.tarihStr(r.tarih), r.muhatap_ad, `${Bicim.paraStr(r.birim_fiyat)} / ${g.birim}`]), { sagaYasla: [2] })
    : el('p', { class: 'bos' }, 'Bu girdi için henüz alım yok.'), [{ ad: 'Kapat', tur: 'birincil' }]);
}

function yeniGirdi(yenile) {
  const ad = el('input', { type: 'text' }), kategori = el('input', { type: 'text', placeholder: 'Gübre, Tohum, İlaç…' });
  const birim = el('input', { type: 'text', placeholder: 'kg, l, da…' }), stoklu = el('input', { type: 'checkbox' });
  iletisim('Yeni girdi', el('div', {}, alan('Ad', ad), alan('Kategori', kategori), alan('Birim', birim),
    el('label', { class: 'onay' }, stoklu, ' Stoklu (depoya girer, sayımla izlenir)')), [
    { ad: 'Vazgeç' },
    { ad: 'Kaydet', tur: 'birincil', tikla: async () => {
      if (!ad.value.trim()) throw new Error('Girdi adı gerekli.');
      if (!birim.value.trim()) throw new Error('Birim gerekli.');
      await veri.girdiEkle({ ad: ad.value.trim(), kategori: kategori.value.trim(), birim: birim.value.trim(), stoklu: stoklu.checked });
      await yenile(); bildirim('Girdi eklendi.');
    } },
  ]);
}
