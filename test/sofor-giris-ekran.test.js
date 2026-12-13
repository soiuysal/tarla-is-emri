// Giris ekraninin zayif cekimdeki davranisi (sahte, kucuk bir DOM ile).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function oge() {
  const o = {
    children: [], style: {}, dinleyiciler: {}, textContent: '', className: '',
    setAttribute() {},
    appendChild(c) { o.children.push(c); return c; },
    insertBefore(c) { o.children.push(c); return c; },
    addEventListener(t, f) { o.dinleyiciler[t] = f; },
    set innerHTML(v) { o.children = []; }
  };
  return o;
}

function hepsi(o) { return [o].concat(...o.children.map(hepsi)); }
const metinler = (kap) => hepsi(kap).map((o) => o.textContent).filter(Boolean);
const tikla = (kap, metin) => {
  const hedef = hepsi(kap).find((o) => o.dinleyiciler.click &&
    hepsi(o).some((x) => x.textContent === metin));
  assert.ok(hedef, 'tiklanacak oge yok: ' + metin);
  hedef.dinleyiciler.click();
};
const bekle = () => new Promise((r) => setImmediate(r));

function ertelenen() {
  let coz, reddet;
  const p = new Promise((a, b) => { coz = a; reddet = b; });
  return { p, coz, reddet };
}

function kur({ onbellek, girisYaniti } = {}) {
  const istekler = [];
  const zamanlayicilar = [];
  const denemeler = [];
  const ctx = vm.createContext({
    console,
    document: { createElement: oge },
    Depo: { oku: () => (onbellek ? { veri: { profiller: onbellek } } : null), kaydet: () => {} },
    Api: {
      getGenel: () => { const e = ertelenen(); istekler.push(e); return e.p; },
      postGenel: (a, p) => { denemeler.push(p.kod); return Promise.resolve(girisYaniti); }
    },
    setTimeout: (f, ms) => zamanlayicilar.push({ f, ms })
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'kullanicilar', 'sofor-giris.js'), 'utf8'), ctx);
  const kap = oge();
  ctx.SoforGiris.baslat(kap, () => {});
  return { kap, istekler, zamanlayicilar, denemeler };
}

test('onbellek yokken bos ekran kalmaz: yukleniyor, hata ve tekrar dene', async () => {
  const { kap, istekler } = kur();
  assert.ok(metinler(kap).includes('Yükleniyor…'));
  istekler[0].reddet(new Error('ag yok'));
  await bekle();
  assert.ok(metinler(kap).some((m) => m.includes('İsimler yüklenemedi')));
  tikla(kap, 'Tekrar dene');
  istekler[1].coz({ ok: true, profiller: [{ ad: 'A' }] });
  await bekle();
  assert.ok(metinler(kap).includes('Kimsin?'));
});

test('gec gelen profil yaniti, kod yazan soforu kod ekranindan atmaz', async () => {
  const { kap, istekler } = kur({ onbellek: [{ ad: 'A' }] });
  tikla(kap, 'A');
  istekler[0].coz({ ok: true, profiller: [{ ad: 'A' }, { ad: 'B' }] });
  await bekle();
  assert.ok(metinler(kap).includes('Merhaba A'));
  tikla(kap, '←');
  assert.ok(metinler(kap).includes('B')); // geri donunce guncel liste
});

test('kilit suresi dolunca tus takimi yeniden calisir', async () => {
  const { kap, zamanlayicilar, denemeler } = kur({
    onbellek: [{ ad: 'A' }],
    girisYaniti: { ok: false, hata: 'kilitli', kalan_saniye: 30 }
  });
  tikla(kap, 'A');
  ['1', '2', '3', '4'].forEach((t) => tikla(kap, t));
  await bekle();
  ['1', '2', '3', '4'].forEach((t) => tikla(kap, t));
  assert.strictEqual(denemeler.length, 1); // kilitliyken gonderilmez
  const z = zamanlayicilar.find((x) => x.ms === 30000);
  assert.ok(z, 'kilit acma zamanlayicisi yok');
  z.f();
  ['1', '2', '3', '4'].forEach((t) => tikla(kap, t));
  assert.strictEqual(denemeler.length, 2);
});

test('kod_yanlis disindaki sunucu hatasi "Kod yanlış" diye gosterilmez', async () => {
  const { kap } = kur({ onbellek: [{ ad: 'A' }], girisYaniti: { ok: false, hata: 'mesgul' } });
  tikla(kap, 'A');
  ['1', '2', '3', '4'].forEach((t) => tikla(kap, t));
  await bekle();
  assert.ok(!metinler(kap).includes('Kod yanlış'));
  assert.ok(metinler(kap).some((m) => m.includes('tekrar dene')));
});

test('gunluk sinirda ne yapilacagi yazar ve tus takimi gonderim yapmaz', async () => {
  const { kap, denemeler } = kur({ onbellek: [{ ad: 'A' }], girisYaniti: { ok: false, hata: 'gunluk_sinir' } });
  tikla(kap, 'A');
  ['1', '2', '3', '4'].forEach((t) => tikla(kap, t));
  await bekle();
  ['1', '2', '3', '4'].forEach((t) => tikla(kap, t));
  tikla(kap, '⌫');
  assert.strictEqual(denemeler.length, 1);
  assert.ok(metinler(kap).some((m) => m.includes('Yöneticine haber ver')));
});
