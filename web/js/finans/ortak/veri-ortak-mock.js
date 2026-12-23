// Sahte ortak veri (yalniz localhost ve ?mock=1): veri-ortak.js ile ayni imza, veri-mock.js'in deposunu okur.
import { MOCK_DEPO as S } from '../veri-mock.js';

export const veriOrtak = {
  async sezonlariListele() { return structuredClone(S.sezonlar).sort((a, b) => b.baslangic.localeCompare(a.baslangic)); },
  async sezonGaranti(tarih) {
    if (!tarih) throw new Error('Sezon için tarih gerekli.');
    if (tarih >= S.sezonlar.find((s) => s.id === 1).baslangic) return 1; // ornek veri hep 1. sezonda
    const yil = Number(tarih.slice(0, 4)) - (Number(tarih.slice(5, 7)) >= 9 ? 0 : 1), ad = `${yil}-${yil + 1}`;
    let s = S.sezonlar.find((x) => x.ad === ad);
    if (!s) { s = { id: ++S.sonId, ad, baslangic: `${yil}-09-01`, bitis: `${yil + 1}-08-31` }; S.sezonlar.push(s); }
    return s.id;
  },
  async muhatapListele() { return structuredClone(S.muhataplar).sort((a, b) => a.ad.localeCompare(b.ad, 'tr')); },
  async muhatapEkle(ad, tur) { const m = { id: ++S.sonId, ad, tur }; S.muhataplar.push(m); return { ...m }; },
  async muhatapGuncelle(id, { ad, tur }) { Object.assign(S.muhataplar.find((m) => m.id === id), { ad, tur }); },
  async sonYedek() { return new Date(Date.now() - 3 * 3600 * 1000).toISOString(); },
};
