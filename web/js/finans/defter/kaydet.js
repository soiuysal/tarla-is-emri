// "Öde" / "Tahsil et": alttan acilan odeme sayfasi, secici yok (V11). Form govdesi kaydet-form.js odemeFormu.
import { el, bildirim } from '../ortak/ui.js';
import { Bicim } from '../ortak/bicim.js';
import { odemeFormu } from './kaydet-form.js';

/**
 * secenek: { yon: 'cikis' | 'giris', muhatapId, kod }. muhatapId null = "Kişi seçilmemiş" grubu; kod once kapatilir.
 * sonra: kayit basarili olunca cagrilir.
 */
export function odemeAc({ yon = 'cikis', muhatapId, kod } = {}, sonra) {
  const giris = yon === 'giris';
  const ad = giris ? 'Tahsil et' : 'Öde';
  const arka = el('div', { class: 'kaydet-arka' });
  const sayfa = el('div', { class: 'kaydet-sayfa', role: 'dialog', 'aria-modal': 'true', 'aria-label': ad });
  arka.append(sayfa);
  const kapat = () => arka.remove();
  arka.addEventListener('click', (e) => { if (e.target === arka) kapat(); });
  document.body.append(arka);

  const baslik = el('div', { class: 'kaydet-ust' }, el('h3', {}, ad),
    el('button', { type: 'button', class: 'kaydet-kapat', 'aria-label': 'Kapat', onclick: kapat }, '×'));

  (async () => {
    sayfa.replaceChildren(baslik, el('div', { class: 'yukleniyor' }, 'Yükleniyor…'));
    let f;
    try { f = await odemeFormu(giris ? 'giris' : 'cikis', { muhatapId, kod }); }
    catch (e) { sayfa.replaceChildren(baslik, el('div', { class: 'hata-kutu', role: 'alert' }, e.message || String(e))); return; }

    const hata = el('div', { class: 'iletisim-hata gizli', role: 'alert' });
    const toplam = el('div', { class: 'kaydet-toplam' });
    const kaydet = el('button', { type: 'button', class: 'buton buton-birincil' }, giris ? 'Tahsilatı kaydet' : 'Ödemeyi kaydet');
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
    sayfa.replaceChildren(baslik, f.kok, hata, el('div', { class: 'kaydet-alt' }, toplam, kaydet));
  })();
}
