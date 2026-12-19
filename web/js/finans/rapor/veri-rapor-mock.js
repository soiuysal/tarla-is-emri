// Sahte rapor verisi (yalniz localhost ve ?mock=1): veri-rapor.js ile ayni imza. 026'daki kurallari mockHareketler /
// mockYukumlulukler uzerinde uygular (nakit = gerceklesen TL, urunle/mahsup haric; beklenen = acik TL, vade varsa).
import { mockHareketler, mockYukumlulukler } from '../defter/veri-defter-mock.js';
import { veriOrtak } from '../ortak/veri-ortak-mock.js';
import { Bicim } from '../ortak/bicim.js';
import { anaSayfaHesapla } from './ana-sayfa-mock.js';

const yuvarla = (v) => Math.round(v * 100) / 100;
const topla = (liste, f) => yuvarla(liste.reduce((t, r) => t + f(r), 0));
const bugunu = (b) => b || Bicim.bugunIso();
const ayBasi = (iso) => String(iso).slice(0, 7) + '-01';
const SIRA = (birim) => (birim === 'TL' ? 0 : 1);
const tr = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'tr');

export const raporVeri = {
  async nakitAylik(sezonId, bugun) {
    const sezon = (await veriOrtak.sezonlariListele()).find((s) => s.id === sezonId);
    if (!sezon) return [];
    const b = bugunu(bugun);
    const nakit = mockHareketler().filter((h) => h.birim === 'TL' && !['urunle', 'mahsup'].includes(h.yontem || ''));
    const acik = mockYukumlulukler(b).filter((y) => y.birim === 'TL' && y.kalan > 0 && y.vade_tarihi);
    let kum = 0;
    return Array.from({ length: 12 }, (_, i) => {
      const ay = Bicim.ayEkle(ayBasi(sezon.baslangic), i);
      const buAy = (t) => ayBasi(t) === ay;
      const gelen = topla(nakit.filter((h) => h.yon === 'giris' && buAy(h.tarih)), (h) => h.miktar);
      const giden = topla(nakit.filter((h) => h.yon === 'cikis' && buAy(h.tarih)), (h) => h.miktar);
      const bekle = (yon) => topla(acik.filter((y) => y.yon === yon && buAy(y.vade_tarihi > b ? y.vade_tarihi : b)), (y) => y.kalan);
      const bg = bekle('alacak'), bb = bekle('borc'), net = yuvarla(gelen + bg - giden - bb);
      kum = yuvarla(kum + net);
      return { ay, gelen, giden, beklenen_gelen: bg, beklenen_giden: bb, net, kumulatif: kum };
    });
  },
  async cari(bugun) {
    const b = bugunu(bugun), gruplar = new Map();
    for (const y of mockYukumlulukler(b).filter((x) => x.kalan > 0)) {
      const mahsul = y.birim === 'kg' ? y.mahsul : null, anahtar = [y.muhatap_id, y.birim, mahsul].join('|');
      if (!gruplar.has(anahtar)) gruplar.set(anahtar, { muhatap_id: y.muhatap_id, muhatap_ad: y.muhatap_ad || 'Kişi seçilmemiş', birim: y.birim, mahsul, liste: [] });
      gruplar.get(anahtar).liste.push(y);
    }
    const toplam = (liste, yon, gecikmis) => topla(liste.filter((y) => y.yon === yon && (!gecikmis || (y.vade_tarihi && y.vade_tarihi < b))), (y) => y.kalan);
    return [...gruplar.values()].map((g) => ({
      muhatap_id: g.muhatap_id, muhatap_ad: g.muhatap_ad, birim: g.birim, mahsul: g.mahsul,
      borc: toplam(g.liste, 'borc'), alacak: toplam(g.liste, 'alacak'), gecikmis_borc: toplam(g.liste, 'borc', true), gecikmis_alacak: toplam(g.liste, 'alacak', true),
      en_yakin_vade: g.liste.map((y) => y.vade_tarihi).filter(Boolean).sort()[0] ?? null,
    })).sort((a, c) => tr(a.muhatap_ad, c.muhatap_ad) || SIRA(a.birim) - SIRA(c.birim) || tr(a.mahsul, c.mahsul));
  },
  async yaslandirma(yon, bugun) {
    const b = bugunu(bugun), gun = (v) => Math.round((Date.parse(v) - Date.parse(b)) / 86400000);
    const kova = (v) => (!v ? 'vadesiz' : v < b ? 'gecikmis' : gun(v) <= 14 ? '0-14 gun' : gun(v) <= 60 ? '15-60 gun' : '60+ gun');
    const liste = mockYukumlulukler(b).filter((y) => y.birim === 'TL' && y.kalan > 0 && y.yon === yon);
    return ['vadesiz', 'gecikmis', '0-14 gun', '15-60 gun', '60+ gun'].map((k) => {
      const l = liste.filter((y) => kova(y.vade_tarihi) === k);
      return { kova: k, adet: l.length, tutar: topla(l, (y) => y.kalan) };
    });
  },
  /** SQL rapor_ana_sayfa (032), V2 kurallariyla. */
  async anaSayfa(sezonId, bugun) {
    return { ...anaSayfaHesapla(sezonId, bugunu(bugun)), son_yedek: await veriOrtak.sonYedek() };
  },
  async panelOzeti(bugun) {
    const b = bugunu(bugun), gruplar = new Map();
    for (const y of mockYukumlulukler(b).filter((x) => x.kalan > 0)) {
      const mahsul = y.birim === 'kg' ? y.mahsul : null, anahtar = [y.kaynak, y.birim, mahsul].join('|');
      if (!gruplar.has(anahtar)) gruplar.set(anahtar, { kaynak: y.kaynak, birim: y.birim, mahsul, liste: [] });
      gruplar.get(anahtar).liste.push(y);
    }
    return [...gruplar.values()].map((g) => ({
      kaynak: g.kaynak, birim: g.birim, mahsul: g.mahsul, adet: g.liste.length, kalan: topla(g.liste, (y) => y.kalan),
      gecikmis_adet: g.liste.filter((y) => y.vade_tarihi && y.vade_tarihi < b).length, en_yakin_vade: g.liste.map((y) => y.vade_tarihi).filter(Boolean).sort()[0] ?? null,
    })).sort((a, c) => tr(a.kaynak, c.kaynak) || SIRA(a.birim) - SIRA(c.birim) || tr(a.mahsul, c.mahsul));
  },
};
