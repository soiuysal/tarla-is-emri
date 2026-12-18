// "+ Kaydet" form govdeleri: borc ode / tahsilat ve pesin harcama. Her biri { kok, toplam(), taslak(), kaydet() } doner.
import { el, alan } from '../ortak/ui.js';
import { Bicim } from '../ortak/bicim.js';
import { veriOrtak } from '../ortak/veri-ortak.js';
import { defterVeri } from './veri-defter.js';
import { YONTEMLER, dagit, odemeTaslagiDogrula, pesinTaslagiDogrula } from './kaydet-hesap.js';

const sayi = (girdi) => Bicim.sayiyiOku(girdi.value) ?? 0;
const secenekler = (liste, bosMetin) => [bosMetin ? el('option', { value: '' }, bosMetin) : null, ...liste.map(([d, m]) => el('option', { value: d }, m))];
const yontemSecici = () => el('select', {}, secenekler(Object.entries(YONTEMLER)));
const tarihGirdisi = () => el('input', { type: 'date', value: Bicim.bugunIso() });
const sayiGirdisi = () => el('input', { type: 'text', inputmode: 'decimal', placeholder: '0,00' });

/** Borc ode (yon: cikis) ya da tahsilat (yon: giris). baslangic: { muhatapId, kod } */
export async function odemeFormu(yon, baslangic = {}) {
  const giris = yon === 'giris';
  const [yukler, muhataplar] = await Promise.all([defterVeri.yukumlulukler({ yon: giris ? 'alacak' : 'borc' }), veriOrtak.muhatapListele()]);
  const acik = yukler.filter((y) => y.birim === 'TL' && y.kalan > 0);
  const kisiler = muhataplar.filter((m) => acik.some((y) => y.muhatap_id === m.id));
  const kisi = el('select', {}, secenekler(kisiler.map((m) => [m.id, m.ad]), 'Seç…'));
  const tarih = tarihGirdisi(), yontem = yontemSecici(), tutar = sayiGirdisi();
  const not = el('input', { type: 'text', maxlength: 200 });
  const liste = el('div', { class: 'kaydet-kalemler' });
  const bilgi = el('div', { class: 'kaydet-bilgi' });
  let satirlar = [], artan = 0;

  const secili = () => satirlar.filter((s) => s.kutu.checked).map((s) => ({ kod: s.y.kod, tutar: Math.min(sayi(s.tutar), s.y.kalan) })).filter((k) => k.tutar > 0);
  const toplam = () => secili().reduce((t, k) => Math.round((t + k.tutar) * 100) / 100, 0);
  const bilgiYaz = () => { bilgi.textContent = artan > 0 ? `Seçilen ${giris ? 'alacaklardan' : 'borçlardan'} ${Bicim.paraStr(artan)} fazla.` : ''; };
  const kalemlerdenTutar = () => { artan = 0; tutar.value = String(toplam()).replace('.', ','); bilgiYaz(); };
  const tutardanDagit = () => {
    const d = dagit(sayi(tutar), satirlar.map((s) => s.y));
    artan = d.artan;
    for (const s of satirlar) {
      const k = d.kapatmalar.find((x) => x.kod === s.y.kod);
      s.kutu.checked = !!k;
      s.tutar.value = k ? String(k.tutar).replace('.', ',') : String(s.y.kalan).replace('.', ',');
    }
    bilgiYaz();
  };
  function kisiDegisti(ilkKod) {
    const id = Number(kisi.value);
    satirlar = acik.filter((y) => y.muhatap_id === id).map((y) => {
      const kutu = el('input', { type: 'checkbox', checked: !ilkKod || ilkKod === y.kod, onchange: kalemlerdenTutar });
      const t = el('input', { type: 'text', inputmode: 'decimal', value: String(y.kalan).replace('.', ','), 'aria-label': 'Kapatılacak tutar', oninput: () => { if (sayi(t) > y.kalan) t.value = String(y.kalan).replace('.', ','); kutu.checked = sayi(t) > 0; kalemlerdenTutar(); } });
      return { y, kutu, tutar: t };
    });
    liste.replaceChildren(...satirlar.map((s) => el('div', { class: 'kaydet-kalem' },
      el('label', { class: 'kaydet-kalem-ad' }, s.kutu, el('span', {}, `${s.y.aciklama || s.y.kaynak}`,
        el('small', {}, s.y.vade_tarihi ? ` · Vade ${Bicim.tarihStr(s.y.vade_tarihi)}` : ' · Vadesiz', ` · Kalan ${Bicim.paraStr(s.y.kalan)}`)),
      ), s.tutar)));
    for (const s of satirlar) s.tutar.addEventListener('focus', () => { s.kutu.checked = true; });
    kalemlerdenTutar();
  }
  kisi.onchange = () => kisiDegisti(null);
  tutar.oninput = tutardanDagit;
  if (baslangic.muhatapId && kisiler.some((m) => m.id === baslangic.muhatapId)) { kisi.value = String(baslangic.muhatapId); kisiDegisti(baslangic.kod || null); }
  else if (baslangic.kod) { const y = acik.find((x) => x.kod === baslangic.kod); if (y) { kisi.value = String(y.muhatap_id); kisiDegisti(y.kod); } }

  const taslak = () => ({ yon, tarih: tarih.value, yontem: yontem.value, not: not.value.trim() || null, muhatap_id: Number(kisi.value) || null, kapatmalar: secili(), artan });
  return {
    kok: el('div', {}, alan(giris ? 'Kimden' : 'Kime', kisi, kisiler.length ? null : `Açık ${giris ? 'alacak' : 'borç'} yok.`),
      liste, alan('Tarih', tarih), alan('Tutar', tutar), bilgi, alan('Ödeme şekli', yontem), alan('Not', not)),
    toplam,
    async kaydet() {
      const t = taslak(), d = odemeTaslagiDogrula(t);
      if (!d.gecerli) throw new Error(d.hatalar.join(' '));
      const { artan: _a, ...gonder } = t;
      await defterVeri.odemeKaydet(gonder);
      return giris ? 'Tahsilat kaydedildi.' : 'Ödeme kaydedildi.';
    },
  };
}

/** Pesin harcama: nakit alim + tek kalem + tam odeme. */
export async function pesinFormu() {
  const [kategoriler, mahsuller, muhataplar] = await Promise.all([veriOrtak.kategorileriListele(), veriOrtak.mahsulleriListele(), veriOrtak.muhatapListele()]);
  const kategori = el('select', {}, secenekler(kategoriler.map((k) => [k.id, k.ad]), 'Seç…'));
  const mahsul = el('select', {}, secenekler(mahsuller.map((m) => [m, m]), 'Genel'));
  const kisi = el('select', {}, secenekler(muhataplar.map((m) => [m.id, m.ad]), 'Seç…'));
  const tarih = tarihGirdisi(), yontem = yontemSecici(), tutar = sayiGirdisi();
  const aciklama = el('input', { type: 'text', maxlength: 200 });
  const kisiEtiket = el('span', { class: 'alan-etiket' }, 'Kime');
  const personelMi = () => !!kategoriler.find((k) => String(k.id) === kategori.value)?.personel_mi;
  kategori.onchange = () => { kisiEtiket.textContent = personelMi() ? 'Kime (zorunlu)' : 'Kime (isteğe bağlı)'; };
  const taslak = () => ({
    tarih: tarih.value, yontem: yontem.value, tutar: sayi(tutar), kategori_id: Number(kategori.value) || null,
    personel_id: personelMi() ? Number(kisi.value) || null : null, muhatap_id: Number(kisi.value) || null,
    mahsul: mahsul.value || null, aciklama: aciklama.value.trim() || null,
  });
  return {
    kok: el('div', {}, alan('Ne için', kategori), alan('Mahsul', mahsul),
      el('label', { class: 'alan' }, kisiEtiket, kisi), alan('Tarih', tarih), alan('Tutar', tutar), alan('Ödeme şekli', yontem), alan('Açıklama', aciklama)),
    toplam: () => sayi(tutar),
    async kaydet() {
      const t = taslak(), d = pesinTaslagiDogrula(t, kategoriler);
      if (!d.gecerli) throw new Error(d.hatalar.join(' '));
      await defterVeri.pesinHarcamaKaydet(t);
      return 'Harcama kaydedildi.';
    },
  };
}
