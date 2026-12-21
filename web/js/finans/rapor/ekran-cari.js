// Cari: odenecek/alinacak yaslandirma kartlari, kisi listesi ve kisi detayi (acik kalemler + son hareketler, "Iptal et").
import { el, iletisim, onayIste, bildirim, ODEME_SEKLI_AD } from '../ortak/ui.js';
import { raporVeri } from './veri-rapor.js';
import { defterVeri } from '../defter/veri-defter.js';
import { odemeAc } from '../defter/kaydet.js';
import { YONTEMLER } from '../defter/kaydet-hesap.js';
import { Bicim } from '../ortak/bicim.js';
import { kisiDuzenleAc, islemDuzenleAc } from './cari-duzenle.js';
import { cariSirala, iptalOnayMetni, hareketAciklamasi } from './durum-hesap.js';

const KOVA_AD = { vadesiz: 'Vadesiz', gecikmis: 'Gecikmiş', '0-14 gun': '0–14 gün', '15-60 gun': '15–60 gün', '60+ gun': '60+ gün' };
const yontemAd = (y) => YONTEMLER[y] || ODEME_SEKLI_AD[y] || y || '-';
const kgMetin = (k) => `${Bicim.sayiStr(k.miktar, 0)} kg ${k.mahsul || ''} (ürünle)`.replace('  ', ' ');

function yasKarti(baslik, kovalar) {
  return el('section', { class: 'durum-bolum' }, el('h2', {}, baslik),
    el('ul', { class: 'cari-kovalar' }, kovalar.map((k) => el('li', { class: k.kova === 'gecikmis' && k.adet > 0 ? 'cari-kova cari-gecikmis' : 'cari-kova' },
      el('span', { class: 'etiket' }, KOVA_AD[k.kova] || k.kova), el('strong', {}, Bicim.paraStr(k.tutar)), el('span', { class: 'ipucu' }, `${k.adet} kalem`)))));
}

function kisiKarti(k, ac) {
  return el('li', {}, el('button', { type: 'button', class: 'cari-kisi', onclick: () => ac(k) },
    el('strong', {}, k.ad), k.gecikti ? el('span', { class: 'nakit-gecikti' }, 'Gecikti') : null,
    k.odenecek > 0 ? el('span', { class: 'cari-tutar' }, `Ödenecek ${Bicim.paraStr(k.odenecek)}`) : null,
    k.alinacak > 0 ? el('span', { class: 'cari-tutar' }, `Alınacak ${Bicim.paraStr(k.alinacak)}`) : null,
    k.kg.map((g) => el('span', { class: 'cari-kg' }, (g.yon === 'alacak' ? 'Alınacak ' : 'Ödenecek ') + kgMetin(g)))));
}

async function iptalEt(h, kapat, yenile) {
  if (!(await onayIste(iptalOnayMetni(h), 'İptal et'))) return;
  try { await defterVeri.islemIptal(h.islem_no); } catch (e) { bildirim(e.message || 'İptal edilemedi.', 'hata'); return; }
  kapat(); bildirim(h.yon === 'giris' ? 'Tahsilat iptal edildi.' : 'Ödeme iptal edildi.'); await yenile();
}

async function ayrintiAc(k, yenile) {
  // Kapananlar da gelir: hareket satiri bagli oldugu kalemin aciklamasini gosterir (odeme satirinda yalniz not var).
  const yukler = await defterVeri.yukumlulukler({ muhatapId: k.muhatapId ?? undefined, sadeceAcik: false });
  let acik = yukler.filter((y) => y.kalan > 0);
  let hareketler = [];
  if (k.muhatapId == null) acik = acik.filter((y) => y.muhatap_id == null);
  else hareketler = (await defterVeri.hareketler({ muhatapId: k.muhatapId })).slice(0, 10);
  let pencere;
  const kalem = (y) => {
    const borc = y.yon === 'borc', kg = y.birim === 'kg';
    return el('li', { class: 'nakit-kalem' },
      el('div', { class: 'nakit-kalem-metin' }, el('strong', {}, y.aciklama || y.kod),
        el('span', {}, y.vade_tarihi ? Bicim.tarihStr(y.vade_tarihi) : 'Vadesiz'), y.vade_durumu === 'gecikti' ? el('span', { class: 'nakit-gecikti' }, 'Gecikti') : null),
      el('span', { class: 'nakit-tutar' }, kg ? kgMetin({ miktar: y.kalan, mahsul: y.mahsul }) : (borc ? '' : '+') + Bicim.paraStr(y.kalan)),
      kg ? el('span') : el('button', { type: 'button', class: 'buton buton-ikincil', onclick: () => { pencere.kapat(); odemeAc({ yon: borc ? 'cikis' : 'giris', muhatapId: y.muhatap_id ?? undefined, kod: y.kod }, yenile); } }, borc ? 'Öde' : 'Tahsil et'));
  };
  const hareket = (h) => el('li', { class: 'nakit-kalem' },
    el('div', { class: 'nakit-kalem-metin' }, el('strong', {}, Bicim.tarihStr(h.tarih)), el('span', {}, [yontemAd(h.yontem), hareketAciklamasi(h, yukler)].filter(Boolean).join(' · '))),
    el('span', { class: 'nakit-tutar' }, (h.yon === 'giris' ? '+' : '') + (h.birim === 'kg' ? `${Bicim.sayiStr(h.miktar, 0)} kg` : Bicim.paraStr(h.miktar))),
    h.islem_no ? el('span', { class: 'nakit-kalem-islem' }, el('button', { type: 'button', class: 'buton buton-ikincil', onclick: () => islemDuzenleAc(h, () => pencere.kapat(), yenile).catch((e) => bildirim(e.message, 'hata')) }, 'Düzenle'), ' ',
      el('button', { type: 'button', class: 'buton buton-ikincil', onclick: () => iptalEt(h, () => pencere.kapat(), yenile) }, 'İptal et')) : el('span'));
  const govde = el('div', { class: 'cari-ayrinti' },
    k.muhatapId == null ? null : el('button', { type: 'button', class: 'buton buton-ikincil', onclick: () => kisiDuzenleAc(k, () => pencere.kapat(), yenile).catch((e) => bildirim(e.message, 'hata')) }, 'Kişiyi düzenle'),
    el('h4', {}, 'Açık kalemler'), acik.length ? el('ul', { class: 'nakit-liste' }, acik.map(kalem)) : el('p', { class: 'bos' }, 'Açık kalem yok.'),
    k.muhatapId == null ? null : el('h4', {}, 'Son hareketler'),
    k.muhatapId == null ? null : (hareketler.length ? el('ul', { class: 'nakit-liste' }, hareketler.map(hareket)) : el('p', { class: 'bos' }, 'Hareket yok.')));
  pencere = iletisim(k.ad, govde, [{ ad: 'Kapat', tur: '' }]);
}

export const ekran = {
  ad: 'Cari',
  async goster(kap) {
    const yenile = async () => { kap.replaceChildren(); await this.goster(kap); };
    const bugun = Bicim.bugunIso();
    const [cari, borc, alacak] = await Promise.all([raporVeri.cari(bugun), raporVeri.yaslandirma('borc', bugun), raporVeri.yaslandirma('alacak', bugun)]);
    const kisiler = cariSirala(cari);
    kap.append(yasKarti('Ödenecek', borc), yasKarti('Alınacak', alacak),
      el('section', { class: 'durum-bolum' }, el('h2', {}, 'Kişiler'),
        kisiler.length ? el('ul', { class: 'cari-liste' }, kisiler.map((k) => kisiKarti(k, (x) => ayrintiAc(x, yenile).catch((e) => bildirim(e.message, 'hata')))))
          : el('p', { class: 'bos' }, 'Kimseye borç ya da alacak yok.')));
  },
};
