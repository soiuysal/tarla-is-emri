// Goc 047: ayni okuma fonksiyonlari `vt` ciftlikte yeni tablolardan okur ve Apps Script'in Sheet'ten verdigi yaniti verir.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sor, kullaniciOlarak } from '../yardimci.mjs';
import { vtOrtam, servis, hamSatirlar, KIMLIK, AUTH, SEKMELER, d } from './isletme-ortam.mjs';

const ALAN = { type: 'Polygon', coordinates: [[[26.8, 40.6], [26.81, 40.6], [26.81, 40.61], [26.8, 40.6]]] };
const sheetHazirla = (o) => {
  const t = o.sayfalar.Tarlalar.d, b = o.B.Tarlalar;
  Object.entries({ merkez_enlem: 40.61, merkez_boylam: 26.83, yol_tarifi_url: 'https://maps.example/1', geometri: JSON.stringify(ALAN) }).forEach(([k, v]) => { t[1][b.indexOf(k)] = v; });
  o.sayfalar.Is_Makineleri.d.push(o.B.Is_Makineleri.map((k) => ({ is_id: 'IE-15', sofor: 'Ali', traktor_id: 'M003' })[k] ?? ''));
};
const { o, db, oku } = await vtOrtam({ sheetHazirla });
const g = o.g;
const KOPYA = ['kopya_guncel', 'kayit_yeri', 'sunucu_zamani', 'surum', 'sheet_url'];
const sade = (y) => { for (const k of KOPYA) delete y[k]; return y; };

test('durum: sofor ve yonetici, tum araliklar Apps Script ile ayni', async () => {
  for (const ad of ['Yonetici', 'Hakkı', 'Ali', 'Veli']) {
    for (const p of [{}, { tumu: '1' }, { baslangic: o.gun(-2), bitis: o.gun(5) }, { baslangic: o.gun(400) }]) {
      const apps = d(g.eylemDurum_(p, KIMLIK(ad)));
      const vt = await oku(ad, 'durum(p_tumu => $1, p_baslangic => $2, p_bitis => $3)', [!!p.tumu, p.baslangic ?? null, p.bitis ?? null]);
      assert.equal(apps.ok, true);
      assert.deepEqual([vt.kopya_guncel, vt.kayit_yeri], [true, 'vt']);
      assert.ok(!vt.sheet_url, 'Sheet baglantisi verilmez');
      assert.deepEqual(sade(vt), sade(apps), ad + JSON.stringify(p));
      if (!p.baslangic) assert.ok(vt.is_emirleri.length > 0, ad);
    }
  }
  const is15 = async (ad) => (await oku(ad, 'durum()')).is_emirleri.find((i) => i.is_id === 'IE-15');
  assert.deepEqual((await is15('Ali')).makinem, { traktor_id: 'M003', ekipman_id: '' });
  assert.ok(!('makinem' in await is15('Hakkı')), 'baskasinin makinesi gorunmez');
  const m = (await oku('Hakkı', 'durum()')).makineler;
  assert.ok(m.some((x) => x.saat_sor), 'saat sorusu ulasir');
});

test('tarlalar ve yonetici okumalari Apps Script ile ayni', async () => {
  for (const ad of ['Yonetici', 'Hakkı']) assert.deepEqual(sade(await oku(ad, 'tarlalar()')), sade(d(g.eylemTarlalar_(KIMLIK(ad)))), ad);
  const liste = d(g.eylemMakineListesi_());
  liste.makineler.forEach((m) => { delete m.foto; m.model = String(m.model); if (m.aktif === '') m.aktif = 'Evet'; });
  assert.deepEqual(sade(await oku('Yonetici', 'makine_listesi()')), liste);
  assert.deepEqual(sade(await oku('Yonetici', 'bakim_ozet()')), d(g.eylemBakimOzet_()));
  const secenek = d(g.eylemIsSecenekleri_());
  assert.ok(secenek.girdiler.length === 3 && secenek.is_turleri.length === 3);
  assert.deepEqual(sade(await oku('Yonetici', 'is_secenekleri()')), secenek);
  for (const id of ['T001', 'T002', 'T003', 'T999']) {
    const apps = d(g.eylemTarlaIsleri_({ tarla_id: id }, KIMLIK('Yonetici')));
    apps.kadastro = null; // ada ve parselin kaydi finans tarafinda (public.tarla_kadastro)
    assert.deepEqual(sade(await oku('Yonetici', 'tarla_isleri($1)', [id])), apps, id);
  }
});

test('degisiklik_no: kayit yeri ve tazelik; baska bir ciftlik kopyada kalir', async () => {
  const r = await oku('Hakkı', 'degisiklik_no()');
  assert.deepEqual([r.ok, r.kayit_yeri, r.kopya_guncel, r.kopya_guncel_yonetici], [true, 'vt', true, true]);
  assert.ok(r.no.isler > 0);
});

test('urun degisince `vt` ciftligin is numarasi artar', async () => {
  const no = async () => (await oku('Hakkı', 'degisiklik_no()')).no.isler;
  const once = await no();
  await sor(db, "update girdiler set birim = 'lt' where ad = 'İlaç'");
  assert.equal(await no(), once + 1);
  await sor(db, "update girdi_dozlari set doz_da = 0.2 where doz_da = 0.15");
  assert.equal(await no(), once + 2);
  await sor(db, "update girdiler set birim = 'L' where ad = 'İlaç'");
  await sor(db, "update girdi_dozlari set doz_da = 0.15 where doz_da = 0.2");
});

test('sofor oturumu yonetici kaynaklarindan satir gormez; oturumsuz hic goremez', async () => {
  for (const v of ['servisler', 'tarla_kadastro', 'makine_saatleri', 'bakim_durumlari']) {
    const say = (ad) => kullaniciOlarak(db, AUTH[ad], async (x) => (await sor(x, `select count(*)::int as n from isletme.kaynak_${v}`))[0].n);
    assert.equal(await say('Hakkı'), 0, v);
    if (v !== 'tarla_kadastro') assert.ok(await say('Yonetici') > 0, v);
  }
  const acik = await sor(db, "select relname from pg_class where relnamespace = 'isletme'::regnamespace and relkind = 'v' and (has_table_privilege('anon', oid, 'select') or not 'security_invoker=true' = any (reloptions))");
  assert.deepEqual(acik, []);
  const metin = JSON.stringify([await oku('Hakkı', 'durum()'), await oku('Hakkı', 'tarlalar()')]);
  assert.doesNotMatch(metin, /GIZLI|05000000000|0500 000|gizli-token|"ada"|"parsel"|ic_not/);
});

test('sheet konumunda ayni ciftlik kopyayi okur; karsilastirma farki alan alan bulur', async () => {
  assert.equal((await servis(db, 'kayit_yeri_degistir', { p_ciftlik_kod: 'pilot', p_yer: 'sheet' })).ok, true);
  const bos = await oku('Hakkı', 'durum()');
  assert.deepEqual([bos.is_emirleri, bos.kopya_guncel, 'kayit_yeri' in bos], [[], false, false]);

  assert.deepEqual(d(g.aynaKontrol()), { ok: true });
  for (const c of o.cagrilar) assert.equal((await servis(db, c.ad, c.govde)).ok, true, c.ad + ' ' + c.govde.p_sekme);
  const kopya = await oku('Yonetici', 'durum(p_tumu => true)');
  assert.deepEqual(sade(kopya), sade(d(g.eylemDurum_({ tumu: '1' }, KIMLIK('Yonetici')))));

  const karsilastir = () => servis(db, 'tasima_karsilastir', { p_ciftlik_kod: 'pilot' });
  assert.deepEqual(await karsilastir(), { ok: true, farklar: [] });
  await sor(db, "update isletme.is_emirleri set plan_notu = 'baska' where is_id = 'IE-10'");
  await sor(db, "delete from isletme.saat_okumalari where makine_id = 'M006'");
  await sor(db, "update isletme.makineler set aktif = false where makine_id = 'M007'");
  await sor(db, "update isletme.servisler set telefon = '1' where servis_id = 'S001'");
  const r = await karsilastir();
  const yol = r.farklar.map((f) => `${f.sekme} ${f.anahtar} ${f.alan}`);
  for (const y of ['Is_Emirleri IE-10 plan_notu', 'Makine_Saatleri M006 son_saat', 'Makineler M007 aktif', 'Servisler S001 telefon']) assert.ok(yol.includes(y), y + ' ' + yol);
  assert.ok(!JSON.stringify(r).includes('baska') && !JSON.stringify(r).includes('5000000002'));
  assert.ok(SEKMELER.length && hamSatirlar(o, 'Ayarlar').length);
});
