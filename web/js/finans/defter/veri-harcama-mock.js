// Harcama gir ve gelir mock'u (yalniz localhost ve ?mock=1): 030_harcama.sql ve 031_gelir.sql kurallari, ayni Turkce iletilerle.
// veri-defter-mock.js bunu defterVeri'ye ekler; durum MOCK_DEPO'dadir (alimlar, kalemler, odemeler, gelirler).
import { MOCK_DEPO as S, KATEGORILER, mockAlimOzeti, tlYaz } from '../veri-mock.js';

const yuvarla = (n) => Math.round(n * 100) / 100;
const yeniNo = () => (globalThis.crypto?.randomUUID?.() ?? `islem-${++S.sonId}`);
const bos = (v) => v === undefined || v === null || v === '';
const YONTEMLER = ['nakit', 'havale', 'kart', 'cek'];

/** 030 geri doldurma (V4): kategori adi -> ana kalem; listede olmayan ad 'Genel'. */
const ANA_KALEM = {
  'Tohum': 'Tohum', 'Gübre': 'Gübre', 'İlaç': 'İlaç', 'Mazot': 'Mazot',
  'İşçilik - şoför/operatör': 'İşçilik', 'İşçilik - yevmiyeli': 'İşçilik', 'Yemek ve iaşe': 'İşçilik',
  'Makine bakım-onarım ve yedek parça': 'Makine ve bakım', 'Biçerdöver ve hizmet alımı': 'Hizmet ve nakliye', 'Nakliye': 'Hizmet ve nakliye',
  'Kredi faizi ve banka masrafı': 'Faiz ve banka', 'Makine ve ekipman yatırımı': 'Yatırım', 'Kira': 'Kira',
};
export const anaKalemi = (kategoriId) => ANA_KALEM[KATEGORILER.find((k) => k.id === kategoriId)?.ad] ?? 'Genel';

const kalemToplami = (a) => S.kalemler.filter((k) => k.alim_id === a.id).reduce((s, k) => s + k.tutar, 0);
const aktifAlim = (id) => S.alimlar.find((a) => a.id === id && !a.iptal);

/** SQL harcama_pesin_yontemi. */
function pesinYontemi(t) {
  if (!t.pesin || typeof t.pesin !== 'object') return null;
  if (!YONTEMLER.includes(t.pesin.yontem)) throw new Error('Ödeme şekli geçersiz.');
  return t.pesin.yontem;
}

/** SQL harcama_kanal_hazirla: kanal varsa vadeli + faizsiz taslak dondurur. */
function kanalHazirla(t) {
  const kanal = bos(t.odeme_kanali) ? null : t.odeme_kanali, alacakli = bos(t.alacakli_id) ? null : t.alacakli_id;
  if (!kanal && !alacakli) return t;
  if (kanal && !['kart', 'kooperatif'].includes(kanal)) throw new Error('Ödeme kanalı geçersiz.');
  if (!kanal || !alacakli || !S.muhataplar.some((m) => m.id === alacakli)) throw new Error('Kartın ya da kooperatifin kim olduğunu seç.');
  if (t.pesin && typeof t.pesin === 'object') throw new Error('Peşin ödemede kart ya da kooperatif seçilmez.');
  if ((t.odeme_sekli ?? 'vadeli') !== 'vadeli') throw new Error('Kartla ya da kooperatif hesabından yapılan alım vadeli olmalı.');
  return { ...t, odeme_sekli: 'vadeli', faiz_yillik_yuzde: 0 };
}

/** SQL sezon_garanti (001): sezon Eylul-Agustos; tarihin sezonu yoksa eklenir. */
export function sezonGaranti(tarih) {
  const yil = Number(tarih.slice(0, 4)) - (Number(tarih.slice(5, 7)) >= 9 ? 0 : 1), ad = `${yil}-${yil + 1}`;
  let z = S.sezonlar.find((x) => x.ad === ad);
  if (!z) { z = { id: ++S.sonId, ad, baslangic: `${yil}-09-01`, bitis: `${yil + 1}-08-31` }; S.sezonlar.push(z); }
  return z.id;
}

/** SQL alim_kaydet (+ kanal sutunlari). Sezon, alimlar tetikleyicisi gibi tarihten bulunur. */
function alimEkle(t) {
  if (!t.kalemler?.length) throw new Error('Alımda en az bir kalem olmalı.');
  const sekil = t.odeme_sekli || 'nakit';
  if (sekil === 'vadeli' && !t.vade_tarihi) throw new Error('Vade tarihi gerekli.');
  for (const k of t.kalemler) if (!k.kategori_id) throw new Error('Kategori seçilmeli.');
  const id = ++S.sonId;
  S.alimlar.push({ id, iptal: false, sezon_id: sezonGaranti(t.tarih), tarih: t.tarih, muhatap_id: t.muhatap_id ?? null, odeme_sekli: sekil, vade_tarihi: t.vade_tarihi || null,
    faiz_yillik_yuzde: t.faiz_yillik_yuzde || 0, urun_borcu_adi: t.urun_borcu_adi ?? null, urun_borcu_kg: t.urun_borcu_kg ?? null, notlar: t.not ?? null,
    odeme_kanali: t.odeme_kanali || null, alacakli_id: t.alacakli_id ?? null, islem_no: null });
  for (const k of t.kalemler) S.kalemler.push({ id: ++S.sonId, alim_id: id, ...k });
  return id;
}

/** SQL harcama_kaydet: pesin ise alim + tam tutarli tek odeme, ayni islem_no. */
function harcamaYaz(p) {
  const yontem = pesinYontemi(p);
  let t = kanalHazirla(p);
  if (yontem) t = { ...t, odeme_sekli: 'nakit', faiz_yillik_yuzde: 0 };
  const id = alimEkle(t), a = S.alimlar.find((x) => x.id === id);
  if (yontem) {
    a.islem_no = yeniNo();
    S.odemeler.push({ id: ++S.sonId, alim_id: id, tarih: t.tarih, tutar: mockAlimOzeti(a).odenecek_toplam, yontem, notlar: null, islem_no: a.islem_no, iptal: false });
  }
  return id;
}

/** Gelir dogrulamasi (031 kontrolleri): tur, tutar, tarih, yontem. */
function gelirDogrula(g) {
  if (!['destek', 'diger'].includes(g.tur)) throw new Error('Gelir türü geçersiz.');
  if (!(Number(g.tutar) > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
  if (!g.tarih) throw new Error('Tarih gerekli.');
  if (!YONTEMLER.includes(g.yontem)) throw new Error('Ödeme şekli geçersiz.');
  return { tur: g.tur, alt_tur: g.alt_tur ?? null, sezon_id: g.sezon_id ?? 1, tarih: g.tarih, tutar: Number(g.tutar), muhatap_id: g.muhatap_id ?? null,
    aciklama: g.aciklama ?? null, yontem: g.yontem };
}

export const harcamaMock = {
  /** SQL harcama_formu_verisi: girdiler (son 3 fiyat), kategoriler, kisiler, mahsuller, kisi basina son kosullar. */
  async harcamaFormuVerisi() {
    const ad = (id) => S.muhataplar.find((m) => m.id === id)?.ad ?? null;
    const alimlar = S.alimlar.filter((a) => !a.iptal);
    const sirali = (liste) => liste.sort((a, b) => b.a.tarih.localeCompare(a.a.tarih) || b.a.id - a.a.id || b.k.id - a.k.id);
    const girdiler = S.girdiler.filter((g) => g.aktif !== false).map((g) => {
      const kalemler = S.kalemler.filter((k) => k.girdi_id === g.id).map((k) => ({ k, a: alimlar.find((a) => a.id === k.alim_id) })).filter((x) => x.a);
      const son = sirali(kalemler.map((x) => ({ ...x, fiyat: x.k.birim_fiyat ?? (x.k.miktar ? yuvarla(x.k.tutar / x.k.miktar) : null) })).filter((x) => x.fiyat != null)).slice(0, 3);
      return { id: g.id, ad: g.ad, kategori: g.kategori ?? null, birim: g.birim, stoklu: !!g.stoklu, ambalaj_miktari: g.ambalaj_miktari ?? null, alimi_var: kalemler.length > 0,
        son_fiyatlar: son.map(({ k, a, fiyat }) => ({ tarih: a.tarih, muhatap_id: a.muhatap_id, muhatap_ad: ad(a.muhatap_id), birim: k.birim ?? null, paket_boyu: k.paket_boyu ?? null, birim_fiyat: fiyat })) };
    }).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
    const kosullar = new Map();
    for (const a of [...alimlar].filter((x) => x.muhatap_id != null).sort((x, y) => y.tarih.localeCompare(x.tarih) || y.id - x.id)) {
      if (!kosullar.has(a.muhatap_id)) kosullar.set(a.muhatap_id, { muhatap_id: a.muhatap_id, odeme_sekli: a.odeme_sekli, odeme_kanali: a.odeme_kanali ?? null, alacakli_id: a.alacakli_id ?? null });
    }
    return {
      girdiler,
      kategoriler: KATEGORILER.map((c) => ({ id: c.id, ad: c.ad, ana_kalem: anaKalemi(c.id), personel_mi: c.personel_mi })),
      muhataplar: S.muhataplar.map((m) => ({ id: m.id, ad: m.ad, tur: m.tur })).sort((a, b) => a.ad.localeCompare(b.ad, 'tr')),
      mahsuller: ['Ayçiçeği', 'Buğday'],
      son_kosullar: [...kosullar.values()].sort((a, b) => a.muhatap_id - b.muhatap_id),
    };
  },
  async harcamaKaydet(taslak) { return harcamaYaz(taslak); },
  /** SQL harcama_duzelt (V8): pesin -> iptal et ve yeniden yaz; vadeli -> vadeli odemeleri tasir; vadeli -> pesin reddedilir. */
  async harcamaDuzelt(alimId, taslak) {
    const eski = S.alimlar.find((a) => a.id === alimId);
    if (!eski || eski.iptal) throw new Error('Alım bulunamadı.');
    let yeniId;
    if (eski.islem_no) {
      pesinYontemi(taslak);
      kanalHazirla(taslak);
      const eskiler = [eski, ...S.odemeler.filter((o) => o.islem_no === eski.islem_no && !o.iptal)];
      eskiler.forEach((o) => { o.iptal = true; });
      try { yeniId = harcamaYaz(taslak); } catch (e) { eskiler.forEach((o) => { o.iptal = false; }); throw e; }
    } else {
      if (taslak.pesin && typeof taslak.pesin === 'object') throw new Error('Vadeli alımı peşine çevirmek için kalan borcu "Öde" ile kapat.');
      yeniId = alimEkle(kanalHazirla(taslak));
      const yeni = S.alimlar.find((a) => a.id === yeniId), toplam = mockAlimOzeti(yeni).odenecek_toplam;
      const odenen = S.odemeler.filter((o) => o.alim_id === alimId && !o.iptal).reduce((s, o) => s + o.tutar, 0);
      if (odenen > toplam + 0.0001) {
        S.alimlar = S.alimlar.filter((a) => a.id !== yeniId); S.kalemler = S.kalemler.filter((k) => k.alim_id !== yeniId);
        throw new Error(`${tlYaz(odenen)} TL ödenmiş; yeni toplam ${tlYaz(toplam)} TL bundan az olamaz.`);
      }
      S.odemeler.filter((o) => o.alim_id === alimId && !o.iptal).forEach((o) => { o.alim_id = yeniId; });
      eski.iptal = true;
    }
    S.alimlar.find((a) => a.id === yeniId).duzeltilen_alim_id = alimId;
    return yeniId;
  },
  async girdileriGetir(idler) {
    return S.girdiler.filter((g) => (idler || []).includes(g.id))
      .map((g) => ({ id: g.id, ad: g.ad, kategori: g.kategori ?? null, birim: g.birim, stoklu: !!g.stoklu, ambalaj_miktari: g.ambalaj_miktari ?? null }));
  },
  /** SQL harcama_getir: duzenleme formunu dolduran tek kayit. */
  async harcamaGetir({ alimId = null, islemNo = null } = {}) {
    const a = alimId != null ? aktifAlim(alimId) : islemNo ? S.alimlar.find((x) => x.islem_no === islemNo && !x.iptal) : null;
    if (!a) throw new Error('Alım bulunamadı.');
    const odemeler = S.odemeler.filter((o) => o.alim_id === a.id && !o.iptal);
    return { alim_id: a.id, tarih: a.tarih, muhatap_id: a.muhatap_id, odeme_sekli: a.odeme_sekli, odeme_kanali: a.odeme_kanali ?? null, alacakli_id: a.alacakli_id ?? null,
      vade_tarihi: a.vade_tarihi, faiz_yillik_yuzde: a.faiz_yillik_yuzde, urun_borcu_adi: a.urun_borcu_adi ?? null, urun_borcu_kg: a.urun_borcu_kg ?? null, not: a.notlar ?? null,
      pesin: a.islem_no ? { yontem: odemeler[0]?.yontem ?? null } : null, odenen: odemeler.reduce((s, o) => s + o.tutar, 0),
      kalemler: S.kalemler.filter((k) => k.alim_id === a.id).map((k) => ({ girdi_id: k.girdi_id ?? null, kategori_id: k.kategori_id ?? null, personel_id: k.personel_id ?? null,
        aciklama: k.aciklama ?? null, miktar: k.miktar ?? null, birim: k.birim ?? null, paket_boyu: k.paket_boyu ?? null, birim_fiyat: k.birim_fiyat ?? null, tutar: k.tutar, mahsul: k.mahsul ?? null })) };
  },
  async gelirKaydet(g) {
    const satir = { id: ++S.sonId, ...gelirDogrula(g), islem_no: yeniNo(), iptal: false };
    S.gelirler.push(satir);
    return { id: satir.id, islem_no: satir.islem_no };
  },
  async gelirGuncelle(id, g) {
    const x = S.gelirler.find((r) => r.id === id && !r.iptal);
    if (!x) throw new Error('Gelir bulunamadı.');
    Object.assign(x, gelirDogrula(g));
  },
  async gelirleriListele(sezonId) {
    return S.gelirler.filter((g) => g.sezon_id === sezonId && !g.iptal).map((g) => ({ ...g })).sort((a, b) => b.tarih.localeCompare(a.tarih) || b.id - a.id);
  },
};
