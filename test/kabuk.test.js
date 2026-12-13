// Uygulama kabugu: yan menu, ekran kaydi, adres (#isler) ve geri tusu.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const KOD = fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'uygulama', 'kabuk.js'), 'utf8');

function oge(id) {
  const siniflar = new Set();
  const o = {
    id, children: [], dinleyiciler: {}, textContent: '', innerHTML: '', ozellik: {},
    classList: {
      add: (s) => siniflar.add(s), remove: (s) => siniflar.delete(s),
      contains: (s) => siniflar.has(s), toggle: (s, v) => (v ? siniflar.add(s) : siniflar.delete(s))
    },
    setAttribute(k, v) { o.ozellik[k] = String(v); },
    appendChild(c) { o.children.push(c); return c; },
    addEventListener(t, f) { o.dinleyiciler[t] = f; }
  };
  return o;
}

// Kabugu sahte bir sayfada calistirir; dokunulan ogeleri ve gecmis cagrilarini kaydeder.
function kur(hash = '') {
  const ogeler = {};
  const dokunulan = [];
  const gecmis = [];
  const pencereDinleyici = {};
  const toastlar = [];
  const ctx = vm.createContext({
    console, Promise, setTimeout, clearTimeout,
    document: {
      getElementById: (id) => { dokunulan.push(id); return (ogeler[id] = ogeler[id] || oge(id)); },
      createElement: () => oge('')
    },
    window: { addEventListener: (t, f) => { pencereDinleyici[t] = f; } },
    location: { pathname: '/index.html', search: '?y=t', hash, href: '/index.html?y=t' + hash },
    history: {
      pushState: (s, b, u) => gecmis.push(['push', s, u]),
      replaceState: (s, b, u) => gecmis.push(['replace', s, u]),
      back: () => gecmis.push(['back'])
    }
  });
  vm.runInContext(KOD, ctx);
  return { ctx, Kabuk: ctx.Kabuk, ogeler, dokunulan, gecmis, pencereDinleyici, toastlar };
}

const bekle = () => new Promise((r) => setImmediate(r));
const duz = (x) => JSON.parse(JSON.stringify(x)); // vm dizileri baska dunyadan gelir

test('rotaCoz: bilinen kod, bilinmeyen kod ve bos adres', () => {
  const { Kabuk } = kur();
  assert.strictEqual(Kabuk.rotaCoz('#makineler', ['isler', 'makineler']), 'makineler');
  assert.strictEqual(Kabuk.rotaCoz('#yok', ['isler']), '');
  assert.strictEqual(Kabuk.rotaCoz('', []), '');
  assert.strictEqual(Kabuk.rotaCoz('#', ['isler']), '');
});

test('menuGruplari: siraya gore, gruplar ilk siralarina gore, gorunmeyen satir yok', () => {
  const { Kabuk } = kur();
  const gruplar = Kabuk.menuGruplari([
    { kod: 'hava', baslik: 'Hava tahmini', sira: 50, grup: 'Diğer' },
    { kod: '', baslik: 'Ana ekran', sira: 0, grup: null },
    { kod: 'soforler', baslik: 'Şoförler', sira: 20, grup: 'Ekip ve ekipman' },
    { kod: 'sheet', baslik: "Sheet'i aç", sira: 60, grup: 'Diğer', gorunur: () => false },
    { kod: 'isler', baslik: 'İşler', sira: 10, grup: null },
    { kod: 'para', baslik: 'Para satiri', sira: 40, grup: 'Para' },
    { kod: 'makineler', baslik: 'Makineler', sira: 30, grup: 'Ekip ve ekipman' }
  ]);
  assert.deepStrictEqual(duz(gruplar.map((g) => g.grup)), [null, 'Ekip ve ekipman', 'Para', 'Diğer']);
  assert.deepStrictEqual(duz(gruplar[0].satirlar.map((s) => s.kod)), ['', 'isler']);
  assert.deepStrictEqual(duz(gruplar[3].satirlar.map((s) => s.kod)), ['hava']);
});

test('geriKarari: menu > katman > ekran ici > onceki ekran', () => {
  const { Kabuk } = kur();
  assert.strictEqual(Kabuk.geriKarari({ menuAcik: true, katmanAcik: true, ekranGeri: true }), 'menu');
  assert.strictEqual(Kabuk.geriKarari({ menuAcik: false, katmanAcik: true, ekranGeri: true }), 'katman');
  assert.strictEqual(Kabuk.geriKarari({ menuAcik: false, katmanAcik: false, ekranGeri: true }), 'ekranIci');
  assert.strictEqual(Kabuk.geriKarari({ menuAcik: false, katmanAcik: false, ekranGeri: false }), 'onceki');
});

test('baslat cagrilmadan hicbir seye dokunmaz', () => {
  const k = kur('#makineler');
  assert.deepStrictEqual(k.dokunulan, []);
  assert.deepStrictEqual(Object.keys(k.pencereDinleyici), []);
  assert.deepStrictEqual(k.gecmis, []);
});

function baslat(k) {
  k.Kabuk.baslat({ kap: k.ctx.document.getElementById('kabuk-ekran'), toast: (m, t) => k.toastlar.push([m, t]) });
}

test('ekran acilamazsa uyari verir, onceki ekranda kalir, adres degismez', async () => {
  const k = kur();
  baslat(k);
  const acilanlar = [];
  k.Kabuk.ekranEkle({ kod: '', baslik: 'Ana ekran', sira: 0, kapKullan: false, ac: () => acilanlar.push('ana'), kapat: () => acilanlar.push('ana-kapat') });
  k.Kabuk.ekranEkle({ kod: 'soforler', baslik: 'Şoförler', sira: 20, ac: () => Promise.reject(new Error('yok')), kapat() {} });
  await bekle();
  const oncekiGecmis = k.gecmis.length;
  await k.Kabuk.git('soforler');
  await bekle();
  assert.deepStrictEqual(k.toastlar, [['Ekran açılamadı. İnternet bağlantını kontrol et.', 'hata']]);
  assert.strictEqual(k.Kabuk.mevcut(), '');
  assert.ok(!k.gecmis.slice(oncekiGecmis).some((g) => g[0] === 'push'));
  assert.ok(!acilanlar.includes('ana-kapat'));
});

test('adreste #makineler varsa ekran kaydolunca acilir; geri ana ekrana doner', async () => {
  const k = kur('#makineler');
  baslat(k);
  let acildi = 0;
  k.Kabuk.ekranEkle({ kod: '', baslik: 'Ana ekran', sira: 0, kapKullan: false, ac() {}, kapat() {} });
  k.Kabuk.ekranEkle({ kod: 'makineler', baslik: 'Makineler', sira: 30, ac: () => { acildi++; }, kapat() {} });
  await bekle();
  assert.strictEqual(acildi, 1);
  assert.strictEqual(k.Kabuk.mevcut(), 'makineler');
  // Once ana ekran kaydi yerine yazilir, sonra makineler eklenir: geri tusu haritaya doner.
  assert.deepStrictEqual(duz(k.gecmis.map((g) => [g[0], g[2]])), [['replace', '/index.html?y=t'], ['push', '/index.html?y=t#makineler']]);
  assert.strictEqual(k.ogeler['ekran-baslik'].textContent, 'Makineler');
});

test('ana ekranin basligi Fieldmate, bilinmeyen adres ana ekranda kalir', async () => {
  const k = kur('#yok');
  baslat(k);
  k.Kabuk.ekranEkle({ kod: '', baslik: 'Ana ekran', sira: 0, kapKullan: false, ac() {}, kapat() {} });
  k.Kabuk.ekranEkle({ kod: 'isler', baslik: 'İşler', sira: 10, kapKullan: false, ac() {}, kapat() {} });
  await bekle();
  assert.strictEqual(k.Kabuk.mevcut(), '');
  assert.strictEqual(k.ogeler['ekran-baslik'].textContent, 'Fieldmate');
  assert.ok(k.ogeler['ust-bar'].classList.contains('ana-ekranda'), 'ana ekranda tam logo');
  await k.Kabuk.git('isler');
  assert.ok(!k.ogeler['ust-bar'].classList.contains('ana-ekranda'), 'baska ekranda simge ve ad');
});

test('geri tusu: acik menuyu kapatir, ekran degismez', async () => {
  const k = kur();
  baslat(k);
  k.Kabuk.ekranEkle({ kod: '', baslik: 'Ana ekran', sira: 0, kapKullan: false, ac() {}, kapat() {} });
  await bekle();
  k.Kabuk.menuAc();
  assert.ok(!k.ogeler['kabuk-menu'].classList.contains('gizli'));
  k.pencereDinleyici.popstate({ state: { kabuk: '' } });
  await bekle();
  assert.ok(k.ogeler['kabuk-menu'].classList.contains('gizli'));
  assert.strictEqual(k.Kabuk.mevcut(), '');
});

test('geri tusu: acik katman (tarla detayi) once kapanir, ekran yerinde kalir', async () => {
  const k = kur();
  let katmanAcik = true;
  k.Kabuk.baslat({
    kap: k.ctx.document.getElementById('kabuk-ekran'), toast() {},
    katman: { acikMi: () => katmanAcik, kapat: () => { katmanAcik = false; } }
  });
  k.Kabuk.ekranEkle({ kod: '', baslik: 'Ana ekran', sira: 0, kapKullan: false, ac() {}, kapat() {} });
  k.Kabuk.ekranEkle({ kod: 'isler', baslik: 'İşler', sira: 10, kapKullan: false, ac() {}, kapat() {} });
  await k.Kabuk.git('isler');
  k.pencereDinleyici.popstate({ state: { kabuk: '' } });
  await bekle();
  assert.strictEqual(katmanAcik, false);
  assert.strictEqual(k.Kabuk.mevcut(), 'isler');
  assert.deepStrictEqual(duz(k.gecmis[k.gecmis.length - 1].slice(0, 1).concat(k.gecmis[k.gecmis.length - 1][2])), ['push', '/index.html?y=t#isler']);
});

test('geri tusu: ekran kendi alt sayfasinda geri giderse ekran degismez', async () => {
  const k = kur();
  baslat(k);
  let altSayfa = true;
  k.Kabuk.ekranEkle({ kod: '', baslik: 'Ana ekran', sira: 0, kapKullan: false, ac() {}, kapat() {} });
  k.Kabuk.ekranEkle({ kod: 'makineler', baslik: 'Makineler', sira: 30, ac() {}, kapat() {}, geri: () => { const v = altSayfa; altSayfa = false; return v; } });
  await k.Kabuk.git('makineler');
  k.pencereDinleyici.popstate({ state: { kabuk: '' } });
  await bekle();
  assert.strictEqual(k.Kabuk.mevcut(), 'makineler');
  k.pencereDinleyici.popstate({ state: { kabuk: '' } });
  await bekle();
  assert.strictEqual(k.Kabuk.mevcut(), '');
});

test('acilamayan ekranin kutusu gizli kalir, onceki ekrani ortmez', async () => {
  const k = kur();
  baslat(k);
  k.Kabuk.ekranEkle({ kod: '', baslik: 'Ana ekran', sira: 0, kapKullan: false, ac() {}, kapat() {} });
  k.Kabuk.ekranEkle({ kod: 'soforler', baslik: 'Şoförler', sira: 20, ac() {}, kapat() {} });
  k.Kabuk.ekranEkle({ kod: 'makineler', baslik: 'Makineler', sira: 30, ac: () => Promise.reject(new Error('yok')), kapat() {} });
  await k.Kabuk.git('soforler');
  await k.Kabuk.git('makineler');
  const kutular = k.ogeler['kabuk-ekran'].children;
  assert.strictEqual(kutular.length, 2);
  assert.ok(!kutular[0].classList.contains('gizli'), 'Şoförler kutusu gorunur kalir');
  assert.ok(kutular[1].classList.contains('gizli'), 'Makineler kutusu gizli');
});

function katmanliKur() {
  const k = kur();
  const katman = { acik: false };
  k.Kabuk.baslat({
    kap: k.ctx.document.getElementById('kabuk-ekran'), toast() {},
    katman: { acikMi: () => katman.acik, kapat: () => { katman.acik = false; k.Kabuk.katmanDegisti(); } }
  });
  k.Kabuk.ekranEkle({ kod: '', baslik: 'Ana ekran', sira: 0, kapKullan: false, ac() {}, kapat() {} });
  return { k, katman };
}

test('ana ekranda kart acilinca gecmise koruma kaydi eklenir; geri karti kapatir, uygulamadan cikmaz', async () => {
  const { k, katman } = katmanliKur();
  await bekle();
  const once = k.gecmis.length;
  katman.acik = true;
  k.Kabuk.katmanDegisti();
  assert.deepStrictEqual(duz(k.gecmis.slice(once).map((g) => g[0])), ['push']);
  k.pencereDinleyici.popstate({ state: { kabuk: '' } });
  await bekle();
  assert.strictEqual(katman.acik, false);
  assert.strictEqual(k.Kabuk.mevcut(), '');
  assert.deepStrictEqual(duz(k.gecmis.slice(once).map((g) => g[0])), ['push'], 'fazladan kayit ya da geri yok');
});

test('kart dokunarak kapaninca koruma kaydi geri alinir ve o geri adimi yok sayilir', async () => {
  const { k, katman } = katmanliKur();
  await bekle();
  const once = k.gecmis.length;
  katman.acik = true;
  k.Kabuk.katmanDegisti();
  katman.acik = false;
  k.Kabuk.katmanDegisti();
  await new Promise((r) => setTimeout(r, 500));
  assert.deepStrictEqual(duz(k.gecmis.slice(once).map((g) => g[0])), ['push', 'back']);
  let acildi = false;
  k.Kabuk.ekranEkle({ kod: 'isler', baslik: 'İşler', sira: 10, kapKullan: false, ac() { acildi = true; }, kapat() {} });
  k.pencereDinleyici.popstate({ state: { kabuk: 'isler' } });
  await bekle();
  assert.strictEqual(acildi, false, 'bizim geri adimimiz ekran degistirmez');
  assert.strictEqual(k.Kabuk.mevcut(), '');
});

test('acilamayan ekrandan sonraki geri adimi acik karti kapatmaz', async () => {
  const { k, katman } = katmanliKur();
  k.Kabuk.ekranEkle({ kod: 'soforler', baslik: 'Şoförler', sira: 20, ac: () => Promise.reject(new Error('yok')), kapat() {} });
  await bekle();
  katman.acik = true;
  k.Kabuk.katmanDegisti();
  k.Kabuk.menuAc();
  k.ogeler['kabuk-menu-liste'].dinleyiciler.click({ target: { closest: () => ({ getAttribute: () => 'soforler' }) } });
  await bekle();
  assert.strictEqual(k.gecmis[k.gecmis.length - 1][0], 'back');
  k.pencereDinleyici.popstate({ state: { kabuk: '' } });
  await bekle();
  assert.strictEqual(katman.acik, true);
});
