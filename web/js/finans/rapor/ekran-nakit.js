// Nakit: sezonun 12 ayi (gelen, giden, kasa), "gereken ek para" ve odenecek/alinacak listesi ("Ode" / "Tahsil et").
import { el } from '../ortak/ui.js';
import { raporVeri } from './veri-rapor.js';
import { defterVeri } from '../defter/veri-defter.js';
import { kaydetAc } from '../defter/kaydet.js';
import { durum } from '../ortak/durum.js';
import { Bicim } from '../ortak/bicim.js';
import { nakitOzeti, nakitListesi } from './durum-hesap.js';

/** Kasa: eksi ise "açık" kelimesi de yazilir (durum yalniz renkle belirtilmez). */
const kasaStr = (v) => (v < 0 ? `${Bicim.paraStr(-v)} açık` : Bicim.paraStr(v));
const n = (v) => Number(v) || 0;
const yuvarla = (v) => Math.round(v * 100) / 100;

function kartlar(o) {
  const kart = (etiket, deger) => el('div', { class: 'kart durum-kart' }, el('span', { class: 'etiket' }, etiket), el('span', { class: 'deger' }, deger));
  return el('div', { class: 'kart-satiri' }, kart('Gereken ek para', Bicim.paraStr(o.ihtiyac)), kart('En sıkışık ay', o.enSikisikAy ? Bicim.ayStr(o.enSikisikAy) : '-'));
}

/** Gecmis aylar yalniz gerceklesen; bu ay ve sonrasi gerceklesen + beklenen. */
function ayliste(aylar, buAy) {
  return el('ul', { class: 'nakit-aylar' }, aylar.map((a) => {
    const ay = String(a.ay), gecmis = ay < buAy;
    const gelen = gecmis ? n(a.gelen) : yuvarla(n(a.gelen) + n(a.beklenen_gelen));
    const giden = gecmis ? n(a.giden) : yuvarla(n(a.giden) + n(a.beklenen_giden));
    const kasa = n(a.kumulatif);
    return el('li', { class: ay === buAy ? 'nakit-bu-ay' : '' },
      el('strong', {}, Bicim.ayStr(ay), ay === buAy ? el('span', { class: 'nakit-etiket' }, 'Bu ay') : null),
      el('span', {}, `Gelen ${Bicim.paraStr(gelen)}`), el('span', {}, `Giden ${Bicim.paraStr(giden)}`),
      el('span', { class: 'nakit-kasa' + (kasa < 0 ? ' durum-acik' : '') }, `Kasa ${kasaStr(kasa)}`));
  }));
}

function kalem(y, yenile) {
  const borc = y.yon === 'borc';
  return el('li', { class: 'nakit-kalem' },
    el('div', { class: 'nakit-kalem-metin' },
      el('strong', {}, y.muhatap_ad || 'Kişi seçilmemiş'),
      el('span', {}, [y.aciklama, y.vade_tarihi ? Bicim.tarihStr(y.vade_tarihi) : null].filter(Boolean).join(' · ')),
      y.gecikti ? el('span', { class: 'nakit-gecikti' }, 'Gecikti') : null),
    el('span', { class: 'nakit-tutar' }, (borc ? '' : '+') + Bicim.paraStr(y.kalan)),
    el('button', { type: 'button', class: 'buton buton-ikincil', onclick: () => kaydetAc({ yon: borc ? 'cikis' : 'giris', muhatapId: y.muhatap_id, kod: y.kod }, yenile) }, borc ? 'Öde' : 'Tahsil et'));
}

export const ekran = {
  ad: 'Nakit',
  async goster(kap) {
    const yenile = async () => { kap.replaceChildren(); await this.goster(kap); };
    const bugun = Bicim.bugunIso();
    const [aylar, acik] = await Promise.all([raporVeri.nakitAylik(durum.sezonId, bugun), defterVeri.yukumlulukler({ sadeceAcik: true })]);
    const sezon = durum.sezonlar.find((s) => s.id === durum.sezonId) || { baslangic: String(aylar[0]?.ay ?? bugun), bitis: Bicim.ayEkle(String(aylar[aylar.length - 1]?.ay ?? bugun), 1) };
    const liste = nakitListesi(acik, sezon, bugun);
    const bos = !liste.tarihli.length && !liste.tarihsiz.length;
    kap.append(
      kartlar(nakitOzeti(aylar)), el('p', { class: 'ipucu' }, 'Başlangıç kasası sıfır sayılır.'),
      el('section', { class: 'durum-bolum' }, el('h2', {}, 'Aylar'), ayliste(aylar, bugun.slice(0, 7) + '-01')),
      el('section', { class: 'durum-bolum' }, el('h2', {}, 'Ödenecekler ve alınacaklar'),
        bos ? el('p', { class: 'bos' }, 'Bu sezon ödenecek ya da alınacak bir şey yok.') : null,
        liste.tarihli.length ? el('ul', { class: 'nakit-liste' }, liste.tarihli.map((y) => kalem(y, yenile))) : null),
      liste.tarihsiz.length ? el('section', { class: 'durum-bolum' }, el('h2', {}, 'Tarihi belli olmayanlar'),
        el('ul', { class: 'nakit-liste' }, liste.tarihsiz.map((y) => kalem(y, yenile)))) : null);
  },
};
