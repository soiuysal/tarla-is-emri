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
  async panelOzeti(bugun) {
    return sayilastir(al(await db().rpc('rapor_panel_ozeti', { p_bugun: tarih(bugun) })));
  },
};

export const raporVeri = MOCK ? (await import('./veri-rapor-mock.js')).raporVeri : gercek;
