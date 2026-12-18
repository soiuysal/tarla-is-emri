// Krediler: alinan krediler (banka, tutar, faiz, masraf, kullanim yeri) ve "paranin maliyeti" orani.
import { el, bosalt, iletisim, alan, tablo, bildirim, hataKutusu } from './ortak/ui.js';
import { veri } from './veri.js';
import { durum } from './ortak/durum.js';
import { Bicim } from './ortak/bicim.js';
import { krediMaliyeti, ortalamaKrediFaizi, krediTaslagiDogrula } from './kredi-hesap.js';
import { oranFormu } from './paranin-maliyeti.js';

const kart = (etiket, deger) => el('div', { class: 'kart' }, el('div', { class: 'etiket' }, etiket), el('div', { class: 'deger' }, deger));
const VADE_AYLARI = [3, 6, 9, 12, 24];

export const ekran = {
  ad: 'Krediler',
  async goster(kap) {
    const [krediler, ayar] = await Promise.all([veri.kredileriListele(), veri.finansmanAyariniAl(durum.sezonId)]);
    const ciz = (liste) => {
      const toplam = liste.reduce((s, k) => s + k.tutar, 0);
      const maliyetler = liste.map((k) => krediMaliyeti(k));
      const bilinenMaliyet = maliyetler.reduce((s, m) => s + (m.toplam ?? m.masraf), 0);
      const ortalama = ortalamaKrediFaizi(liste);
      bosalt(kap).append(
        el('div', { class: 'kart-satiri' }, kart('Toplam kredi', Bicim.paraStr(toplam)), kart('Ortalama faiz (yıllık)', ortalama == null ? '-' : `%${Bicim.sayiStr(ortalama, 2)}`),
          kart('Tahmini faiz + masraf', Bicim.paraStr(bilinenMaliyet))),
        el('div', { class: 'baslik-satiri' }, el('h2', {}, 'Krediler'), el('button', { type: 'button', class: 'dugme birincil', onclick: () => yeniKrediFormu(yenile) }, '+ Yeni kredi')),
        liste.length
          ? tablo(['Banka', 'Tutar', 'Faiz', 'Kullanım', 'Vade', 'Masraf', 'Tahmini faiz', 'Nereye kullanıldı', ''], liste.map((k, i) => [
            k.banka, Bicim.paraStr(k.tutar), `%${Bicim.sayiStr(k.faiz_yillik_yuzde, 2)}`, Bicim.tarihStr(k.kullanim_tarihi), k.vade_tarihi ? Bicim.tarihStr(k.vade_tarihi) : 'Belirsiz',
            Bicim.paraStr(k.masraf_tutari), maliyetler[i].faiz == null ? '-' : Bicim.paraStr(maliyetler[i].faiz), k.kullanim_amaci || '-',
            el('span', {}, el('button', { type: 'button', class: 'dugme kucuk', onclick: () => yeniKrediFormu(yenile, k) }, 'Düzenle'), ' ',
              el('button', { type: 'button', class: 'dugme kucuk tehlike', onclick: () => iptalSor(k, yenile) }, 'İptal'))]), { sagaYasla: [1, 2, 5, 6] })
          : el('p', { class: 'bos' }, 'Henüz kredi girilmedi.'),
        el('h2', {}, 'Paranın maliyeti (yıllık oran)'),
        oranFormu(ayar, ortalama));
    };
    const yenile = async () => ciz(await veri.kredileriListele());
    ciz(krediler);
  },
};

function iptalSor(k, yenile) {
  iletisim('Krediyi iptal et', el('p', {}, `${k.banka} — ${Bicim.paraStr(k.tutar)} kredisi listeden kaldırılsın mı? Kayıt silinmez, iptal edildi olarak saklanır.`), [
    { ad: 'Vazgeç' },
    { ad: 'İptal et', tur: 'tehlike', tikla: async () => { await veri.krediIptal(k.id); await yenile(); bildirim('Kredi iptal edildi.'); } },
  ]);
}

function yeniKrediFormu(yenile, mevcut = null) {
  const banka = el('input', { type: 'text', placeholder: 'Örn. Ziraat Bankası', value: mevcut?.banka ?? '' });
  const tutar = el('input', { type: 'number', step: 'any', min: '0', value: mevcut?.tutar ?? '' });
  const faiz = el('input', { type: 'number', step: '0.01', min: '0', value: mevcut?.faiz_yillik_yuzde ?? '' });
  const kullanim = el('input', { type: 'date', value: mevcut?.kullanim_tarihi || Bicim.bugunIso() });
  const vadeSec = el('select', {}, [...VADE_AYLARI.map((a) => el('option', { value: String(a) }, `${a} ay`)), el('option', { value: 'tarih' }, 'Belirli tarih…'), el('option', { value: 'yok' }, 'Belirsiz')]);
  vadeSec.value = !mevcut ? '12' : mevcut.vade_tarihi ? 'tarih' : 'yok';
  const vade = el('input', { type: 'date', value: mevcut?.vade_tarihi || '' });
  const vadeTarihAlani = alan('Vade tarihi', vade);
  const vadeBilgi = el('small', {});
  const masraf = el('input', { type: 'number', step: '0.01', min: '0', value: String(mevcut?.masraf_tutari ?? 0) });
  const amac = el('input', { type: 'text', placeholder: 'Örn. gübre ve tohum alımı', value: mevcut?.kullanim_amaci ?? '' });
  const not = el('input', { type: 'text', value: mevcut?.notlar ?? '' });
  const hataKap = el('div', {});
  const vadeTarihi = () => (vadeSec.value === 'tarih' ? vade.value : vadeSec.value === 'yok' ? null : Bicim.ayEkle(kullanim.value, Number(vadeSec.value)));
  const guncelle = () => {
    vadeTarihAlani.hidden = vadeSec.value !== 'tarih';
    vadeBilgi.textContent = vadeSec.value === 'tarih' || vadeSec.value === 'yok' ? '' : `Vade tarihi: ${Bicim.tarihStr(vadeTarihi())}`;
  };
  for (const e of [kullanim, vadeSec]) e.addEventListener('input', guncelle);
  vadeSec.addEventListener('change', () => { if (vadeSec.value === 'tarih' && !vade.value) vade.value = Bicim.ayEkle(kullanim.value, 12); guncelle(); });
  guncelle();
  iletisim(mevcut ? 'Krediyi düzenle' : 'Yeni kredi', el('div', {},
    el('div', { class: 'iki-sutun' }, alan('Banka / kuruluş', banka), alan('Kredi tutarı (TL)', tutar)),
    el('div', { class: 'iki-sutun' }, alan('Faiz % (yıllık)', faiz), alan('Ek masraflar (TL)', masraf, 'Dosya, sigorta, komisyon vb. toplamı')),
    el('div', { class: 'iki-sutun' }, alan('Kullanım tarihi', kullanim), alan('Vade', vadeSec)), vadeBilgi, vadeTarihAlani,
    alan('Nereye kullanıldı', amac), alan('Not', not), hataKap), [
    { ad: 'Vazgeç' },
    { ad: 'Kaydet', tur: 'birincil', tikla: async () => {
      bosalt(hataKap);
      const k = { banka: banka.value.trim(), tutar: Number(tutar.value), faiz_yillik_yuzde: faiz.value === '' ? '' : Number(faiz.value), kullanim_tarihi: kullanim.value,
        vade_tarihi: vadeTarihi(), masraf_tutari: Number(masraf.value) || 0, kullanim_amaci: amac.value.trim() || null, notlar: not.value.trim() || null };
      const s = krediTaslagiDogrula(k);
      if (!s.gecerli) { hataKap.append(hataKutusu(new Error(s.hatalar.join(' ')))); return false; }
      if (mevcut) await veri.krediGuncelle(mevcut.id, k); else await veri.krediEkle(k);
      await yenile();
      bildirim(mevcut ? 'Kaydedildi.' : 'Kredi kaydedildi.');
    } },
  ]);
}
