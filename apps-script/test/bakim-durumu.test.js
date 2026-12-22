// Yaklasan bakimlar: hesap kurallari, ozet ve e-posta (sahte Sheet ile).
const test = require('node:test');
const assert = require('node:assert');
const { ortamKur } = require('./sahte-sheet');

const d = (x) => JSON.parse(JSON.stringify(x));
const ESIK = { saat: 30, gun: 14, belge: 30 };
const T = { makine_id: 'M001', ad: 'Mavi', tur: 'Traktör', sayac: 'saat', durum: 'Çalışıyor', aktif: 'Evet' };
const plan = (ek) => Object.assign({ plan_id: 'P0001', makine_id: 'M001', bakim_adi: 'Motor yağı', onayli: 'Evet', aktif: 'Evet' }, ek);
const okuma = (tarih, saat, ek) => Object.assign({ okuma_id: 'O' + tarih + saat, makine_id: 'M001', zaman: tarih + 'T10:00:00', saat }, ek);
const kayit = (tarih, saat, ek) => Object.assign({ kayit_id: 'B' + tarih, makine_id: 'M001', tarih, saat, plan_idler: 'P0001' }, ek);

const { g } = ortamKur();
const hesapla = (veri, bugun = '2026-06-15') => d(g.bakimDurumlari_(Object.assign(
  { makineler: [T], okumalar: [], planlar: [], kayitlar: [] }, veri), bugun, ESIK));
const tek = (veri, bugun) => { const s = hesapla(veri, bugun); assert.strictEqual(s.length, 1, JSON.stringify(s)); return s[0]; };

test('saatli bakim: son yapilistan kalan saat; geldi / yaklasiyor / sonra', () => {
  const veri = (simdi) => ({ planlar: [plan({ aralik_saat: 250 })], kayitlar: [kayit('2026-01-10', 1000)], okumalar: [okuma('2026-06-01', simdi)] });
  assert.deepStrictEqual([tek(veri(1262)).durum, tek(veri(1262)).kalan_saat], ['geldi', -12]);
  assert.deepStrictEqual([tek(veri(1220)).durum, tek(veri(1220)).kalan_saat], ['yaklasiyor', 30]);
  assert.deepStrictEqual([tek(veri(1100)).durum, tek(veri(1100)).kalan_saat], ['sonra', 150]);
});

test('hic yapilmamissa ilk okumadan sayilir; ilk bakim saati varsa ona kadar', () => {
  const okumalar = [okuma('2026-01-01', 500), okuma('2026-06-01', 600)];
  assert.strictEqual(tek({ planlar: [plan({ aralik_saat: 250 })], okumalar }).kalan_saat, 150);
  assert.strictEqual(tek({ planlar: [plan({ aralik_saat: 250, ilk_saat: 620 })], okumalar }).kalan_saat, 20);
});

test('ay araligi: gun sayilir, ay sonu tasmaz; ikisinden once gelen durumu belirler', () => {
  const r = tek({ planlar: [plan({ aralik_ay: 1 })], kayitlar: [kayit('2026-01-31', '')] }, '2026-02-20');
  assert.deepStrictEqual([r.durum, r.kalan_gun], ['sonra', 8]); // 28 Subat; esik 1 ayda 7 gun
  const karma = tek({ planlar: [plan({ aralik_saat: 250, aralik_ay: 12 })], kayitlar: [kayit('2025-06-01', 1000)], okumalar: [okuma('2026-06-01', 1010)] });
  assert.deepStrictEqual([karma.durum, karma.kalan_saat, karma.kalan_gun], ['geldi', 240, -14]);
});

test('kisa aralikli bakim surekli yaklasiyor gorunmez', () => {
  const veri = (simdi) => ({ planlar: [plan({ aralik_saat: 10 })], kayitlar: [kayit('2026-06-01', 1000)], okumalar: [okuma('2026-06-10', simdi)] });
  assert.strictEqual(tek(veri(1005)).durum, 'sonra');
  assert.strictEqual(tek(veri(1008)).durum, 'yaklasiyor');
});

test('saatsiz girilen bakimda o gunku okuma esas alinir', () => {
  const r = tek({ planlar: [plan({ aralik_saat: 250 })], kayitlar: [kayit('2026-03-01', '')],
    okumalar: [okuma('2026-01-01', 900), okuma('2026-02-20', 1000), okuma('2026-06-01', 1100)] });
  assert.strictEqual(r.kalan_saat, 150);
});

test('hesaplanamayan madde bilgi eksik olarak gorunur', () => {
  assert.strictEqual(tek({ planlar: [plan({ aralik_saat: 250 })] }).durum, 'bilinmiyor');
  assert.strictEqual(tek({ planlar: [plan({ aralik_ay: 12 })] }).durum, 'bilinmiyor');
});

test('gecersiz, onaysiz, pasif ve satilmis olanlar sayilmaz', () => {
  const okumalar = [okuma('2026-01-01', 1000), okuma('2026-06-01', 9000, { gecersiz: 'Evet' })];
  assert.strictEqual(tek({ planlar: [plan({ aralik_saat: 250 })], okumalar }).kalan_saat, 250);
  assert.strictEqual(tek({ planlar: [plan({ aralik_saat: 250 })], okumalar, kayitlar: [kayit('2026-05-01', 900, { gecersiz: 'Evet' })] }).kalan_saat, 250);
  [plan({ aralik_saat: 250, onayli: 'Hayır' }), plan({ aralik_saat: 250, aktif: 'Hayır' })].forEach((p) =>
    assert.deepStrictEqual(hesapla({ planlar: [p], okumalar }), []));
  assert.deepStrictEqual(hesapla({ makineler: [Object.assign({}, T, { durum: 'Satıldı', sigorta_bitis: '2026-06-20' })], planlar: [plan({ aralik_saat: 250 })], okumalar }), []);
});

test('sigorta ve garanti: yaklasinca gorunur; gecmis sigorta kalir, gecmis garanti duser', () => {
  const m = (ek) => [Object.assign({}, T, ek)];
  assert.deepStrictEqual(d(hesapla({ makineler: m({ sigorta_bitis: '2026-07-03' }) }).map((x) => [x.tur, x.ad, x.durum, x.kalan_gun])), [['sigorta', 'Sigorta', 'yaklasiyor', 18]]);
  assert.strictEqual(tek({ makineler: m({ sigorta_bitis: '2026-06-01' }) }).durum, 'geldi');
  assert.strictEqual(tek({ makineler: m({ garanti_bitis: '2026-12-01' }) }).durum, 'sonra');
  assert.deepStrictEqual(hesapla({ makineler: m({ garanti_bitis: '2026-06-01' }) }), []);
});

test('siralama: gelenler, yaklasanlar, sonrakiler, bilgi eksik', () => {
  const planlar = [plan({ plan_id: 'a', bakim_adi: 'sonra', aralik_saat: 500 }), plan({ plan_id: 'b', bakim_adi: 'eksik', aralik_ay: 3, makine_id: 'M002' }),
    plan({ plan_id: 'c', bakim_adi: 'geldi', aralik_saat: 50 }), plan({ plan_id: 'e', bakim_adi: 'yakin', aralik_saat: 120 })];
  const makineler = [T, Object.assign({}, T, { makine_id: 'M002', ad: 'Römork', sayac: 'yok' })];
  const s = hesapla({ makineler, planlar, okumalar: [okuma('2026-01-01', 1000), okuma('2026-06-01', 1100)] });
  assert.deepStrictEqual(s.map((x) => x.ad), ['geldi', 'yakin', 'sonra', 'eksik']);
});

const SEKMELER = ['Makineler', 'Servisler', 'Saat_Okumalari', 'Bakim_Planlari', 'Bakim_Kayitlari'];

function kur({ ayarlar = [['yonetici_eposta', 'y@ornek.test'], ['eposta_bildirimi', 'Evet']], simdiSaat = 1260 } = {}) {
  const o = ortamKur();
  o.sekme('Kayitlar', []);
  o.sekme('Ayarlar', ayarlar.map(([anahtar, deger]) => ({ anahtar, deger })));
  SEKMELER.forEach((ad) => o.sekme(ad, []));
  o.sekme('Makineler', [T]);
  o.sekme('Bakim_Planlari', [plan({ aralik_saat: 250 })]);
  o.sekme('Saat_Okumalari', [okuma('2026-01-01', 1000), okuma('2026-02-01', simdiSaat)]);
  const postalar = [], ozellik = {};
  o.g.MailApp = { sendEmail: (kime, konu, govde) => postalar.push({ kime, konu, govde }) };
  o.g.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => ozellik[k] || null, setProperty: (k, v) => { ozellik[k] = v; } }) };
  return Object.assign(o, { postalar });
}

test('liste yaklasanlari, ozet sayiyi verir; ikisi de yalniz yoneticiye', () => {
  const { g } = kur();
  const y = d(g.eylemMakineListesi_()).yaklasanlar;
  assert.deepStrictEqual(y, [{ anlatim: false, makine_id: 'M001', tur: 'bakim', plan_id: 'P0001', ad: 'Motor yağı', durum: 'geldi', kalan_saat: -10, kalan_gun: null, kalan_dekar: null,
    aralik_saat: 250, aralik_ay: '', aralik_dekar: '', bitis: '' }]);
  assert.deepStrictEqual(d(g.eylemBakimOzet_()), { ok: true, sayi: 1, yonetici_okuma_kaynagi: 'sheet' });
  assert.deepStrictEqual(d(g.eylemTablosu_().bakim_ozet.roller), ['yonetici']);
  assert.strictEqual(g.eylemTablosu_().bakim_ozet.yontem, 'GET');
});

test('e-posta: her donem ve durum icin bir kez; durum degisince yeniden', () => {
  const o = kur({ simdiSaat: 1230 });
  o.g.bakimUyarisiGonder();
  o.g.bakimUyarisiGonder();
  assert.strictEqual(o.postalar.length, 1);
  assert.strictEqual(o.postalar[0].kime, 'y@ornek.test');
  assert.strictEqual(o.postalar[0].konu, 'Bakım hatırlatması: 1 madde');
  assert.ok(o.postalar[0].govde.includes('Yaklaşıyor: Mavi - Motor yağı (20 saat kaldı)'), o.postalar[0].govde);
  o.sekme('Saat_Okumalari', [okuma('2026-01-01', 1000), okuma('2026-03-01', 1262)]);
  o.g.bakimUyarisiGonder();
  assert.strictEqual(o.postalar.length, 2);
  assert.ok(o.postalar[1].govde.includes('Zamanı geldi: Mavi - Motor yağı (12 saat geçti)'), o.postalar[1].govde);
});

test('e-posta: kapaliysa ya da yaklasan yoksa gitmez; gonderim hatasi sonra tekrar denenir', () => {
  const kapali = kur({ ayarlar: [['yonetici_eposta', 'y@ornek.test'], ['eposta_bildirimi', 'Hayır']] });
  kapali.g.bakimUyarisiGonder();
  const sakin = kur({ simdiSaat: 1010 });
  sakin.g.bakimUyarisiGonder();
  assert.strictEqual(kapali.postalar.length + sakin.postalar.length, 0);
  const hatali = kur();
  const gonder = hatali.g.MailApp.sendEmail;
  hatali.g.MailApp.sendEmail = () => { throw new Error('kota'); };
  assert.throws(() => hatali.g.bakimUyarisiGonder());
  hatali.g.MailApp.sendEmail = gonder;
  hatali.g.bakimUyarisiGonder();
  assert.strictEqual(hatali.postalar.length, 1);
});

test('ilk bakim saati coktan gecilmis eski traktorde yok sayilir', () => {
  const r = tek({ planlar: [plan({ aralik_saat: 250, ilk_saat: 50 })], okumalar: [okuma('2026-01-01', 3000), okuma('2026-06-01', 3100)] });
  assert.deepStrictEqual([r.durum, r.kalan_saat], ['sonra', 150]);
});

test('sigorta satiri bitis tarihini tasir', () => {
  const o = kur();
  o.sekme('Makineler', [Object.assign({}, T, { sigorta_bitis: '2020-01-01' })]);
  const s = d(o.g.eylemMakineListesi_()).yaklasanlar.filter((x) => x.tur === 'sigorta')[0];
  assert.strictEqual(s.bitis, '2020-01-01');
});

test('dekar araligi: son bakimdan sonra calisilan dekar duser', () => {
  const p = [plan({ aralik_dekar: 400 })];
  const dekar = [{ makine_id: 'M001', gun: '2026-03-01', alan: 300 }, { makine_id: 'M001', gun: '2026-05-10', alan: 380 }, { makine_id: 'M002', gun: '2026-05-10', alan: 999 }];
  assert.deepStrictEqual([tek({ planlar: p, dekar }).durum, tek({ planlar: p, dekar }).kalan_dekar], ['geldi', -280]);
  const sonra = tek({ planlar: p, dekar, kayitlar: [kayit('2026-04-01', '')] });
  assert.deepStrictEqual([sonra.durum, sonra.kalan_dekar], ['yaklasiyor', 20]);
});

test('muayene: yaklasinca gorunur, gecmisse listede kalir', () => {
  const m = (gun) => [Object.assign({}, T, { muayene_bitis: gun })];
  assert.deepStrictEqual(hesapla({ makineler: m('2026-07-03') }).map((x) => [x.tur, x.ad, x.durum, x.kalan_gun, x.bitis]),
    [['muayene', 'Muayene', 'yaklasiyor', 18, '2026-07-03']]);
  assert.strictEqual(tek({ makineler: m('2024-09-24') }).durum, 'geldi');
  assert.strictEqual(tek({ makineler: m('2027-06-15') }).durum, 'sonra');
});
