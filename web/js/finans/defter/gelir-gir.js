// "Gelir gir": "Ne geldi?" secimi (Urun sattim / Destek geldi / Diger gelir) ve destek-diger gelir formu.
// Veri: defterVeri.gelirKaydet / gelirGuncelle. Hesap ve dogrulama gelir-hesap.js'de.
import { el, alan, bildirim } from '../ortak/ui.js';
import { Bicim } from '../ortak/bicim.js';
import { durum } from '../ortak/durum.js';
import { veriOrtak } from '../ortak/veri-ortak.js';
import { kisiSuzgeci } from '../ortak/kisi-suzgec.js';
import { muhatapSecici } from '../muhatap.js';
import { veri as eskiVeri } from '../veri.js';
import { defterVeri } from './veri-defter.js';
import { YONTEMLER } from './kaydet-hesap.js';
import { odemeAc } from './kaydet.js';
import { DESTEK_ONERILERI, GELIR_TURLERI, gelirTaslagi, gelirDogrula, acikAlacakToplami } from './gelir-hesap.js';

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
  const altTur = el('input', { type: 'text', maxlength: 80, value: mevcut?.alt_tur ?? '', ...(destek ? { list: 'gelir-destek-onerileri' } : {}) });
  const oneriler = destek ? el('datalist', { id: 'gelir-destek-onerileri' }, DESTEK_ONERILERI.map((o) => el('option', { value: o }))) : null;
  const sezon = el('select', {}, sezonlar.map((s) => el('option', { value: s.id }, s.ad)));
  sezon.value = String(mevcut?.sezon_id ?? durum.sezonId ?? sezonlar[0]?.id ?? '');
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
    ...(oneriler ? [oneriler] : []),
    alan(destek ? 'Hangi destek?' : 'Ne için?', altTur),
    alan('Hangi sezonun?', sezon),
    el('div', { class: 'iki-sutun' }, alan('Tutar', tutar), alan('Tarih', tarih)),
    alan('Nereye geldi?', yontem),
    kimden.alan, ipucu);

  let calisiyor = false;
  async function kaydet() {
    if (calisiyor) throw new Error('Kayıt sürüyor.');
    calisiyor = true;
    try {
      const f = { tur, alt_tur: altTur.value, sezon_id: Number(sezon.value) || null, tarih: tarih.value, tutar: Bicim.sayiyiOku(tutar.value), yontem: yontem.value, muhatap_id: null };
      // Dogrula once; yeni kisi gereksiz yere olusmasin.
      const hatalar = [...gelirDogrula(gelirTaslagi(f)), kimden.eksik()].filter(Boolean);
      if (hatalar.length) throw new Error(hatalar.join(' '));
      f.muhatap_id = await kimden.degerAl();
      const t = gelirTaslagi(f);
      // aciklama hep null: defterde "Hangi destek?/Ne için?" (alt_tur) gorunur, duzeltilen metin Nakit/Cari'ye yansir.
      if (mevcut) await defterVeri.gelirGuncelle(mevcut.id, t); else await defterVeri.gelirKaydet(t);
      return mevcut ? 'Kaydedildi.' : 'Gelir kaydedildi.';
    } finally { calisiyor = false; }
  }
  return { kok, kaydet };
}

function sayfaKur(baslikMetni) {
  const arka = el('div', { class: 'kaydet-arka' });
  const sayfa = el('div', { class: 'kaydet-sayfa', role: 'dialog', 'aria-modal': 'true', 'aria-label': baslikMetni });
  arka.append(sayfa);
  const kapat = () => arka.remove();
  arka.addEventListener('click', (e) => { if (e.target === arka) kapat(); });
  document.body.append(arka);
  const baslik = (m) => el('div', { class: 'kaydet-ust' }, el('h3', {}, m),
    el('button', { type: 'button', class: 'kaydet-kapat', 'aria-label': 'Kapat', onclick: kapat }, '×'));
  return { sayfa, kapat, baslik };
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
    const ayar = await eskiVeri.finansmanAyariniAl(durum.sezonId);
    await yeniSatisFormu(ayar, sonra || (async () => {}));
  } catch (e) { bildirim(e.message || 'Satış formu açılamadı.', 'hata'); }
}
