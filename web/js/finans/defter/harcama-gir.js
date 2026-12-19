// "Harcama gir": alttan acilan tek sayfa. Ne aldin, ne kadar, kaca (kalem satirlari), kimden, ne zaman, nasil odedin.
// Tek veri cagrisi (harcama_formu_verisi) + duzenlemede harcama_getir. Hesaplar ve dogrulama harcama-hesap.js'de.
import { el, alan, bildirim } from '../ortak/ui.js';
import { Bicim } from '../ortak/bicim.js';
import { durum } from '../ortak/durum.js';
import { kisiSuzgeci } from '../ortak/kisi-suzgec.js';
import { muhatapSecici } from '../muhatap.js';
import { veri as eskiVeri } from '../veri.js';
import { defterVeri } from './veri-defter.js';
import { YONTEMLER } from './kaydet-hesap.js';
import { kalemSatiri } from './harcama-kalem.js';
import {
  ODEME_SECENEKLERI, vadeSecenekleri, harcamaTaslagi, harcamaDogrula, tarihSezonu, vadeTarihiBul, vadeSecimi, kosulOnerisi, kayittanOdeme,
  eskiNakitMi, eksikGirdiIdleri, secenekEkle,
} from './harcama-hesap.js';

const KANAL_ETIKETI = { kart: 'Hangi bankanın kartı?', kooperatif: 'Hangi kooperatif?' };
const yaziyaCevir = (n) => (n == null ? '' : String(n).replace('.', ','));

/** Secmeli dugme dizisi (tek secim). secenekler: [{kod, ad, alt?}]. */
function dugmeDizisi(etiket, secenekler, degisince) {
  let secili = null;
  const kok = el('div', { class: 'hg-cipler', role: 'radiogroup', 'aria-label': etiket });
  const ciz = (liste) => {
    secenekler = liste;
    kok.replaceChildren(...liste.map((s) => el('button', {
      type: 'button', role: 'radio', class: 'hg-cip' + (s.kod === secili ? ' secili' : ''), 'aria-checked': String(s.kod === secili),
      onclick: () => { dizi.sec(s.kod); degisince(s.kod); },
    }, s.ad, s.alt ? el('small', {}, s.alt) : null)));
  };
  const dizi = {
    kok: el('div', { class: 'alan' }, el('span', { class: 'alan-etiket' }, etiket), kok),
    deger: () => secili,
    sec(kod) { secili = kod; ciz(secenekler); },
    yenile(liste) { ciz(liste); },
  };
  ciz(secenekler);
  return dizi;
}

/** Yeni harcama ({}) ya da duzenleme ({alimId} | {islemNo}). sonra: kayit basarili olunca cagrilir. */
export async function harcamaGirAc({ alimId = null, islemNo = null } = {}, sonra) {
  const duzenle = alimId != null || !!islemNo;
  const baslikMetni = duzenle ? 'Harcamayı düzelt' : 'Harcama gir';
  const arka = el('div', { class: 'kaydet-arka' });
  const sayfa = el('div', { class: 'kaydet-sayfa', role: 'dialog', 'aria-modal': 'true', 'aria-label': baslikMetni });
  arka.append(sayfa);
  const kapat = () => arka.remove();
  arka.addEventListener('click', (e) => { if (e.target === arka) kapat(); });
  document.body.append(arka);
  const baslik = el('div', { class: 'kaydet-ust' }, el('h3', {}, baslikMetni),
    el('button', { type: 'button', class: 'kaydet-kapat', 'aria-label': 'Kapat', onclick: kapat }, '×'));
  sayfa.replaceChildren(baslik, el('div', { class: 'yukleniyor' }, 'Yükleniyor…'));

  let v, kayit = null;
  try {
    [v, kayit] = await Promise.all([defterVeri.harcamaFormuVerisi(), duzenle ? defterVeri.harcamaGetir({ alimId, islemNo }) : null]);
    // Duzenlenen kayitta pasif girdi varsa (form verisi yalniz aktifleri verir) tek ek cagriyla eklenir; aramada gorunmez.
    const eksik = eksikGirdiIdleri(kayit, v.girdiler);
    if (eksik.length) {
      const pasifler = await defterVeri.girdileriGetir(eksik);
      v.girdiler.push(...pasifler.map((g) => ({ ...g, stoklu: !!g.stoklu, pasif: true, alimi_var: true, son_fiyatlar: [] })));
    }
  } catch (e) {
    sayfa.replaceChildren(baslik, el('div', { class: 'hata-kutu', role: 'alert' }, e.message || String(e)));
    return;
  }

  // ---- Kalemler ----
  const kalemKap = el('div', {});
  const satirlar = [];
  const toplam = el('div', { class: 'kaydet-toplam' });
  const yazToplam = () => {
    const t = satirlar.reduce((s, x) => Math.round((s + x.tutar()) * 100) / 100, 0);
    toplam.textContent = `Toplam ${Bicim.paraStr(t)}`;
    satirlar.forEach((x) => x.kaldirGoster(satirlar.length > 1));
  };
  async function kalemEkle(ilk = null) {
    const satir = await kalemSatiri({
      veri: v, degisti: yazToplam, kalemSecildi,
      kaldir: () => { satirlar.splice(satirlar.indexOf(satir), 1); satir.kok.remove(); yazToplam(); },
    }, ilk);
    satirlar.push(satir);
    kalemKap.append(satir.kok);
    yazToplam();
    return satir;
  }
  const ekleDugme = el('button', { type: 'button', class: 'buton buton-ikincil hg-ekle', onclick: async () => {
    const s = await kalemEkle();
    s.kok.querySelector('input')?.focus();
  } }, '+ Kalem ekle');

  // ---- Kimden, ne zaman ----
  const ted = kisiSuzgeci('tedarikci');
  const kimden = await muhatapSecici(v.muhataplar, ted.varsayilanTur, ted.suz, 'Kimden?', { hepsiniGoster: true, secili: kayit?.muhatap_id ?? null });
  const tarih = el('input', { type: 'date', value: kayit?.tarih ?? Bicim.bugunIso() });
  const sezon = () => tarihSezonu(tarih.value, durum.sezonlar);

  // ---- Nasil odedin ----
  let odemeDokunuldu = duzenle; // duzenlemede kayittaki kosul esas; saticinin son kosulu ezmez
  let odemeOnDoldu = false; // odeme yalniz saticinin son kosulundan geldiyse true
  const eskiNakit = eskiNakitMi(kayit); // v1 nakit alim: Pesin kaldikca pesin anahtari gitmez, odemeler tasinir
  const odeme = dugmeDizisi('Nasıl ödedin?', ODEME_SECENEKLERI, (kod) => { odemeDokunuldu = true; odemeDegisti(kod); });
  const yontem = dugmeDizisi('Nasıl ödendi?', Object.entries(YONTEMLER).map(([kod, ad]) => ({ kod, ad })), () => {});
  const vadeSecenekListesi = () => vadeSecenekleri(tarih.value, sezon()).map((o) => ({ ...o, alt: o.tarih ? Bicim.tarihStr(o.tarih) : null }));
  const vade = dugmeDizisi('Ne zaman ödenecek?', vadeSecenekListesi(), (kod) => {
    if (kod === 'tarih' && !vadeElle.value) vadeElle.value = Bicim.ayEkle(tarih.value, 1);
    gorunum();
  });
  const vadeElle = el('input', { type: 'date' });
  const vadeElleKap = alan('Vade tarihi', vadeElle);
  const faiz = el('input', { type: 'text', inputmode: 'decimal', placeholder: '0' });
  const faizKap = alan('Vade farkı % (yıllık)', faiz, 'İsteğe bağlı. Satıcı geç ödemeye fark ekliyorsa yaz.');
  const kurum = kisiSuzgeci('kurum');
  const alacakli = await muhatapSecici(v.muhataplar, kurum.varsayilanTur, kurum.suz, KANAL_ETIKETI.kart, { hepsiniGoster: true, secili: kayit?.alacakli_id ?? null });
  const alacakliEtiket = alacakli.alan.querySelector('.alan-etiket');
  const urunAdi = el('select', {}, el('option', { value: '' }, '— seç —'),
    ...secenekEkle(v.mahsuller || [], kayit?.urun_borcu_adi).map((m) => el('option', { value: m }, m)));
  const urunKg = el('input', { type: 'text', inputmode: 'decimal', placeholder: 'kg' });
  const urunKap = el('div', { class: 'iki-sutun' }, alan('Hangi ürünle?', urunAdi), alan('Kaç kg?', urunKg));
  const vadeKap = el('div', {}, vade.kok, vadeElleKap, faizKap);
  const odenenBilgi = el('small', { class: 'hg-bilgi' });

  function gorunum() {
    const o = odeme.deger();
    yontem.kok.hidden = o !== 'pesin' || eskiNakit;
    vadeKap.hidden = !['vadeli', 'kart', 'kooperatif'].includes(o);
    faizKap.hidden = o !== 'vadeli'; // kart ve kooperatif faizsiz (V6)
    vadeElleKap.hidden = vade.deger() !== 'tarih';
    alacakli.alan.hidden = !(o === 'kart' || o === 'kooperatif');
    if (KANAL_ETIKETI[o]) alacakliEtiket.textContent = KANAL_ETIKETI[o];
    urunKap.hidden = o !== 'urunle';
  }
  function odemeDegisti(kod) {
    if ((kod === 'kart' || kod === 'kooperatif') && !vade.deger()) vade.sec('hasat');
    if (kod === 'pesin' && !yontem.deger()) yontem.sec('nakit');
    gorunum();
  }
  function kosulUygula() {
    if (odemeDokunuldu) return;
    const o = kosulOnerisi(v.son_kosullar, kimden.secici.value);
    if (!o) {
      // Onceki saticidan gelen on dolum yeni saticiya tasinmaz: bos forma don.
      if (odemeOnDoldu) { odemeOnDoldu = false; odeme.sec(null); yontem.sec(null); vade.sec(null); gorunum(); }
      return;
    }
    odemeOnDoldu = true;
    odeme.sec(o.odeme);
    if (o.alacakli_id) alacakli.sec(o.alacakli_id);
    odemeDegisti(o.odeme);
  }
  function kalemSecildi(oneri) {
    if (oneri?.muhatap_id != null && !kimden.secici.value) { kimden.sec(oneri.muhatap_id); kosulUygula(); }
  }
  kimden.secici.addEventListener('change', kosulUygula);
  tarih.addEventListener('change', () => { vade.yenile(vadeSecenekListesi()); });

  // ---- Duzenleme ya da bos form ----
  if (kayit) {
    const o = kayittanOdeme(kayit);
    odeme.sec(o);
    if (kayit.pesin?.yontem) yontem.sec(kayit.pesin.yontem);
    const vk = vadeSecimi(kayit.vade_tarihi, kayit.tarih, sezon());
    if (vk) { vade.sec(vk); if (vk === 'tarih') vadeElle.value = kayit.vade_tarihi; }
    faiz.value = Number(kayit.faiz_yillik_yuzde) ? yaziyaCevir(kayit.faiz_yillik_yuzde) : '';
    urunAdi.value = kayit.urun_borcu_adi ?? '';
    urunKg.value = yaziyaCevir(kayit.urun_borcu_kg);
    if ((o !== 'pesin' || eskiNakit) && Number(kayit.odenen) > 0) {
      odenenBilgi.textContent = `Bu alım için ${Bicim.paraStr(kayit.odenen)} ödendi; ödemeler düzeltilen kayda geçer.`;
    }
    odemeDegisti(o);
    for (const k of kayit.kalemler || []) await kalemEkle(k);
  }
  if (!satirlar.length) await kalemEkle();
  gorunum();

  // ---- Taslak ve kayit ----
  const secilen = (m) => (m.secici.value === '__yeni__' ? '__yeni__' : Number(m.secici.value) || null);
  const kanalli = () => ['kart', 'kooperatif'].includes(odeme.deger());
  const taslakYap = ({ muhatapId, alacakliId }) => harcamaTaslagi({
    tarih: tarih.value, muhatap_id: muhatapId, odeme: odeme.deger(), yontem: yontem.deger(), eskiNakit,
    vade_tarihi: vadeTarihiBul(vade.deger(), tarih.value, sezon(), vadeElle.value),
    faiz_yillik_yuzde: Bicim.sayiyiOku(faiz.value) ?? 0, alacakli_id: kanalli() ? alacakliId : null,
    urun_borcu_adi: urunAdi.value, urun_borcu_kg: Bicim.sayiyiOku(urunKg.value), not: kayit?.not ?? null,
    kalemler: satirlar.map((s) => s.kalem()),
  });

  const hata = el('div', { class: 'iletisim-hata gizli', role: 'alert' });
  const kaydet = el('button', { type: 'button', class: 'buton buton-birincil' }, duzenle ? 'Değişikliği kaydet' : 'Harcamayı kaydet');
  let calisiyor = false;
  kaydet.onclick = async () => {
    if (calisiyor) return; // cift dokunmada iki kayit olmasin
    calisiyor = true; kaydet.disabled = true; hata.classList.add('gizli');
    try {
      // 1. Dogrula (yeni kisi ve kalem gereksiz yere olusmasin)
      const on = taslakYap({ muhatapId: null, alacakliId: secilen(alacakli) });
      const hatalar = new Set([...satirlar.flatMap((s) => s.dogrula()), kimden.eksik(), kanalli() ? alacakli.eksik() : null,
        ...(odeme.deger() ? harcamaDogrula(on, v.kategoriler).hatalar : ['Nasıl ödediğini seç.'])]);
      hatalar.delete(null);
      if (hatalar.size) throw new Error([...hatalar].join(' '));
      // 2. Yeni kalemler, 3. yeni kisiler
      for (const s of satirlar) await s.girdiOlustur((g) => eskiVeri.girdiEkle(g));
      const muhatapId = await kimden.degerAl();
      const alacakliId = kanalli() ? await alacakli.degerAl() : null;
      for (const s of satirlar) await s.personelCoz();
      // 4. Kaydet ya da duzelt
      const t = taslakYap({ muhatapId, alacakliId });
      t.kalemler = t.kalemler.map(({ girdi_stoklu: _s, ...k }) => k);
      if (duzenle) await defterVeri.harcamaDuzelt(kayit.alim_id, t);
      else await defterVeri.harcamaKaydet(t);
    } catch (e) {
      hata.textContent = e.message || String(e); hata.classList.remove('gizli');
      hata.scrollIntoView?.({ block: 'nearest' });
      kaydet.disabled = false; calisiyor = false;
      return;
    }
    // 5. Kayit tamam; yenileme hatasi kayit hatasi gibi gosterilmez (sayfa kapandi), ayrica bildirilir.
    kapat();
    bildirim('Harcama kaydedildi.');
    try { if (sonra) await sonra(); } catch { bildirim('Ekran yenilenemedi.', 'hata'); }
  };

  sayfa.replaceChildren(baslik,
    kalemKap, ekleDugme,
    kimden.alan,
    alan('Ne zaman?', tarih),
    odeme.kok, yontem.kok, vadeKap, alacakli.alan, urunKap, odenenBilgi,
    hata,
    el('div', { class: 'kaydet-alt' }, toplam, kaydet));
}
