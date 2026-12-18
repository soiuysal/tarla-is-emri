// Ayni Supabase projesinde artik soforlerin de oturumu var (oturum koprusu, 13-copy.md):
// `authenticated` rolu "yonetici" demek degil. Finans (`public`) her yeni tablo, gorunum ve
// fonksiyonda yalniz yonetici_mi() ile acilmali; goc numaralari cakismamali.
import test from 'node:test';
import assert from 'node:assert';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { yeniVeritabani, kullaniciOlarak, sor } from './yardimci.mjs';

const GOC_KLASORU = join(dirname(fileURLToPath(import.meta.url)), '..', 'supabase', 'migrations');
const db = await yeniVeritabani();

test('goc numaralari tekil ve ardisik (paralel oturumlar ayni numarayi almasin)', () => {
  const numaralar = readdirSync(GOC_KLASORU).filter((d) => d.endsWith('.sql')).map((d) => d.slice(0, 3));
  numaralar.forEach((n, i) => assert.equal(n, String(i + 1).padStart(3, '0'), 'goc ' + n));
});

test('public politikalari yalniz yonetici_mi() ile acar', async () => {
  const politikalar = await sor(db, `
    select tablename, policyname, roles::text as roller, qual, with_check from pg_policies where schemaname = 'public'`);
  assert.ok(politikalar.length > 0);
  for (const p of politikalar) {
    const ad = p.tablename + '.' + p.policyname;
    assert.ok(!/anon|public/.test(p.roller), ad + ' anon/public rolune acik');
    if (p.qual !== null) assert.match(p.qual, /yonetici_mi\(\)/, ad + ' using');
    if (p.with_check !== null) assert.match(p.with_check, /yonetici_mi\(\)/, ad + ' with check');
  }
});

test('public gorunumleri security_invoker (RLS gorunumden sizmaz)', async () => {
  const acik = await sor(db, `
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('v', 'm')
       and not coalesce('security_invoker=true' = any (c.reloptions), false)`);
  assert.deepEqual(acik.map((r) => r.relname), []);
});

test('public security definer fonksiyonlarindan oturumlu kullanici yalniz yonetici_mi calistirir', async () => {
  const acik = await sor(db, `
    select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prosecdef and has_function_privilege('authenticated', p.oid, 'execute')
     order by 1`);
  assert.deepEqual(acik.map((r) => r.proname), ['yonetici_mi']);
});

test('yonetici olmayan oturum (sofor koprusu gibi) hicbir finans satirini gormez', async () => {
  const Y = 'aaaaaaaa-0000-4000-8000-000000000001';
  await sor(db, "insert into yoneticiler (kullanici_id, eposta) values ($1, 'deneme@ornek.test') on conflict do nothing", [Y]);
  const tablolar = (await sor(db, `
    select table_name from information_schema.tables
     where table_schema = 'public' and has_table_privilege('authenticated', format('public.%I', table_name), 'select')`))
    .map((r) => r.table_name);
  assert.ok(tablolar.length > 0);
  const yoneticiGorur = await kullaniciOlarak(db, Y, (d) => sor(d, 'select count(*)::int as n from yoneticiler'));
  assert.equal(yoneticiGorur[0].n > 0, true, 'deneme gecerli olsun diye yonetici kendini gormeli');
  await kullaniciOlarak(db, 'bbbbbbbb-0000-4000-8000-000000000002', async (d) => {
    for (const t of tablolar) {
      const r = await sor(d, `select count(*)::int as n from public.${t.replace(/"/g, '')}`);
      assert.equal(r[0].n, 0, t);
    }
  });
});
