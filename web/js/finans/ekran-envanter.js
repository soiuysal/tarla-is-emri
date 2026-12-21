// Envanter: stok ozeti (miktar, agirlikli ortalama maliyet, deger) ve "Sayim gir".
import { el, bosalt, iletisim, alan, tablo, bildirim } from './ortak/ui.js';
import { veri } from './veri.js';
import { Bicim } from './ortak/bicim.js';

export const ekran = {
  ad: 'Envanter',
  async goster(kap) {
    let bosuGoster = false; // stoku 0 olan girdiler varsayilan gizli; ilk (acilis) sayim icin acilabilir
    const ciz = (tum) => {
      const toplam = tum.reduce((s, g) => s + g.deger, 0);
      const stok = bosuGoster ? tum : tum.filter((g) => Number(g.miktar) > 0);
      const gizli = tum.length - tum.filter((g) => Number(g.miktar) > 0).length;
      const bosDugme = !gizli && !bosuGoster ? null
        : el('button', { type: 'button', class: 'dugme kucuk', onclick: () => { bosuGoster = !bosuGoster; ciz(tum); } },
          bosuGoster ? 'Stoku 0 olanları gizle' : `Stoku 0 olanları göster (${gizli})`);
      bosalt(kap).append(
        el('div', { class: 'kart-satiri' }, el('div', { class: 'kart' }, el('div', { class: 'etiket' }, 'Stok değeri'), el('div', { class: 'deger' }, Bicim.paraStr(toplam)))),
        stok.length
          ? tablo(['Girdi', 'Miktar', 'Ortalama maliyet', 'Değer', ''], stok.map((g) => [
            g.ad, `${Bicim.sayiStr(g.miktar, 2)} ${g.birim}`, g.ortalama_maliyet ? `${Bicim.paraStr(g.ortalama_maliyet)} / ${g.birim}` : '-', Bicim.paraStr(g.deger),
            el('button', { type: 'button', class: 'dugme kucuk birincil', onclick: () => sayimFormu(g, yenile) }, 'Sayım gir')]), { sagaYasla: [1, 2, 3] })
          : el('p', { class: 'bos' }, tum.length ? 'Stokta ürün yok.' : "Stoklu girdi yok. Girdiler sekmesinde 'Stoklu' işaretli girdi ekle."),
        bosDugme || '',
        el('p', { class: 'ipucu' }, 'Kullanılan miktar sayımdan bulunur: beklenen stok − sayılan. Maliyet, kullanım dağıtımına göre mahsullere yazılır.'));
    };
    const yenile = async () => ciz(await veri.stokOzeti());
    ciz(await veri.stokOzeti());
  },
};

function sayimFormu(g, yenile) {
  const tarih = el('input', { type: 'date', value: Bicim.bugunIso() });
  const sayilan = el('input', { type: 'number', step: 'any', min: '0' });
  const acilis = el('input', { type: 'checkbox' });
  const maliyet = el('input', { type: 'number', step: 'any', min: '0' });
  const maliyetAlani = alan(`Açılış birim maliyeti (TL / ${g.birim})`, maliyet);
  maliyetAlani.hidden = true;
  acilis.addEventListener('change', () => { maliyetAlani.hidden = !acilis.checked; });
  iletisim(`Sayım — ${g.ad}`, el('div', {},
    el('p', {}, `Beklenen stok: ${Bicim.sayiStr(g.miktar, 2)} ${g.birim}`),
    alan('Tarih', tarih), alan(`Sayılan miktar (${g.birim})`, sayilan),
    el('label', { class: 'onay' }, acilis, ' Açılış sayımı (ilk sayım; mevcut stoku sisteme tanıtır)'), maliyetAlani), [
    { ad: 'Vazgeç' },
    { ad: 'Kaydet', tur: 'birincil', tikla: async () => {
      if (sayilan.value === '') throw new Error('Sayılan miktarı gir.');
      const r = await veri.sayimKaydet(g.girdi_id, tarih.value, Number(sayilan.value), acilis.checked, acilis.checked ? Number(maliyet.value) || null : null);
      await yenile();
      sonucGoster(g, r);
    } },
  ]);
}

function sonucGoster(g, r) {
  let govde;
  if (r.tur === 'kullanim') {
    govde = el('div', {}, el('p', {}, `Kullanılan: ${Bicim.sayiStr(r.miktar, 2)} ${g.birim} — ${Bicim.paraStr(r.tutar)}`),
      r.dagilim.length ? tablo(['Mahsul', 'Miktar', 'Tutar'], r.dagilim.map((d) => [d.mahsul, `${Bicim.sayiStr(d.miktar, 2)} ${g.birim}`, Bicim.paraStr(d.tutar)]), { sagaYasla: [1, 2] }) : null);
  } else if (r.tur === 'duzeltme') govde = el('p', {}, 'Fark stok düzeltmesi olarak kaydedildi.');
  else if (r.tur === 'acilis') govde = el('p', {}, `Açılış stoku kaydedildi: ${Bicim.sayiStr(r.miktar, 2)} ${g.birim}.`);
  else govde = el('p', {}, 'Sayım beklenen stokla aynı; kullanım yok.');
  iletisim(`Sayım sonucu — ${g.ad}`, govde, [{ ad: 'Tamam', tur: 'birincil' }]);
  bildirim('Sayım kaydedildi.');
}
