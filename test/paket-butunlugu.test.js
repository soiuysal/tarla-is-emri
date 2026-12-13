// Sofor paketinin butunlugu (kapi mimarisi): dosyalar tasinip bolunurken
// index.html'in yukledigi her betik var olmali ve sw onbellek listesinde olmali;
// sofor ekranlarinin cagirdigi Arayuz/Uygulama uyeleri, yalniz sofor paketi
// yuklendiginde de tanimli olmali (yonetici dosyasina kaymamali).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const WEB = path.join(__dirname, '..', 'web');
const oku = (g) => fs.readFileSync(path.join(WEB, g), 'utf8');

function yerelAdresler(html) {
  const adresler = [];
  const desen = /<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/g;
  let m;
  while ((m = desen.exec(html))) {
    if (!/^(https?:)?\/\//.test(m[1])) adresler.push(m[1]);
  }
  return adresler;
}

function onbellekListesi() {
  const ctx = vm.createContext({ self: { addEventListener() {} } });
  vm.runInContext(oku('sw.js'), ctx);
  return vm.runInContext('ONBELLEK_DOSYALARI', ctx);
}

const soforBetikleri = () => yerelAdresler(oku('index.html')).filter((a) => /^js\/.+\.js$/.test(a));

test('index.html ve hava.html betikleri var ve sw listesinde', () => {
  ['index.html', 'hava.html'].forEach((sayfa) => {
    yerelAdresler(oku(sayfa)).forEach((a) => {
      assert.ok(fs.existsSync(path.join(WEB, a)), `${sayfa}: ${a} bulunamadi`);
    });
  });
  const liste = onbellekListesi();
  yerelAdresler(oku('index.html')).forEach((a) => {
    assert.ok(liste.includes(a), `${a} sw.js ONBELLEK_DOSYALARI listesinde yok`);
  });
  assert.ok(soforBetikleri().length >= 15);
});

test('sw listesindeki her dosya diskte var', () => {
  onbellekListesi().filter((a) => a !== './').forEach((a) => {
    assert.ok(fs.existsSync(path.join(WEB, a)), `${a} bulunamadi`);
  });
});

function soforPaketiniYukle() {
  const bos = () => null;
  const ctx = vm.createContext({
    console,
    document: { addEventListener() {}, getElementById: bos, querySelector: bos, querySelectorAll: () => [], createElement: () => ({ style: {}, classList: { add() {}, remove() {} } }) },
    navigator: {},
    location: { search: '', href: '', pathname: '/' },
    localStorage: { getItem: bos, setItem() {}, removeItem() {} },
    sessionStorage: { getItem: bos, setItem() {}, removeItem() {} },
    L: {},
    URLSearchParams, URL, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}
  });
  ctx.window = ctx;
  ctx.getComputedStyle = () => ({ getPropertyValue: () => '' });
  ctx.document.documentElement = { style: {}, classList: { add() {}, remove() {}, contains: () => false }, dataset: {} };
  ctx.document.body = ctx.document.documentElement;
  ctx.addEventListener = () => {};
  ctx.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {} });
  ctx.self = ctx;
  soforBetikleri().forEach((a) => vm.runInContext(oku(a), ctx, { filename: a }));
  return ctx;
}

test('sofor paketinde cagrilan Arayuz ve Uygulama uyeleri tanimli', () => {
  const ctx = soforPaketiniYukle();
  const eksik = [];
  soforBetikleri().forEach((a) => {
    const kod = oku(a);
    ['Arayuz', 'Uygulama'].forEach((genel) => {
      const desen = new RegExp('\\b' + genel + '\\.(\\w+)', 'g');
      let m;
      while ((m = desen.exec(kod))) {
        if (typeof vm.runInContext(genel + '.' + m[1], ctx) === 'undefined') eksik.push(`${a}: ${genel}.${m[1]}`);
      }
    });
  });
  assert.deepStrictEqual([...new Set(eksik)], []);
});

test('yonetici-ana ve yonetici-arayuz sofor paketinde ve sw listesinde yok', () => {
  assert.ok(fs.existsSync(path.join(WEB, 'js/uygulama/yonetici-ana.js')));
  assert.ok(fs.existsSync(path.join(WEB, 'js/uygulama/yonetici-arayuz.js')));
  assert.ok(!yerelAdresler(oku('index.html')).some((a) => a.includes('yonetici')));
  assert.ok(!onbellekListesi().some((a) => a.includes('yonetici')));
});

test('Arayuz parcalari bicim.js ve bilesenler.js sonrasinda yuklenir', () => {
  const betikler = yerelAdresler(oku('index.html')).filter((a) => a.endsWith('.js'));
  const bicim = betikler.indexOf('js/arayuz/bicim.js');
  const bilesen = betikler.indexOf('js/arayuz/bilesenler.js');
  assert.ok(bicim > -1 && bilesen > bicim);
  betikler.forEach((a, i) => {
    if (a.startsWith('js/arayuz/')) return;
    if (/\}\)\(Arayuz\);/.test(oku(a))) assert.ok(i > bilesen, a + ' arayuz/bilesenler.js sonrasinda olmali');
  });
});

test('yonetici stilleri index.html ve sw listesinde yok', () => {
  const YONETICI_STILLERI = ['css/yonetici.css', 'css/tarlalar-yonetici.css', 'css/isler-yonetici.css'];
  const baslat = oku('js/uygulama/baslat.js');
  for (const s of YONETICI_STILLERI) {
    assert.ok(fs.existsSync(path.join(WEB, s)), s);
    assert.ok(!yerelAdresler(oku('index.html')).includes(s), s + ' index.html icinde');
    assert.ok(!onbellekListesi().includes(s), s + ' sw listesinde');
    assert.ok(baslat.includes("'" + s + "'"), s + ' baslat.js stilYukle ile yuklenmeli');
  }
});

test('soforun da kullandigi kurallar index.html stillerinde (saat penceresi, diger soforlerin konumu)', () => {
  const html = oku('index.html');
  const soforStili = yerelAdresler(html).filter((a) => a.startsWith('css/')).map(oku).join('\n');
  for (const secici of ['.td-alt {', '.leaflet-div-icon.sofor-konum-isaret', '.sofor-konum-nokta', '.sofor-konum-etiket']) {
    assert.ok(soforStili.includes(secici), secici + ' tembel yonetici stilinde kalmis');
  }
});
