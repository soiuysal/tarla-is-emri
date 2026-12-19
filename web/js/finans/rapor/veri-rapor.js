// Rapor verisi: rapor_* SQL fonksiyonlari (026). Yalniz defter_hareketleri ve yukumlulukler okunur.
// Mock modu (yalniz localhost ve ?mock=1) ayni arayuzu sahte veriyle saglar. Sayilar Number'a cevrilir (PostgREST numeric'i metin verebilir).
import { MOCK, istemci } from '../ortak/oturum.js';

function al({ data, error }) {
  if (error) throw new Error(error.message || 'Beklenmeyen bir hata oluştu.');
  return data;
}
const db = () => istemci();
const SAYILAR = ['gelen', 'giden', 'beklenen_gelen', 'beklenen_giden', 'net', 'kumulatif', 'borc', 'alacak', 'gecikmis_borc', 'gecikmis_alacak', 'tutar', 'kalan', 'adet', 'gecikmis_adet'];
const sayilastir = (liste) => liste.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, SAYILAR.includes(k) && v !== null ? Number(v) : v])));
const sayi = (v) => (v === null || v === undefined ? v : Number(v));
const satirSayilari = (liste) => (liste || []).map((r) => ({ ...r, kalan: sayi(r.kalan) }));
const tarih = (bugun) => bugun ?? null; // null: sunucu Istanbul bugununu kullanir

const gercek = {
  async nakitAylik(sezonId, bugun) {
    return sayilastir(al(await db().rpc('rapor_nakit_aylik', { p_sezon_id: sezonId, p_bugun: tarih(bugun) })));
  },
  async cari(bugun) {
    return sayilastir(al(await db().rpc('rapor_cari', { p_bugun: tarih(bugun) })));
  },
  /** yon: 'borc' | 'alacak'. Her zaman bes kova. */
  async yaslandirma(yon, bugun) {
    return sayilastir(al(await db().rpc('rapor_yaslandirma', { p_yon: yon, p_bugun: tarih(bugun) })));
  },
  /** rapor_ana_sayfa (032): ana sayfanin tek cagrilik verisi. Tutarlar Number'a cevrilir. */
  async anaSayfa(sezonId, bugun) {
    const r = al(await db().rpc('rapor_ana_sayfa', { p_sezon_id: sezonId, p_bugun: tarih(bugun) }));
    const h = r.harcama;
    return {
      harcama: { toplam: sayi(h.toplam), odenen: sayi(h.odenen), odenecek: sayi(h.odenecek), yatirim: sayi(h.yatirim),
        kalemler: (h.kalemler || []).map((k) => ({ ...k, tutar: sayi(k.tutar) })) },
      odemeler: satirSayilari(r.odemeler), alacaklar: satirSayilari(r.alacaklar),
      tarihsiz: { borc: sayi(r.tarihsiz?.borc ?? 0), alacak: sayi(r.tarihsiz?.alacak ?? 0) }, son_yedek: r.son_yedek ?? null,
    };
  },
  async panelOzeti(bugun) {
    return sayilastir(al(await db().rpc('rapor_panel_ozeti', { p_bugun: tarih(bugun) })));
  },
};

export const raporVeri = MOCK ? (await import('./veri-rapor-mock.js')).raporVeri : gercek;
