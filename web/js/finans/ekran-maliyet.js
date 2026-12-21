// Maliyet: mahsul maliyeti (bugune kadar / satisa kadar tahmini), stokta bekleyen para, kategori ve personel gorunumleri.
import { el, bosalt, tablo, hataKutusu } from './ortak/ui.js';
import { veri } from './veri.js';
import { durum } from './ortak/durum.js';
import { Bicim } from './ortak/bicim.js';

const AYAR_HATALARI = ['Finansman oranı tanımlı değil.', 'Mahsul için satış tarihi tanımlı değil.'];
const para = (n) => (n == null ? '-' : Bicim.paraStr(n));

export const ekran = {
  ad: 'Maliyet',
  async goster(kap) {
    const bugun = Bicim.bugunIso();
    const bolumler = [];
    // Mahsul maliyeti: oran ya da satis tarihi tanimsizsa Turkce yonlendirme (diger gorunumler yine acilir)
    try {
      const [bugune, satisa, bekleyenBugune, bekleyenSatisa] = await Promise.all([
        veri.mahsulMaliyeti(durum.sezonId, bugun), veri.mahsulMaliyeti(durum.sezonId, null),
        veri.stoktaBekleyenPara(durum.sezonId, bugun), veri.stoktaBekleyenPara(durum.sezonId, null)]);
      bolumler.push(mahsulTablosu(bugune, satisa), bekleyenSatiri(bekleyenBugune, bekleyenSatisa));
    } catch (e) {
      if (AYAR_HATALARI.includes(e.message)) {
        bolumler.push(el('div', { class: 'uyari' }, 'Önce paranın maliyeti oranını ve tahmini satış tarihlerini gir:', ' ', el('a', { href: '#krediler' }, 'Krediler'), ' · ', el('a', { href: '#satislar' }, 'Satışlar')));
      } else bolumler.push(hataKutusu(e));
    }
    const [kategoriler, personel] = await Promise.all([veri.kategoriOzeti(durum.sezonId), veri.personelOzeti(durum.sezonId)]);
    const katToplam = kategoriler.reduce((s, k) => s + Number(k.tutar), 0);
    bosalt(kap).append(
      el('h2', {}, 'Mahsul maliyeti'), ...bolumler,
      el('h2', {}, 'Kategoriler'),
      kategoriler.length
        ? tablo(['Kategori', 'Üst kategori', 'Tutar'], [...kategoriler.map((k) => [k.kategori, k.ust_kategori, Bicim.paraStr(k.tutar)]),
          [el('strong', {}, 'Toplam'), '', el('strong', {}, Bicim.paraStr(katToplam))]], { sagaYasla: [2] })
        : el('p', { class: 'bos' }, 'Bu sezonda kalem yok.'),
      el('h2', {}, 'Personel'),
      personel.length
        ? tablo(['Kişi', 'Kategori', 'Tutar', 'Ödenen', 'Kalan'], personel.map((p) => [p.ad, p.kategori, Bicim.paraStr(p.tutar), Bicim.paraStr(p.odenen), Bicim.paraStr(p.tutar - p.odenen)]), { sagaYasla: [2, 3, 4] })
        : el('p', { class: 'bos' }, 'Personel kategorili kalem yok.'));
  },
};

function mahsulTablosu(bugune, satisa) {
  const satisHaritasi = Object.fromEntries(satisa.map((m) => [m.mahsul, m]));
  const bugunHaritasi = Object.fromEntries(bugune.map((m) => [m.mahsul, m]));
  const satirlar = satisa.map((s) => {
    const b = bugunHaritasi[s.mahsul] || s;
    const malBedeli = s.ortak_tl - s.vade_faizi_tl - s.firsat_maliyeti_tl;
    return [s.mahsul, Bicim.sayiStr(s.alan_da, 1), para(malBedeli), para(s.vade_faizi_tl), para(b.firsat_maliyeti_tl), para(s.firsat_maliyeti_tl),
      para(s.kira_tl), para(s.kira_firsat_tl), para(b.tl_da_kendi), para(s.tl_da_kendi), s.tl_da_icar == null ? '-' : para(b.tl_da_icar), s.tl_da_icar == null ? '-' : para(s.tl_da_icar)];
  });
  return el('div', {},
    tablo(['Mahsul', 'Alan (da)', 'Mal bedeli', 'Vade faizi', 'Fırsat maliyeti (bugüne kadar)', 'Fırsat maliyeti (satışa kadar tahmini)', 'Kira', 'Kira fırsat maliyeti',
      'TL/da kendi (bugüne kadar)', 'TL/da kendi (satışa kadar)', 'TL/da icar (bugüne kadar)', 'TL/da icar (satışa kadar)'], satirlar, { sagaYasla: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] }),
    el('p', { class: 'ipucu' }, "Vade faizi tedarikçinin finanse ettiği süre içindir; fırsat maliyeti ödeme gününden satışa kadar paranın başka yerde kazanacağı getiridir. İkisi ayrı satırdır, çifte sayılmaz. İcar sütunu kira ve kira fırsat maliyetini içerir."),
    Object.keys(satisHaritasi).length ? null : el('p', { class: 'bos' }, 'Mahsul yok.'));
}

function bekleyenSatiri(bugune, satisa) {
  return el('div', { class: 'kart-satiri' },
    el('div', { class: 'kart' }, el('div', { class: 'etiket' }, 'Stokta bekleyen paranın maliyeti (bugüne kadar)'), el('div', { class: 'deger' }, Bicim.paraStr(bugune))),
    el('div', { class: 'kart' }, el('div', { class: 'etiket' }, 'Stokta bekleyen paranın maliyeti (satışa kadar tahmini)'), el('div', { class: 'deger' }, Bicim.paraStr(satisa))),
    el('p', { class: 'ipucu' }, 'Alınıp henüz kullanılmamış stoğa bağlı paranın maliyeti. Mahsul toplamına karışmaz; stok kullanılınca mahsullere geçer.'));
}
