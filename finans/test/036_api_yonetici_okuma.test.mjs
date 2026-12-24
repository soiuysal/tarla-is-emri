import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, kullaniciOlarak, sor } from './yardimci.mjs';

const A = 'aaaaaaaa-0000-0000-0000-00000000000a'; // Hakkı
const B = 'aaaaaaaa-0000-0000-0000-00000000000b'; // Ali
const C = 'aaaaaaaa-0000-0000-0000-00000000000c'; // Veli, pasif
const Y = 'aaaaaaaa-0000-0000-0000-0000000000a1';
const M = 'aaaaaaaa-0000-0000-0000-0000000000a3';
const AUTH = { sofor: 'eeeeeeee-0000-0000-0000-00000000000a', yonetici: 'eeeeeeee-0000-0000-0000-0000000000a1',
  muhasebeci: 'eeeeeeee-0000-0000-0000-0000000000a3' };
const ONERILER = ['Pulluk', 'Diskaro', 'Kültivatör', 'Mibzer', 'İlaçlama makinesi', 'Gübre serpme', 'Tırmık', 'Balya makinesi'];
const YETKISIZ = { ok: false, hata: 'yetkisiz' };
let db, pilot, bugun, dun;

async function servis(fn) {
  await db.exec('set role service_role');
  try { return await fn(db); } finally { await db.exec('reset role'); }
}
const rpc = (ad, ...p) => servis(async (d) =>
  (await sor(d, `select api.${ad}(${p.map((_, i) => '$' + (i + 1)).join(', ')}) as r`, p))[0].r);
const it = async (fn, sekme, satirlar) => {
  const r = await rpc(fn, 'pilot', sekme, JSON.stringify(satirlar));
  assert.equal(r.ok, true, `${sekme}: ${JSON.stringify(r)}`);
};
const yaz = (sekme, satirlar) => it('ayna_yaz', sekme, satirlar);
const hassasYaz = (sekme, satirlar) => it('ayna_hassas_yaz', sekme, satirlar);
/** Sheet sirasi (sira) ile itilen satirlar; anahtar bir alan adi ya da fonksiyon. */
const satirlar = (anahtar, liste) => liste.map((v, i) => ({
  anahtar: String(typeof anahtar === 'function' ? anahtar(v) : v[anahtar]), veri: { ...v, sira: i } }));

const cagir = (auth, ifade, p = []) => kullaniciOlarak(db, auth, async (d) => (await sor(d, `select ${ifade} as r`, p))[0].r);
const makineListesi = (auth = AUTH.yonetici) => cagir(auth, 'api.makine_listesi()');
const bakimOzet = (auth = AUTH.yonetici) => cagir(auth, 'api.bakim_ozet()');
const isSecenekleri = (auth = AUTH.yonetici) => cagir(auth, 'api.is_secenekleri()');
const tarlaIsleri = (id, auth = AUTH.yonetici) => cagir(auth, 'api.tarla_isleri($1)', [id]);
const dordu = async (auth = AUTH.yonetici) => [await makineListesi(auth), await bakimOzet(auth), await isSecenekleri(auth), await tarlaIsleri('T1', auth)];

const makine = (id, ek = {}) => ({ makine_id: id, ad: 'Makine ' + id, tur: 'Ekipman', ekipman_turu: '', marka: '', model: '',
  durum: 'Çalışıyor', sayac: 'dekar', aktif: 'Evet', ...ek });
const bakim = (plan, durum, ek = {}) => ({ anlatim: false, makine_id: 'M2', tur: 'bakim', plan_id: plan, ad: 'Bakım ' + plan, durum,
  kalan_saat: null, kalan_gun: null, kalan_dekar: null, aralik_saat: '', aralik_ay: '', aralik_dekar: '', bitis: '', ...ek });
const is = (id, tarla, tarih, ek = {}) => ({ is_id: id, tarla: 'Kuyu', _tarla_id: tarla, planlanan_tarih: tarih, bitis_tarihi: '',
  is_turu: 'Ekim', alan_da: 5, durum: 'Yapılacak', planli_makineler: '', ...ek });

// Sheet sirasi anahtar sirasindan bilerek farkli.
const MAKINELER = [
  makine('M2', { ad: 'MF 5455', tur: 'Traktör', marka: 'MF', model: 5455, sayac: 'saat' }),
  makine('M1', { ekipman_turu: 'Silaj' }),
  makine('M3', { ekipman_turu: 'Pulluk', aktif: 'Hayır' }),
  makine('M4', { ekipman_turu: 'Silaj', durum: 'Satıldı' }),
  makine('M5', { ekipman_turu: 'Çapa', aktif: '' }),
];
const YAKLASANLAR = [
  bakim('P9', 'geldi', { anlatim: true, kalan_saat: -2.5, aralik_saat: 250 }),
  bakim('P1', 'geldi', { kalan_dekar: 0, aralik_dekar: 400 }),
  bakim('', 'yaklasiyor', { tur: 'muayene', ad: 'Muayene', kalan_gun: 5, bitis: '2026-12-27' }),
  bakim('P3', 'tamam'),
];
const SERVISLER = [
  { servis_id: 'S2', ad: 'Usta', tur: 'Usta', telefon: '0500 000 00 00', sofor_gorebilir: 'Hayır', not: 'deneme',
    kisiler: [{ ad: 'Kisi', telefon: '0500 000 00 01', rol: 'usta' }] },
  { servis_id: 'S1', ad: 'Bayi', tur: 'Bayi servisi', telefon: '', sofor_gorebilir: 'Evet', not: '', kisiler: [] },
];
const sofor = (id, ad, aktif = 'Evet') => ({ kisi_id: id, ad, aktif });
const bakimYaz = (gun = bugun) => yaz('Bakim_Durumlari',
  satirlar((v) => `${v.tur}|${v.makine_id}|${v.plan_id}`, YAKLASANLAR.map((y) => ({ ...y, gun }))));
const ayarlarYaz = (ek = {}) => yaz('Ayarlar', Object.entries({ yenileme_saniye: 20, ...ek })
  .map(([k, deger], i) => ({ anahtar: k, veri: { deger, sira: i } })));
const soforYaz = (liste) => yaz('Soforler', satirlar('kisi_id', liste));

before(async () => {
  db = await yeniVeritabani();
  [{ ciftlik_id: pilot }] = await sor(db, "select ciftlik_id from isletme.ciftlikler where kod = 'pilot'");
  [{ bugun, dun }] = await sor(db, `select to_char(s, 'YYYY-MM-DD') as bugun, to_char(s - interval '1 day', 'YYYY-MM-DD') as dun
    from (select now() at time zone 'Europe/Istanbul' as s) x`);
  await soforYaz([sofor(A, 'Hakkı')]);
  for (const [id, ad, rol] of [[Y, 'Iso', 'yonetici'], [M, 'Mali', 'muhasebeci']]) {
    assert.equal((await rpc('kisi_auth', 'pilot', id, null, ad, rol)).ok, true);
  }
  for (const [id, auth] of [[A, AUTH.sofor], [Y, AUTH.yonetici], [M, AUTH.muhasebeci]]) {
    assert.equal((await rpc('kisi_auth', 'pilot', id, auth, null, null)).ok, true);
  }
  // Ikinci ciftligin satirlari hicbir yanita karismamali.
  await db.exec(`insert into isletme.ciftlikler (kod, ad) values ('ikinci', 'Ikinci');
    insert into isletme.kisiler (kisi_id, ad) values ('aaaaaaaa-0000-0000-0000-0000000000f1', 'Yabancı');
    insert into isletme.uyelikler (ciftlik_id, kisi_id, rol, sira)
      select ciftlik_id, 'aaaaaaaa-0000-0000-0000-0000000000f1', 'sofor', 0 from isletme.ciftlikler where kod = 'ikinci';`);
});

// Her test ayni guncel kopyadan baslar.
beforeEach(async () => {
  await yaz('Makineler', satirlar('makine_id', MAKINELER));
  await yaz('Makine_Saatleri', satirlar('makine_id', [
    { makine_id: 'M2', son_saat: 1200.5, son_saat_tarihi: '2026-12-01', tahmini_saat: 1210 },
    { makine_id: 'M3', son_saat: null, son_saat_tarihi: '', tahmini_saat: null }]));
  await bakimYaz();
  await hassasYaz('Servisler', satirlar('servis_id', SERVISLER));
  await ayarlarYaz();
  await yaz('Is_Turleri', satirlar('is_turu', [{ is_turu: 'Ekim', kisaltma: 'EK', girdi_gerekir: 'Evet' },
    { is_turu: 'Çapa', kisaltma: '', girdi_gerekir: 'Hayır' }, { is_turu: 'Balya', kisaltma: 'BL', girdi_gerekir: '' }]));
  await yaz('Girdiler', satirlar('girdi_adi', [
    { girdi_adi: 'Üre', kategori: 'Gübre', birim: 'kg', doz_bugday: 12.5, doz_aycicegi: '', doz_kanola: 0, aktif: 'Evet' },
    { girdi_adi: 'Eski', kategori: 'Gübre', birim: 'kg', doz_bugday: '', doz_aycicegi: '', doz_kanola: '', aktif: 'Hayır' },
    { girdi_adi: 'DAP', kategori: '', birim: 'kg', doz_bugday: '', doz_aycicegi: '10-12', doz_kanola: '', aktif: '' }]));
  await soforYaz([sofor(B, 'Ali'), sofor(C, 'Veli', 'Hayır'), sofor(A, 'Hakkı')]);
  await yaz('Is_Emirleri', satirlar('is_id', [
    is('IE-10', 'T1', '2026-05-01'), is('IE-9', 'T1', '2026-05-01', { durum: 'İptal' }),
    is('IE-11', 'T1', '2026-04-01', { durum: 'Tamamlandı', tamamlanma_zamani: '2026-04-02T10:00:00', bitis_tarihi: '2026-04-03' }),
    is('IE-12', 'T1', '2027-01-15', { planli_makineler: 'M2, M1' }),
    is('IE-13', 'T1', ''), is('IE-14', 'T2', '2026-06-01'), is('IE-15', '', '2026-06-01')]));
  await yaz('Is_Makineleri', satirlar((v) => `${v.is_id}|${v.sofor}`, [{ is_id: 'IE-11', sofor: 'Ali', traktor_id: 'M2', ekipman_id: '' }]));
  await yaz('Tarlalar', satirlar('tarla_id', [{ tarla_id: 'T1', ad: 'Kuyu', aktif: 'Evet' }, { tarla_id: 'T2', ad: 'Dere', aktif: 'Evet' }]));
  await hassasYaz('Tarla_Kadastro', satirlar('tarla_id', [{ tarla_id: 'T1', ada: '101', parsel: '12' }, { tarla_id: 'T2', ada: '', parsel: '' }]));
  assert.equal((await rpc('ayna_nabiz', 'pilot', [])).ok, true);
});

test('sofor, muhasebeci ve uyeliksiz oturum dort okumada da yetkisiz; anon calistiramaz', async () => {
  for (const auth of [AUTH.sofor, AUTH.muhasebeci, 'eeeeeeee-0000-0000-0000-0000000000ff']) {
    assert.deepEqual(await dordu(auth), [YETKISIZ, YETKISIZ, YETKISIZ, YETKISIZ], auth);
    // Bos tarla kimligi de rolden once yanit vermez.
    assert.deepEqual(await tarlaIsleri('', auth), YETKISIZ);
    assert.deepEqual(await cagir(auth, 'isletme.aktif_sofor_adlari($1)', [pilot]), []);
  }
  for (const f of ['api.makine_listesi()', 'api.bakim_ozet()', 'api.is_secenekleri()', "api.tarla_isleri('T1')",
    'isletme.aktif_sofor_adlari(null)']) {
    await assert.rejects(cagir(null, f), /permission denied/, f);
  }
});

test('yeni fonksiyonlar PUBLIC ve anon icin kapali; yalniz isim yardimcisi security definer', async () => {
  const f = await sor(db, `select p.proname as ad, p.prosecdef as definer, p.proconfig as ayar,
      has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as oturum
    from pg_proc p where p.pronamespace in ('api'::regnamespace, 'isletme'::regnamespace)
     and p.proname in ('makine_listesi', 'bakim_ozet', 'is_secenekleri', 'tarla_isleri', 'aktif_sofor_adlari', 'yonetici_kaynagi')
    order by 1`);
  assert.deepEqual(f.map((x) => [x.ad, x.definer]), [['aktif_sofor_adlari', true], ['bakim_ozet', false], ['is_secenekleri', false],
    ['makine_listesi', false], ['tarla_isleri', false], ['yonetici_kaynagi', false]]);
  for (const x of f) {
    assert.deepEqual([x.anon, x.oturum], [false, true], x.ad);
    assert.deepEqual(x.ayar, ['search_path=isletme, pg_temp'], x.ad);
  }
});

test('makine_listesi: anahtarlar, Sheet sirasi, saatler, servisler, yaklasanlar', async () => {
  const r = await makineListesi();
  const bos = { son_saat: null, son_saat_tarihi: '', tahmini_saat: null };
  assert.deepEqual(r, {
    ok: true,
    makineler: MAKINELER.map((m) => ({ ...m,
      ...(m.makine_id === 'M2' ? { son_saat: 1200.5, son_saat_tarihi: '2026-12-01', tahmini_saat: 1210 } : bos) })),
    servisler: SERVISLER,
    ekipman_turleri: [...ONERILER, 'Silaj', 'Çapa'],
    yaklasanlar: YAKLASANLAR, // gun ve sira yok
    yonetici_okuma_kaynagi: 'sheet',
    kopya_guncel: true,
  });
  assert.deepEqual(Object.keys(r.makineler[0]).sort(), ['ad', 'aktif', 'durum', 'ekipman_turu', 'makine_id', 'marka', 'model',
    'sayac', 'son_saat', 'son_saat_tarihi', 'tahmini_saat', 'tur']);
});

test('makine_listesi: bos sekmelerde bos listeler', async () => {
  for (const s of ['Makineler', 'Makine_Saatleri', 'Bakim_Durumlari']) await yaz(s, []);
  await hassasYaz('Servisler', []);
  assert.deepEqual(await makineListesi(), { ok: true, makineler: [], servisler: [], ekipman_turleri: ONERILER, yaklasanlar: [],
    yonetici_okuma_kaynagi: 'sheet', kopya_guncel: true });
});

test('bakim_ozet: geldi ve yaklasiyor sayilir', async () => {
  assert.deepEqual(await bakimOzet(), { ok: true, sayi: 3, yonetici_okuma_kaynagi: 'sheet', kopya_guncel: true });
  await yaz('Bakim_Durumlari', []);
  assert.deepEqual(await bakimOzet(), { ok: true, sayi: 0, yonetici_okuma_kaynagi: 'sheet', kopya_guncel: true });
});

test('gun kontrolu: dunku bakim durumlari guncel sayilmaz, is_secenekleri etkilenmez', async () => {
  const taze = async () => [(await makineListesi()).kopya_guncel, (await bakimOzet()).kopya_guncel, (await isSecenekleri()).kopya_guncel];
  const dunItildi = () => db.exec("update isletme.ayna_durumu set son_itme = son_itme - interval '1 day' where sekme = 'Bakim_Durumlari'");
  assert.deepEqual(await taze(), [true, true, true]);
  await dunItildi();
  assert.deepEqual(await taze(), [false, false, true]);
  await yaz('Bakim_Durumlari', []);
  assert.deepEqual(await taze(), [true, true, true]);
  await dunItildi(); // bos sekme de dunku ise eski
  assert.deepEqual(await taze(), [false, false, true]);
  await bakimYaz(dun); // bugun itildi ama dun hesaplanmis
  assert.deepEqual(await taze(), [false, false, true]);
});

test('her okuma yalniz kendi sekmelerine bakar', async () => {
  const beklenen = {
    Makineler: [false, true, false, false], Makine_Saatleri: [false, true, true, true], Bakim_Durumlari: [false, false, true, true],
    Servisler: [false, true, true, true], Ayarlar: [false, false, false, false], Is_Turleri: [true, true, false, false],
    Girdiler: [true, true, false, false], Soforler: [true, true, false, true], Is_Emirleri: [true, true, true, false],
    Is_Makineleri: [true, true, true, false], Tarlalar: [true, true, true, false], Tarla_Kadastro: [true, true, true, false],
    Konumlar: [true, true, true, true],
  };
  for (const [sekme, b] of Object.entries(beklenen)) {
    assert.deepEqual(await rpc('ayna_kirli', 'pilot', [sekme], null), { ok: true });
    assert.deepEqual((await dordu()).map((r) => r.kopya_guncel), b, sekme);
    await db.exec('update isletme.ayna_durumu set kirli = false');
  }
  await db.exec("update isletme.nabiz set son_kontrol = now() - interval '11 minutes'");
  assert.deepEqual((await dordu()).map((r) => r.kopya_guncel), [false, false, false, false]);
});

test('is_secenekleri: suzgecler, tipler ve Sheet sirasi', async () => {
  assert.deepEqual(await isSecenekleri(), {
    ok: true,
    // girdi_gerekir Apps Script'teki gibi boolean: yalniz 'Hayır' false.
    is_turleri: [{ is_turu: 'Ekim', girdi_gerekir: true }, { is_turu: 'Çapa', girdi_gerekir: false }, { is_turu: 'Balya', girdi_gerekir: true }],
    girdiler: [{ ad: 'Üre', kategori: 'Gübre', birim: 'kg', doz_bugday: 12.5, doz_aycicegi: '', doz_kanola: 0 },
      { ad: 'DAP', kategori: '', birim: 'kg', doz_bugday: '', doz_aycicegi: '10-12', doz_kanola: '' }],
    soforler: ['Ali', 'Hakkı'],
    makineler: [{ makine_id: 'M2', ad: 'MF 5455', tur: 'Traktör', durum: 'Çalışıyor' },
      { makine_id: 'M1', ad: 'Makine M1', tur: 'Ekipman', durum: 'Çalışıyor' },
      { makine_id: 'M5', ad: 'Makine M5', tur: 'Ekipman', durum: 'Çalışıyor' }],
    yonetici_okuma_kaynagi: 'sheet',
    kopya_guncel: true,
  });
});

test('soforler: Sheet sirasi, sirasi olmayan sonda ada gore; pasif ve adsiz yok', async () => {
  const adlar = async () => (await isSecenekleri()).soforler;
  await soforYaz([sofor(A, 'Hakkı'), sofor(B, 'Ali'), sofor(C, '')]);
  assert.deepEqual(await adlar(), ['Hakkı', 'Ali']);
  await db.query('update isletme.uyelikler set sira = null where kisi_id = $1', [A]);
  assert.deepEqual(await adlar(), ['Ali', 'Hakkı']);
  await soforYaz([sofor(A, 'Hakkı'), sofor(B, 'Ali'), sofor(C, 'Veli')]);
  await db.query('update isletme.uyelikler set sira = null');
  assert.deepEqual(await adlar(), ['Ali', 'Hakkı', 'Veli']);
  await soforYaz([]);
  assert.deepEqual(await adlar(), []);
});

test('tarla_isleri: tum durumlar, tarih ve is_id azalan (bayt sirasi), kadastro', async () => {
  const r = await tarlaIsleri('T1');
  assert.deepEqual(Object.keys(r).sort(), ['isler', 'kadastro', 'kopya_guncel', 'ok', 'yonetici_okuma_kaynagi']);
  assert.deepEqual([r.ok, r.kadastro, r.kopya_guncel], [true, { ada: '101', parsel: '12' }, true]);
  // IE-13'un tarihi yok: Apps Script aralik sorgusu gibi disarida.
  assert.deepEqual(r.isler.map((i) => i.is_id), ['IE-12', 'IE-9', 'IE-10', 'IE-11']);
  // Satirlar api.durum'un yonetici araligindaki satirlarla ayni.
  const durum = await cagir(AUTH.yonetici, "api.durum(p_baslangic => '1900-01-01', p_bitis => '2999-12-31')");
  for (const i of r.isler) assert.deepEqual(i, durum.is_emirleri.find((d) => d.is_id === i.is_id));
  assert.deepEqual(r.isler[3].makine_kullanimi, [{ sofor: 'Ali', traktor_id: 'M2', ekipman_id: '' }]);
  assert.equal(r.isler[3].bitis_tarihi, '2026-04-03');

  // PGlite'in varsayilan siralamasi zaten C: bayt sirasi istegi kaynakta aranir.
  const [{ govde }] = await sor(db, "select prosrc as govde from pg_proc where oid = 'api.tarla_isleri(text, uuid)'::regprocedure");
  for (const alan of ['planlanan_tarih', 'is_id']) assert.ok(govde.includes(`(e.i ->> '${alan}') collate "C" desc`), alan);

  assert.deepEqual((await tarlaIsleri(' T2 ')).isler.map((i) => i.is_id), ['IE-14']); // kimlik kirpilir
  assert.deepEqual((await tarlaIsleri('T2')).kadastro, { ada: '', parsel: '' });
  assert.deepEqual(await tarlaIsleri('yok'), { ok: true, isler: [], kadastro: null, yonetici_okuma_kaynagi: 'sheet', kopya_guncel: true });
  for (const bos of ['', '  ', null]) assert.deepEqual(await tarlaIsleri(bos), { ok: false, hata: 'tarla_gerekli' });
});

test('soforun calistirabildigi okumalar hassas tablolara uzanmaz', async () => {
  const f = await sor(db, `select n.nspname as sema, p.proname as ad, p.prosrc as govde
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('api', 'isletme')`);
  const uzanan = (baslangic) => {
    const gorulen = new Set(); const sira = [...baslangic];
    while (sira.length) {
      const ad = sira.pop();
      if (gorulen.has(ad)) continue;
      const govdeler = f.filter((x) => `${x.sema}.${x.ad}` === ad);
      assert.ok(govdeler.length, ad + ' yok');
      gorulen.add(ad);
      for (const g of govdeler) {
        for (const x of f) if (x.sema === 'isletme' && new RegExp(`\\b${x.ad}\\s*\\(`).test(g.govde)) sira.push('isletme.' + x.ad);
      }
    }
    return [...gorulen].filter((ad) => f.some((x) => `${x.sema}.${x.ad}` === ad && /\b(ayna|kaynak|vt)_(servisler|tarla_kadastro)\b|\bisletme\.(servisler|sofor_bilgileri|cihaz_oturumlari)\b/.test(x.govde)));
  };
  assert.deepEqual(uzanan(['api.durum', 'api.tarlalar', 'api.degisiklik_no']), []);
  // Tarama gercekten buluyor mu.
  assert.deepEqual(uzanan(['api.makine_listesi', 'api.tarla_isleri']).sort(), ['api.makine_listesi', 'api.tarla_isleri']);
});

test('yonetici_okuma_kaynagi dort yanitta da tasinir; yoksa ya da bossa sheet', async () => {
  const kaynaklar = async () => (await dordu()).map((r) => r.yonetici_okuma_kaynagi);
  const dort = (x) => [x, x, x, x];
  assert.deepEqual(await kaynaklar(), dort('sheet'));
  await ayarlarYaz({ okuma_kaynagi: 'supabase', yonetici_okuma_kaynagi: 'golge' });
  assert.deepEqual(await kaynaklar(), dort('golge'));
  await ayarlarYaz({ yonetici_okuma_kaynagi: '' });
  assert.deepEqual(await kaynaklar(), dort('sheet'));
});
