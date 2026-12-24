// Gizlilik taramasi: finans verisi sofor tarafina sizmamali, depoda gizli anahtar ya da gercek veri olmamali.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, resolve, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const oku = (g) => readFileSync(join(KOK, g), 'utf8');

// Yalniz yoneticide tembel yuklenen, veritabanina baglanmasi gereken dosyalar. Liste elle buyutulur.
const YONETICI_KOPRULERI = ['web/js/tarlalar/tarla-veri.js', 'web/js/tarlalar/tarla-detay.js', 'web/js/tarlalar/tarla-detay-yonetim.js', 'web/js/isler/yonetici-secim.js', 'web/js/isler/toplu-formlar.js', 'web/js/tarlalar/yonetici-tarlalar.js', 'web/js/uygulama/yonetici-menu.js'];

// Geri kalan her sey otomatik taranir: yeni bir dosya listeye eklenmeden de denetime girer.
const SOFOR_DOSYALARI = ['web/sw.js',
  ...readdirSync(join(KOK, 'web')).filter((f) => f.endsWith('.html') && f !== 'finans.html').map((f) => `web/${f}`),
  // Kapi klasorleri dahil butun web/js (finans klasoru haric).
  ...readdirSync(join(KOK, 'web/js'), { recursive: true }).map((f) => f.split('\\').join('/'))
    .filter((f) => f.endsWith('.js') && !f.startsWith('finans/')).map((f) => `web/js/${f}`)
].filter((f) => !YONETICI_KOPRULERI.includes(f));

// Okuma kopyasi istemcisi (docs/features/08-offline-pwa.md 8.5): sofor paketinde, adresi
// geregi "supabase" kelimesini icerir. YALNIZ o kelime taramasindan muaf; diger her
// sofor paketi denetimi ona da uygulanir ve asagida ayrica dar bir denetimi var.
const VERITABANI_ISTEMCISI = 'web/js/platform/veritabani.js';

test('sofor dosyalarinda ve service worker onbelleginde finans/supabase gecmez', () => {
  assert.ok(SOFOR_DOSYALARI.includes('web/index.html'));
  assert.ok(SOFOR_DOSYALARI.includes(VERITABANI_ISTEMCISI));
  assert.ok(SOFOR_DOSYALARI.length >= 15, `yalniz ${SOFOR_DOSYALARI.length} sofor dosyasi tarandi`);
  assert.ok(SOFOR_DOSYALARI.every((f) => !f.startsWith('web/js/finans/')));
  for (const d of SOFOR_DOSYALARI) {
    const icerik = oku(d).toLowerCase();
    assert.ok(!icerik.includes('finans'), `${d} icinde "finans" geciyor`);
    if (d === VERITABANI_ISTEMCISI) continue; // yalniz "supabase" kelimesi muaf
    assert.ok(!icerik.includes('supabase'), `${d} icinde "supabase" geciyor`);
  }
});

test('veritabani istemcisi yalniz api semasindaki izinli okuma fonksiyonlarina gider', () => {
  const icerik = oku(VERITABANI_ISTEMCISI);
  const kucuk = icerik.toLowerCase();
  assert.ok(!kucuk.includes('finans'), 'finans geciyor');
  assert.ok(!kucuk.includes('service_role'), 'service_role geciyor');
  assert.ok(!icerik.includes('js/finans/'), 'finans klasorunu aniyor');
  assert.deepStrictEqual(jwtRolleri(icerik), [], 'JWT anahtar var');
  // Her /rest/v1/ cagrisi rpc/; tablo ya da baska yol yok.
  const rest = [...icerik.matchAll(/\/rest\/v1\/([a-z]*\/?)/g)].map((m) => m[1]);
  assert.ok(rest.length >= 1, '/rest/v1/ bulunamadi');
  assert.ok(rest.every((r) => r === 'rpc/'), `rpc disi yol: ${rest}`);
  // Sema basliklari yalniz 'api'.
  const profiller = [...icerik.matchAll(/['"](?:Content|Accept)-Profile['"]\s*:\s*([^,}\n]+)/g)].map((m) => m[1].trim());
  assert.ok(profiller.length >= 1, 'Content-Profile basligi yok');
  assert.ok(profiller.every((p) => p === "'api'"), `api disi sema: ${profiller}`);
  // rpc adlari listesi tam olarak bu adlar; rol denetimi fonksiyonlarin icinde (036, 049, 052); liste disi ad reddedilir (test/veritabani.test.js).
  const liste = icerik.match(/RPC_ADLARI\s*=\s*\[([^\]]*)\]/);
  assert.ok(liste, 'RPC_ADLARI listesi yok');
  const adlar = [...liste[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepStrictEqual(adlar, ['durum', 'tarlalar', 'degisiklik_no', 'golge_fark',
    'makine_listesi', 'bakim_ozet', 'is_secenekleri', 'tarla_isleri', 'yaz', 'gecmis', 'sofor_makineler', 'makine_detay',
    'makine_fotolari', 'bakim_anlatim', 'ayarlarim', 'sofor_listesi', 'listeler']);
  assert.match(icerik, /RPC_ADLARI\.indexOf\(ad\)\s*<\s*0/, 'rpc adi listeye karsi denetlenmiyor');
  // Auth yalniz oturum yenileme.
  const auth = [...icerik.matchAll(/\/auth\/v1\/[^'"]*/g)].map((m) => m[0]);
  assert.deepStrictEqual(auth, ['/auth/v1/token?grant_type=refresh_token']);
});

test('baska hicbir sofor dosyasi /rest/v1/ ya da /auth/v1/ anmaz', () => {
  for (const d of SOFOR_DOSYALARI) {
    if (d === VERITABANI_ISTEMCISI) continue;
    const icerik = oku(d);
    assert.ok(!icerik.includes('/rest/v1/'), `${d} /rest/v1/ aniyor`);
    assert.ok(!icerik.includes('/auth/v1/'), `${d} /auth/v1/ aniyor`);
  }
});

test('yonetici koprusu dosyalar index.html ile ve service worker onbellegiyle sofore inmez', () => {
  const soforYukledikleri = oku('web/index.html') + oku('web/sw.js');
  for (const d of YONETICI_KOPRULERI) {
    assert.ok(existsSync(join(KOK, d)), `${d} bulunamadi`);
    assert.ok(!soforYukledikleri.includes(d.replace('web/', '')), `${d} sofor tarafinda yukleniyor`);
  }
});

// Kapi mimarisi (docs/features/README.md "Privacy rings"): sofor paketi =
// index.html'deki betikler. Kopruler yalniz yonetici dosyalarindan, acik
// dosya yoluyla yuklenir; sofor paketi kopru yolunu ya da finans klasorunu anmaz.
const SOFOR_PAKETI = ['web/index.html', 'web/sw.js',
  ...[...oku('web/index.html').matchAll(/<script src="(js\/[^"]+)"/g)].map((m) => `web/${m[1]}`)];
const yolSoz = (d) => d.replace('web/', '').replace(/\.js$/, ''); // js/tarlalar/tarla-veri

test('sofor paketi kopru yolunu, finans klasorunu ve dinamik import anmaz', () => {
  assert.ok(SOFOR_PAKETI.length >= 20, `yalniz ${SOFOR_PAKETI.length} sofor paketi dosyasi`);
  for (const d of SOFOR_PAKETI) {
    const icerik = oku(d);
    for (const k of YONETICI_KOPRULERI) assert.ok(!icerik.includes(yolSoz(k)), `${d} kopruyu aniyor: ${k}`);
    assert.ok(!icerik.includes('js/finans/'), `${d} finans klasorunu aniyor`);
    assert.ok(!/\bimport\s*\(/.test(icerik), `${d} dinamik import kullaniyor`);
  }
});

test('kopruleri yalniz sofor paketinde olmayan yonetici dosyalari yukler', () => {
  const tumJs = readdirSync(join(KOK, 'web/js'), { recursive: true }).map((f) => `web/js/${f.split('\\').join('/')}`)
    .filter((f) => f.endsWith('.js') && !f.startsWith('web/js/finans/'));
  for (const k of YONETICI_KOPRULERI) {
    const yukleyenler = tumJs.filter((f) => f !== k && oku(f).includes(yolSoz(k)));
    assert.ok(yukleyenler.length >= 1, `${k} hicbir yerden yuklenmiyor (liste eskimis)`);
    for (const f of yukleyenler) assert.ok(!SOFOR_PAKETI.includes(f), `${k} sofor paketindeki ${f} tarafindan yukleniyor`);
  }
});

test('tembel yukleme yollari birlestirilerek kurulmaz (denetim yolu gorebilsin)', () => {
  for (const d of SOFOR_DOSYALARI.concat(YONETICI_KOPRULERI).filter((f) => f.startsWith('web/js/'))) {
    assert.ok(!/'(js|css)\/[a-z-]*\/?'\s*\+/.test(oku(d)), `${d} yukleme yolunu birlestirerek kuruyor`);
  }
});

// Depodaki dosyalar: izlenenler + izlenmeyen ama ignore edilmeyenler (node_modules, .superpowers zaten ignore)
function depoDosyalari() {
  const cikti = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: KOK, encoding: 'utf8' });
  return cikti.split('\0').filter(Boolean).filter((f) => !f.startsWith('docs/') && existsSync(join(KOK, f)) && statSync(join(KOK, f)).isFile());
}
const METIN_UZANTILARI = new Set(['.js', '.mjs', '.json', '.html', '.css', '.gs', '.sql', '.md', '.txt', '.yml', '.yaml', '']);

/** Verilen metinlerdeki eyJ...eyJ...imza JWT'lerinin role degerlerini dondurur. */
export function jwtRolleri(metin) {
  const roller = [];
  for (const m of metin.matchAll(/eyJ[A-Za-z0-9_-]+\.(eyJ[A-Za-z0-9_-]+)\.[A-Za-z0-9_-]*/g)) {
    try { roller.push(JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8')).role); } catch { /* JWT degil */ }
  }
  return roller;
}

test('jwtRolleri: service_role yukunu yakalar (tarayicinin kendisi dogru calisiyor)', () => {
  const yuk = Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url');
  const sahte = `eyJhbGciOiJIUzI1NiJ9.${yuk}.imza`;
  assert.deepEqual(jwtRolleri(`x = "${sahte}"`), ['service_role']);
  const anon = Buffer.from(JSON.stringify({ role: 'anon' })).toString('base64url');
  assert.deepEqual(jwtRolleri(`eyJhbGciOiJIUzI1NiJ9.${anon}.imza`), ['anon']);
});

test('depoda service_role JWT yok', () => {
  for (const f of depoDosyalari()) {
    if (!METIN_UZANTILARI.has(extname(f))) continue;
    assert.ok(!jwtRolleri(oku(f)).includes('service_role'), `${f} icinde service_role anahtari var`);
  }
});

test('finans/seed altinda izlenen dosya yalniz .gitignore', () => {
  const izlenen = execFileSync('git', ['ls-files', 'finans/seed'], { cwd: KOK, encoding: 'utf8' }).split('\n').filter(Boolean);
  assert.deepEqual(izlenen.filter((f) => f !== 'finans/seed/.gitignore'), []);
  // ignore kurali gercekten isliyor mu: seed icine konacak her dosya yok sayilmali
  assert.doesNotThrow(() => execFileSync('git', ['check-ignore', '-q', 'finans/seed/_deneme.sql'], { cwd: KOK, stdio: 'ignore' }),
    'finans/seed icindeki dosyalar git tarafindan yok sayilmiyor');
});

test('apps-script icinde sabit gomulu Supabase anahtari yok (yalniz getProperty ile okunur)', () => {
  const dizin = join(KOK, 'apps-script');
  // Kapi klasorleri dahil (test ve node_modules haric).
  const dosyalar = readdirSync(dizin, { recursive: true }).map((f) => f.split('\\').join('/'))
    .filter((f) => f.endsWith('.gs') && !/(^|\/)(test|node_modules)\//.test(f));
  assert.ok(dosyalar.length >= 39, `yalniz ${dosyalar.length} .gs dosyasi tarandi`);
  for (const f of dosyalar) {
    const satirlar = readFileSync(join(dizin, f), 'utf8').split('\n');
    satirlar.forEach((s, i) => {
      if (!s.includes('SUPABASE_SERVICE_KEY')) return;
      assert.match(s, /getProperty\(\s*['"]SUPABASE_SERVICE_KEY['"]\s*\)/, `${f}:${i + 1} anahtari getProperty disinda kullaniyor`);
      assert.ok(!/SUPABASE_SERVICE_KEY['"]?\s*[:=]\s*['"][^'"]+['"]/.test(s), `${f}:${i + 1} anahtar sabit gomulu`);
    });
  }
});
