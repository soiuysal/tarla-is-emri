import { PGlite } from '@electric-sql/pglite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const burasi = dirname(fileURLToPath(import.meta.url));
const GOC_KLASORU = join(burasi, '..', 'supabase', 'migrations');

function gocDosyalari() {
  return readdirSync(GOC_KLASORU).filter((d) => d.endsWith('.sql')).sort();
}

/** Dosyanin numarasi (ornek '017_x.sql' -> '017'). */
const gocNo = (dosya) => dosya.slice(0, 3);

/**
 * Gocler bir kez sifirdan uygulanir, sonraki testler o bos veritabaninin kopyasiyla baslar (birkac kat hizli).
 * Kopyanin adi goc metinlerinin ozeti ve gundur: bir goc degisirse kopya kullanilmaz, yeniden kurulur.
 * Icinde yalniz sema vardir, veri yoktur. FIELDMATE_SABLONSUZ=1 kopyayi kapatir.
 */
const SABLON_ONEK = 'fieldmate-goc-';
function sablonYolu(sqller) {
  const ozet = createHash('sha256').update(new Date().toISOString().slice(0, 10));
  for (const m of sqller) ozet.update(m).update('\0');
  return join(tmpdir(), SABLON_ONEK + ozet.digest('hex').slice(0, 32) + '.tar');
}
async function sablonYaz(db, yol) {
  const gecici = yol + '.' + process.pid + '.' + Math.random().toString(36).slice(2);
  try {
    writeFileSync(gecici, Buffer.from(await (await db.dumpDataDir('none')).arrayBuffer()));
    renameSync(gecici, yol); // yarim dosya hicbir an gorunmez
    for (const d of readdirSync(tmpdir())) {
      const eski = join(tmpdir(), d);
      if (d.startsWith(SABLON_ONEK) && Date.now() - statSync(eski).mtimeMs > 2 * 3600000) unlinkSync(eski);
    }
  } catch { /* kopya yalniz hiz icindir; yazilamazsa testler sifirdan kurar */ }
}

/**
 * auth taklidi + gocler sirayla uygulanmis bos bir bellek ici veritabani.
 * sonGoc verilirse numarasi o veya daha kucuk olanlar uygulanir (ornek '016').
 */
export async function yeniVeritabani({ sonGoc } = {}) {
  const sqller = [join(burasi, 'auth_stub.sql'), ...gocDosyalari().filter((d) => !sonGoc || gocNo(d) <= sonGoc).map((d) => join(GOC_KLASORU, d))]
    .map((yol) => readFileSync(yol, 'utf8'));
  const yol = process.env.FIELDMATE_SABLONSUZ ? null : sablonYolu(sqller);
  let sablon = null;
  try { if (yol) sablon = readFileSync(yol); } catch { /* henuz yok */ }
  if (sablon) {
    const db = new PGlite({ loadDataDir: new Blob([sablon]) });
    await db.waitReady;
    return canliAyari(db);
  }
  const db = new PGlite();
  for (const m of sqller) await db.exec(m);
  if (yol) await sablonYaz(db, yol);
  return canliAyari(db);
}

/** Canli veritabani ondalik sayiyi 15 haneyle yazar (PGlite 17): testler ayni ayarla calisir. */
async function canliAyari(db) {
  await db.exec('set extra_float_digits = 0');
  return db;
}

/** Numarasi ilkGoc veya daha buyuk olan gocleri uygular (sonGoc ile durmus veritabaninda). */
export async function goclerUygula(db, { ilkGoc }) {
  for (const d of gocDosyalari()) {
    if (gocNo(d) < ilkGoc) continue;
    await db.exec(readFileSync(join(GOC_KLASORU, d), 'utf8'));
  }
}

/**
 * fn(db) calisirken oturum kullanicisi uuid'dir (null ise anon rolu).
 * Bitince rol ve talep geri alinir; fn hata firlatsa da.
 */
export async function kullaniciOlarak(db, uuid, fn) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uuid ?? '']);
  await db.exec(`set role ${uuid ? 'authenticated' : 'anon'}`);
  try {
    return await fn(db);
  } finally {
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}

/** Kisa sorgu yardimcisi: satirlari dizi olarak dondurur. */
export async function sor(db, sql, parametreler = []) {
  const sonuc = await db.query(sql, parametreler);
  return sonuc.rows;
}

/**
 * Yeni finans tablosunun ortak kurallari: ciftlik_id (uuid, not null, varsayilan
 * finans_ciftlik()), RLS acik, politika yonetici_mi() + finans_kapisi(ciftlik_id, kapi),
 * authenticated icin DELETE yok, anon icin SELECT yok.
 */
export async function tabloKurallariniDogrula(db, tablo, kapi) {
  const assert = (await import('node:assert/strict')).default;
  const [kol] = await sor(db,
    `select data_type, is_nullable, column_default from information_schema.columns
      where table_schema = 'public' and table_name = $1 and column_name = 'ciftlik_id'`, [tablo]);
  assert.ok(kol, `${tablo}.ciftlik_id yok`);
  assert.equal(kol.data_type, 'uuid');
  assert.equal(kol.is_nullable, 'NO');
  assert.match(kol.column_default ?? '', /finans_ciftlik\(\)/);
  const [rls] = await sor(db, 'select relrowsecurity from pg_class where oid = $1::regclass', [`public.${tablo}`]);
  assert.equal(rls.relrowsecurity, true, `${tablo} RLS kapali`);
  const pol = await sor(db, "select qual, with_check from pg_policies where schemaname = 'public' and tablename = $1", [tablo]);
  assert.ok(pol.length > 0, `${tablo} politikasi yok`);
  const kapiDesen = new RegExp(`finans_kapisi\\(ciftlik_id, '${kapi.replace('.', '\\.')}'`);
  for (const p of pol) {
    for (const ifade of [p.qual, p.with_check]) {
      if (ifade == null) continue;
      assert.match(ifade, /yonetici_mi\(\)/);
      assert.match(ifade, kapiDesen);
    }
  }
  const [yet] = await sor(db,
    "select has_table_privilege('authenticated', $1, 'DELETE') as sil, has_table_privilege('anon', $1, 'SELECT') as anon_oku",
    [`public.${tablo}`]);
  assert.equal(yet.sil, false, `${tablo}: authenticated DELETE yapabilir`);
  assert.equal(yet.anon_oku, false, `${tablo}: anon okuyabilir`);
}
