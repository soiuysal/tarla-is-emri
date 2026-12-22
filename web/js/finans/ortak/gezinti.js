// Finans gezintisi (saf, DOM yok): Paneller kutulari, ekranin paneli ve sol ust "geri" baglantisinin hedefi.
// Kural (Iso, 2026-12-21): geri bir ust ekrana gider; finanstan yalniz Ozet cikar.

const panel = (kod, ad, not, ekranlar) => ({ kod, ad, not, ikon: 'ik-' + kod, ekranlar });

export const PANELLER = [
  panel('harcama', 'Harcama', 'Alımlar ve fiyat geçmişi', [{ kod: 'harcama', ad: 'Harcamalar' }, { kod: 'kalemler', ad: 'Kalemler' }]),
  panel('satislar', 'Gelir', 'Satışlar ve destekler', [{ kod: 'satislar', ad: 'Satışlar' }, { kod: 'gelirler', ad: 'Gelirler' }]),
  panel('kira', 'Kira', 'Sözleşmeler ve ödemeler', [{ kod: 'kira', ad: 'Kira' }]),
  panel('envanter', 'Stok', 'Depoda ne var', [{ kod: 'envanter', ad: 'Envanter' }]),
  panel('krediler', 'Kredi', 'Krediler ve taksitler', [{ kod: 'krediler', ad: 'Krediler' }]),
  panel('cari', 'Borç-alacak', 'Kime borç, kimden alacak', [{ kod: 'cari', ad: 'Cari' }, { kod: 'nakit', ad: 'Nakit' }]),
  panel('maliyet', 'Kâr-zarar', 'Ürün başına maliyet', [{ kod: 'maliyet', ad: 'Maliyet' }]),
];

/** Ekranin bulundugu panel; panel ekrani degilse null. */
export function panelBul(ekranKod) {
  return PANELLER.find((p) => p.ekranlar.some((e) => e.kod === ekranKod)) || null;
}

/** Yeni ekranin "ust"u: Ozetten acildiysa 'ana', ayni panel icinde gecildiyse eskisi korunur, yoksa 'paneller'. */
export function ustEkranSec(yeni, eski, eskiUst) {
  const p = panelBul(yeni);
  if (!p) return null;
  if (eski && panelBul(eski) === p && eskiUst) return eskiUst;
  return eski === 'ana' ? 'ana' : 'paneller';
}

const OZET = { href: '#ana', ad: 'Özet ekranına dön' };

/** Sol ustteki geri tusu (yalniz simge): { href, ad }; ad ekran okuyucu ve ipucu icindir. */
export function geriHedefi(kod, ust) {
  if (kod === 'ana') return { href: 'index.html', ad: 'Fieldmate ana ekranına dön' };
  if (kod === 'paneller' || ust === 'ana') return OZET;
  return { href: '#paneller', ad: 'Paneller ekranına dön' };
}
