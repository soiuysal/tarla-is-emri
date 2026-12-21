import { test } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from '../yardimci.mjs';

const YONETICI = '11111111-1111-1111-1111-111111111111';
const BASKASI = '22222222-2222-2222-2222-222222222222';

async function hazirla() {
  const db = await yeniVeritabani();
  await db.exec(`insert into yoneticiler (kullanici_id, eposta) values ('${YONETICI}', 'iso@example.com')`);
  const [m] = await sor(db, "insert into muhataplar (ad, tur) values ('Bayi A', 'tedarikci') returning id");
  const [o] = await sor(db, "insert into muhataplar (ad, tur) values ('Sahip B', 'mal_sahibi') returning id");
  const [k] = await sor(db, "select id from gider_kategorileri where ad = 'Mazot'");
  const [s] = await sor(db, "select sezon_garanti('2026-11-20') as id");
  return { db, bayi: m.id, sahip: o.id, kategori: k.id, sezon: s.id };
}
async function alim(h, tutar = 30000, ekstra = {}) {
  const taslak = {
    tarih: '2026-11-01', muhatap_id: h.bayi, odeme_sekli: 'vadeli', vade_tarihi: '2027-03-01',
    kalemler: [{ kategori_id: h.kategori, aciklama: 'Gübre', tutar }], ...ekstra,
  };
  const [r] = await sor(h.db, 'select alim_kaydet($1::jsonb) as id', [JSON.stringify(taslak)]);
  return r.id;
}
async function kira(h, tutar = 50000) {
  const [r] = await sor(h.db,
    'insert into kira_sozlesmeleri (muhatap_id, sezon_id, tur, anlasilan_tutar) values ($1, $2, $3, $4) returning id',
    [h.bayi, h.sezon, 'kira', tutar]);
  return r.id;
}
const yuk = async (h, kod) => (await sor(h.db, 'select * from yukumlulukler where kod = $1', [kod]))[0];
const kaydet = (h, taslak) => sor(h.db, 'select odeme_kaydet($1::jsonb) as u', [JSON.stringify(taslak)]);
const taslak = (kapatmalar, ekstra = {}) =>
  ({ yon: 'cikis', tarih: '2026-12-15', yontem: 'havale', kapatmalar, ...ekstra });

test('defter dort kaynagi birlestirir', async () => {
  const h = await hazirla();
  await alim(h);
  await kira(h);
  await sor(h.db, `insert into krediler (banka, tutar, faiz_yillik_yuzde, kullanim_tarihi, vade_tarihi)
                   values ('Banka D', 100000, 20, '2026-12-01', '2027-06-01')`);
  const [a] = await sor(h.db, "insert into muhataplar (ad, tur) values ('Alıcı C', 'alici') returning id");
  await sor(h.db, `insert into satislar (sezon_id, mahsul, tarih, alici_id, miktar_ton, birim_fiyat, beklenen_tahsilat)
                   values ($1, 'Kanola', '2026-12-01', $2, 10, 8500, '2026-12-16')`, [h.sezon, a.id]);
  const r = await sor(h.db, 'select distinct kaynak from defter_hareketleri');
  const k = r.map((x) => x.kaynak);
  for (const n of ['alim', 'kira', 'kredi', 'satis']) assert.ok(k.includes(n), n);
});

test('yukumlulukler kalan', async () => {
  const h = await hazirla();
  const id = await alim(h);
  await sor(h.db, "select alim_odemesi_ekle($1, '2026-12-01', 10000, 'havale', null, null)", [id]);
  const y = await yuk(h, `alim:${id}`);
  assert.equal(Number(y.toplam), 30000);
  assert.equal(Number(y.kapanan), 10000);
  assert.equal(Number(y.kalan), 20000);
  assert.equal(y.yon, 'borc');
  assert.equal(y.muhatap_ad, 'Bayi A');
  assert.equal(y.kaynak, 'alim');
  assert.notEqual(y.vade_durumu, 'kapandi');
  await sor(h.db, "select alim_odemesi_ekle($1, '2026-12-02', 20000, 'havale', null, null)", [id]);
  assert.equal((await yuk(h, `alim:${id}`)).vade_durumu, 'kapandi');
});

test('vade durumu', async () => {
  const h = await hazirla();
  const bugun = (await sor(h.db, "select bugun()::text as b"))[0].b;
  const gecikmis = await alim(h, 1000, { vade_tarihi: '2020-01-01', tarih: '2019-12-01' });
  const yakin = await alim(h, 1000, { vade_tarihi: (await sor(h.db, "select (bugun() + 5)::text as d"))[0].d, tarih: bugun });
  const uzak = await alim(h, 1000, { vade_tarihi: (await sor(h.db, "select (bugun() + 60)::text as d"))[0].d, tarih: bugun });
  const k = await kira(h);
  assert.equal((await yuk(h, `alim:${gecikmis}`)).vade_durumu, 'gecikti');
  assert.equal((await yuk(h, `alim:${yakin}`)).vade_durumu, 'yaklasiyor');
  assert.equal((await yuk(h, `alim:${uzak}`)).vade_durumu, 'bekliyor');
  assert.equal((await yuk(h, `kira:${k}`)).vade_durumu, 'vadesiz');
});

test('tek odeme iki borcu kapatir', async () => {
  const h = await hazirla();
  const a = await alim(h);
  const k = await kira(h);
  await sor(h.db, "select alim_odemesi_ekle($1, '2026-12-01', 10000, 'havale', null, null)", [a]);
  const [{ u }] = await kaydet(h, taslak([{ kod: `alim:${a}`, tutar: 20000 }, { kod: `kira:${k}`, tutar: 5000 }],
    { muhatap_id: h.bayi }));
  assert.match(u, /^[0-9a-f-]{36}$/);
  const o = await sor(h.db, 'select count(*)::int as n from odemeler where islem_no = $1', [u]);
  const ko = await sor(h.db, 'select count(*)::int as n from kira_odemeleri where islem_no = $1', [u]);
  assert.equal(o[0].n, 1);
  assert.equal(ko[0].n, 1);
  assert.equal(Number((await yuk(h, `alim:${a}`)).kalan), 0);
  assert.equal(Number((await yuk(h, `kira:${k}`)).kalan), 45000);
});

test('ikinci kapatma hata verirse hicbiri yazilmaz', async () => {
  const h = await hazirla();
  const a = await alim(h);
  const k = await kira(h);
  await assert.rejects(kaydet(h, taslak([{ kod: `alim:${a}`, tutar: 1000 }, { kod: `kira:${k}`, tutar: 50001 }])),
    /Tutar, kalan tutarı aşıyor\./);
  assert.equal((await sor(h.db, 'select count(*)::int as n from odemeler'))[0].n, 0);
  assert.equal((await sor(h.db, 'select count(*)::int as n from kira_odemeleri'))[0].n, 0);
});

test('yanlis yon, kg ve baska kisi reddedilir', async () => {
  const h = await hazirla();
  const a = await alim(h);
  const kg = await alim(h, 1, { odeme_sekli: 'urunle', vade_tarihi: null, urun_borcu_adi: 'Buğday', urun_borcu_kg: 2000 });
  const k = await kira(h);
  const [{ id: baskasi }] = await sor(h.db, "insert into muhataplar (ad, tur) values ('Sahip E', 'mal_sahibi') returning id");
  const hata = (t, re) => assert.rejects(kaydet(h, t), re);
  await hata(taslak([{ kod: `alim:${a}`, tutar: 100 }], { yon: 'giris' }), /Para girdi yalnız alacak kapatır\./);
  await hata(taslak([{ kod: `alim:${kg}`, tutar: 100 }]), /Ürün borcu parayla kapatılamaz\./);
  await hata(taslak([{ kod: `kira:${k}`, tutar: 100 }], { muhatap_id: baskasi }), /Seçilen kayıtlar başka bir kişiye ait\./);
  await hata(taslak([]), /En az bir borç ya da alacak seçilmeli\./);
  await hata(taslak([{ kod: `alim:${a}`, tutar: 1 }, { kod: `alim:${a}`, tutar: 1 }]), /Aynı kayıt iki kez seçildi\./);
  await hata(taslak([{ kod: 'alim:999999', tutar: 1 }]), /Kayıt bulunamadı ya da kapanmış\./);
  await hata(taslak([{ kod: `alim:${a}`, tutar: 0 }]), /Tutar sıfırdan büyük olmalı\./);
  // alacak: satis tahsilati cikis ile kapanmaz
  const [al] = await sor(h.db, "insert into muhataplar (ad, tur) values ('Alıcı C', 'alici') returning id");
  const [s] = await sor(h.db, `insert into satislar (sezon_id, mahsul, tarih, alici_id, miktar_ton, birim_fiyat, beklenen_tahsilat)
     values ($1, 'Kanola', '2026-12-01', $2, 10, 8500, '2026-12-16') returning id`, [h.sezon, al.id]);
  await hata(taslak([{ kod: `satis:${s.id}`, tutar: 100 }]), /Para çıktı yalnız borç kapatır\./);
  await kaydet(h, taslak([{ kod: `satis:${s.id}`, tutar: 100 }], { yon: 'giris' }));
  assert.equal(Number((await yuk(h, `satis:${s.id}`)).kapanan), 100);
  assert.equal((await yuk(h, `satis:${s.id}`)).yon, 'alacak');
});

test('islem_iptal geri alir', async () => {
  const h = await hazirla();
  const a = await alim(h);
  const k = await kira(h);
  const [{ u }] = await kaydet(h, taslak([{ kod: `alim:${a}`, tutar: 10000 }, { kod: `kira:${k}`, tutar: 5000 }]));
  const [{ n }] = await sor(h.db, 'select islem_iptal($1) as n', [u]);
  assert.equal(n, 2);
  assert.equal(Number((await yuk(h, `alim:${a}`)).kalan), 30000);
  assert.equal(Number((await yuk(h, `kira:${k}`)).kalan), 50000);
  await assert.rejects(sor(h.db, 'select islem_iptal(gen_random_uuid())'), /İşlem bulunamadı\./);
});

test('yonetici olmayan defteri goremez', async () => {
  const h = await hazirla();
  await alim(h);
  await kira(h);
  await kullaniciOlarak(h.db, BASKASI, async (db) => {
    assert.equal((await sor(db, 'select count(*)::int as n from defter_hareketleri'))[0].n, 0);
    assert.equal((await sor(db, 'select count(*)::int as n from yukumlulukler'))[0].n, 0);
  });
  await kullaniciOlarak(h.db, null, async (db) => {
    await assert.rejects(sor(db, 'select count(*) from defter_hareketleri'), /permission denied/);
    await assert.rejects(sor(db, 'select count(*) from yukumlulukler'), /permission denied/);
  });
  await kullaniciOlarak(h.db, YONETICI, async (db) => {
    assert.ok((await sor(db, 'select count(*)::int as n from yukumlulukler'))[0].n >= 2);
  });
});
