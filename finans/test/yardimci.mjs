import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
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
 * auth taklidi + gocler sirayla uygulanmis bos bir bellek ici veritabani.
 * sonGoc verilirse numarasi o veya daha kucuk olanlar uygulanir (ornek '016').
 */
export async function yeniVeritabani({ sonGoc } = {}) {
  const db = new PGlite();
  await db.exec(readFileSync(join(burasi, 'auth_stub.sql'), 'utf8'));
  for (const d of gocDosyalari()) {
    if (sonGoc && gocNo(d) > sonGoc) break;
    await db.exec(readFileSync(join(GOC_KLASORU, d), 'utf8'));
  }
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
