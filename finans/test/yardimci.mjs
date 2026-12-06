import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const burasi = dirname(fileURLToPath(import.meta.url));
const GOC_KLASORU = join(burasi, '..', 'supabase', 'migrations');

/** auth taklidi + tum goclerin sirayla uygulandigi bos bir bellek ici veritabani. */
export async function yeniVeritabani() {
  const db = new PGlite();
  await db.exec(readFileSync(join(burasi, 'auth_stub.sql'), 'utf8'));
  const dosyalar = readdirSync(GOC_KLASORU).filter((d) => d.endsWith('.sql')).sort();
  for (const d of dosyalar) {
    await db.exec(readFileSync(join(GOC_KLASORU, d), 'utf8'));
  }
  return db;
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
