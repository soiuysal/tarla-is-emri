// Tarlalarim ekraninin davranisi (sahte kutu ile; gercek betikler calisir).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Arayuz = require('./arayuz-yukle.js');

const oku = (f) => fs.readFileSync(path.join(__dirname, '..', 'web', 'js', f), 'utf8');
const bekle = () => new Promise((r) => setTimeout(r, 5));

function eleman() {
  return { innerHTML: '', value: '', h: {}, addEventListener(t, f) { this.h[t] = f; }, querySelectorAll: () => [] };
}

function kur({ isSozu, planlar }) {
  const els = {};
  const kap = {
    innerHTML: '', firstChild: null, querySelectorAll: () => [],
    querySelector: (s) => (s === '.tl-suz[open]' ? null : (els[s] = els[s] || eleman()))
  };
  const ctx = vm.createContext({
    Arayuz, MAHSUL_LISTESI: ['Buğday', 'Kanola'], MAHSUL_BILGI: {},
    HaritaYonetici: { mahsulRozetHtml: () => '' },
    TarlaVeri: {
      oturumVarMi: () => Promise.resolve(true),
      planGetir: (y) => Promise.resolve(JSON.parse(JSON.stringify(planlar[y] || {}))),
      yonetimGetir: () => Promise.resolve({})
    },
    Api: { get: (a) => (a === 'durum' ? isSozu : Promise.resolve({ ok: true, is_turleri: [{ is_turu: 'Gübreleme' }] })) }
  });
  ['tarlalar/tarla-liste-yardimci.js', 'isler/arsiv-yardimci.js', 'tarlalar/yonetici-tarlalar.js'].forEach((f) => vm.runInContext(oku(f), ctx));
  const geometri = { type: 'Polygon', coordinates: [[[26.6, 40.4], [26.602, 40.4], [26.602, 40.402], [26.6, 40.4]]] };
  ctx.YoneticiTarlalar.ac(kap, { tarlalar: () => [{ tarla_id: 'T1', ad: 'Deneme', alan_da: 5, mahsul: 'Buğday', geometri }] });
  const degistir = (ad, value) => els['.tl'].h.change({ target: { value, closest: () => null, getAttribute: () => ad } });
  const html = (ad) => els['[data-tl="' + ad + '"]'].innerHTML;
  const tikla = (ozellik, value) => els['.tl'].h.click({ target: {
    closest: (s) => (s.includes('[' + ozellik + ']') ? { getAttribute: (a) => (a === ozellik ? value : null), hasAttribute: (a) => a === ozellik } : null), hasAttribute: () => false
  } });
  return { ctx, degistir, html, tikla };
}

const bu = Arayuz.sezonYili(Arayuz.bugunIstanbul());

test('bekleyen isler secili ama liste henuz yokken hicbir tarla gosterilmez', async () => {
  const e = kur({ isSozu: new Promise(() => {}), planlar: {} });
  await bekle();
  e.degistir('bekleyen', 'Gübreleme');
  assert.ok(e.html('sonuc').includes('İşler yükleniyor'));
  assert.ok(!e.html('sonuc').includes('Deneme'));
  assert.ok(!e.html('sonuc').includes('data-tl="tumu"'));
});

test('sezon listesinde olmayan bir sezona gecilince dogru sezon secili gorunur', async () => {
  const e = kur({ isSozu: Promise.resolve({ ok: true, is_emirleri: [] }), planlar: {} });
  await bekle();
  e.degistir('sezon', String(bu + 2));
  await bekle();
  assert.ok(e.html('suzgecler').includes('<option value="' + (bu + 2) + '" selected>'));
});

test('urun kaydi degisince gosterilen sezonun plani yeniden alinir', async () => {
  const planlar = { [bu + 1]: { T1: { 1: 'Buğday' } } };
  const e = kur({ isSozu: Promise.resolve({ ok: true, is_emirleri: [] }), planlar });
  await bekle();
  e.degistir('sezon', String(bu + 1));
  await bekle();
  planlar[bu + 1] = { T1: { 1: 'Kanola' } };
  e.ctx.YoneticiTarlalar.planDegisti();
  await bekle();
  assert.ok(e.html('sonuc').includes('<span>Kanola</span>'));
});

test('kart gorunumu tarlayi uydu goruntusu uzerinde gosterir, urun goruntunun uzerinde yazar', async () => {
  const e = kur({ isSozu: Promise.resolve({ ok: true, is_emirleri: [] }), planlar: {} });
  await bekle();
  e.tikla('data-gorunum', 'kart');
  const html = e.html('sonuc');
  assert.ok(html.includes('World_Imagery') && html.includes('loading="lazy"'));
  assert.ok(html.includes('<polygon'));
  assert.ok(/class="tl-rozet">[^]*Buğday/.test(html));
  assert.ok(html.includes('Esri, Maxar'));
});
