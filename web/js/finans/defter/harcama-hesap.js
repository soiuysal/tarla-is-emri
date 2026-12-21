// "Harcama gir" ekraninin saf hesaplari: taslak, dogrulama, onerme, fiyat gecmisi, kalem arama.
// Tarayici ve Node'da calisir. Sunucu karsiligi: harcama_kaydet (migration 030).
import { taslagiDogrula, kalemTutariHesapla, VADE_GEREKLI_MESAJI } from '../alim-taslagi.js';
import { Bicim } from '../ortak/bicim.js';
import { birimNormal, stokMiktari, PAKET_BIRIMLERI, STOK_BIRIMLERI } from '../ortak/birim.js';

export const ODEME_SECENEKLERI = [
  { kod: 'pesin', ad: 'Peşin' },
  { kod: 'vadeli', ad: 'Vadeli' },
  { kod: 'kart', ad: 'Kartla (hasada kadar faizsiz)' },
  { kod: 'kooperatif', ad: 'Kooperatif hesabından' },
  { kod: 'urunle', ad: 'Ürünle' },
];

/** Hasat vadesi: sezonun bitis yilinin 15 Temmuz'u; alim tarihi o gunu gectiyse bir sonraki yilin 15 Temmuz'u. */
export function hasatVadesi(sezon, tarih = null) {
  const yil = Number(String(sezon.bitis).slice(0, 4)), vade = `${yil}-07-15`;
  return tarih && String(tarih) > vade ? `${yil + 1}-07-15` : vade;
}

export function vadeSecenekleri(tarih, sezon) {
  return [
    { kod: '1', ad: '1 ay', tarih: Bicim.ayEkle(tarih, 1) },
    { kod: '3', ad: '3 ay', tarih: Bicim.ayEkle(tarih, 3) },
    { kod: 'hasat', ad: 'Hasatta (15 Temmuz)', tarih: hasatVadesi(sezon, tarih) },
    { kod: 'tarih', ad: 'Tarih seç' },
  ];
}

const bosDegil = (v) => (v === undefined || v === '' ? null : v);

/** Form durumu -> harcama_kaydet taslagi (anahtarlar alim_kaydet ile ayni). f.eskiNakit: v1 nakit alimin duzeltmesi. */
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
    if (!f.eskiNakit) t.pesin = { yontem: f.yontem }; // eski nakit alim: pesin anahtari yok, odemeler alim_duzelt ile tasinir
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

// alim-taslagi iletileri Harcama gir ekraninin sorulariyla ("taban" ve "kategori" demeden) verilir.
export const STOK_MIKTARI_MESAJI = 'Stoğa girecek kalemin miktarını gir; çuval, bidon gibi birimde bir tanesi kaç kg ya da L, onu da yaz.';
const SADE_ILETI = {
  'Stoklu girdide taban miktar (kg/l) girilmeli.': STOK_MIKTARI_MESAJI,
  'Kategori seçilmeli.': 'Kalemin ne tür bir şey olduğunu seç.',
  'Personel seçilmeli.': 'İşçilik kaleminde kime ödendiğini seç.',
};

export function harcamaDogrula(taslak, kategoriler = []) {
  const r = taslagiDogrula(taslak, kategoriler);
  const hatalar = r.hatalar.filter((h) => h !== VADE_GEREKLI_MESAJI).map((h) => SADE_ILETI[h] ?? h);
  const ekle = (m) => { if (!hatalar.includes(m)) hatalar.push(m); };
  if ((taslak.kalemler || []).some((k) => !(Number(k.tutar) > 0))) ekle('Her kalemin tutarını gir.');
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

/** Bu kayit sirasinda (ayni "Harcama gir" ekraninda) olusturulmus girdiler arasinda ayni adli (katlanmis) olan; yoksa null. */
export function kayittaOlusanGirdi(girdiler = [], ad) {
  const q = katla(ad);
  return q ? girdiler.find((g) => g.bu_kayitta && katla(g.ad) === q) ?? null : null;
}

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

/** Tarihin sezonu: listede varsa o; yoksa Eylul-Agustos kuralindan ({baslangic, bitis}). Gecersiz tarihte bugun. */
export function tarihSezonu(tarih, sezonlar = []) {
  const t = /^\d{4}-\d{2}-\d{2}/.test(String(tarih ?? '')) ? String(tarih).slice(0, 10) : Bicim.bugunIso();
  const s = sezonlar.find((z) => z.baslangic <= t && t <= z.bitis);
  if (s) return s;
  const yil = Number(t.slice(0, 4)) - (Number(t.slice(5, 7)) >= 9 ? 0 : 1);
  return { baslangic: `${yil}-09-01`, bitis: `${yil + 1}-08-31` };
}

/** Vade secimi -> tarih ('tarih' secildiyse elle girilen). */
export function vadeTarihiBul(kod, tarih, sezon, elleTarih) {
  if (!kod) return null;
  if (kod === 'tarih') return elleTarih || null;
  return vadeSecenekleri(tarih, sezon).find((o) => o.kod === kod)?.tarih ?? null;
}

/** Kayitli vade tarihine uyan secim kodu (yoksa 'tarih'); vade yoksa null. */
export function vadeSecimi(vadeTarihi, tarih, sezon) {
  if (!vadeTarihi) return null;
  return vadeSecenekleri(tarih, sezon).find((o) => o.tarih && o.tarih === vadeTarihi)?.kod ?? 'tarih';
}

const ODEME_KODU = { nakit: 'pesin', vadeli: 'vadeli', urunle: 'urunle' };

/** Saticiyla son kullanilan kosul -> {odeme, alacakli_id}; kayit yoksa null. */
export function kosulOnerisi(sonKosullar = [], muhatapId) {
  if (muhatapId == null || muhatapId === '') return null;
  const k = sonKosullar.find((x) => Number(x.muhatap_id) === Number(muhatapId));
  if (!k) return null;
  if (k.odeme_kanali) return { odeme: k.odeme_kanali, alacakli_id: k.alacakli_id ?? null };
  return { odeme: ODEME_KODU[k.odeme_sekli] ?? 'vadeli', alacakli_id: null };
}

/** v1 nakit alim (027 oncesi, islem_no yok): pesin anahtari olmadan nakit olarak duzeltilir (V8 disi, inceleme karari). */
export function eskiNakitMi(kayit) {
  return !!kayit && kayit.odeme_sekli === 'nakit' && !kayit.pesin;
}

/** Duzenlenen kayittaki, form listesinde olmayan (pasif) girdi kodlari. */
export function eksikGirdiIdleri(kayit, girdiler = []) {
  const var_ = new Set(girdiler.map((g) => Number(g.id)));
  return [...new Set((kayit?.kalemler || []).map((k) => k.girdi_id).filter((id) => id != null && !var_.has(Number(id))).map(Number))];
}

/** Secenek listesi + kayittaki deger (bugunku listede yoksa sona eklenir); bos deger eklenmez. */
export function secenekEkle(liste = [], deger) {
  return deger == null || deger === '' || liste.includes(deger) ? [...liste] : [...liste, deger];
}

/** harcama_getir kaydi -> odeme kodu (ODEME_SECENEKLERI). */
export function kayittanOdeme(k) {
  if (k.pesin || k.odeme_sekli === 'nakit') return 'pesin';
  if (k.odeme_kanali) return k.odeme_kanali;
  return k.odeme_sekli === 'urunle' ? 'urunle' : 'vadeli';
}

/** Girdinin gider kategorisi (girdiler.kategori adi; buyuk/kucuk ve Turkce harf duyarsiz). */
export function girdiKategorisi(girdi, kategoriler = []) {
  const ad = katla(girdi?.kategori);
  return ad ? kategoriler.find((c) => katla(c.ad) === ad) ?? null : null;
}

const paketMi = (birim) => PAKET_BIRIMLERI.includes(birimNormal(birim));

/** Son fiyattan onerilen toplam: birim (ve paket boyu) son alimla ayniysa miktar x son fiyat; degilse null. */
export function tutarOnerisi(miktar, birim, paketBoyu, oneri) {
  const m = Number(miktar);
  if (!oneri || oneri.birim_fiyat == null || !(m > 0) || !birim) return null;
  if (birimNormal(birim) !== birimNormal(oneri.birim)) return null;
  if (paketMi(birim) && Number(paketBoyu || 0) !== Number(oneri.paket_boyu || 0)) return null;
  return kalemTutariHesapla(m, oneri.birim_fiyat);
}

/**
 * Ekrandaki satir -> alim kalemi. s: {girdi_id, kategori_id, personel_id, aciklama, miktar, birim, paket_boyu, tutar, mahsul, stoklu, taban}.
 * Birim fiyat yalniz miktar x fiyat toplami tutuyorsa gonderilir (sunucu 0,01 TL fark kabul eder); yoksa null.
 */
export function kalemYap(s) {
  const m = s.miktar === '' || s.miktar == null ? null : Number(s.miktar);
  const miktar = m > 0 ? Math.round(m * 1000) / 1000 : null; // sutun numeric(14,3): sunucu da bu degerle denetler
  const tutar = Number(s.tutar) || 0;
  const paket = miktar != null && paketMi(s.birim) && Number(s.paket_boyu) > 0 ? Number(s.paket_boyu) : null;
  const bf = birimFiyat(tutar, miktar);
  // Sunucu (028 alim_kalemi_dogrula) yuvarlanmamis carpimi denetler: abs(tutar - miktar x fiyat) > 0,01 reddedilir.
  // Ayni denetim tam sayiyla (1/100000 TL birimi; miktar 3, fiyat ve tutar 2 hane), kayan nokta hatasi olmadan.
  const tutuyor = bf != null && Math.abs(Math.round(miktar * 1000) * Math.round(bf * 100) - Math.round(tutar * 100000)) <= 1000;
  return {
    girdi_id: s.girdi_id ?? null, kategori_id: s.kategori_id ?? null, personel_id: s.personel_id ?? null,
    aciklama: s.aciklama || null, miktar, birim: miktar != null ? s.birim || null : null, paket_boyu: paket,
    birim_fiyat: tutuyor ? bf : null, tutar, mahsul: s.mahsul || null,
    taban_miktar: s.stoklu ? stokMiktari(miktar, s.birim, s.taban, paket) : null,
    girdi_stoklu: !!s.stoklu,
  };
}

/** Yerinde acilan yeni kalem (V9): {ad, kategori_id, birim, stoklu} -> hata listesi. */
export function yeniKalemDogrula(y) {
  const h = [];
  if (!String(y.ad ?? '').trim()) h.push('Yeni kalemin adını yaz.');
  if (!y.kategori_id) h.push('Yeni kalemin ne tür olduğunu seç.');
  if (!y.birim) h.push('Yeni kalemin birimini seç.');
  else if (y.stoklu && !STOK_BIRIMLERI.includes(y.birim)) h.push('Stoğa giren kalemin birimi kg, L ya da adet olmalı.');
  return h;
}
