// "+ Kaydet": alttan acilan sayfa. Para ciktiysa "Borc ode" / "Pesin harcama", para girdiyse tahsilat.
import { el, bildirim } from '../ortak/ui.js';
import { Bicim } from '../ortak/bicim.js';
import { odemeFormu, pesinFormu } from './kaydet-form.js';

const MOD_AD = { borc: 'Borç öde', pesin: 'Peşin harcama' };
const DUGME = { borc: 'Ödemeyi kaydet', pesin: 'Harcamayı kaydet', giris: 'Tahsilatı kaydet' };

/** secenek: { yon: 'cikis' | 'giris', muhatapId, kod }. sonra: kayit basarili olunca cagrilir. */
export function kaydetAc(secenek = {}, sonra) {
  const arka = el('div', { class: 'kaydet-arka' });
  const sayfa = el('div', { class: 'kaydet-sayfa', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Kaydet' });
  arka.append(sayfa);
  const kapat = () => arka.remove();
  arka.addEventListener('click', (e) => { if (e.target === arka) kapat(); });
  document.body.append(arka);

  const baslik = (metin) => el('div', { class: 'kaydet-ust' }, el('h3', {}, metin),
    el('button', { type: 'button', class: 'kaydet-kapat', 'aria-label': 'Kapat', onclick: kapat }, '×'));

  function yonSec() {
    sayfa.replaceChildren(baslik('Ne oldu?'), el('div', { class: 'kaydet-secim' },
      el('button', { type: 'button', class: 'buton buton-birincil', onclick: () => form('cikis', 'borc') }, 'Para çıktı'),
      el('button', { type: 'button', class: 'buton buton-ikincil', onclick: () => form('giris', 'giris') }, 'Para girdi')));
  }

  async function form(yon, mod) {
    const giris = yon === 'giris';
    sayfa.replaceChildren(baslik(giris ? 'Para girdi' : 'Para çıktı'), el('div', { class: 'yukleniyor' }, 'Yükleniyor…'));
    let f;
    try { f = mod === 'pesin' ? await pesinFormu() : await odemeFormu(yon, secenek); }
    catch (e) { sayfa.replaceChildren(baslik('Para kaydı'), el('div', { class: 'hata-kutu', role: 'alert' }, e.message || String(e))); return; }

    const hata = el('div', { class: 'iletisim-hata gizli', role: 'alert' });
    const toplam = el('div', { class: 'kaydet-toplam' });
    const kaydet = el('button', { type: 'button', class: 'buton buton-birincil' }, DUGME[mod]);
    const yaz = () => { toplam.textContent = `Toplam ${Bicim.paraStr(f.toplam())}`; };
    f.kok.addEventListener('input', yaz); f.kok.addEventListener('change', yaz);
    yaz();
    kaydet.onclick = async () => {
      kaydet.disabled = true; hata.classList.add('gizli');
      try {
        bildirim(await f.kaydet());
        kapat();
      } catch (e) {
        hata.textContent = e.message || String(e); hata.classList.remove('gizli'); kaydet.disabled = false;
        return;
      }
      // Kayit tamam; yenileme hatasi kayit hatasi gibi gosterilmez (sayfa kapandi), ayrica bildirilir.
      try { if (sonra) await sonra(); } catch { bildirim('Ekran yenilenemedi.', 'hata'); }
    };
    const modlar = giris ? null : el('div', { class: 'kaydet-modlar', role: 'tablist' }, Object.entries(MOD_AD).map(([m, ad]) =>
      el('button', { type: 'button', role: 'tab', class: 'kaydet-mod' + (m === mod ? ' secili' : ''), 'aria-selected': String(m === mod), onclick: () => form(yon, m) }, ad)));
    sayfa.replaceChildren(baslik(giris ? 'Para girdi' : 'Para çıktı'), ...(modlar ? [modlar] : []), f.kok, hata,
      el('div', { class: 'kaydet-alt' }, toplam, kaydet));
  }

  if (secenek.yon === 'giris') form('giris', 'giris');
  else if (secenek.yon === 'cikis') form('cikis', 'borc');
  else yonSec();
}
