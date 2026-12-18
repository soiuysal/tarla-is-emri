// Durum ekraninin saf hesaplari (DOM yok): sezon toplamlari, onumuzdeki 3 ay, panel satirlari, yedek satiri.
import { Bicim } from '../ortak/bicim.js';

const n = (v) => Number(v) || 0;
const yuvarla = (v) => Math.round(v * 100) / 100;
const topla = (liste, f) => yuvarla(liste.reduce((t, r) => t + n(f(r)), 0));

/** aylar: rapor_nakit_aylik satirlari; cari: rapor_cari satirlari. ucAy = bugunun ayi ve sonraki ikisi (beklenenle). */
export function durumOzeti({ aylar, cari, bugun }) {
  const bu = String(bugun).slice(0, 7) + '-01';
  const tl = cari.filter((r) => r.birim === 'TL');
  return {
    gelen: topla(aylar, (r) => r.gelen),
    giden: topla(aylar, (r) => r.giden),
    odenecek: topla(tl, (r) => r.borc),
    alinacak: topla(tl, (r) => r.alacak),
    ucAy: aylar.filter((r) => String(r.ay) >= bu).slice(0, 3).map((r) => ({
      ay: String(r.ay), gelen: yuvarla(n(r.gelen) + n(r.beklenen_gelen)), giden: yuvarla(n(r.giden) + n(r.beklenen_giden)), kumulatif: yuvarla(n(r.kumulatif)),
    })),
  };
}

/** Kasa cizgisinin en derin noktasi: ihtiyac = en cok ne kadar eksiye dusulur (0 ise ay null). */
export function nakitOzeti(aylar) {
  let en = null;
  for (const r of aylar) if (en === null || n(r.kumulatif) < n(en.kumulatif)) en = r;
  const ihtiyac = en ? Math.max(0, -yuvarla(n(en.kumulatif))) : 0;
  return { ihtiyac, enSikisikAy: ihtiyac > 0 ? String(en.ay) : null };
}

/** rapor_panel_ozeti satiri -> ekranda tek cumle ve dokununca gidilecek panel. */
export function panelSatiri(r) {
  const para = Bicim.paraStr(r.kalan), vade = r.en_yakin_vade ? Bicim.tarihStr(r.en_yakin_vade) : null;
  switch (r.kaynak) {
    case 'alim':
      if (r.birim === 'kg') return { metin: `Alımlar: ${Bicim.sayiStr(r.kalan, 0)} kg ${r.mahsul} ürünle ödenecek`, hedef: 'alimlar' };
      return { metin: `Alımlar: ${r.adet} borç ödenmeyi bekliyor (${para})` + (r.gecikmis_adet > 0 ? `, ${r.gecikmis_adet} gecikmiş` : ''), hedef: 'alimlar' };
    case 'kira': return { metin: `Kira: ${r.adet} sözleşmede ${para} ödenecek`, hedef: 'kira' };
    case 'kredi': return { metin: `Kredi: ${para} geri ödenecek` + (vade ? `, en yakın vade ${vade}` : ''), hedef: 'krediler' };
    case 'satis': return { metin: `Satış: ${para} tahsil edilecek` + (vade ? `, en yakın ${vade}` : ''), hedef: 'satislar' };
    default: return { metin: `${r.kaynak}: ${para}`, hedef: 'paneller' };
  }
}

/** Yedek 48 saatten eskiyse uyari (yedek gunluk, 9.5). */
export function yedekSatiri(sonYedekIso, simdiMs) {
  if (!sonYedekIso) return { metin: 'Henüz yedek alınmamış.', uyari: true };
  const saat = Math.max(0, (simdiMs - Date.parse(sonYedekIso)) / 3600000);
  if (saat > 48) return { metin: `Son yedek ${Math.floor(saat / 24)} gün önce alındı. Yedek betiğini kontrol et.`, uyari: true };
  return { metin: `Son yedek: ${Math.round(saat)} saat önce.`, uyari: false };
}

/**
 * Nakit listesi: acik TL kalemler. sezon = { baslangic, bitis } ISO. Doner { tarihli, tarihsiz }.
 * tarihli: etkin tarih (vade < bugun ? bugun : vade) sezon icinde olanlar; gecikmisler basta (sonra vade, kod); her satira `gecikti` ve `etkin` eklenir.
 * tarihsiz: vadesiz TL kalemler (sezondan bagimsiz). kg kalemler ve kalan <= 0 olanlar listelenmez (026 ay kurali ile ayni).
 */
export function nakitListesi(yukumlulukler, sezon, bugun) {
  const acik = yukumlulukler.filter((y) => y.birim === 'TL' && n(y.kalan) > 0);
  const tarihli = acik.filter((y) => y.vade_tarihi).map((y) => {
    const gecikti = String(y.vade_tarihi) < bugun;
    return { ...y, gecikti, etkin: gecikti ? bugun : String(y.vade_tarihi) };
  }).filter((y) => y.etkin >= sezon.baslangic && y.etkin <= sezon.bitis)
    .sort((a, b) => a.etkin.localeCompare(b.etkin) || Number(b.gecikti) - Number(a.gecikti) || String(a.vade_tarihi).localeCompare(String(b.vade_tarihi)) || String(a.kod).localeCompare(String(b.kod)));
  return { tarihli, tarihsiz: acik.filter((y) => !y.vade_tarihi).sort((a, b) => String(a.kod).localeCompare(String(b.kod))) };
}
