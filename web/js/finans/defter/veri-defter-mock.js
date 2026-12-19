// Sahte defter verisi (yalniz localhost ve ?mock=1): veri-defter.js ile ayni imza. MOCK_DEPO'dan Gorev 2-6 kurallariyla
// ayni satirlari uretir; odemeleri eski sekmelerin gordugu dizilere yazar (Alimlar, Kira, Krediler, Satislar).
import { MOCK_DEPO as S, KATEGORILER, mockAlimOzeti, tlYaz } from '../veri-mock.js';
import { Bicim } from '../ortak/bicim.js';
import { yontemSecenekleri } from './kaydet-hesap.js';
import { harcamaMock } from './veri-harcama-mock.js';

const yuvarla = (n) => Math.round(n * 100) / 100;
const gunFarki = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const ad = (id) => S.muhataplar.find((m) => m.id === id)?.ad || null;
const netTutar = (x) => { const brut = yuvarla(x.miktar_ton * x.birim_fiyat); return yuvarla(brut - yuvarla(brut * (x.stopaj_yuzde || 0) / 100) - (x.diger_kesinti || 0)); };
const yeniNo = () => (globalThis.crypto?.randomUUID?.() ?? `islem-${++S.sonId}`);

function satir(o) {
  return { ciftlik_id: null, kaynak: '', kaynak_id: 0, yukumluluk: null, durum: 'gerceklesen', yon: 'cikis', tarih: null, sezon_id: 1, muhatap_id: null,
    ne: '', mahsul: null, tarla_id: null, birim: 'TL', miktar: 0, tl_karsilik: 0, yontem: null, islem_no: null, aciklama: null, ...o };
}
const tl = (o) => satir({ ...o, tl_karsilik: o.miktar });

/** SQL krediler_muhatap_bagla: bankayi 'kurum' muhatabi olarak bulur, yoksa ekler (buyuk/kucuk harf ve bosluk onemsiz). */
function bankaMuhatabi(k) {
  const anahtar = String(k.banka).trim().toLowerCase();
  let m = S.muhataplar.find((x) => x.tur === 'kurum' && x.ad.trim().toLowerCase() === anahtar);
  if (!m) { m = { id: ++S.sonId, ad: String(k.banka).trim(), tur: 'kurum' }; S.muhataplar.push(m); }
  k.muhatap_id = m.id;
  return m.id;
}

/** Iptal edilmemis kaynaklarin tum defter satirlari (beklenen + gerceklesen). */
function tumSatirlar() {
  const r = [];
  for (const a of S.alimlar.filter((x) => !x.iptal)) {
    const ozet = mockAlimOzeti(a), kod = `alim:${a.id}`;
    const aciklama = S.kalemler.filter((k) => k.alim_id === a.id).map((k) => k.aciklama || S.girdiler.find((g) => g.id === k.girdi_id)?.ad).filter(Boolean).join(', ') || 'Alım';
    if (a.odeme_sekli === 'urunle') {
      if (a.urun_borcu_kg > 0) r.push(satir({ kaynak: 'alim', kaynak_id: a.id, yukumluluk: kod, durum: 'beklenen', tarih: null, muhatap_id: a.alacakli_id ?? a.muhatap_id, ne: 'alim', mahsul: a.urun_borcu_adi || null, birim: 'kg', miktar: a.urun_borcu_kg, tl_karsilik: null, aciklama }));
    } else {
      const tarih = a.odeme_sekli === 'vadeli' ? a.vade_tarihi : a.odeme_sekli === 'nakit' ? a.tarih : null;
      r.push(tl({ kaynak: 'alim', kaynak_id: a.id, yukumluluk: kod, durum: 'beklenen', tarih, muhatap_id: a.alacakli_id ?? a.muhatap_id, ne: 'alim', miktar: ozet.odenecek_toplam, aciklama }));
    }
    for (const o of S.odemeler.filter((x) => x.alim_id === a.id && !x.iptal)) {
      r.push(tl({ kaynak: 'alim_odeme', kaynak_id: o.id, yukumluluk: kod, tarih: o.tarih, muhatap_id: a.alacakli_id ?? a.muhatap_id, ne: 'alim', miktar: o.tutar, yontem: o.yontem, islem_no: o.islem_no || null, aciklama: o.notlar || null }));
    }
  }
  for (const k of S.kira.filter((x) => x.anlasilan_tutar != null)) {
    const kod = `kira:${k.id}`;
    r.push(tl({ kaynak: 'kira', kaynak_id: k.id, yukumluluk: kod, durum: 'beklenen', tarih: null, muhatap_id: k.muhatap_id, ne: 'kira', miktar: k.anlasilan_tutar, aciklama: 'Kira' }));
    for (const o of k.odemeler.filter((x) => !x.iptal)) r.push(tl({ kaynak: 'kira_odeme', kaynak_id: o.id, yukumluluk: kod, tarih: o.tarih, muhatap_id: k.muhatap_id, ne: 'kira', miktar: o.tutar, yontem: o.yontem, islem_no: o.islem_no || null }));
  }
  for (const k of S.krediler.filter((x) => !x.iptal)) {
    const kod = `kredi:${k.id}`, mid = bankaMuhatabi(k);
    const faiz = k.vade_tarihi ? yuvarla(k.tutar * k.faiz_yillik_yuzde / 100 * gunFarki(k.kullanim_tarihi, k.vade_tarihi) / 365) : 0;
    r.push(tl({ kaynak: 'kredi', kaynak_id: k.id, yukumluluk: kod, durum: 'beklenen', tarih: k.vade_tarihi || null, muhatap_id: mid, ne: 'kredi', miktar: yuvarla(k.tutar + faiz), aciklama: k.banka }));
    r.push(tl({ kaynak: 'kredi', kaynak_id: k.id, durum: 'gerceklesen', yon: 'giris', tarih: k.kullanim_tarihi, muhatap_id: mid, ne: 'kredi_kullanimi', miktar: k.tutar, aciklama: k.kullanim_amaci }));
    if (k.masraf_tutari > 0) r.push(tl({ kaynak: 'kredi', kaynak_id: k.id, tarih: k.kullanim_tarihi, muhatap_id: mid, ne: 'kredi_masrafi', miktar: k.masraf_tutari, aciklama: k.banka }));
    for (const o of S.krediOdemeleri.filter((x) => x.kredi_id === k.id && !x.iptal)) r.push(tl({ kaynak: 'kredi_odeme', kaynak_id: o.id, yukumluluk: kod, tarih: o.tarih, muhatap_id: mid, ne: 'kredi', miktar: o.tutar, yontem: o.yontem, islem_no: o.islem_no || null }));
  }
  for (const x of S.satislar.filter((y) => !y.iptal)) {
    const kod = `satis:${x.id}`;
    r.push(tl({ kaynak: 'satis', kaynak_id: x.id, yukumluluk: kod, durum: 'beklenen', yon: 'giris', tarih: x.beklenen_tahsilat || null, muhatap_id: x.alici_id, ne: 'satis', mahsul: x.mahsul, miktar: netTutar(x), aciklama: `${x.mahsul} satışı` }));
    for (const o of S.satisTahsilatlari.filter((t) => t.satis_id === x.id && !t.iptal)) r.push(tl({ kaynak: 'satis_tahsilat', kaynak_id: o.id, yukumluluk: kod, yon: 'giris', tarih: o.tarih, muhatap_id: x.alici_id, ne: 'satis', mahsul: x.mahsul, miktar: o.tutar, yontem: o.yontem, islem_no: o.islem_no || null }));
  }
  for (const g of S.gelirler.filter((x) => !x.iptal)) {
    r.push(tl({ kaynak: 'gelir', kaynak_id: g.id, yon: 'giris', tarih: g.tarih, sezon_id: g.sezon_id, muhatap_id: g.muhatap_id, ne: 'gelir', miktar: g.tutar, yontem: g.yontem, islem_no: g.islem_no,
      aciklama: g.aciklama ?? g.alt_tur ?? (g.tur === 'destek' ? 'Destek' : 'Diğer gelir') }));
  }
  return r;
}

export const mockHareketler = () => tumSatirlar().filter((s) => s.durum === 'gerceklesen');

/** yukumlulukler gorunumuyle ayni sutunlar (toplam, kapanan, kalan, vade_durumu). */
export function mockYukumlulukler(bugun = Bicim.bugunIso()) {
  const satirlar = tumSatirlar();
  return satirlar.filter((s) => s.durum === 'beklenen' && s.yukumluluk).map((b) => {
    const kapanan = yuvarla(satirlar.filter((s) => s.durum === 'gerceklesen' && s.yukumluluk === b.yukumluluk).reduce((t, s) => t + (s.birim === 'TL' ? s.miktar : 0), 0));
    const kalan = yuvarla(b.miktar - kapanan);
    let durum = 'bekliyor';
    if (kalan <= 0) durum = 'kapandi';
    else if (!b.tarih) durum = 'vadesiz';
    else if (b.tarih < bugun) durum = 'gecikti';
    else if (gunFarki(bugun, b.tarih) <= 14) durum = 'yaklasiyor';
    return { kod: b.yukumluluk, kaynak: b.kaynak, kaynak_id: b.kaynak_id, yon: b.yon === 'cikis' ? 'borc' : 'alacak', muhatap_id: b.muhatap_id, muhatap_ad: ad(b.muhatap_id),
      birim: b.birim, mahsul: b.mahsul, vade_tarihi: b.tarih, sezon_id: 1, aciklama: b.aciklama, toplam: b.miktar, kapanan, kalan, vade_durumu: durum };
  });
}

const YONTEMLER = ['nakit', 'havale', 'kart', 'cek'];
const TABLO = {
  alim: (id) => ({ dizi: S.odemeler, ekle: (o) => S.odemeler.push({ ...o, alim_id: id }) }),
  kira: (id) => ({ ekle: (o) => S.kira.find((k) => k.id === id).odemeler.push(o) }),
  kredi: (id) => ({ ekle: (o) => S.krediOdemeleri.push({ ...o, kredi_id: id }) }),
  satis: (id) => ({ ekle: (o) => S.satisTahsilatlari.push({ ...o, satis_id: id }) }),
};

/** Bir islem_no'nun iptal edilmemis odeme/tahsilat satirlari: {kaynak, kaynak_id, yon, satir}. */
function islemSatirlari(no) {
  const r = [];
  for (const o of S.odemeler) if (o.islem_no === no && !o.iptal) r.push({ kaynak: 'alim', kaynak_id: o.alim_id, yon: 'cikis', satir: o });
  for (const k of S.kira) for (const o of k.odemeler) if (o.islem_no === no && !o.iptal) r.push({ kaynak: 'kira', kaynak_id: k.id, yon: 'cikis', satir: o });
  for (const o of S.krediOdemeleri) if (o.islem_no === no && !o.iptal) r.push({ kaynak: 'kredi', kaynak_id: o.kredi_id, yon: 'cikis', satir: o });
  for (const o of S.satisTahsilatlari) if (o.islem_no === no && !o.iptal) r.push({ kaynak: 'satis', kaynak_id: o.satis_id, yon: 'giris', satir: o });
  return r;
}
const pesinAlim = (no) => S.alimlar.find((a) => a.islem_no === no && !a.iptal);

export const defterVeri = {
  ...harcamaMock,
  async yukumlulukler({ muhatapId, yon, sadeceAcik = true } = {}) {
    return mockYukumlulukler().filter((y) => (!muhatapId || y.muhatap_id === muhatapId) && (!yon || y.yon === yon) && (!sadeceAcik || y.kalan > 0))
      .sort((a, b) => (a.vade_tarihi || '9999').localeCompare(b.vade_tarihi || '9999') || a.kod.localeCompare(b.kod));
  },
  async hareketler({ muhatapId } = {}) {
    return mockHareketler().filter((h) => !muhatapId || h.muhatap_id === muhatapId).sort((a, b) => b.tarih.localeCompare(a.tarih));
  },
  async odemeKaydet(t) {
    if (!t.tarih) throw new Error('Tarih gerekli.');
    if (!YONTEMLER.includes(t.yontem)) throw new Error('Ödeme şekli geçersiz.');
    if (!(t.kapatmalar || []).length) throw new Error('En az bir kalem seçilmeli.');
    const yukler = mockYukumlulukler();
    const islemNo = yeniNo();
    const yon = t.yon === 'giris' ? 'alacak' : 'borc';
    for (const k of t.kapatmalar) {
      const y = yukler.find((x) => x.kod === k.kod);
      if (!y || y.yon !== yon) throw new Error('Yükümlülük bulunamadı.');
      if (y.birim !== 'TL') throw new Error('Ürün borcu para ile kapatılamaz.');
      if (t.muhatap_id != null && y.muhatap_id !== t.muhatap_id) throw new Error('Seçilen kayıtlar başka bir kişiye ait.');
      if (!(k.tutar > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
      if (k.tutar > y.kalan + 0.0001) throw new Error('Tutar, kalan tutarı aşıyor.');
    }
    for (const k of t.kapatmalar) {
      const [tur, id] = k.kod.split(':');
      TABLO[tur](Number(id)).ekle({ id: ++S.sonId, tarih: t.tarih, tutar: k.tutar, yontem: t.yontem, notlar: t.not || null, islem_no: islemNo, iptal: false });
    }
    return islemNo;
  },
  async pesinHarcamaKaydet(t) {
    if (!(Number(t.tutar) > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
    if (!YONTEMLER.includes(t.yontem)) throw new Error('Ödeme şekli geçersiz.');
    if (!t.tarih) throw new Error('Tarih gerekli.');
    if (!t.kategori_id) throw new Error('Kategori seçilmeli.');
    if (!t.personel_id && KATEGORILER.find((c) => c.id === t.kategori_id)?.personel_mi) throw new Error('Personel seçilmeli.');
    const id = ++S.sonId, islemNo = yeniNo();
    S.alimlar.push({ id, iptal: false, faiz_yillik_yuzde: 0, tarih: t.tarih, muhatap_id: t.muhatap_id ?? null, odeme_sekli: 'nakit', vade_tarihi: null, islem_no: islemNo });
    S.kalemler.push({ id: ++S.sonId, alim_id: id, kategori_id: t.kategori_id, personel_id: t.personel_id ?? null, mahsul: t.mahsul ?? null, aciklama: t.aciklama || null, tutar: t.tutar });
    S.odemeler.push({ id: ++S.sonId, alim_id: id, tarih: t.tarih, tutar: t.tutar, yontem: t.yontem, islem_no: islemNo, iptal: false });
    return id;
  },
  /** SQL islem_getir (029). */
  async islemGetir(no) {
    const satirlar = islemSatirlari(no), a = pesinAlim(no);
    if (!satirlar.length) throw new Error('İşlem bulunamadı.');
    const ilk = satirlar[0].satir;
    const k = a && S.kalemler.find((x) => x.alim_id === a.id);
    return { tur: a ? 'pesin' : 'odeme', yon: satirlar[0].yon, tarih: ilk.tarih, yontem: ilk.yontem, not: ilk.notlar ?? null,
      satirlar: satirlar.map((x) => ({ kaynak: x.kaynak, kaynak_id: x.kaynak_id, tutar: x.satir.tutar })),
      pesin: k ? { kategori_id: k.kategori_id, personel_id: k.personel_id ?? null, muhatap_id: a.muhatap_id, mahsul: k.mahsul ?? null, aciklama: k.aciklama ?? null,
        tutar: k.tutar, tarih: ilk.tarih, yontem: ilk.yontem, not: a.notlar ?? null } : null };
  },
  /** SQL islem_duzelt (029): yerinde; `not` anahtari varsa (null bile) notu ezer; tutar yalniz tek satirli islemde. */
  async islemDuzelt(no, t) {
    if (pesinAlim(no)) throw new Error('Bu işlem bir peşin harcama; peşin harcamayı düzenle.');
    const satirlar = islemSatirlari(no);
    if (!satirlar.length) throw new Error('İşlem bulunamadı.');
    if (t.yontem && !yontemSecenekleri(satirlar.map((x) => x.kaynak)).includes(t.yontem)) throw new Error('Ödeme şekli geçersiz.');
    const tutarVar = t.tutar != null && t.tutar !== '';
    if (tutarVar) {
      if (satirlar.length > 1) throw new Error('Bu ödeme birden çok borcu kapatıyor; tutarını değiştirmek için iptal edip yeniden gir.');
      if (!(Number(t.tutar) > 0)) throw new Error('Tutar sıfırdan büyük olmalı.');
      const [s] = satirlar, y = mockYukumlulukler().find((x) => x.kod === `${s.kaynak}:${s.kaynak_id}`);
      if (y && Number(t.tutar) > y.kalan + s.satir.tutar + 0.0001) throw new Error('Tutar, kalan tutarı aşıyor.');
    }
    for (const { satir: o } of satirlar) {
      if (t.tarih) o.tarih = t.tarih;
      if (t.yontem) o.yontem = t.yontem;
      if ('not' in t) o.notlar = t.not || null;
      if (tutarVar) o.tutar = Number(t.tutar);
    }
    return no;
  },
  /** SQL pesin_harcama_duzelt (029): iptal et ve yeniden yaz; yeni kayit gecmezse eskisi geri gelir. */
  async pesinHarcamaDuzelt(no, t) {
    if (!pesinAlim(no)) throw new Error('Bu işlem peşin harcama değil.');
    const eskiler = [...islemSatirlari(no).map((x) => x.satir), pesinAlim(no)];
    eskiler.forEach((o) => { o.iptal = true; });
    try { return await defterVeri.pesinHarcamaKaydet(t); } catch (e) { eskiler.forEach((o) => { o.iptal = false; }); throw e; }
  },
  /** SQL islem_iptal (027): odemeler, sonra ayni islem_no'lu pesin harcama alimi. */
  async islemIptal(islemNo) {
    const hepsi = [...S.odemeler, ...S.kira.flatMap((k) => k.odemeler), ...S.krediOdemeleri, ...S.satisTahsilatlari, ...S.alimlar, ...S.gelirler].filter((o) => o.islem_no === islemNo && !o.iptal);
    if (!hepsi.length) throw new Error('İşlem bulunamadı.');
    hepsi.forEach((o) => { o.iptal = true; });
    return hepsi.length;
  },
};
