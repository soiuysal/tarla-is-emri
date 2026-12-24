// Goc 051: kalan okumalar. Apps Script'in yanitiyla ayni; yanlis rol ve sofora gizli alanlar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sor, kullaniciOlarak } from '../yardimci.mjs';
import { yazmaOrtami, ISLEM } from './yazma-ortam.mjs';
import { servis, d, sha, KIMLIK, AUTH, KISI } from './isletme-ortam.mjs';

const FOTO = 'data:image/jpeg;base64,' + 'B'.repeat(60);
const ort = await yazmaOrtami({ sheetHazirla: (o) => {
  const al = (s) => { const [b, ...r] = o.sayfalar[s].d; return { b, r, yaz: (i, k, v) => { r[i][b.indexOf(k)] = v; } }; };
  const s = al('Soforler');
  s.yaz(1, 'telefon', "'0500 000 00 01"); s.yaz(1, 'foto', FOTO); s.yaz(1, 'not', 'GIZLI-SOFOR-NOTU'); s.yaz(3, 'foto', 'bozuk');
  const m = al('Makineler');
  m.r.forEach((r, i) => { m.yaz(i, 'satin_alma_yili', 1999); m.yaz(i, 'ruhsat_dosya_id', 'GIZLI-RUHSAT'); m.yaz(i, 'kitapcik_dosya_id', 'GIZLI-KITAP'); m.yaz(i, 'servis_id', i % 2 ? 'S002' : 'S001'); });
  o.sekme('Servisler', [{ servis_id: 'S001', ad: 'Usta A', tur: 'Usta', telefon: "'0500 111", sofor_gorebilir: 'Evet', not: 'GIZLI-SERVIS', kisiler: 'Can|0500 2|usta' }, { servis_id: 'S002', ad: 'GIZLI-USTA', tur: 'Usta', telefon: 'GIZLI-TEL', sofor_gorebilir: 'Hayır', kisiler: '' }]);
  o.sekme('Makine_Belgeleri', [{ belge_id: 'B0001', makine_id: 'M003', ad: 'Kılavuz', dosya_id: 'dosya-1', zaman: o.once(10), aktif: 'Evet' }, { belge_id: 'B0002', makine_id: 'M003', ad: 'Eski', dosya_id: 'dosya-2', zaman: o.once(9), aktif: 'Hayır' }]);
  o.sekme('Bakim_Anlatimlari', [{ plan_id: 'P0001', gerekenler: 'Anahtar\n Bez \n\n', adimlar: 'Aç\nBoşalt', dikkat: '', sayfalar: '12-14', resimler: 'resim-id-0|Tapa\nresim-id-1' }]);
  const k = al('Bakim_Kayitlari');
  k.r.forEach((r, i) => { k.yaz(i, 'not', 'GIZLI-KAYIT'); k.yaz(i, 'yapan', 'Servis'); });
} });
const { o, db, oku, vt, g = o.g } = ort;
const METIN_ALAN = ['ad', 'model', 'marka', 'seri_no', 'plaka', 'telefon', 'not', 'ekipman_turu', 'parca_kodlari', 'ic_not', 'deger', 'yapilanlar', 'kaynak'];
/** Sheet hucresinin serbestligi: metin alaninda sayi, bastaki tek tirnak, bos birakilmis "aktif". */
const duz = (x, k = '') => Array.isArray(x) ? x.map((y) => duz(y)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([a, b]) => [a, duz(b, a)]))
  : k === 'aktif' && x === '' ? 'Evet' : METIN_ALAN.includes(k) ? String(x ?? '').replace(/^'/, '') : x;
const esit = async (kim, ifade, p, apps) => {
  const v = await oku(kim, ifade, p), a = d(apps);
  assert.deepEqual(duz(v), duz(a), `${kim} ${ifade} ${p}`);
  return v;
};

test('gecmis: is basina kayitlar, eski is ve olmayan is', async () => {
  await vt('Hakkı', 'basla', { is_id: 'IE-10', istemci_islem_id: ISLEM() });
  ort.apps('Hakkı', 'basla', { is_id: 'IE-10', istemci_islem_id: ISLEM() });
  for (const id of ['IE-10', 'IE-14', 'IE-404']) {
    const v = await oku('Yonetici', 'gecmis($1)', [id]), a = d(g.eylemGecmis_({ is_id: id }, KIMLIK('Yonetici')));
    const kisalt = (y) => ({ ...y, kayitlar: y.kayitlar.map((k) => ({ ...k, zaman: k.zaman.slice(0, 15), deger: String(k.deger) })) });
    assert.deepEqual(kisalt(v), kisalt(a), id);
  }
  assert.deepEqual(await oku('Yonetici', 'gecmis($1)', ['']), { ok: false, hata: 'parametre_eksik' });
});

test('sofor_makineler: ayni yanit, gizli hicbir sey yok', async () => {
  const v = await esit('Hakkı', 'sofor_makineler()', [], g.eylemSoforMakineler_());
  assert.ok(v.makineler.length > 3 && v.makineler.some((m) => m.yapilacaklar.length) && v.makineler.some((m) => m.kayitlar.length) && v.makineler.some((m) => m.servis) && v.makineler.some((m) => !m.servis));
  assert.ok(!JSON.stringify(v).match(/GIZLI-(RUHSAT|KITAP|SERVIS|USTA|TEL|KAYIT|SOFOR)|"(ic_not|satin_alma_yili|ruhsat_dosya_id|kitapcik_dosya_id|not)"|1999/));
});

test('makine_detay, makine_fotolari, bakim_anlatim', async () => {
  let kayitli = 0;
  for (const id of ['M001', 'M002', 'M003', 'M004', 'M005', 'M006', 'M007', 'M404']) {
    const v = await esit('Yonetici', 'makine_detay($1)', [id], g.eylemMakineDetay_({ makine_id: id }));
    if (v.ok) kayitli += v.okumalar.length + v.kayitlar.length + v.planlar.length + v.kilavuzlar.length;
  }
  assert.ok(kayitli > 10);
  await esit('Yonetici', 'makine_fotolari()', [], g.eylemMakineFotolari_());
  for (const kim of ['Hakkı', 'Yonetici']) for (const p of ['P0001', 'P0002', '']) await esit(kim, 'bakim_anlatim($1)', [p], g.eylemBakimAnlatim_({ plan_id: p }));
});

test('ayarlarim, sofor_listesi', async () => {
  for (const kim of ['Hakkı', 'Ali']) await esit(kim, 'ayarlarim()', [], g.eylemAyarlarim_({ token: 'gizli-token-' + kim }));
  const v = await oku('Yonetici', 'sofor_listesi()');
  assert.deepEqual(v.pasifler, ['Eski']);
  delete v.pasifler;
  assert.deepEqual(duz(v), duz(d(g.eylemSoforListesi_())));
});

test('listeler: is turleri, hizlar, yalniz izinli ayarlar, tarla ekleri', async () => {
  await sor(db, "insert into isletme.ayarlar (ciftlik_id, anahtar, deger) select ciftlik_id, 'gizli_ayar', 'x' from isletme.ciftlikler where kod = 'pilot'");
  const v = await oku('Yonetici', 'listeler()');
  assert.deepEqual(Object.keys(v).sort(), ['ayarlar', 'is_hizlari', 'is_turleri', 'ok', 'tarla_ekleri']);
  assert.deepEqual(Object.keys(v.is_turleri[0]).sort(), ['girdi_gerekir', 'is_turu', 'kisaltma', 'kullanimda']);
  assert.deepEqual([v.ayarlar.yonetici_eposta, v.ayarlar.yakin_esik_saat, 'gizli_ayar' in v.ayarlar, 'okuma_kaynagi' in v.ayarlar], ['x@y.z', '40', false, false]);
  assert.deepEqual(v.tarla_ekleri.map((t) => [t.tarla_id, t.aktif, t.ic_not]), [['T001', 'Evet', 'GIZLI'], ['T003', 'Hayır', '']]);
});

test('yanlis rol ve oturumsuz', async () => {
  const S = ['sofor_makineler()', 'ayarlarim()'], Y = ["gecmis('IE-10')", "makine_detay('M001')", 'makine_fotolari()', 'sofor_listesi()', 'listeler()'];
  for (const x of S) assert.deepEqual(await oku('Yonetici', x), { ok: false, hata: 'yetkisiz' }, x);
  for (const x of Y) assert.deepEqual(await oku('Hakkı', x), { ok: false, hata: 'yetkisiz' }, x);
  for (const x of [...S, ...Y, "bakim_anlatim('P0001')"]) {
    assert.deepEqual(await oku('Eski', x), { ok: false, hata: 'yetkisiz' }, x);
    await assert.rejects(kullaniciOlarak(db, null, (c) => sor(c, 'select api.' + x)), /permission denied/, x);
  }
  for (const x of ["gun_sonu_verisi('pilot', '')", "bakim_acil('pilot')", "hava_bekleyenler('pilot')", "hava_yaz('pilot', 'IE-10', 0, '{}')"]) await assert.rejects(kullaniciOlarak(db, AUTH.Yonetici, (c) => sor(c, 'select api.' + x)), /permission denied/, x);
});

test('gecitten ayni okumalar; bakim resminin dosyasi yalniz gecitte', async () => {
  const gecit = (ad, eylem, p = {}) => servis(db, 'eylem_adina', { p_ciftlik_kod: 'pilot', p_token_ozet: ad === 'Yonetici' ? null : sha('gizli-token-' + ad), p_kisi: ad === 'Yonetici' ? KISI.Yonetici : null, p_eylem: eylem, p_params: p });
  for (const [kim, eylem, ifade, p] of [['Hakkı', 'sofor_makineler', 'sofor_makineler()'], ['Hakkı', 'ayarlarim', 'ayarlarim()'], ['Hakkı', 'bakim_anlatim', "bakim_anlatim('P0001')", { plan_id: 'P0001' }], ['Yonetici', 'gecmis', "gecmis('IE-14')", { is_id: 'IE-14' }],
    ['Yonetici', 'makine_detay', "makine_detay('M003')", { makine_id: 'M003' }], ['Yonetici', 'makine_fotolari', 'makine_fotolari()'], ['Yonetici', 'sofor_listesi', 'sofor_listesi()'], ['Yonetici', 'listeler', 'listeler()']]) assert.deepEqual(await gecit(kim, eylem, p), await oku(kim, ifade), eylem);
  assert.deepEqual(await gecit('Hakkı', 'bakim_resim', { plan_id: 'P0001', no: '1' }), { ok: true, dosya_id: 'resim-id-1' });
  for (const p of [{ plan_id: 'P0001', no: '2' }, { plan_id: 'P0001', no: '-1' }, { plan_id: 'P0001' }, { plan_id: 'x', no: 0 }]) assert.deepEqual(await gecit('Hakkı', 'bakim_resim', p), { ok: false, hata: 'resim_yok' });
  assert.deepEqual(await gecit('Hakkı', 'makine_detay', { makine_id: 'M003' }), { ok: false, hata: 'yetkisiz' });
  assert.deepEqual(await gecit('Hakkı', 'oturum_koprusu'), { ok: true, kisi_id: KISI.Hakkı });
});

test('gun_sonu_verisi: iki kaynaktan ayni e-posta', async () => {
  const onceki = o.gun(-2000) + 'T00:00:00', simdi = o.gun(0) + 'T23:59:59';
  o.kilit = o.kilit ?? {}; g.LockService = { getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) };
  const a = g.gunSonuVeriOku_(), v = await servis(db, 'gun_sonu_verisi', { p_ciftlik_kod: 'pilot', p_onceki: onceki });
  assert.equal(v.ayarlar.yonetici_eposta, 'x@y.z');
  const ra = d(g.gunSonuRaporuOlustur_(a.isler, a.kayitlar, onceki, simdi, a.birimler)), rv = d(g.gunSonuRaporuOlustur_(v.isler, v.kayitlar, onceki, simdi, v.birimler));
  assert.deepEqual([rv.konu, rv.govde], [ra.konu, ra.govde]);
  for (const k of ['bugun', 'bitenDa', 'bekleyenSayi', 'sezonBiten', 'soforler', 'girdiler', 'kalan']) assert.deepEqual(rv.veri[k], ra.veri[k], k);
  assert.ok(ra.govde.includes('TAMAMLANAN') || ra.govde.includes('GEÇMİŞ'));
  const isaretli = v.isler.map((i) => ({ tarla_id: i.tarla_id, hal: 'biten' }));
  assert.deepEqual(d(g.gunSonuHaritaNoktalari_(isaretli, v.tarlalar)), d(g.gunSonuHaritaNoktalari_(isaretli, a.tarlalar)));
});

test('bakim_acil: ayni maddeler ve ayni tekrar anahtari', async () => {
  const v = await servis(db, 'bakim_acil', { p_ciftlik_kod: 'pilot' });
  const a = d(g.acilBakimlar_(g.bakimDurumlariOku_()));
  assert.ok(a.length > 2);
  const al = (x) => ({ makine_ad: x.makine_ad, ad: x.ad, durum: x.durum, kalan_saat: x.kalan_saat, kalan_dekar: x.kalan_dekar, kalan_gun: x.kalan_gun, anahtar: x.anahtar });
  assert.deepEqual(duz(v.maddeler), duz(a.map(al)));
  assert.equal(v.ayarlar.yonetici_eposta, 'x@y.z');
});

test('hava: bekleyen is, geri alinan tamamlama, 24 saat sonra vazgecme', async () => {
  await vt('Ali', 'tamamla', { is_id: 'IE-10', istemci_islem_id: ISLEM() });
  const liste = async () => (await servis(db, 'hava_bekleyenler', { p_ciftlik_kod: 'pilot' })).isler;
  const [is] = await liste();
  assert.equal(is.is_id, 'IE-10');
  assert.ok(Math.abs(is.tamamlanma_ms - Date.now()) < 60000);
  const hava = { durum: 'Açık', sicaklik_c: 12.3, ruzgar_kmh: 5, ruzgar_yonu: 'K', hamle_kmh: 9, yagis_mm: 0, nem_yuzde: 60 };
  const yaz = (ms, h = hava) => servis(db, 'hava_yaz', { p_ciftlik_kod: 'pilot', p_is_id: 'IE-10', p_tamamlanma_ms: ms, p_hava: h });
  assert.deepEqual(await yaz(is.tamamlanma_ms + 1000), { ok: true, yazildi: false });
  assert.deepEqual(await yaz(is.tamamlanma_ms), { ok: true, yazildi: true });
  assert.deepEqual(await liste(), []);
  const [i] = (await oku('Yonetici', 'durum(p_tumu => true)')).is_emirleri.filter((x) => x.is_id === 'IE-10');
  assert.equal(i.hava.sicaklik_c, 12.3);
  await vt('Ali', 'geri_al', { is_id: 'IE-10', istemci_islem_id: ISLEM() });
  assert.deepEqual(await yaz(is.tamamlanma_ms), { ok: true, yazildi: false });
  await vt('Ali', 'tamamla', { is_id: 'IE-10', istemci_islem_id: ISLEM() });
  await sor(db, "update isletme.is_emirleri set son_guncelleme = now() - interval '25 hours' where is_id = 'IE-10'");
  assert.deepEqual(await liste(), []);
  assert.deepEqual(await sor(db, "select hava_bekliyor from isletme.is_emirleri where is_id = 'IE-10'"), [{ hava_bekliyor: false }]);
});

test('hassas alanlar hicbir sofor okumasinda gecmez', async () => {
  const hepsi = JSON.stringify([await oku('Hakkı', 'durum(p_tumu => true)'), await oku('Hakkı', 'tarlalar()'), await oku('Hakkı', 'sofor_makineler()'), await oku('Hakkı', 'ayarlarim()'), await oku('Hakkı', "bakim_anlatim('P0001')")]);
  assert.ok(!hepsi.match(/GIZLI(?!-(SERI|PLAKA))|"(ada|parsel|ic_not|fiyat|tutar|kira|token|kod|dosya_id)"|x@y\.z|resim-id/));
});
