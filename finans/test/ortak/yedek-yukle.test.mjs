// Gunluk yedek dosyasi bos bir semaya geri yukleniyor mu? (finans/araclar/yedek-yukle.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, sor } from '../yardimci.mjs';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { yedekYukle, kopukBaglar, eksikTablolar } from '../../araclar/yedek-yukle.mjs';

const TABLOLAR = ['public.gider_kategorileri', 'public.sezonlar', 'public.muhataplar', 'public.girdiler', 'public.girdi_dozlari',
  'public.alimlar', 'public.alim_kalemleri', 'public.satislar', 'isletme.ciftlikler', 'isletme.kisiler', 'isletme.uyelikler'];
const K = 'aaaaaaaa-0000-4000-8000-000000000001';

/** YedekFinans.gs'nin yazdigi bicim; tc_no yedege girmez. */
async function dok(db) {
  const tablolar = {};
  for (const t of TABLOLAR) {
    const satirlar = (await sor(db, `select to_jsonb(x) as s from ${t} x`)).map((r) => { delete r.s.tc_no; return r.s; });
    tablolar[t] = satirlar.sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
  }
  return tablolar;
}

const kaynak = await yeniVeritabani();
await kaynak.exec(`
  insert into sezonlar (ad, baslangic, bitis) select 'Deneme', '2031-09-01', '2032-08-31' where not exists (select 1 from sezonlar);
  insert into muhataplar (ad, tur, telefon, tc_no) values ('Bayi "A"', 'tedarikci', '0500', '12345678901'), ('Alıcı', 'diger', null, null);
  insert into girdiler (ad, kategori, birim) values ('Üre %46', 'Gübre', 'kg'), ('Silinecek', null, 'L');
  delete from girdiler where ad = 'Silinecek';
  insert into girdi_dozlari (girdi_id, mahsul, doz_da) select id, 'Buğday', 20.5 from girdiler;
  insert into isletme.kisiler (kisi_id, ad, auth_kullanici_id) values ('${K}', 'Deneme kişi', 'bbbbbbbb-0000-4000-8000-000000000002');
  insert into isletme.uyelikler (ciftlik_id, kisi_id, rol) select ciftlik_id, '${K}', 'sofor' from isletme.ciftlikler;`);
await kaynak.exec(`
  insert into alimlar (tarih, sezon_id, muhatap_id) select '2026-11-20', (select min(id) from sezonlar), id from muhataplar where tur = 'tedarikci';
  insert into alim_kalemleri (alim_id, girdi_id, kategori_id, miktar, birim, birim_fiyat, tutar)
    select a.id, g.id, (select min(id) from gider_kategorileri), 100, 'kg', 12.5, 1250 from alimlar a, girdiler g;
  insert into satislar (sezon_id, mahsul, tarih, alici_id, miktar_ton, birim_fiyat, stopaj_yuzde, beklenen_tahsilat)
    select (select min(id) from sezonlar), 'Buğday', '2026-12-01', id, 1.5, 10250.25, 2, '2026-12-10' from muhataplar where ad = 'Alıcı';`);
const yedek = { surum: 1, zaman: '2026-12-24T00:00:00.000Z', tablolar: await dok(kaynak) };

const hedef = await yeniVeritabani();
const sonuc = await yedekYukle(hedef, JSON.parse(JSON.stringify(yedek)));

test('yedek bos semaya yuklenir ve aynen geri okunur', async () => {
  assert.deepEqual(await dok(hedef), yedek.tablolar);
  for (const s of sonuc) assert.equal(s.yuklenen, s.dosya, s.tablo);
  assert.deepEqual(sonuc.map((s) => s.tablo), TABLOLAR);
  assert.ok(yedek.tablolar['public.satislar'].length === 1 && yedek.tablolar['public.alim_kalemleri'].length === 1);
});

test('hesaplanan sutunlar yuklenmez, veritabani yeniden hesaplar', async () => {
  const kolon = 'brut_tutar::text as b, stopaj_tutari::text as s, net_tutar::text as n';
  const [eski] = await sor(kaynak, `select ${kolon} from satislar`);
  assert.ok(Number(eski.b) > 0);
  assert.deepEqual((await sor(hedef, `select ${kolon} from satislar`))[0], eski);
});

test('yuklemeden sonra yeni kayit bos bir numara alir', async () => {
  const [{ enBuyuk }] = await sor(hedef, 'select max(id)::int as "enBuyuk" from muhataplar');
  const [{ id }] = await sor(hedef, "insert into muhataplar (ad, tur) values ('Yeni', 'diger') returning id::int as id");
  assert.equal(id, enBuyuk + 1);
  await sor(hedef, "insert into girdiler (ad, birim) values ('Yeni ürün', 'kg')");
});

test('yuklemeden sonra tetikleyiciler ve yabanci anahtarlar yine calisir', async () => {
  await assert.rejects(sor(hedef, "insert into girdi_dozlari (girdi_id, mahsul, doz_da) values (999999, 'Buğday', 1)"), /foreign key/);
});

test('bilinmeyen tablo ya da surum yuklemeyi durdurur, veriye dokunulmaz', async () => {
  const once = await dok(hedef);
  await assert.rejects(yedekYukle(hedef, { ...yedek, tablolar: { ...yedek.tablolar, 'public.yok_boyle': [] } }), /public\.yok_boyle/);
  await assert.rejects(yedekYukle(hedef, { ...yedek, tablolar: { 'auth.users': [] } }), /auth\.users/);
  await assert.rejects(yedekYukle(hedef, { ...yedek, surum: 2 }), /surum/);
  assert.deepEqual(await dok(hedef), once);
});

test('kopukBaglar: karsiligi olmayan baglantiyi bulur', async () => {
  assert.deepEqual(await kopukBaglar(hedef), []);
  const t = yedek.tablolar;
  const bozuk = await yeniVeritabani();
  await yedekYukle(bozuk, { ...yedek, tablolar: { ...t, 'public.girdiler': [] } });
  const kopuk = await kopukBaglar(bozuk);
  assert.ok(kopuk.some((k) => k.tablo === 'public.girdi_dozlari' && k.hedef === 'public.girdiler' && k.satir === t['public.girdi_dozlari'].length), JSON.stringify(kopuk));
});

test('eski yedek: dosyada olmayan yeni sutun varsayilanini alir; veritabaninda olmayan sutun yuklemeyi durdurur', async () => {
  const db = await yeniVeritabani();
  await db.exec("alter table girdiler add column sonradan text not null default 'bos'");
  await yedekYukle(db, yedek);
  assert.deepEqual((await sor(db, 'select distinct sonradan from girdiler')).map((r) => r.sonradan), ['bos']);
  const fazla = { ...yedek, tablolar: { 'public.girdiler': [{ id: 1, ad: 'x', birim: 'kg', kayip_sutun: 5 }] } };
  await assert.rejects(yedekYukle(db, fazla), /public\.girdiler\.kayip_sutun/);
});

test('eksikTablolar: yedekte olmayan asil tablolari sayar, Sheet kopyasini saymaz', async () => {
  const eksik = await eksikTablolar(hedef, yedek);
  assert.ok(eksik.includes('public.krediler') && eksik.includes('isletme.rol_izinleri'));
  assert.ok(!eksik.some((t) => t.startsWith('isletme.ayna_') || t in yedek.tablolar), eksik.join());
});

function dene(icerik) {
  const klasor = mkdtempSync(join(tmpdir(), 'yedek-'));
  const dosya = join(klasor, 'y.json');
  writeFileSync(dosya, JSON.stringify(icerik));
  try {
    const s = spawnSync(process.execPath, [fileURLToPath(new URL('../../araclar/yedek-dene.mjs', import.meta.url)), dosya], { encoding: 'utf8' });
    return { kod: s.status, cikti: s.stdout + s.stderr };
  } finally { rmSync(klasor, { recursive: true }); }
}

test('yedek-dene: eksik tablolu dosya "tamam" sayilmaz', () => {
  const { kod, cikti } = dene({ ...yedek, tablolar: { 'public.muhataplar': [] } });
  assert.equal(kod, 1);
  assert.match(cikti, /EKSIK\s+public\.krediler/);
  assert.ok(!cikti.includes('SONUC: tamam'));
});

test('yedek-dene: yuklenemeyen satirin icerigi ekrana basilmaz', () => {
  const { kod, cikti } = dene({ ...yedek, tablolar: { 'public.muhataplar': [{ id: 1, ad: 'GIZLI KISI', tur: 'yok', telefon: '0555 GIZLI' }] } });
  assert.equal(kod, 1);
  assert.match(cikti, /public\.muhataplar yuklenemedi/);
  assert.ok(!cikti.includes('GIZLI'), cikti);
});
