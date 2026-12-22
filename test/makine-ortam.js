// Yonetici Makineler ekrani testleri icin ortak sahte ortam: kucuk bir DOM,
// Api, Kabuk ve Arayuz. Ekran dosyalari yonetici-ana.js sirasiyla yuklenir.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const oku = (g) => fs.readFileSync(path.join(__dirname, '..', 'web', g), 'utf8');

function oge(etiket) {
  const siniflar = new Set();
  const o = {
    etiket, children: [], style: {}, dinleyiciler: {}, textContent: '', className: '', disabled: false, value: '', checked: false,
    classList: { add: (s) => siniflar.add(s), remove: (s) => siniflar.delete(s), contains: (s) => siniflar.has(s) },
    nitelikler: {},
    setAttribute(k, v) { o.nitelikler[k] = String(v); },
    removeAttribute(k) { delete o.nitelikler[k]; },
    appendChild(c) { o.children.push(c); return c; },
    replaceChild(y, e) { const i = o.children.indexOf(e); if (i < 0) throw new Error('cocuk degil'); o.children[i] = y; return e; },
    addEventListener(t, f) { o.dinleyiciler[t] = f; },
    click() { if (!o.disabled && o.dinleyiciler.click) o.dinleyiciler.click(); },
    degistir(v) { o.value = v; if (o.dinleyiciler.change) o.dinleyiciler.change(); },
    set innerHTML(v) { o.children = []; },
    getContext: () => ({ fillRect() {}, drawImage() {} }),
    toDataURL: () => 'data:image/jpeg;base64,' + o.width + 'x' + o.height
  };
  return o;
}

const hepsi = (o) => [o].concat(...o.children.map(hepsi));
const bekle = () => new Promise((r) => setImmediate(r));

// Apps Script yaniti gibi: foto anahtari hep var. Kopya yaniti icin fotosuz() kullanilir.
const LISTE = {
  ok: true,
  makineler: [{ makine_id: 'M001', ad: 'Mavi', tur: 'Traktör', marka: 'Ornek', model: '55', durum: 'Çalışıyor', sayac: 'saat', son_saat: 1000, son_saat_tarihi: '2026-12-01', aktif: 'Evet', foto: '' }],
  servisler: [{ servis_id: 'S001', ad: 'Usta A', tur: 'Usta', telefon: '0500 000 00 00', sofor_gorebilir: 'Evet', not: '' }],
  ekipman_turleri: ['Pulluk']
};
// Kopyadan gelen yanit: foto anahtari yok.
const fotosuz = (liste) => Object.assign({}, liste, { makineler: liste.makineler.map((m) => { const y = Object.assign({}, m); delete y.foto; return y; }) });
const DETAY = {
  ok: true,
  makine: { makine_id: 'M001', ad: 'Mavi', tur: 'Traktör', sayac: 'saat', durum: 'Çalışıyor', aktif: 'Evet', kitapcik_dosya_id: '' },
  okumalar: [{ okuma_id: 'O00001', zaman: '2026-12-01T10:00:00', saat: 1000, giren: 'Y', kaynak: 'elle', gecersiz: false }],
  planlar: [{ plan_id: 'P0001', bakim_adi: 'Motor yağı', aralik_saat: 250, aralik_ay: '', aralik_dekar: '', ilk_saat: '', kaynak: 'Kitapçık s. 84', onayli: false, aktif: true }],
  kayitlar: []
};

function kur({ liste = LISTE, detay = DETAY, post, get } = {}) {
  const ekran = oge('div');
  const rozetler = []; // menudeki Makineler satirinin sayisi (Kabuk.rozetAyarla)
  const onaylar = [];
  const gonderilen = [];
  const okunan = [];
  const uyarilar = [];
  let no = 0;
  const ctx = vm.createContext({
    console,
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    Image: class { set src(v) { this.naturalWidth = 4000; this.naturalHeight = 3000; setImmediate(() => this.onload()); } },
    FileReader: class { readAsDataURL(d) { this.result = 'data:' + d.type + ';base64,UERG'; setImmediate(() => this.onload()); } },
    document: { createElement: oge, getElementById: () => ekran },
    Kabuk: { rozetAyarla: (kod, sayi) => rozetler.push([kod, sayi]) },
    Arayuz: {
      onayAc: (mesaj, evet) => onaylar.push({ mesaj, evet }),
      toastGoster: (m) => uyarilar.push(m),
      tarihStr: (s) => String(s).slice(0, 10)
    },
    Kuyruk: { uuid: () => 'islem-' + (++no) },
    Api: {
      get: (eylem, params) => {
        okunan.push(eylem);
        if (get && get[eylem]) return Promise.resolve(get[eylem](params));
        return Promise.resolve(eylem === 'makine_detay' ? detay : liste);
      },
      post: (eylem, params) => {
        gonderilen.push(Object.assign({ eylem }, params));
        return post ? post(eylem, params, gonderilen.length) : Promise.resolve({ ok: true });
      }
    }
  });
  ['js/makineler/makine-yardimci.js', 'js/makineler/yonetici-makine-liste.js', 'js/makineler/yonetici-makine-detay.js',
    'js/makineler/yonetici-makine-bakim.js', 'js/makineler/yonetici-makineler.js'].forEach((f) => vm.runInContext(oku(f), ctx, { filename: f }));
  const metinler = () => hepsi(ekran).map((o) => o.textContent).filter(Boolean);
  const dugme = (metin) => hepsi(ekran).find((o) => o.etiket === 'button' && hepsi(o).some((x) => x.textContent === metin));
  const alan = (etiket) => hepsi(ekran).find((o) => o.etiket === 'label' && o.textContent === etiket).children[0];
  const tikla = async (metin) => { dugme(metin).click(); await bekle(); };
  const sonRozet = () => (rozetler.length ? rozetler[rozetler.length - 1] : null);
  return { ctx, ekran, sonRozet, onaylar, gonderilen, okunan, uyarilar, metinler, dugme, alan, tikla, ac: async () => { ctx.YoneticiMakineler.ac(); await bekle(); } };
}

const dosyaSec = async (t, kabul, dosya) => {
  const g = hepsi(t.ekran).find((o) => o.etiket === 'input' && o.type === 'file' && o.accept === kabul);
  g.files = [dosya];
  g.degistir('x');
  await bekle(); await bekle(); await bekle();
};

module.exports = { kur, hepsi, bekle, dosyaSec, fotosuz, LISTE, DETAY };
