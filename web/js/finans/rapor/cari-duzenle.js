// Cari detayindan duzeltme formlari: kisiyi duzenle (ad, tur) ve odeme/tahsilati duzenle (islem_duzelt).
import { el, iletisim, alan, bildirim, ODEME_SEKLI_AD } from '../ortak/ui.js';
import { veriOrtak } from '../ortak/veri-ortak.js';
import { defterVeri } from '../defter/veri-defter.js';
import { YONTEMLER, yontemSecenekleri } from '../defter/kaydet-hesap.js';
import { TUR_AD } from '../muhatap.js';
import { gelirDuzenleAc } from '../defter/gelir-gir.js';
import { harcamaGirAc } from '../defter/harcama-gir.js';

const yontemAd = (y) => YONTEMLER[y] || ODEME_SEKLI_AD[y] || y;

/** k: cari kisi karti ({muhatapId, ad}); kapat: ayrinti penceresini kapatir; yenile: ekrani yeniler. */
export async function kisiDuzenleAc(k, kapat, yenile) {
  const kisi = (await veriOrtak.muhatapListele()).find((m) => m.id === k.muhatapId);
  const ad = el('input', { type: 'text', value: k.ad });
  const tur = el('select', {}, Object.entries(TUR_AD).map(([t, v]) => el('option', { value: t }, v)));
  tur.value = kisi?.tur || 'diger';
  iletisim('Kişiyi düzenle', el('div', {}, alan('Ad', ad), alan('Tür', tur)), [
    { ad: 'Vazgeç' },
    { ad: 'Kaydet', tur: 'birincil', tikla: async () => {
      if (!ad.value.trim()) throw new Error('Kişinin adını yaz.');
      await veriOrtak.muhatapGuncelle(k.muhatapId, { ad: ad.value.trim(), tur: tur.value });
      kapat(); bildirim('Kaydedildi.'); await yenile();
    } },
  ]);
}

/** h: hareket satiri ({islem_no}). Pesin harcama "Harcama gir" ile duzenlenir (harcamaGirAc); digerleri tarih, sekil, not (ve tek satirsa tutar). */
export async function islemDuzenleAc(h, kapat, yenile) {
  if (h.kaynak === 'gelir') return gelirDuzenle(h, kapat, yenile);
  let i;
  try { i = await defterVeri.islemGetir(h.islem_no); } catch (e) { bildirim(e.message || 'İşlem açılamadı.', 'hata'); return; }
  if (i.tur === 'pesin') { kapat(); try { await harcamaGirAc({ islemNo: h.islem_no }, yenile); } catch (e) { bildirim(e.message || 'Harcama açılamadı.', 'hata'); } return; }
  const tarih = el('input', { type: 'date', value: i.tarih });
  const sekil = el('select', {}, yontemSecenekleri(i.satirlar.map((s) => s.kaynak), i.yontem).map((y) => el('option', { value: y }, yontemAd(y))));
  sekil.value = i.yontem;
  const not = el('input', { type: 'text', value: i.not ?? '' });
  const tek = i.satirlar.length === 1; // urunle kira odemesinin de tutari TL; tek satirsa duzeltilebilir
  const tutar = tek ? el('input', { type: 'number', step: '0.01', min: '0', value: i.satirlar[0].tutar }) : null;
  iletisim(i.yon === 'giris' ? 'Tahsilatı düzenle' : 'Ödemeyi düzenle', el('div', {},
    el('div', { class: 'iki-sutun' }, alan('Tarih', tarih), alan('Ödeme şekli', sekil)), alan('Not', not),
    tek ? alan('Tutar (TL)', tutar) : el('p', { class: 'ipucu' }, 'Bu işlem birden çok kalemi kapatıyor; tutarını değiştirmek için iptal edip yeniden gir.')), [
    { ad: 'Vazgeç' },
    { ad: 'Kaydet', tur: 'birincil', tikla: async () => {
      if (!tarih.value) throw new Error('Tarih gerekli.');
      const t = { tarih: tarih.value, yontem: sekil.value, not: not.value.trim() || null };
      if (tek) { if (!(Number(tutar.value) > 0)) throw new Error('Tutar sıfırdan büyük olmalı.'); t.tutar = Number(tutar.value); }
      await defterVeri.islemDuzelt(h.islem_no, t);
      kapat(); bildirim('Kaydedildi.'); await yenile();
    } },
  ]);
}

/** Gelir (destek, diger gelir) satiri: gelir formu acilir. h.kaynak_id = gelir no, h.sezon_id = sezonu. */
async function gelirDuzenle(h, kapat, yenile) {
  let g;
  try { g = (await defterVeri.gelirleriListele(h.sezon_id)).find((x) => x.id === Number(h.kaynak_id)); }
  catch (e) { bildirim(e.message || 'Gelir açılamadı.', 'hata'); return; }
  if (!g) { bildirim('Gelir bulunamadı.', 'hata'); return; }
  kapat();
  await gelirDuzenleAc(g, yenile);
}
