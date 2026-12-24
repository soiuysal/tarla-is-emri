// Her asil tablo gunluk yedekte mi? Yeni tablo eklenip YedekFinans.gs unutulursa bu test duser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { yeniVeritabani, sor } from '../yardimci.mjs';

const kod = readFileSync(new URL('../../../apps-script/finans/YedekFinans.gs', import.meta.url), 'utf8');
const { liste, isletme, sira } = new Function(kod + '; return { liste: YEDEK_TABLOLARI_, isletme: YEDEK_ISLETME_TABLOLARI_, sira: YEDEK_SIRA_ };')();
const db = await yeniVeritabani();
const tablolar = async (sema) => (await sor(db, `select c.relname as ad from pg_class c
  where c.relnamespace = $1::regnamespace and c.relkind in ('r', 'p') order by 1`, [sema])).map((r) => r.ad);

test('public: her tablo yedekte, listede fazlasi yok', async () => {
  assert.deepEqual([...liste].sort(), await tablolar('public'));
});

test('public: sayfalama birincil anahtar sutunuyla siralanir', async () => {
  for (const t of liste) {
    const pk = (await sor(db, `select a.attname as ad from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
      where i.indrelid = $1::regclass and i.indisprimary`, ['public.' + t])).map((r) => r.ad);
    assert.ok(pk.includes(sira[t] || 'id'), t + ': ' + pk);
  }
});

test('isletme: kopya ve kopya durumu disindaki her tablo yedekte', async () => {
  const YEDEKSIZ = ['nabiz', 'degisiklikler', 'golge_farklari', // kopyanin durumu; asil veri degil
    'cihaz_oturumlari', // acik oturum anahtarlari: geri yuklenince yeniden giris yapilir
    'islemler', // tekrar istek korumasi: yanitlar kisa omurlu
    'eylemler', 'tasima_ham']; // eylem tablosu goctedir; aktarmanin ara satirlari; asil tablolara yazilir
  const asil = (await tablolar('isletme')).filter((t) => !t.startsWith('ayna_') && !YEDEKSIZ.includes(t));
  assert.deepEqual([...isletme].sort(), asil);
});

test('servis anahtari yedeklenen her public tabloyu okuyabilir', async () => {
  for (const t of liste) {
    const [{ v }] = await sor(db, "select has_table_privilege('service_role', $1, 'select') as v", ['public.' + t]);
    assert.equal(v, true, t);
  }
});
