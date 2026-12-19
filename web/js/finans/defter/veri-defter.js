// Defter verisi: yukumlulukler ve defter_hareketleri gorunumleri + odeme/iptal fonksiyonlari.
// Mock modu (yalniz localhost ve ?mock=1) ayni arayuzu sahte veriyle saglar.
import { MOCK, istemci } from '../ortak/oturum.js';

function al({ data, error }) {
  if (error) throw new Error(error.message || 'Beklenmeyen bir hata oluştu.');
  return data;
}
const db = () => istemci();
const gelirSatiri = (g) => ({ tur: g.tur, alt_tur: g.alt_tur ?? null, sezon_id: g.sezon_id, tarih: g.tarih, tutar: g.tutar,
  muhatap_id: g.muhatap_id ?? null, aciklama: g.aciklama ?? null, yontem: g.yontem });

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

  /** harcama_formu_verisi (030): girdiler (son 3 fiyat), kategoriler, kisiler, mahsuller, kisi basina son kosullar. */
  async harcamaFormuVerisi() {
    return al(await db().rpc('harcama_formu_verisi'));
  },
  /** taslak: alim_kaydet taslagi + {pesin: {yontem}} | {odeme_kanali, alacakli_id}. Alim no doner. */
  async harcamaKaydet(taslak) {
    return Number(al(await db().rpc('harcama_kaydet', { p_taslak: taslak })));
  },
  async harcamaDuzelt(alimId, taslak) {
    return Number(al(await db().rpc('harcama_duzelt', { p_alim_id: alimId, p_taslak: taslak })));
  },
  /** Duzenlemede pasif girdiler (harcama_formu_verisi yalniz aktifleri verir). */
  async girdileriGetir(idler) {
    if (!idler?.length) return [];
    return al(await db().from('girdiler').select('id, ad, kategori, birim, stoklu, ambalaj_miktari').in('id', idler));
  },
  /** Duzenleme formunu doldurur; alimId ya da islemNo ile. */
  async harcamaGetir({ alimId = null, islemNo = null } = {}) {
    return al(await db().rpc('harcama_getir', { p_alim_id: alimId, p_islem_no: islemNo }));
  },

  /** g: {tur: 'destek'|'diger', alt_tur, sezon_id, tarih, tutar, muhatap_id, aciklama, yontem}. */
  async gelirKaydet(g) {
    const r = al(await db().from('gelirler').insert(gelirSatiri(g)).select('id, islem_no').single());
    return { id: Number(r.id), islem_no: r.islem_no };
  },
  async gelirGuncelle(id, g) {
    const r = al(await db().from('gelirler').update(gelirSatiri(g)).eq('id', id).eq('iptal', false).select('id'));
    if (!r?.length) throw new Error('Gelir bulunamadı.');
  },
  /** Iptal edilmemis gelirler, yeniden eskiye. */
  async gelirleriListele(sezonId) {
    const satirlar = al(await db().from('gelirler').select('*').eq('sezon_id', sezonId).eq('iptal', false)
      .order('tarih', { ascending: false }).order('id', { ascending: false }));
    return satirlar.map((r) => ({ ...r, tutar: Number(r.tutar) }));
  },
};

export const defterVeri = MOCK ? (await import('./veri-defter-mock.js')).defterVeri : gercek;
if (MOCK) (await import('./ornek-harcama.js')).ornekHarcamaYukle();
