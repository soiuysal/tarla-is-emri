// Turkce bicimlendirme yardimcilari (para, sayi, tarih). DOM'a bagli degil: Node testlerinde de calisir.

function sayiyaCevir(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function binlikle(tamKisim) {
  return tamKisim.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function turkceSayi(n, hane) {
  const eksi = n < 0 && Number(Math.abs(n).toFixed(hane)) !== 0;
  const [tam, ondalik] = Math.abs(n).toFixed(hane).split('.');
  return (eksi ? '-' : '') + binlikle(tam) + (ondalik ? ',' + ondalik : '');
}

const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

export const Bicim = {
  /** 1234.5 -> "1.234,50 TL"; bos/gecersiz -> "-" */
  paraStr(v) {
    const n = sayiyaCevir(v);
    return n === null ? '-' : turkceSayi(n, 2) + ' TL';
  },

  /** 758.7 -> "758,7" (varsayilan 1 hane) */
  sayiStr(v, hane = 1) {
    const n = sayiyaCevir(v);
    return n === null ? '-' : turkceSayi(n, hane);
  },

  /** "2026-12-06" (ya da ISO zaman) -> "06.12.2026" */
  tarihStr(iso) {
    if (!iso) return '-';
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso));
    return m ? `${m[3]}.${m[2]}.${m[1]}` : '-';
  },

  /** "1.234,50" -> 1234.5; bos/gecersiz -> null */
  sayiyiOku(metin) {
    if (metin === null || metin === undefined) return null;
    const s = String(metin).trim();
    if (s === '') return null;
    const temiz = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
    const n = Number(temiz);
    return Number.isFinite(n) ? n : null;
  },

  /** "2027-01-31" + 1 ay -> "2027-02-28" (ay sonuna sikistirir); bos/gecersiz -> "" */
  ayEkle(iso, ay) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
    if (!m) return '';
    const toplamAy = Number(m[1]) * 12 + (Number(m[2]) - 1) + Number(ay);
    const yil = Math.floor(toplamAy / 12), ayNo = toplamAy % 12;
    const sonGun = new Date(Date.UTC(yil, ayNo + 1, 0)).getUTCDate();
    const gun = Math.min(Number(m[3]), sonGun);
    return `${String(yil).padStart(4, '0')}-${String(ayNo + 1).padStart(2, '0')}-${String(gun).padStart(2, '0')}`;
  },

  /** "2026-11-01" -> "Kasım 2026"; bos/gecersiz -> "-" */
  ayStr(iso) {
    const m = /^(\d{4})-(\d{2})/.exec(String(iso ?? ''));
    const ad = m && AYLAR[Number(m[2]) - 1];
    return ad ? `${ad} ${m[1]}` : '-';
  },

  /** Bugun, Europe/Istanbul takviminde, "YYYY-AA-GG" */
  bugunIso() {
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date());
  },
};
