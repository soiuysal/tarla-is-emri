// Ana sayfa mock hesabi: 032_ana_sayfa.sql'in V2 kurallari MOCK_DEPO uzerinde (harcama kaynaklari, odenen payi, yaklasanlar).
import { MOCK_DEPO as S, mockAlimOzeti } from '../veri-mock.js';
import { mockYukumlulukler } from '../defter/veri-defter-mock.js';
import { anaKalemi } from '../defter/veri-harcama-mock.js';

const yuvarla = (n) => Math.round(n * 100) / 100;
const gunFarki = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const gunEkle = (iso, n) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
const topla = (liste) => liste.reduce((t, x) => t + x, 0);
const aktifOdenen = (liste) => topla(liste.filter((o) => !o.iptal).map((o) => o.tutar));

/** Harcama satirlari: {ana_kalem, tutar, odenen}. */
function harcamaSatirlari(sezon) {
  const r = [];
  for (const a of S.alimlar.filter((x) => !x.iptal && (x.sezon_id ?? 1) === sezon.id)) {
    const o = mockAlimOzeti(a), kalemler = S.kalemler.filter((k) => k.alim_id === a.id), taban = o.kalem_toplami + o.vade_faizi, odenen = o.odenen, urunle = a.odeme_sekli === 'urunle';
    for (const k of kalemler) r.push({ ana_kalem: anaKalemi(k.kategori_id), tutar: k.tutar, odenen: taban > 0 ? odenen * k.tutar / taban : 0, urunle });
    if (o.vade_faizi > 0 && o.kalem_toplami > 0) {
      for (const k of kalemler) {
        const pay = o.vade_faizi * k.tutar / o.kalem_toplami;
        r.push({ ana_kalem: anaKalemi(k.kategori_id) === 'Yatırım' ? 'Yatırım' : 'Faiz ve banka', tutar: pay, odenen: taban > 0 ? odenen * pay / taban : 0, urunle });
      }
    }
  }
  for (const k of S.kira.filter((x) => x.anlasilan_tutar > 0 && (x.sezon_id ?? 1) === sezon.id)) r.push({ ana_kalem: 'Kira', tutar: k.anlasilan_tutar, odenen: Math.min(k.anlasilan_tutar, aktifOdenen(k.odemeler)) });
  for (const k of S.krediler.filter((x) => !x.iptal && x.kullanim_tarihi >= sezon.baslangic && x.kullanim_tarihi <= sezon.bitis)) {
    const faiz = k.vade_tarihi ? yuvarla(k.tutar * k.faiz_yillik_yuzde / 100 * gunFarki(k.kullanim_tarihi, k.vade_tarihi) / 365) : 0;
    const maliyet = faiz + (k.masraf_tutari || 0);
    if (maliyet > 0) r.push({ ana_kalem: 'Faiz ve banka', tutar: maliyet, odenen: Math.max(0, Math.min(maliyet, aktifOdenen(S.krediOdemeleri.filter((o) => o.kredi_id === k.id)) - k.tutar)) });
  }
  return r;
}

export function anaSayfaHesapla(sezonId, bugun) {
  const sezon = S.sezonlar.find((s) => s.id === sezonId);
  const gruplar = new Map();
  for (const s of sezon ? harcamaSatirlari(sezon) : []) {
    const g = gruplar.get(s.ana_kalem) || { tutar: 0, odenen: 0, odenecek: 0 };
    g.tutar += s.tutar; g.odenen += s.odenen; if (!s.urunle) g.odenecek += s.tutar - s.odenen; // urunle alim TL borc sayilmaz (032)
    gruplar.set(s.ana_kalem, g);
  }
  const yatirimDisi = [...gruplar].filter(([ad]) => ad !== 'Yatırım');
  const toplam = topla(yatirimDisi.map(([, g]) => g.tutar)), odenen = topla(yatirimDisi.map(([, g]) => g.odenen)), odenecek = topla(yatirimDisi.map(([, g]) => g.odenecek));
  const acik = mockYukumlulukler(bugun).filter((y) => y.birim === 'TL' && y.kalan > 0);
  const yakin = acik.filter((y) => y.vade_tarihi && y.vade_tarihi <= gunEkle(bugun, 30))
    .sort((a, b) => a.vade_tarihi.localeCompare(b.vade_tarihi) || a.kod.localeCompare(b.kod))
    .map((y) => ({ kod: y.kod, kaynak: y.kaynak, muhatap_id: y.muhatap_id, muhatap_ad: y.muhatap_ad, aciklama: y.aciklama, vade_tarihi: y.vade_tarihi, kalan: y.kalan, gecikti: y.vade_tarihi < bugun, yon: y.yon }));
  const yaz = ({ yon, ...satir }) => satir;
  return {
    harcama: { toplam: yuvarla(toplam), odenen: yuvarla(odenen), odenecek: yuvarla(odenecek), yatirim: yuvarla(gruplar.get('Yatırım')?.tutar ?? 0),
      kalemler: yatirimDisi.filter(([, g]) => g.tutar > 0).map(([ana_kalem, g]) => ({ ana_kalem, tutar: yuvarla(g.tutar) }))
        .sort((a, b) => b.tutar - a.tutar || a.ana_kalem.localeCompare(b.ana_kalem, 'tr')) },
    odemeler: yakin.filter((y) => y.yon === 'borc').map(yaz),
    alacaklar: yakin.filter((y) => y.yon === 'alacak').map(yaz),
    tarihsiz: { borc: acik.filter((y) => y.yon === 'borc' && !y.vade_tarihi).length, alacak: acik.filter((y) => y.yon === 'alacak' && !y.vade_tarihi).length },
  };
}
