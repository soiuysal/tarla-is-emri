// Defter verisi: yukumlulukler ve defter_hareketleri gorunumleri + odeme/iptal fonksiyonlari.
// Mock modu (yalniz localhost ve ?mock=1) ayni arayuzu sahte veriyle saglar.
import { MOCK, istemci } from '../ortak/oturum.js';

function al({ data, error }) {
  if (error) throw new Error(error.message || 'Beklenmeyen bir hata oluştu.');
  return data;
}
const db = () => istemci();

const gercek = {
  /** yon: 'borc' | 'alacak' (gorunumun yon sutunu). Vadesi en eski olan basta, vadesizler sonda. */
  async yukumlulukler({ muhatapId, yon, sadeceAcik = true } = {}) {
    let q = db().from('yukumlulukler').select('*');
    if (muhatapId) q = q.eq('muhatap_id', muhatapId);
    if (yon) q = q.eq('yon', yon);
    if (sadeceAcik) q = q.gt('kalan', 0);
    return al(await q.order('vade_tarihi', { ascending: true, nullsFirst: false }).order('kod'));
  },
  async hareketler({ muhatapId } = {}) {
    let q = db().from('defter_hareketleri').select('*').eq('durum', 'gerceklesen');
    if (muhatapId) q = q.eq('muhatap_id', muhatapId);
    return al(await q.order('tarih', { ascending: false }));
  },
  async odemeKaydet(taslak) {
    return al(await db().rpc('odeme_kaydet', { p_taslak: taslak }));
  },
  async pesinHarcamaKaydet(taslak) {
    return al(await db().rpc('pesin_harcama_kaydet', { p_taslak: taslak }));
  },
  /** {tur: 'pesin'|'odeme', yon, tarih, yontem, not, satirlar: [{kaynak, kaynak_id, tutar}], pesin} (islem_getir). */
  async islemGetir(islemNo) {
    return al(await db().rpc('islem_getir', { p_islem_no: islemNo }));
  },
  /** taslak: {tarih, yontem, not, tutar?}. `not` anahtari varsa (null bile) notu ezer; yoksa korur. */
  async islemDuzelt(islemNo, taslak) {
    return al(await db().rpc('islem_duzelt', { p_islem_no: islemNo, p_taslak: taslak }));
  },
  async pesinHarcamaDuzelt(islemNo, taslak) {
    return al(await db().rpc('pesin_harcama_duzelt', { p_islem_no: islemNo, p_taslak: taslak }));
  },
  async islemIptal(islemNo) {
    return al(await db().rpc('islem_iptal', { p_islem_no: islemNo }));
  },
};

export const defterVeri = MOCK ? (await import('./veri-defter-mock.js')).defterVeri : gercek;
