// Kucuk DOM yardimcilari. Framework yok.

/** el('div', {class: 'x', onclick: fn}, 'metin', baskaEl) */
export function el(etiket, ozellikler = {}, ...cocuklar) {
  const e = document.createElement(etiket);
  for (const [k, v] of Object.entries(ozellikler || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of cocuklar.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}

export function bosalt(kapsayici) {
  while (kapsayici.firstChild) kapsayici.removeChild(kapsayici.firstChild);
  return kapsayici;
}

export function hataKutusu(hata) {
  return el('div', { class: 'hata-kutu', role: 'alert' }, hata?.message || String(hata));
}

export function yukleniyor() {
  return el('div', { class: 'yukleniyor' }, 'Yükleniyor…');
}

let toastZamani;
export function bildirim(metin, tur = 'bilgi') {
  let t = document.getElementById('bildirim');
  if (!t) { t = el('div', { id: 'bildirim' }); document.body.append(t); }
  t.textContent = metin;
  t.className = 'toast ' + tur;
  clearTimeout(toastZamani);
  toastZamani = setTimeout(() => { t.className = 'toast gizli'; }, tur === 'hata' ? 6000 : 3500);
}

// Acik katmanlar (alt sayfalar ve iletisim kutulari). Rota degisince kabuk hepsini kapatir: eski ekranin
// formu yeni ekranin ustunde kalmasin (telefonun Geri tusu da rota degistirir).
const katmanlar = new Set();

/** arka: tum ekrani kaplayan kap; body'ye eklenir. kapanirken: kapaninca bir kez cagrilir. Doner: kapat(). */
export function katmanAc(arka, kapanirken) {
  const kapat = () => {
    if (!katmanlar.delete(kapat)) return;
    arka.remove();
    if (kapanirken) kapanirken();
  };
  katmanlar.add(kapat);
  document.body.append(arka);
  return kapat;
}

/** Acik tum alt sayfa ve iletisim kutularini kapatir (kabuk, ekran degisirken). */
export function acikKatmanlariKapat() {
  for (const kapat of [...katmanlar]) kapat();
}

/**
 * Modal iletisim kutusu. govde: Node; dugmeler: [{ad, tur, tikla: async () => kapatsin mi (varsayilan true)}].
 * kapaninca: kutu nasil kapanirsa kapansin (dugme ya da rota degisimi) bir kez cagrilir.
 */
export function iletisim(baslik, govde, dugmeler, { kapaninca } = {}) {
  const arka = el('div', { class: 'iletisim-arka' });
  const hataAlani = el('div', { class: 'iletisim-hata gizli' });
  let kapat = () => {};
  let calisiyor = false;
  const butonlar = dugmeler.map((d) => el('button', {
    type: 'button', class: 'dugme ' + (d.tur || ''),
    onclick: async () => {
      if (calisiyor) return; // cift dokunmada kayit iki kez gitmesin
      calisiyor = true;
      for (const b of butonlar) b.disabled = true;
      hataAlani.classList.add('gizli');
      try {
        const sonuc = d.tikla ? await d.tikla() : true;
        if (sonuc !== false) kapat();
      } catch (e) {
        hataAlani.textContent = e.message || String(e);
        hataAlani.classList.remove('gizli');
      } finally {
        calisiyor = false;
        for (const b of butonlar) b.disabled = false;
      }
    },
  }, d.ad));
  arka.append(el('div', { class: 'iletisim', role: 'dialog', 'aria-modal': 'true' },
    el('h3', {}, baslik), govde, hataAlani, el('div', { class: 'iletisim-dugmeler' }, butonlar)));
  kapat = katmanAc(arka, kapaninca);
  return { kapat: () => kapat() };
}

/** Etiketli form alani. */
export function alan(etiket, girdi, ipucu) {
  return el('label', { class: 'alan' }, el('span', { class: 'alan-etiket' }, etiket), girdi, ipucu ? el('small', {}, ipucu) : null);
}

export function tablo(basliklar, satirlar, { sagaYasla = [] } = {}) {
  return el('div', { class: 'tablo-kap' }, el('table', {},
    el('thead', {}, el('tr', {}, basliklar.map((b, i) => el('th', { class: sagaYasla.includes(i) ? 'sag' : '' }, b)))),
    el('tbody', {}, satirlar.map((s) => el('tr', {}, s.map((h, i) => el('td', { class: sagaYasla.includes(i) ? 'sag' : '' }, h)))))));
}

const VADE_ROZETLERI = {
  odendi: ['Ödendi', 'yesil'], gecikti: ['Gecikti', 'kirmizi'], yaklasiyor: ['Yaklaşıyor', 'sari'],
  bekliyor: ['Bekliyor', ''], vadesiz: ['Vadesiz', ''],
};
export function vadeRozeti(vadeDurumu) {
  const [ad, tur] = VADE_ROZETLERI[vadeDurumu] || [vadeDurumu, ''];
  return el('span', { class: 'rozet ' + tur }, ad);
}

export const ODEME_SEKLI_AD = { nakit: 'Nakit', vadeli: 'Vadeli', urunle: 'Ürünle', mahsup: 'Mahsup' };

/** Evet/Vazgec onayi (window.confirm yerine). Evet -> true, Vazgec -> false. */
export function onayIste(mesaj, evetMetni = 'Evet') {
  return new Promise((coz) => {
    iletisim('Onay', el('p', {}, mesaj), [
      { ad: 'Vazgeç', tur: '', tikla: () => { coz(false); } },
      { ad: evetMetni, tur: 'birincil', tikla: () => { coz(true); } },
    ], { kapaninca: () => coz(false) }); // rota degisimiyle kapanirsa Vazgec sayilir
  });
}
