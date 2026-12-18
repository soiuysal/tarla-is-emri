// Sahte ortak veri (yalniz localhost ve ?mock=1): veri-ortak.js ile ayni imza, veri-mock.js'in deposunu okur.
import { MOCK_DEPO as S, KATEGORILER } from '../veri-mock.js';

export const veriOrtak = {
  async sezonlariListele() { return structuredClone(S.sezonlar); },
  async sezonGaranti(tarih) { if (!tarih) throw new Error('Sezon için tarih gerekli.'); return 1; },
  async muhatapListele() { return structuredClone(S.muhataplar).sort((a, b) => a.ad.localeCompare(b.ad, 'tr')); },
  async kategorileriListele() { return structuredClone(KATEGORILER); },
  async mahsulleriListele() {
    const adlar = S.satis.map((x) => x.mahsul);
    return [...new Set(adlar.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
  },
  async sonYedek() { return new Date(Date.now() - 3 * 3600 * 1000).toISOString(); },
};
