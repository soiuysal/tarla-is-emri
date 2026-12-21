// "Paranin maliyeti" ayarlari: yillik oran (Krediler sekmesinde) ve mahsullerin tahmini satis tarihleri (Satislar sekmesinde).
// Ikisi de veri.finansmanAyariniKaydet'i kullanir; diger yarisini degistirmeden gecirir.
import { el, bosalt, tablo, alan, bildirim, hataKutusu } from './ortak/ui.js';
import { veri } from './veri.js';
import { durum } from './ortak/durum.js';
import { Bicim } from './ortak/bicim.js';
import { birlesikOran } from './alim-taslagi.js';

const oranSatiri = ({ gecerliTarih, yillikYuzde, krediYuzde, mevduatYuzde, krediPayiYuzde }) => ({ gecerliTarih, yillikYuzde, krediYuzde, mevduatYuzde, krediPayiYuzde });

/** ortalamaFaiz: kredilerin agirlikli ortalama faizi (yoksa null); kredi faizi kutusuna onerilir. */
export function oranFormu(ayar, ortalamaFaiz = null) {
  const mevcut = ayar.oranlar.map((o) => ({ ...o, kilitli: true }));
  const yeniTarih = el('input', { type: 'date', value: Bicim.bugunIso() });
  const krediOran = el('input', { type: 'number', step: '0.01', min: '0', placeholder: 'Kredi faizi %', value: ortalamaFaiz ?? '' });
  const mevduatOran = el('input', { type: 'number', step: '0.01', min: '0', placeholder: 'Mevduat faizi %' });
  const krediPayi = el('input', { type: 'number', step: '1', min: '0', max: '100', placeholder: 'Krediyle karşılanan pay %' });
  const onizleme = el('p', { class: 'ipucu' });
  const hesapla = () => {
    const [k, m, p] = [krediOran.value, mevduatOran.value, krediPayi.value];
    onizleme.textContent = k !== '' && m !== '' && p !== '' ? `Uygulanacak oran: %${Bicim.sayiStr(birlesikOran(Number(k), Number(m), Number(p)), 2)}` : '';
  };
  for (const i of [krediOran, mevduatOran, krediPayi]) i.addEventListener('input', hesapla);
  const oranKap = el('div', {}), hataKap = el('div', {});
  const ciz = () => bosalt(oranKap).append(mevcut.length
    ? tablo(['Geçerli tarih', 'Kredi faizi', 'Mevduat faizi', 'Kredi payı', 'Uygulanan oran'], mevcut.map((o) => [Bicim.tarihStr(o.gecerliTarih),
      o.krediYuzde == null ? '-' : `%${Bicim.sayiStr(o.krediYuzde, 2)}`, o.mevduatYuzde == null ? '-' : `%${Bicim.sayiStr(o.mevduatYuzde, 2)}`,
      o.krediPayiYuzde == null ? '-' : `%${Bicim.sayiStr(o.krediPayiYuzde, 0)}`, `%${Bicim.sayiStr(o.yillikYuzde, 2)}`]), { sagaYasla: [1, 2, 3, 4] })
    : el('p', { class: 'bos' }, 'Henüz oran girilmedi.'));
  ciz(); hesapla();
  return el('div', {},
    el('p', { class: 'ipucu' }, 'Para başka yerde değerlendirilebilecekken ödendiği için bir maliyeti vardır; mahsul maliyeti ve vade kıyası bu orana göre hesaplanır. Oran geçmişi saklanır: yeni oran yeni bir tarihle eklenir, eski ödemelerin hesabı değişmez.'
      + (ortalamaFaiz != null ? ` Kredilerinin ortalama faizi: %${Bicim.sayiStr(ortalamaFaiz, 2)}.` : '')),
    oranKap,
    el('div', { class: 'iki-sutun' }, alan('Yeni oranın geçerli olduğu tarih', yeniTarih), alan('Krediyle karşılanan pay %', krediPayi, 'Çalıştırdığın paranın yüzde kaçı kredi')),
    el('div', { class: 'iki-sutun' }, alan('Kredi faizi % (yıllık)', krediOran), alan('Mevduat faizi % (yıllık)', mevduatOran)), onizleme, hataKap,
    el('button', { type: 'button', class: 'dugme birincil', onclick: async () => {
      bosalt(hataKap);
      try {
        if (!yeniTarih.value || krediOran.value === '' || mevduatOran.value === '' || krediPayi.value === '' || Number(krediPayi.value) < 0 || Number(krediPayi.value) > 100) {
          throw new Error('Tarih, kredi faizi, mevduat faizi ve kredi payı (0–100) gerekli.');
        }
        if (mevcut.some((o) => o.gecerliTarih === yeniTarih.value)) throw new Error('Bu tarihte kayıtlı oran var; geçmiş oran değiştirilemez. Yeni bir tarih seç.');
        const yeni = { gecerliTarih: yeniTarih.value, yillikYuzde: birlesikOran(Number(krediOran.value), Number(mevduatOran.value), Number(krediPayi.value)),
          krediYuzde: Number(krediOran.value), mevduatYuzde: Number(mevduatOran.value), krediPayiYuzde: Number(krediPayi.value) };
        await veri.finansmanAyariniKaydet(durum.sezonId, [...mevcut.map(oranSatiri), yeni], ayar.satisTarihleri);
        mevcut.push({ ...yeni, kilitli: true }); mevcut.sort((a, b) => a.gecerliTarih.localeCompare(b.gecerliTarih));
        ayar.oranlar = mevcut.map(oranSatiri); ciz();
        bildirim('Oran kaydedildi.');
      } catch (e) { hataKap.append(hataKutusu(e)); }
    } }, 'Oranı ekle'));
}

export function satisTarihleriFormu(ayar) {
  const satis = (ayar.mahsuller?.length ? ayar.mahsuller : [...new Set(ayar.satisTarihleri.map((s) => s.mahsul))])
    .map((m) => ({ mahsul: m, tarih: ayar.satisTarihleri.find((s) => s.mahsul === m)?.tarih || '' }));
  const hataKap = el('div', {});
  return el('div', {},
    el('p', { class: 'ipucu' }, 'Her mahsulün tahmini satış (para eline geçme) tarihi. Mahsul maliyetindeki paranın maliyeti bu tarihe kadar işler. Satışı girdikçe gerçek tarihle değiştirilir.'),
    satis.length
      ? el('div', { class: 'kart-satiri' }, satis.map((s) => alan(s.mahsul, el('input', { type: 'date', value: s.tarih, onchange: (e) => { s.tarih = e.target.value; } }))))
      : el('p', { class: 'bos' }, 'Tarlalarda mahsul tanımlı değil.'),
    hataKap,
    el('button', { type: 'button', class: 'dugme birincil', onclick: async () => {
      bosalt(hataKap);
      try {
        await veri.finansmanAyariniKaydet(durum.sezonId, ayar.oranlar.map(oranSatiri), satis);
        ayar.satisTarihleri = satis.filter((s) => s.tarih).map((s) => ({ ...s }));
        bildirim('Tahmini satış tarihleri kaydedildi.');
      } catch (e) { hataKap.append(hataKutusu(e)); }
    } }, 'Kaydet'));
}
