// "Gelir gir": "Ne geldi?" secimi (Urun sattim / Destek geldi / Diger gelir) ve destek-diger gelir formu.
// Veri: defterVeri.gelirKaydet / gelirGuncelle. Hesap ve dogrulama gelir-hesap.js'de.
import { el, alan, bildirim } from '../ortak/ui.js';
import { sayfaKur } from './alt-sayfa.js';
import { Bicim } from '../ortak/bicim.js';
import { durum } from '../ortak/durum.js';
import { veriOrtak } from '../ortak/veri-ortak.js';
import { sezonlariYenile } from '../ortak/kabuk.js';
import { kisiSuzgeci } from '../ortak/kisi-suzgec.js';
import { muhatapSecici } from '../muhatap.js';
import { veri as eskiVeri } from '../veri.js';
import { defterVeri } from './veri-defter.js';
import { YONTEMLER } from './kaydet-hesap.js';
import { odemeAc } from './kaydet.js';
import { DESTEKLER, DIGER_DESTEK, destekSecimi, sezonSecenekleri, GELIR_TURLERI, gelirTaslagi, gelirDogrula, acikAlacakToplami } from './gelir-hesap.js';

const yaziyaCevir = (n) => (n == null ? '' : String(n).replace('.', ','));

/**
 * Destek / diger gelir formu. mevcut: duzenlenen gelir satiri (tur'u o belirler). Doner: {kok, kaydet()}; kaydet() dogrular,
 * yazar ve basari iletisini doner, hata varsa Error firlatir. tahsilatSonra: "Tahsil et" odemesi kaydedilince cagrilir;
 * formuKapat: "Tahsil et" odeme sayfasini acmadan once gelir sayfasini kapatir (ikisi birden kaydedilmesin).
 */
export async function gelirFormu({ tur, mevcut = null }, { tahsilatSonra, formuKapat } = {}) {
  tur = mevcut?.tur || tur;
  const [muhataplar, yukler] = await Promise.all([veriOrtak.muhatapListele(), defterVeri.yukumlulukler({ yon: 'alacak' })]);
  const sezonlar = durum.sezonlar?.length ? durum.sezonlar : await veriOrtak.sezonlariListele();

  const destek = tur === 'destek';
  const ilk = destekSecimi(destek ? mevcut?.alt_tur : null);
  const altTur = el('input', { type: 'text', maxlength: 80, value: destek ? ilk.metin : mevcut?.alt_tur ?? '' });
  const destekSec = destek ? el('select', {}, el('option', { value: '' }, '— seç —'), [...DESTEKLER, DIGER_DESTEK].map((d) => el('option', { value: d }, d))) : null;
  const digerAlani = destek ? alan('Desteğin adı', altTur) : null;
  if (destek) {
    destekSec.value = ilk.secim;
    digerAlani.hidden = ilk.secim !== DIGER_DESTEK;
    destekSec.addEventListener('change', () => { digerAlani.hidden = destekSec.value !== DIGER_DESTEK; if (!digerAlani.hidden) altTur.focus(); });
  }
  const altTurDegeri = () => (destek && destekSec.value !== DIGER_DESTEK ? destekSec.value : altTur.value);

  const secenekler = sezonSecenekleri(sezonlar, Bicim.bugunIso());
  const sezon = el('select', {}, secenekler.map((s) => el('option', { value: s.deger }, s.ad)));
  // Destek bir yil geriden gelir: yeni destekte bir onceki sezon secili gelir (Iso, 2026-12-23).
  const gecenSezon = secenekler.filter((s) => s.baslangic <= Bicim.ayEkle(Bicim.bugunIso(), -12))[0]?.deger;
  sezon.value = String(mevcut?.sezon_id ?? (destek ? gecenSezon : null) ?? durum.sezonId ?? secenekler[0].deger);
  const tutar = el('input', { type: 'text', inputmode: 'decimal', placeholder: '0,00', value: yaziyaCevir(mevcut?.tutar) });
  const tarih = el('input', { type: 'date', value: mevcut?.tarih ?? Bicim.bugunIso() });
  const yontem = el('select', {}, Object.entries(YONTEMLER).map(([k, v]) => el('option', { value: k }, v)));
  yontem.value = mevcut?.yontem || 'havale';
  const kurum = kisiSuzgeci('kurum');
  const kimden = await muhatapSecici(muhataplar, kurum.varsayilanTur, kurum.suz, 'Kimden? (isteğe bağlı)', { hepsiniGoster: true, secili: mevcut?.muhatap_id ?? null });

  const ipucu = el('div', { class: 'hg-bilgi', hidden: true });
  const ipucuGuncelle = () => {
    const id = Number(kimden.secici.value) || null;
    const t = acikAlacakToplami(yukler, id);
    if (!t) { ipucu.hidden = true; return; }
    ipucu.replaceChildren(el('span', {}, `Bu kişiden ${Bicim.paraStr(t)} alacağın var. `),
      el('button', { type: 'button', class: 'buton buton-ikincil', onclick: () => { formuKapat?.(); odemeAc({ yon: 'giris', muhatapId: id }, tahsilatSonra); } }, 'Tahsil et'));
    ipucu.hidden = false;
  };
  kimden.secici.addEventListener('change', ipucuGuncelle);
  ipucuGuncelle();

  const kok = el('div', {},
    destek ? [alan('Hangi destek?', destekSec), digerAlani] : alan('Ne için?', altTur),
    alan('Hangi sezonun?', sezon),
    el('div', { class: 'iki-sutun' }, alan('Tutar', tutar), alan('Tarih', tarih)),
    alan('Nereye geldi?', yontem),
    kimden.alan, ipucu);

  let calisiyor = false;
  async function kaydet() {
    if (calisiyor) throw new Error('Kayıt sürüyor.');
    calisiyor = true;
    try {
      const f = { tur, alt_tur: altTurDegeri(), sezon_id: sezon.value, tarih: tarih.value, tutar: Bicim.sayiyiOku(tutar.value), yontem: yontem.value, muhatap_id: null };
      // Dogrula once; yeni kisi gereksiz yere olusmasin.
      const hatalar = [...gelirDogrula(gelirTaslagi(f)), kimden.eksik()].filter(Boolean);
      if (hatalar.length) throw new Error(hatalar.join(' '));
      const yeniSezon = sezon.value.startsWith('yeni:');
      f.sezon_id = yeniSezon ? await veriOrtak.sezonGaranti(sezon.value.slice(5)) : Number(sezon.value);
      f.muhatap_id = await kimden.degerAl();
      const t = gelirTaslagi(f);
      // aciklama hep null: defterde "Hangi destek?/Ne için?" (alt_tur) gorunur, duzeltilen metin Nakit/Cari'ye yansir.
      if (mevcut) await defterVeri.gelirGuncelle(mevcut.id, t); else await defterVeri.gelirKaydet(t);
      if (yeniSezon) await sezonlariYenile().catch(() => {});
      // Baska sezona yazilan gelir acik listede gorunmez: nereye gittigi soylenir.
      if (f.sezon_id !== durum.sezonId) return `Gelir ${sezon.selectedOptions[0].textContent} sezonuna kaydedildi. Görmek için üstten o sezonu seç.`;
      return mevcut ? 'Kaydedildi.' : 'Gelir kaydedildi.';
    } finally { calisiyor = false; }
  }
  return { kok, kaydet };
}

/** Form sayfasi. tur: 'destek' | 'diger'; mevcut: duzenlenen gelir; sonra: kayit sonrasi yenileme. */
async function formSayfasi({ tur, mevcut = null }, sonra) {
  const { sayfa, kapat, baslik } = sayfaKur('Gelir');
  const ad = mevcut ? 'Geliri düzelt' : GELIR_TURLERI[tur];
  sayfa.replaceChildren(baslik(ad), el('div', { class: 'yukleniyor' }, 'Yükleniyor…'));
  let f;
  try { f = await gelirFormu({ tur, mevcut }, { tahsilatSonra: sonra, formuKapat: kapat }); }
  catch (e) { sayfa.replaceChildren(baslik(ad), el('div', { class: 'hata-kutu', role: 'alert' }, e.message || String(e))); return; }
  const hata = el('div', { class: 'iletisim-hata gizli', role: 'alert' });
  const dugme = el('button', { type: 'button', class: 'buton buton-birincil' }, mevcut ? 'Değişikliği kaydet' : 'Geliri kaydet');
  dugme.onclick = async () => {
    dugme.disabled = true; hata.classList.add('gizli');
    let ileti;
    try { ileti = await f.kaydet(); }
    catch (e) { hata.textContent = e.message || String(e); hata.classList.remove('gizli'); dugme.disabled = false; return; }
    kapat();
    bildirim(ileti);
    try { if (sonra) await sonra(); } catch { bildirim('Ekran yenilenemedi.', 'hata'); }
  };
  sayfa.replaceChildren(baslik(ad), f.kok, hata, el('div', { class: 'kaydet-alt' }, dugme));
}

/** Duzenleme: gelir satiri ile formu acar. */
export const gelirDuzenleAc = (mevcut, sonra) => formSayfasi({ tur: mevcut.tur, mevcut }, sonra);

/** "Ne geldi?" secimi. sonra: kayit basarili olunca cagrilir. */
export async function gelirGirAc(sonra) {
  const { sayfa, kapat, baslik } = sayfaKur('Ne geldi?');
  const sec = (f) => { kapat(); return f(); };
  sayfa.replaceChildren(baslik('Ne geldi?'), el('div', { class: 'kaydet-secim' },
    el('button', { type: 'button', class: 'buton buton-birincil', onclick: () => sec(() => urunSattim(sonra)) }, 'Ürün sattım'),
    el('button', { type: 'button', class: 'buton buton-ikincil', onclick: () => sec(() => formSayfasi({ tur: 'destek' }, sonra)) }, 'Destek geldi'),
    el('button', { type: 'button', class: 'buton buton-ikincil', onclick: () => sec(() => formSayfasi({ tur: 'diger' }, sonra)) }, 'Diğer gelir')));
}

async function urunSattim(sonra) {
  try {
    const { yeniSatisFormu } = await import('../ekran-satislar.js');
    const ayar = await eskiVeri.satisTarihleriniAl(durum.sezonId);
    await yeniSatisFormu(ayar, sonra || (async () => {}));
  } catch (e) { bildirim(e.message || 'Satış formu açılamadı.', 'hata'); }
}
