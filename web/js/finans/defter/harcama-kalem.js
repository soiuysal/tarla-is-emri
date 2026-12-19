// "Harcama gir" tek kalem satiri: kalem arama, miktar, birim, paket boyu, stok satiri, tutar, birim fiyat, "gecen sefer",
// mahsul ve personel. Yeni kalem (V9) yerinde sorulur; girdi kayittan hemen once olusturulur. Hesaplar harcama-hesap.js'de.
import { el, alan } from '../ortak/ui.js';
import { Bicim } from '../ortak/bicim.js';
import { alimBirimleri, stokMiktari, birimNormal, PAKET_BIRIMLERI, TABAN_BIRIMLERI, STOK_BIRIMLERI } from '../ortak/birim.js';
import { kisiSuzgeci } from '../ortak/kisi-suzgec.js';
import { muhatapSecici } from '../muhatap.js';
import {
  kalemAra, kayittaOlusanGirdi, kalemOnerisi, oncekiFiyatMetni, birimFiyat, stokluVarsayilan, girdiKategorisi, tutarOnerisi, kalemYap, yeniKalemDogrula, secenekEkle,
} from './harcama-hesap.js';

const ENCOK_SONUC = 7;
const sayi = (girdi) => Bicim.sayiyiOku(girdi.value);
const yaziyaCevir = (n) => (n == null ? '' : String(n).replace('.', ','));
const miktarStr = (n) => Bicim.sayiStr(n, Number.isInteger(n) ? 0 : 2);
const secenek = (deger, ad) => el('option', { value: deger }, ad);

/** Kategorileri ana kaleme gore gruplu secenekler (yeni kalem ve kategorisiz girdi icin). */
function turSecici(kategoriler) {
  const gruplar = new Map();
  for (const c of kategoriler) {
    if (!gruplar.has(c.ana_kalem || 'Genel')) gruplar.set(c.ana_kalem || 'Genel', []);
    gruplar.get(c.ana_kalem || 'Genel').push(c);
  }
  return el('select', {}, secenek('', '— seç —'), ...[...gruplar].map(([ad, liste]) =>
    el('optgroup', { label: ad }, liste.map((c) => secenek(c.id, c.ad)))));
}

/**
 * ctx: {veri (harcama_formu_verisi), kalemSecildi(oneri), degisti(), kaldir()}; ilk: harcama_getir kalemi (duzenleme).
 * Doner: {kok, tutar(), dogrula(): string[], kalem(): alim kalemi, girdiOlustur(ekle), personelCoz(), kaldirGoster(bool)}
 */
export async function kalemSatiri(ctx, ilk = null) {
  const { veri } = ctx;
  const kategoriler = veri.kategoriler;
  const katBul = (id) => kategoriler.find((c) => Number(c.id) === Number(id)) ?? null;
  let secim = null; // {tur: 'girdi', girdi} | {tur: 'kategori', kategori} | {tur: 'yeni', ad}
  let oneri = null, tutarElle = false, stokElle = false, aciklama = null, personelId = null;

  const ara = el('input', { type: 'search', placeholder: 'Üre, mazot, tamir, nakliye…', autocomplete: 'off', enterkeyhint: 'done' });
  const sonuclar = el('div', { class: 'hg-sonuclar', role: 'listbox', hidden: true });
  const yeniTur = turSecici(kategoriler);
  const yeniStok = el('input', { type: 'checkbox' });
  const yeniBirim = el('select');
  const yeniBaslik = el('strong', {});
  const yeniKap = el('div', { class: 'hg-yeni', hidden: true }, yeniBaslik,
    alan('Ne tür bir şey?', yeniTur),
    el('label', { class: 'hg-onay' }, yeniStok, el('span', {}, 'Depoya girsin (stokta sayılsın)')),
    alan('Neyle ölçülür?', yeniBirim));
  const turSec = turSecici(kategoriler);
  const turKap = alan('Ne tür bir şey?', turSec, 'Bu kalemin türü kayıtlı değil; bir kez seç.');
  turKap.hidden = true;

  const miktar = el('input', { type: 'text', inputmode: 'decimal', placeholder: 'Miktar', 'aria-label': 'Miktar' });
  const birim = el('select', { 'aria-label': 'Birim' });
  const paket = el('input', { type: 'text', inputmode: 'decimal', placeholder: '50' });
  const paketEtiket = el('span', { class: 'alan-etiket' });
  const paketKap = el('label', { class: 'alan', hidden: true }, paketEtiket, paket);
  const stokBilgi = el('small', { class: 'hg-bilgi' });
  const miktarEtiket = el('span', { class: 'alan-etiket' }, 'Ne kadar?');
  const tutarGir = el('input', { type: 'text', inputmode: 'decimal', placeholder: '0,00' });
  const fiyatBilgi = el('small', { class: 'hg-bilgi' });
  const gecenBilgi = el('small', { class: 'hg-bilgi hg-gecen' });
  // Kayittaki mahsul bugun aktif listede olmasa da secenek olarak kalir (duzenleme sessizce "Genel"e cevirmesin).
  const mahsul = el('select', {}, secenek('', 'Genel'), ...secenekEkle(veri.mahsuller || [], ilk?.mahsul).map((m) => secenek(m, m)));
  const personel = await muhatapSecici(veri.muhataplar, kisiSuzgeci('personel').varsayilanTur, kisiSuzgeci('personel').suz, 'Kime?',
    { hepsiniGoster: true, secili: ilk?.personel_id ?? null });
  personel.alan.hidden = true;
  const kaldirDugme = el('button', { type: 'button', class: 'buton buton-tehlike hg-kaldir', onclick: () => ctx.kaldir() }, 'Kalemi çıkar');

  const taban = () => (secim?.tur === 'girdi' ? birimNormal(secim.girdi.birim) : secim?.tur === 'yeni' ? yeniBirim.value || null : null);
  const stoklu = () => (secim?.tur === 'girdi' ? !!secim.girdi.stoklu : secim?.tur === 'yeni' ? yeniStok.checked : false);
  const kategori = () => {
    if (secim?.tur === 'kategori') return secim.kategori;
    if (secim?.tur === 'yeni') return katBul(yeniTur.value);
    if (secim?.tur === 'girdi') return girdiKategorisi(secim.girdi, kategoriler) ?? katBul(turSec.value);
    return null;
  };
  const paketBoyu = () => (taban() && PAKET_BIRIMLERI.includes(birimNormal(birim.value)) ? sayi(paket) : null);

  function yeniBirimleriDoldur() {
    const liste = yeniStok.checked ? STOK_BIRIMLERI : TABAN_BIRIMLERI;
    const onceki = yeniBirim.value;
    yeniBirim.replaceChildren(...liste.map((b) => secenek(b, b)));
    yeniBirim.value = liste.includes(onceki) ? onceki : liste[0];
  }
  function birimleriDoldur(tercih) {
    const t = taban();
    const liste = t ? alimBirimleri(t) : alimBirimleri(null);
    const onceki = tercih ?? birim.value;
    birim.replaceChildren(...(t ? [] : [secenek('', '—')]), ...liste.map((b) => secenek(b, b)));
    const n = birimNormal(onceki);
    birim.value = liste.includes(n) ? n : (t ?? '');
  }

  function yaz() {
    const t = taban(), b = birimNormal(birim.value), m = sayi(miktar), tl = sayi(tutarGir);
    miktarEtiket.textContent = secim?.tur === 'kategori' ? 'Ne kadar? (isteğe bağlı)' : 'Ne kadar?';
    paketKap.hidden = !t || !PAKET_BIRIMLERI.includes(b);
    paketEtiket.textContent = `Bir ${b} kaç ${t}?`;
    const stok = stoklu() && t ? stokMiktari(m, b, t, paketBoyu()) : null;
    stokBilgi.textContent = stok != null && stok > 0 ? `= ${miktarStr(stok)} ${t} stoğa girecek` : '';
    const bf = birimFiyat(tl, m);
    fiyatBilgi.textContent = bf != null ? `Birim fiyat: ${Bicim.paraStr(bf)}${b ? ' / ' + b : ''}` : '';
    gecenBilgi.textContent = (secim?.tur === 'girdi' && oncekiFiyatMetni(secim.girdi.son_fiyatlar)) || '';
    turKap.hidden = !(secim?.tur === 'girdi' && !girdiKategorisi(secim.girdi, kategoriler));
    yeniKap.hidden = secim?.tur !== 'yeni';
    personel.alan.hidden = !kategori()?.personel_mi;
    ctx.degisti();
  }

  function tutarOner() {
    if (tutarElle) return;
    const o = tutarOnerisi(sayi(miktar), birim.value, paketBoyu(), oneri);
    if (o != null) tutarGir.value = yaziyaCevir(o);
  }

  function sec(s, { onDoldur = true } = {}) {
    sonuclar.hidden = true;
    aciklama = null;
    if (s.tur === 'girdi') {
      const girdi = veri.girdiler.find((g) => g.id === s.id);
      secim = { tur: 'girdi', girdi };
      ara.value = girdi.ad;
      oneri = kalemOnerisi(girdi);
      birimleriDoldur(onDoldur ? oneri.birim : undefined);
      if (onDoldur && oneri.paket_boyu != null) paket.value = yaziyaCevir(oneri.paket_boyu);
      if (onDoldur) ctx.kalemSecildi(oneri);
    } else if (s.tur === 'kategori') {
      secim = { tur: 'kategori', kategori: katBul(s.id) };
      ara.value = secim.kategori.ad;
      oneri = null;
      birimleriDoldur();
    } else {
      secim = { tur: 'yeni', ad: s.ad };
      oneri = null;
      yeniBaslik.textContent = `Yeni kalem: ${s.ad}`;
      yeniBirimleriDoldur();
      birimleriDoldur();
    }
    tutarOner();
    yaz();
  }

  function sonuclariGoster() {
    const hepsi = kalemAra(ara.value, veri.girdiler.filter((g) => !g.pasif), kategoriler); // pasif girdi yalniz duzenlenen kayitta
    const yeni = hepsi.find((s) => s.tur === 'yeni');
    const liste = [...hepsi.filter((s) => s.tur !== 'yeni').slice(0, ENCOK_SONUC), ...(yeni ? [yeni] : [])];
    sonuclar.replaceChildren(...liste.map((s) => el('button', {
      type: 'button', role: 'option', class: 'hg-sonuc' + (s.tur === 'yeni' ? ' yeni' : ''), onclick: () => sec(s),
    }, s.tur === 'yeni' ? `+ Yeni kalem: ${s.ad}` : s.ad, s.tur === 'kategori' ? el('small', {}, 'hizmet / gider') : null)));
    sonuclar.hidden = !liste.length;
  }

  ara.addEventListener('input', () => {
    if (!secim || ara.value !== (secim.girdi?.ad ?? secim.kategori?.ad ?? secim.ad)) { secim = null; oneri = null; aciklama = null; }
    sonuclariGoster();
    yaz();
  });
  yeniTur.addEventListener('change', () => {
    if (!stokElle) yeniStok.checked = stokluVarsayilan(katBul(yeniTur.value)?.ana_kalem);
    yeniBirimleriDoldur(); birimleriDoldur(); yaz();
  });
  yeniStok.addEventListener('change', () => { stokElle = true; yeniBirimleriDoldur(); birimleriDoldur(); yaz(); });
  yeniBirim.addEventListener('change', () => { birimleriDoldur(); yaz(); });
  turSec.addEventListener('change', yaz);
  for (const e of [miktar, paket]) e.addEventListener('input', () => { tutarOner(); yaz(); });
  birim.addEventListener('change', () => { tutarOner(); yaz(); });
  tutarGir.addEventListener('input', () => { tutarElle = tutarGir.value.trim() !== ''; yaz(); });
  personel.secici.addEventListener('change', () => { personelId = null; });

  // Duzenleme: kayitli kalemi yerine koy (on doldurma yok, kayittaki degerler esas).
  if (ilk) {
    const girdi = ilk.girdi_id != null ? veri.girdiler.find((g) => g.id === Number(ilk.girdi_id)) : null;
    const kat = katBul(ilk.kategori_id);
    if (girdi) { sec({ tur: 'girdi', id: girdi.id }, { onDoldur: false }); if (kat && !girdiKategorisi(girdi, kategoriler)) turSec.value = kat.id; }
    else if (kat) sec({ tur: 'kategori', id: kat.id }, { onDoldur: false });
    if (ilk.aciklama && secim?.tur === 'kategori') { aciklama = ilk.aciklama; ara.value = ilk.aciklama; }
    miktar.value = yaziyaCevir(ilk.miktar);
    birimleriDoldur(ilk.birim ?? undefined);
    paket.value = yaziyaCevir(ilk.paket_boyu);
    tutarGir.value = yaziyaCevir(ilk.tutar);
    tutarElle = true;
    mahsul.value = ilk.mahsul ?? '';
    yaz();
  } else birimleriDoldur();

  const kok = el('div', { class: 'hg-kalem' },
    alan('Ne aldın / ne için?', ara), sonuclar, yeniKap, turKap,
    el('div', { class: 'alan' }, miktarEtiket, el('div', { class: 'hg-satir' }, miktar, birim)),
    paketKap, stokBilgi,
    alan('Kaça? (TL, KDV dahil)', tutarGir), fiyatBilgi, gecenBilgi,
    personel.alan,
    alan('Hangi ürün için?', mahsul),
    kaldirDugme);
  yaz();

  return {
    kok,
    tutar: () => sayi(tutarGir) ?? 0,
    kaldirGoster(goster) { kaldirDugme.hidden = !goster; },
    dogrula() {
      if (!secim) return ['Ne aldığını yaz ve listeden seç.'];
      const h = secim.tur === 'yeni' ? yeniKalemDogrula({ ad: secim.ad, kategori_id: yeniTur.value, birim: yeniBirim.value, stoklu: yeniStok.checked }) : [];
      const kisi = personel.alan.hidden ? null : personel.eksik();
      return kisi ? [...h, kisi] : h;
    },
    /** Alim kalemi; yeni kisi henuz olusmadiysa personel_id '__yeni__' (dogrulama icin dolu sayilir). */
    kalem() {
      const pid = personel.alan.hidden ? null
        : personelId ?? (personel.secici.value === '__yeni__' ? '__yeni__' : Number(personel.secici.value) || null);
      return kalemYap({
        girdi_id: secim?.tur === 'girdi' ? secim.girdi.id : null, kategori_id: kategori()?.id ?? null, personel_id: pid,
        aciklama: secim?.tur === 'kategori' ? aciklama ?? secim.kategori.ad : null,
        miktar: sayi(miktar), birim: birim.value, paket_boyu: paketBoyu(), tutar: sayi(tutarGir), mahsul: mahsul.value,
        stoklu: stoklu(), taban: taban(),
      });
    },
    /** Yeni kalemse girdiyi olusturur ve satiri o girdiye cevirir (tekrar kaydette ikinci kez olusmaz). */
    async girdiOlustur(ekle) {
      if (secim?.tur !== 'yeni') return;
      const kat = katBul(yeniTur.value);
      let girdi = kayittaOlusanGirdi(veri.girdiler, secim.ad); // ayni adi iki satirda yazdiysa ikinci kez olusturulmaz
      if (!girdi) {
        const g = await ekle({ ad: secim.ad, kategori: kat.ad, birim: yeniBirim.value, stoklu: yeniStok.checked });
        girdi = { id: g.id, ad: g.ad, kategori: g.kategori ?? kat.ad, birim: g.birim, stoklu: !!g.stoklu, ambalaj_miktari: null, alimi_var: false, son_fiyatlar: [], bu_kayitta: true };
        veri.girdiler.push(girdi);
      }
      secim = { tur: 'girdi', girdi };
      yaz();
    },
    async personelCoz() { personelId = personel.alan.hidden ? null : await personel.degerAl(); },
  };
}
