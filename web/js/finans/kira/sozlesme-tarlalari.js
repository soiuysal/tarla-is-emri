// Kira sozlesmesinin tarlalari: liste, "Cikar", "+ Tarla ekle". Kurallar veritabaninda (goc 039);
// tarla kartindaki "Kira odenen kisiler" ile ayni kayit.
import { el, alan, iletisim, bildirim, onayIste } from '../ortak/ui.js';
import { Bicim } from '../ortak/bicim.js';
import { veri } from '../veri.js';
import { payCoz, payMetni, kiraAlani } from './pay-hesap.js';

const KIRALIK = ['icar', 'musterek'];
const da = (n) => `${Bicim.sayiStr(n, 2)} da`;
const tutarNotu = (s) => (s.anlasilan_tutar == null ? '' : ' Anlaşılan tutar değişmedi.');

/** Tarla + pay girisi. deger() -> {tarla_id, hisse_orani}, tarla secilmediyse null; pay gecersizse hata firlatir. */
export function tarlaSatiri(tarlalar, haric = []) {
  const secilebilir = tarlalar.filter((t) => KIRALIK.includes(t.yonetim_turu) && !haric.includes(t.id));
  const sec = el('select', {}, el('option', { value: '' }, '— tarla —'),
    secilebilir.map((t) => el('option', { value: t.id }, `${t.ad} (${Bicim.sayiStr(t.alan_da, 1)} da)`)));
  const pay = el('input', { type: 'text', maxlength: '30', placeholder: 'Tüm tarla' });
  const sonuc = el('div', { class: 'ipucu', 'aria-live': 'polite' });
  const secili = () => secilebilir.find((t) => t.id === Number(sec.value));
  const goster = () => {
    const t = secili(), oran = payCoz(pay.value);
    sonuc.textContent = !t ? '' : oran == null ? 'Payı 1/4 ya da 0,25 gibi yaz.' : `Kira alanı: ${da(kiraAlani(t.alan_da, oran))}`;
  };
  sec.addEventListener('change', goster);
  pay.addEventListener('input', goster);
  return {
    kok: el('div', {}, el('div', { class: 'iki-sutun' }, alan('Tarla', sec), alan('Pay (örn. 1/4; boş = tüm tarla)', pay)), sonuc),
    deger() {
      if (!secili()) return null;
      const oran = payCoz(pay.value);
      if (oran == null) throw new Error('Payı 1/4 ya da 0,25 gibi yaz.');
      return { tarla_id: secili().id, hisse_orani: oran };
    },
  };
}

export const tarlaIpucu = () => el('p', { class: 'ipucu' }, 'Yalnız icar ve müşterek tarlalar listelenir. Tarlan burada yoksa önce tarla kartında Yönetim şeklini seç.');

/** Sozlesmenin tarla bolumu. gecmis: biten sezon, yalniz okunur. tazele: degisiklikten sonra pencereyi yeniler. */
export function tarlaListesi(s, { gecmis, tazele }) {
  const sirali = [...s.tarlalar].sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
  return el('details', { class: 'kira-tarlalar', open: true },
    el('summary', {}, `Tarlalar (${sirali.length})`),
    sirali.length ? el('ul', {}, sirali.map((t) => el('li', {},
      el('span', { class: 'kira-tarla-ad' }, el('strong', {}, t.ad),
        el('small', {}, `${t.ozel_alan ? 'Tarlanın bir kısmı' : t.hisse_orani < 1 ? `Pay ${payMetni(t.hisse_orani)}` : 'Tüm tarla'} · ${da(t.kira_alani_da)}`)),
      gecmis ? null : el('button', { type: 'button', class: 'dugme kucuk', 'aria-label': `${t.ad} tarlasını çıkar`, onclick: () => cikar(s, t, tazele) }, 'Çıkar'))))
      : el('p', { class: 'bos' }, 'Tarla yok.'),
    gecmis ? el('p', { class: 'ipucu' }, 'Biten sezonun tarlaları değiştirilemez.')
      : el('button', { type: 'button', class: 'dugme kucuk', onclick: () => ekleFormu(s, tazele) }, '+ Tarla ekle'));
}

async function cikar(s, t, tazele) {
  const son = s.tarlalar.length === 1 && !s.odemeler.length;
  const soru = son ? `${t.ad} bu sözleşmenin son tarlası. Çıkarırsan sözleşme de iptal edilir. Devam edilsin mi?`
    : `${t.ad} bu sözleşmeden çıkarılsın mı? Tarla kartından da çıkar.`;
  if (!await onayIste(soru, 'Çıkar')) return;
  try {
    const sonuc = await veri.kiraTarlaCikar(s.id, t.tarla_id);
    await tazele();
    bildirim(sonuc === 'iptal' ? 'Tarla çıkarıldı, sözleşme iptal edildi.' : `${t.ad} çıkarıldı.${tutarNotu(s)}`);
  } catch (e) { bildirim(e.message, 'hata'); }
}

async function ekleFormu(s, tazele) {
  let tarlalar;
  try { tarlalar = await veri.tarlalariListele(); } catch (e) { bildirim(e.message, 'hata'); return; }
  const satir = tarlaSatiri(tarlalar, s.tarlalar.map((t) => t.tarla_id));
  iletisim('Sözleşmeye tarla ekle', el('div', {}, satir.kok, tarlaIpucu()), [
    { ad: 'Vazgeç' },
    { ad: 'Ekle', tur: 'birincil', tikla: async () => {
      const d = satir.deger();
      if (!d) throw new Error('Tarla seç.');
      await veri.kiraTarlaEkle(s.id, d.tarla_id, d.hisse_orani);
      await tazele(); bildirim(`Tarla eklendi.${tutarNotu(s)}`);
    } },
  ]);
}
