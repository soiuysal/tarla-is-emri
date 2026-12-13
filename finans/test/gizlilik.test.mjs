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
const YONETICI_KOPRULERI = ['web/js/tarlalar/tarla-veri.js', 'web/js/tarlalar/tarla-detay.js', 'web/js/tarlalar/tarla-detay-urun.js', 'web/js/isler/yonetici-secim.js', 'web/js/uygulama/yonetici-menu.js'];

// Geri kalan her sey otomatik taranir: yeni bir dosya listeye eklenmeden de denetime girer.
const SOFOR_DOSYALARI = ['web/sw.js',
  ...readdirSync(join(KOK, 'web')).filter((f) => f.endsWith('.html') && f !== 'finans.html').map((f) => `web/${f}`),
  // Kapi klasorleri dahil butun web/js (finans klasoru haric).
  ...readdirSync(join(KOK, 'web/js'), { recursive: true }).map((f) => f.split('\\').join('/'))
    .filter((f) => f.endsWith('.js') && !f.startsWith('finans/')).map((f) => `web/js/${f}`)
].filter((f) => !YONETICI_KOPRULERI.includes(f));

test('sofor dosyalarinda ve service worker onbelleginde finans/supabase gecmez', () => {
  assert.ok(SOFOR_DOSYALARI.includes('web/index.html'));
  assert.ok(SOFOR_DOSYALARI.length >= 15, `yalniz ${SOFOR_DOSYALARI.length} sofor dosyasi tarandi`);
  assert.ok(SOFOR_DOSYALARI.every((f) => !f.startsWith('web/js/finans/')));
  for (const d of SOFOR_DOSYALARI) {
    const icerik = oku(d).toLowerCase();
    assert.ok(!icerik.includes('finans'), `${d} icinde "finans" geciyor`);
    assert.ok(!icerik.includes('supabase'), `${d} icinde "supabase" geciyor`);
  }
});

test('yonetici koprusu dosyalar index.html ile ve service worker onbellegiyle sofore inmez', () => {
  const soforYukledikleri = oku('web/index.html') + oku('web/sw.js');
  for (const d of YONETICI_KOPRULERI) {
    assert.ok(existsSync(join(KOK, d)), `${d} bulunamadi`);
    assert.ok(!soforYukledikleri.includes(d.replace('web/', '')), `${d} sofor tarafinda yukleniyor`);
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
  const dosyalar = readdirSync(dizin).filter((f) => f.endsWith('.gs'));
  for (const f of dosyalar) {
    const satirlar = readFileSync(join(dizin, f), 'utf8').split('\n');
    satirlar.forEach((s, i) => {
      if (!s.includes('SUPABASE_SERVICE_KEY')) return;
      assert.match(s, /getProperty\(\s*['"]SUPABASE_SERVICE_KEY['"]\s*\)/, `${f}:${i + 1} anahtari getProperty disinda kullaniyor`);
      assert.ok(!/SUPABASE_SERVICE_KEY['"]?\s*[:=]\s*['"][^'"]+['"]/.test(s), `${f}:${i + 1} anahtar sabit gomulu`);
    });
  }
});
