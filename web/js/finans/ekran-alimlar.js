// Alimlar: liste, ayrinti, "Yeni alim" formu (vade faizi onizlemesi ve vade kiyasi kutusu ile).
import { el, bosalt, iletisim, alan, tablo, bildirim, hataKutusu, vadeRozeti, ODEME_SEKLI_AD } from './ortak/ui.js';
import { veri } from './veri.js';
import { veriOrtak } from './ortak/veri-ortak.js';
import { durum } from './ortak/durum.js';
import { Bicim } from './ortak/bicim.js';
import { muhatapSecici } from './muhatap.js';
import { kisiSuzgeci } from './ortak/kisi-suzgec.js';
import { taslagiDogrula, kalemTutariHesapla, vadeFaiziHesapla, vadeKiyasiOnizleme } from './alim-taslagi.js';

const VADE_AYLARI = [1, 2, 3, 6, 12];

export const ekran = {
  ad: 'Alımlar',
  async goster(kap) {
    const [alimlar, ayar] = await Promise.all([veri.alimlariListele(durum.sezonId), veri.finansmanAyariniAl(durum.sezonId)]);
    const ciz = (liste) => {
      bosalt(kap);
      kap.append(
        el('div', { class: 'arac-cubugu' },
          el('button', { type: 'button', class: 'dugme birincil', onclick: () => yeniAlimFormu(ayar, yenile) }, '+ Yeni alım')),
        liste.length
          ? tablo(['Tarih', 'Muhatap', 'Açıklama', 'Şekil', 'Tutar', 'Borç', 'Vade'],
            liste.map((a) => [
              Bicim.tarihStr(a.tarih), a.muhatap_ad, el('a', { href: '#', onclick: (e) => { e.preventDefault(); ayrinti(a, yenile); } }, a.ozet || '(kalemsiz)'),
              ODEME_SEKLI_AD[a.odeme_sekli] || a.odeme_sekli, Bicim.paraStr(a.odenecek_toplam), a.odeme_sekli === 'urunle' ? `${Bicim.sayiStr(a.urun_borcu_kg || 0, 0)} kg ürün` : Bicim.paraStr(a.borc),
              el('span', {}, a.vade_tarihi ? Bicim.tarihStr(a.vade_tarihi) + ' ' : '', vadeRozeti(a.vade_durumu)),
            ]), { sagaYasla: [4, 5] })
          : el('p', { class: 'bos' }, 'Bu sezonda henüz alım yok.'));
    };
    const yenile = async () => ciz(await veri.alimlariListele(durum.sezonId));
    ciz(alimlar);
  },
};

async function ayrinti(a, yenile) {
  const [kalemler, odemeler] = await Promise.all([veri.alimKalemleri(a.alim_id), veri.odemeleriListele(a.alim_id)]);
  let kiyas = null;
  if (a.odeme_sekli === 'vadeli') { try { kiyas = await veri.vadeKiyasi(a.alim_id); } catch { kiyas = null; } }
  const govde = el('div', {},
    tablo(['Kalem', 'Kategori', 'Miktar', 'Tutar'], kalemler.map((k) => [
      k.aciklama || k.girdiler?.ad || '-', k.gider_kategorileri?.ad || '-', k.miktar != null ? `${Bicim.sayiStr(k.miktar, 2)} ${k.birim || ''}` : '', Bicim.paraStr(k.tutar)]), { sagaYasla: [2, 3] }),
    a.vade_faizi > 0 ? el('p', {}, `Vade faizi: ${Bicim.paraStr(a.vade_faizi)} — ödenecek toplam: ${Bicim.paraStr(a.odenecek_toplam)}`) : null,
    el('h2', {}, 'Ödemeler'),
    odemeler.length ? tablo(['Tarih', 'Tutar', 'Yöntem', ''], odemeler.map((o) => [Bicim.tarihStr(o.tarih), Bicim.paraStr(o.tutar), o.yontem,
      el('button', { type: 'button', class: 'dugme kucuk tehlike', onclick: async () => {
        if (!confirm('Bu ödeme iptal edilsin mi?')) return;
        try { await veri.odemeIptal(o.id); await yenile(); pencere.kapat(); bildirim('Ödeme iptal edildi.'); } catch (e) { bildirim(e.message, 'hata'); }
      } }, 'İptal')]), { sagaYasla: [1] }) : el('p', { class: 'bos' }, 'Ödeme yok.'),
    kiyas ? kiyasKutusu(kiyas) : null);
  const pencere = iletisim('Alım ayrıntısı', govde, [
    { ad: 'Alımı iptal et', tur: 'tehlike', tikla: async () => { if (!confirm(odemeler.length ? 'Bu alımın ödemeleri var; alım iptal edilirse ödemeler de toplamlardan çıkar. İptal edilsin mi?' : 'Bu alım iptal edilsin mi?')) return false; await veri.alimIptal(a.alim_id); await yenile(); bildirim('Alım iptal edildi.'); } },
    { ad: 'Kapat', tur: 'birincil' },
  ]);
}

function kiyasKutusu(r) {
  const vadeli = r.vadeli_ek_maliyet ?? r.vadeli, pesin = r.pesin_ek_maliyet ?? r.pesin, fark = r.fark;
  return el('div', { class: 'uyari kiyas-kutusu' },
    el('div', {}, `Vadeli ek maliyet: ${Bicim.paraStr(vadeli)}`), el('div', {}, `Peşin ek maliyet: ${Bicim.paraStr(pesin)}`),
    el('strong', {}, fark >= 0 ? `Vade, peşinden ${Bicim.paraStr(fark)} pahalı.` : `Vade, peşinden ${Bicim.paraStr(-fark)} avantajlı.`));
}

async function yeniAlimFormu(ayar, yenile) {
  const [girdiler, kategoriler, muhataplar] = await Promise.all([veri.girdileriListele(), veriOrtak.kategorileriListele(), veriOrtak.muhatapListele()]);
  const secenekler = (liste, bosEtiket) => [el('option', { value: '' }, bosEtiket), ...liste.map((x) => el('option', { value: x.id }, x.ad))];
  const tarih = el('input', { type: 'date', value: Bicim.bugunIso() });
  const muhatap = await muhatapSecici(muhataplar, kisiSuzgeci('tedarikci').varsayilanTur, kisiSuzgeci('tedarikci').suz, 'Muhatap', { hepsiniGoster: true });
  const sekil = el('select', {}, Object.entries(ODEME_SEKLI_AD).filter(([k]) => k !== 'mahsup').map(([k, v]) => el('option', { value: k }, v)));
  const vadeSec = el('select', {}, [...VADE_AYLARI.map((a) => el('option', { value: String(a) }, `${a} ay`)), el('option', { value: 'tarih' }, 'Belirli tarih…')]);
  const vade = el('input', { type: 'date' }), faiz = el('input', { type: 'number', step: '0.01', min: '0', value: '0' });
  const vadeBilgi = el('small', {});
  const vadeTarihiAl = () => (vadeSec.value === 'tarih' ? vade.value : Bicim.ayEkle(tarih.value, Number(vadeSec.value)));
  const urunKg = el('input', { type: 'number', step: '1', min: '0' });
  const not = el('input', { type: 'text' });
  const vadeTarihAlani = alan('Vade tarihi', vade);
  const vadeAlani = el('div', {}, el('div', { class: 'iki-sutun' }, alan('Vade', vadeSec), alan('Yıllık faiz %', faiz)), vadeBilgi, vadeTarihAlani);
  const urunAlani = alan('Ürün borcu (kg)', urunKg);
  const kalemKap = el('div', { class: 'kalemler' });
  const ozet = el('div', { class: 'alim-ozeti' }), kiyasKap = el('div', {}), hataKap = el('div', {});
  const kalemler = [];

  let muhatapId = null;
  const taslakOlustur = () => ({
    tarih: tarih.value, muhatap_id: muhatapId, odeme_sekli: sekil.value,
    vade_tarihi: sekil.value === 'vadeli' ? vadeTarihiAl() || null : null, faiz_yillik_yuzde: sekil.value === 'vadeli' ? Number(faiz.value) || 0 : 0,
    urun_borcu_kg: sekil.value === 'urunle' ? Number(urunKg.value) || null : null, not: not.value || null,
    kalemler: kalemler.map((k) => k.oku()),
  });
  const guncelle = () => {
    vadeAlani.hidden = sekil.value !== 'vadeli'; urunAlani.hidden = sekil.value !== 'urunle';
    vadeTarihAlani.hidden = vadeSec.value !== 'tarih';
    vadeBilgi.textContent = vadeSec.value === 'tarih' ? '' : `Vade tarihi: ${Bicim.tarihStr(vadeTarihiAl())}`;
    const t = taslakOlustur();
    const toplam = t.kalemler.reduce((s, k) => s + (Number(k.tutar) || 0), 0);
    const faizTutari = t.odeme_sekli === 'vadeli' && t.vade_tarihi && t.vade_tarihi >= t.tarih ? vadeFaiziHesapla(toplam, t.faiz_yillik_yuzde, t.tarih, t.vade_tarihi) : 0;
    bosalt(ozet).append(el('div', {}, `Kalem toplamı: `, el('strong', {}, Bicim.paraStr(toplam))),
      ...(faizTutari > 0 ? [el('div', {}, `Vade faizi: ${Bicim.paraStr(faizTutari)} — ödenecek toplam: `, el('strong', {}, Bicim.paraStr(toplam + faizTutari)))] : []));
    bosalt(kiyasKap);
    if (t.odeme_sekli === 'vadeli' && t.vade_tarihi && toplam > 0) {
      const r = vadeKiyasiOnizleme(t, ayar.oranlar, ayar.satisTarihleri);
      if (r) kiyasKap.append(kiyasKutusu(r));
      else kiyasKap.append(el('p', { class: 'ipucu' }, "Vade kıyası için Krediler sekmesinde paranın maliyetini, Satışlar sekmesinde tahmini satış tarihlerini gir."));
    }
  };
  const kalemEkle = async () => {
    const k = await kalemSatiri({ girdiler, kategoriler, muhataplar, mahsuller: ayar.mahsuller || [], secenekler, guncelle, kaldir: () => { kalemler.splice(kalemler.indexOf(k), 1); k.kok.remove(); guncelle(); } });
    kalemler.push(k); kalemKap.append(k.kok); guncelle();
  };
  for (const e of [tarih, sekil, vadeSec, vade, faiz, urunKg]) e.addEventListener('input', guncelle);
  vadeSec.addEventListener('change', () => { if (vadeSec.value === 'tarih' && !vade.value) vade.value = Bicim.ayEkle(tarih.value, 1); guncelle(); });
  await kalemEkle();

  iletisim('Yeni alım', el('div', { class: 'alim-formu' },
    el('div', { class: 'iki-sutun' }, alan('Tarih', tarih), muhatap.alan),
    el('div', { class: 'iki-sutun' }, alan('Ödeme şekli', sekil), alan('Not', not)), vadeAlani, urunAlani,
    el('h2', {}, 'Kalemler'), kalemKap,
    el('button', { type: 'button', class: 'dugme kucuk', onclick: kalemEkle }, '+ Kalem ekle'),
    ozet, kiyasKap, hataKap), [
    { ad: 'Vazgeç' },
    { ad: 'Kaydet', tur: 'birincil', tikla: async () => {
      bosalt(hataKap);
      // once dogrula (yeni muhatap/personel gereksiz yere olusmasin), sonra yeni kisileri olustur
      const onTaslak = taslakOlustur();
      const s = taslagiDogrula(onTaslak, kategoriler);
      if (!s.gecerli) { hataKap.append(hataKutusu(new Error(s.hatalar.join(' ')))); return false; }
      muhatapId = await muhatap.degerAl();
      for (const k of kalemler) await k.personelCoz();
      const t = taslakOlustur();
      for (const k of t.kalemler) { delete k.girdi_stoklu; }
      await veri.alimKaydet(t);
      await yenile();
      bildirim('Alım kaydedildi.');
    } },
  ]);
  guncelle();
}

async function kalemSatiri({ girdiler, kategoriler, muhataplar, mahsuller, secenekler, guncelle, kaldir }) {
  const girdi = el('select', {}, secenekler(girdiler, '— girdi (isteğe bağlı) —'));
  const kategori = el('select', {}, secenekler(kategoriler, '— kategori —'));
  const personelSec = await muhatapSecici(muhataplar, kisiSuzgeci('personel').varsayilanTur, kisiSuzgeci('personel').suz, 'Personel', { hepsiniGoster: true });
  const personel = personelSec.secici;
  let personelId = null;
  const aciklama = el('input', { type: 'text', placeholder: 'Açıklama' });
  const miktar = el('input', { type: 'number', step: 'any', min: '0', placeholder: 'Miktar' });
  const birim = el('input', { type: 'text', placeholder: 'Birim', size: '6' });
  const fiyat = el('input', { type: 'number', step: 'any', min: '0', placeholder: 'Birim fiyat (KDV dahil)' });
  const tutar = el('input', { type: 'number', step: '0.01', min: '0', placeholder: 'Tutar' });
  const taban = el('input', { type: 'number', step: 'any', min: '0', placeholder: 'Taban miktar (kg/l)' });
  const mahsul = el('select', {}, [el('option', { value: '' }, '— mahsul (genel) —'), ...mahsuller.map((m) => el('option', { value: m }, m))]);
  const personelKap = personelSec.alan, tabanKap = alan('Taban miktar (kg/l)', taban);
  let tutarElle = false;
  const gor = () => {
    const g = girdiler.find((x) => x.id === Number(girdi.value));
    const kat = kategoriler.find((x) => x.id === Number(kategori.value));
    personelKap.hidden = !kat?.personel_mi; tabanKap.hidden = !g?.stoklu;
  };
  girdi.addEventListener('change', () => {
    const g = girdiler.find((x) => x.id === Number(girdi.value));
    if (g) {
      if (!aciklama.value) aciklama.value = g.ad;
      if (!birim.value) birim.value = g.birim;
      const kat = kategoriler.find((c) => c.ad === g.kategori);
      if (kat && !kategori.value) kategori.value = kat.id;
      if (g.guncel_fiyat != null && !fiyat.value) fiyat.value = g.guncel_fiyat;
    }
    otomatikTutar(); gor(); guncelle();
  });
  const otomatikTutar = () => { if (!tutarElle) tutar.value = miktar.value && fiyat.value ? kalemTutariHesapla(miktar.value, fiyat.value) : tutar.value; };
  for (const e of [miktar, fiyat]) e.addEventListener('input', () => { otomatikTutar(); guncelle(); });
  tutar.addEventListener('input', () => { tutarElle = true; guncelle(); });
  kategori.addEventListener('change', () => { gor(); guncelle(); });
  for (const e of [personel, aciklama, birim, taban, mahsul]) e.addEventListener('input', guncelle);
  const kok = el('div', { class: 'kalem' },
    el('div', { class: 'iki-sutun' }, alan('Girdi', girdi), alan('Kategori', kategori)), personelKap,
    alan('Açıklama', aciklama),
    el('div', { class: 'uc-sutun' }, alan('Miktar', miktar), alan('Birim', birim), alan('Birim fiyat', fiyat)),
    el('div', { class: 'iki-sutun' }, alan('Tutar (TL, KDV dahil)', tutar, 'Miktar × birim fiyattan gelir; yalnızca tutarı biliyorsan elle yaz.'), tabanKap),
    alan('Mahsul', mahsul),
    el('button', { type: 'button', class: 'dugme kucuk tehlike', onclick: kaldir }, 'Kalemi çıkar'));
  gor();
  return {
    kok,
    async personelCoz() { personelId = personelKap.hidden ? null : await personelSec.degerAl(); },
    oku() {
      const g = girdiler.find((x) => x.id === Number(girdi.value));
      const o = {
        girdi_id: g ? g.id : null, kategori_id: kategori.value ? Number(kategori.value) : null,
        personel_id: personelKap.hidden ? null : (personelId ?? (personel.value === '__yeni__' ? '__yeni__' : personel.value ? Number(personel.value) : null)),
        aciklama: aciklama.value || g?.ad || kategoriler.find((x) => x.id === Number(kategori.value))?.ad || null, miktar: miktar.value ? Number(miktar.value) : null, birim: birim.value || null,
        birim_fiyat: fiyat.value ? Number(fiyat.value) : null, tutar: tutar.value ? Number(tutar.value) : 0,
        taban_miktar: taban.value && !tabanKap.hidden ? Number(taban.value) : null, mahsul: mahsul.value || null,
        girdi_stoklu: !!g?.stoklu,
      };
      return o;
    },
  };
}
