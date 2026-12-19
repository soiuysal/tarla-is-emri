// "Harcama gir" ekraninin saf hesaplari: taslak, dogrulama, onerme, fiyat gecmisi, kalem arama.
// Tarayici ve Node'da calisir. Sunucu karsiligi: harcama_kaydet (migration 030).
import { taslagiDogrula, kalemTutariHesapla, VADE_GEREKLI_MESAJI } from '../alim-taslagi.js';
import { Bicim } from '../ortak/bicim.js';

export const ODEME_SECENEKLERI = [
  { kod: 'pesin', ad: 'Peşin' },
  { kod: 'vadeli', ad: 'Vadeli' },
  { kod: 'kart', ad: 'Kartla (hasada kadar faizsiz)' },
  { kod: 'kooperatif', ad: 'Kooperatif hesabından' },
  { kod: 'urunle', ad: 'Ürünle' },
];

/** Hasat vadesi: sezonun bitis yilinin 15 Temmuz'u. */
export function hasatVadesi(sezon) {
  return `${String(sezon.bitis).slice(0, 4)}-07-15`;
}

export function vadeSecenekleri(tarih, sezon) {
  return [
    { kod: '1', ad: '1 ay', tarih: Bicim.ayEkle(tarih, 1) },
    { kod: '3', ad: '3 ay', tarih: Bicim.ayEkle(tarih, 3) },
    { kod: 'hasat', ad: 'Hasatta (15 Temmuz)', tarih: hasatVadesi(sezon) },
    { kod: 'tarih', ad: 'Tarih seç' },
  ];
}

const bosDegil = (v) => (v === undefined || v === '' ? null : v);

/** Form durumu -> harcama_kaydet taslagi (anahtarlar alim_kaydet ile ayni). */
export function harcamaTaslagi(f) {
  const t = {
    tarih: f.tarih,
    muhatap_id: bosDegil(f.muhatap_id) ?? null,
    odeme_sekli: 'vadeli',
    vade_tarihi: bosDegil(f.vade_tarihi) ?? null,
    faiz_yillik_yuzde: Number(f.faiz_yillik_yuzde) || 0,
    not: bosDegil(f.not) ?? null,
    kalemler: f.kalemler || [],
  };
  if (f.odeme === 'pesin') {
    t.odeme_sekli = 'nakit';
    t.vade_tarihi = null;
    t.faiz_yillik_yuzde = 0;
    t.pesin = { yontem: f.yontem };
  } else if (f.odeme === 'kart' || f.odeme === 'kooperatif') {
    t.odeme_kanali = f.odeme;
    t.alacakli_id = bosDegil(f.alacakli_id) ?? null;
    t.faiz_yillik_yuzde = 0;
  } else if (f.odeme === 'urunle') {
    t.odeme_sekli = 'urunle';
    t.vade_tarihi = null;
    t.faiz_yillik_yuzde = 0;
    t.urun_borcu_adi = bosDegil(f.urun_borcu_adi) ?? null;
    t.urun_borcu_kg = bosDegil(f.urun_borcu_kg) ?? null;
  }
  return t;
}

export function harcamaDogrula(taslak, kategoriler = []) {
  const r = taslagiDogrula(taslak, kategoriler);
  const hatalar = r.hatalar.filter((h) => h !== VADE_GEREKLI_MESAJI);
  const ekle = (m) => { if (!hatalar.includes(m)) hatalar.push(m); };
  if (taslak.odeme_kanali === 'kart' && !taslak.alacakli_id) ekle('Kartın bankasını seç.');
  if (taslak.odeme_kanali === 'kooperatif' && !taslak.alacakli_id) ekle('Kooperatifi seç.');
  if (taslak.odeme_sekli === 'vadeli' && !taslak.vade_tarihi) ekle('Vade tarihini seç.');
  if (taslak.odeme_sekli === 'urunle') {
    if (!(Number(taslak.urun_borcu_kg) > 0)) ekle('Ürün miktarını (kg) gir.');
    if (!String(taslak.urun_borcu_adi ?? '').trim()) ekle('Hangi ürünle ödeneceğini seç.');
  }
  if (taslak.pesin && !taslak.pesin.yontem) ekle('Ödeme şeklini seç.');
  return { gecerli: hatalar.length === 0, hatalar };
}

/** tutar / miktar, 2 hane; bos ya da 0 ise null. */
export function birimFiyat(tutar, miktar) {
  const t = tutar === '' || tutar == null ? null : Number(tutar);
  const m = miktar === '' || miktar == null ? null : Number(miktar);
  if (!t || !m || !Number.isFinite(t) || !Number.isFinite(m)) return null;
  return kalemTutariHesapla(1, t / m);
}

export function oncekiFiyatMetni(sonFiyatlar) {
  const s = sonFiyatlar && sonFiyatlar[0];
  if (!s) return null;
  const parcalar = [Bicim.tarihStr(s.tarih)];
  if (s.muhatap_ad) parcalar.push(s.muhatap_ad);
  parcalar.push(`${Bicim.paraStr(s.birim_fiyat)}${s.birim ? ' / ' + s.birim : ''}`);
  return `geçen sefer: ${parcalar.join(' · ')}`;
}

export function kalemOnerisi(girdi) {
  const s = girdi.son_fiyatlar && girdi.son_fiyatlar[0];
  if (s) return { birim: s.birim ?? girdi.birim, paket_boyu: s.paket_boyu, birim_fiyat: s.birim_fiyat, muhatap_id: s.muhatap_id };
  return { birim: girdi.birim, paket_boyu: girdi.ambalaj_miktari ?? null };
}

const HARF = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' };
const katla = (s) => String(s ?? '').trim().toLocaleLowerCase('tr').replace(/[çğıöşü]/g, (c) => HARF[c]);

/** Girdiler ve kategorilerde ara (buyuk/kucuk ve Turkce harf duyarsiz, "icerir"). Tam eslesme once; en sonda "yeni". */
export function kalemAra(metin, girdiler = [], kategoriler = []) {
  const ad = String(metin ?? '').trim();
  const q = katla(ad);
  if (!q) return [];
  const adaylar = [
    ...girdiler.map((g) => ({ tur: 'girdi', id: g.id, ad: g.ad, ana_kalem: g.ana_kalem })),
    ...kategoriler.map((c) => ({ tur: 'kategori', id: c.id, ad: c.ad, ana_kalem: c.ana_kalem })),
  ];
  const tam = [], icerir = [];
  for (const a of adaylar) {
    const n = katla(a.ad);
    if (n === q) tam.push(a); else if (n.includes(q)) icerir.push(a);
  }
  const sonuc = [...tam, ...icerir];
  if (!tam.length) sonuc.push({ tur: 'yeni', ad });
  return sonuc;
}

export function stokluVarsayilan(anaKalem) {
  return ['Tohum', 'Gübre', 'İlaç', 'Mazot'].includes(anaKalem);
}
