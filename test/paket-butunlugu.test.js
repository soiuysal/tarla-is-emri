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

// Tembel yonetici dosyalari, yukleyicilerdeki acik yollardan toplanir (yollar
// birlestirilmez: finans/test/gizlilik.test.mjs). Ada bakilmaz: tarla-detay-kisiler
// gibi "yonetici" gecmeyen dosyalar da sahip/kira gosterir (kural 1).
const TEMBEL_YUKLEYICILER = ['js/uygulama/baslat.js', 'js/uygulama/yonetici-ana.js'];
const IKI_TARAFLI = ['js/makineler/makine-yardimci.js']; // bilerek sofor paketinde, yoneticide de yuklenir
function tembelDosyalar() {
  const yollar = new Set();
  for (const y of TEMBEL_YUKLEYICILER) {
    for (const m of oku(y).matchAll(/'((?:js|css)\/[\w/-]+\.(?:js|css))'/g)) yollar.add(m[1]);
  }
  return [...yollar].filter((y) => !IKI_TARAFLI.includes(y));
}

test('tembel yuklenen her dosya sofor paketinde ve sw listesinde yok', () => {
  const tembel = tembelDosyalar();
  assert.ok(tembel.length >= 25, `yalniz ${tembel.length} tembel dosya bulundu`);
  const paket = yerelAdresler(oku('index.html'));
  const liste = onbellekListesi();
  for (const y of tembel) {
    assert.ok(fs.existsSync(path.join(WEB, y)), y + ' yok');
    assert.ok(!paket.includes(y), y + ' index.html icinde');
    assert.ok(!liste.includes(y), y + ' sw listesinde');
  }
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

// Tembel yonetici stillerindeki her sinif/kimlik, sofor paketinde (index.html +
// betikleri) gecmemeli; gecerse sofor ekrani o kurali alamaz. Izinliler gozden
// gecirildi (2026-12-13): ya index.html'deki gizli yonetici kabugu ya da
// yalniz yonetici kabi icinde eslesen bilesik secici.
const PAYLASILAN_ADLAR = new Set([
  // index.html'deki yonetici kabugu (sofore gizli)
  '#yonetici-gorunumu', '#yonetici-harita-alan', '#yonetici-harita', '#yonetici-faaliyetler', '#yonetici-form',
  '.yonetici-uyari', '.yonetici-sekme', '.tarla-detay', '.secim-panel', '.secim-buton',
  '.tarla-ekle-buton', '.tarla-ekle-menu', '.olcum-buton',
  // bilesik secici (.td-yil.bu, .yf-grup.acik, .secim-panel select.tc-girdi ...) ya da yalniz yonetici formu
  '.plan', '.acik', '.secili', '.bu', '.ik', '.tc-girdi', '.olcum-eylemler', '.td-izgara'
]);
test('tembel yonetici stillerindeki adlar sofor paketinde kullanilmaz', () => {
  const html = oku('index.html');
  const paket = [html, ...yerelAdresler(html).filter((a) => a.endsWith('.js')).map(oku)].join('\n');
  const adlar = new Set();
  for (const c of ['css/yonetici.css', 'css/tarlalar-yonetici.css', 'css/isler-yonetici.css']) {
    for (const m of oku(c).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)) {
      if (m[1].trim().startsWith('@')) continue;
      for (const k of m[1].matchAll(/([.#])(-?[A-Za-z_][\w-]*)/g)) adlar.add(k[1] + k[2]);
    }
  }
  assert.ok(adlar.size >= 80, `yalniz ${adlar.size} ad bulundu`);
  const ortak = [...adlar].filter((a) => !PAYLASILAN_ADLAR.has(a) &&
    new RegExp('(^|[^\\w-])' + a.slice(1) + '([^\\w-]|$)').test(paket));
  assert.deepStrictEqual(ortak, []);
  const eskimis = [...PAYLASILAN_ADLAR].filter((a) => !adlar.has(a));
  assert.deepStrictEqual(eskimis, [], 'izin listesinde artik kullanilmayan ad');
});
