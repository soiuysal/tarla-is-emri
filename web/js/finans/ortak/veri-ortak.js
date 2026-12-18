// Ortak veri: sezonlar, muhataplar, kategoriler, mahsuller, son yedek. Tum alt kapilarin paylastigi okumalar.
// Mock modu (yalniz localhost ve ?mock=1) ayni arayuzu sahte veriyle saglar.
import { MOCK, istemci } from './oturum.js';

function al({ data, error }) {
  if (error) throw new Error(error.message || 'Beklenmeyen bir hata oluştu.');
  return data;
}
const db = () => istemci();

const gercek = {
  async sezonlariListele() {
    return al(await db().from('sezonlar').select('id, ad, baslangic, bitis').order('baslangic', { ascending: false }));
  },
  async sezonGaranti(tarih) {
    if (!tarih) throw new Error('Sezon için tarih gerekli.');
    return al(await db().rpc('sezon_garanti', { p_tarih: tarih }));
  },
  async muhatapListele() {
    return al(await db().from('muhataplar').select('id, ad, tur').order('ad'));
  },
  async muhatapEkle(ad, tur) {
    return al(await db().from('muhataplar').insert({ ad, tur }).select('id, ad, tur').single());
  },
  async muhatapGuncelle(id, { ad, tur }) {
    al(await db().from('muhataplar').update({ ad, tur }).eq('id', id));
  },
  async kategorileriListele() {
    return al(await db().from('gider_kategorileri').select('id, ad, ust_kategori, personel_mi, maliyete_girer').eq('aktif', true).order('ad'));
  },
  /** Ekili mahsullerin tekil, sirali listesi (mahsul_alanlari gorunumunden). */
  async mahsulleriListele() {
    const satirlar = al(await db().from('mahsul_alanlari').select('mahsul'));
    return [...new Set(satirlar.map((s) => s.mahsul).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
  },
  async sonYedek() {
    const r = al(await db().from('ayarlar').select('deger').eq('anahtar', 'son_yedek_zamani'));
    return r[0]?.deger ?? null;
  },
};

export const veriOrtak = MOCK ? (await import('./veri-ortak-mock.js')).veriOrtak : gercek;
