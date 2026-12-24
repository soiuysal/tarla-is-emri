// Bastan sona: Sheet -> veritabani -> islemler -> Sheet. Apps Script'in gercek kodu (ayna/Gecis.gs) ve gercek goclerle.
// Apps Script cagrilari esanli, PGlite degil: kod once kaydeden bir istemciyle calisir, ayni cagrilar sonra veritabanina verilir.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { sor } from '../yardimci.mjs';
import { yazmaOrtami, ISLEM } from './yazma-ortam.mjs';
import { servis, d, sha, SEKMELER, KISI } from './isletme-ortam.mjs';

const ort = await yazmaOrtami({ vt: false });
const { o, db, vt, adim } = ort, g = o.g;
const oz = g.PropertiesService.getScriptProperties();
g.gunYedegiVarMi_ = () => true;
g.gecisYayinGuncelMi_ = () => true;
g.sekmeGenislikleriniGarantile_(); // canlida her istekte calisir
g.Utilities.Charset = { UTF_8: 'utf8' };
g.Utilities.DigestAlgorithm = { MD5: 'md5', SHA_256: 'sha256' };
g.Utilities.computeDigest = (alg, s) => [...createHash(alg).update(s, 'utf8').digest()].map((b) => (b > 127 ? b - 256 : b));
g.isEmirleriAcilirListeler_ = () => {};
g.gecisHavaTetikleyicisi_ = () => '';

const YENI_TELEFON = 'gecisten-sonra-giris-yapan-telefon';
let cagrilar = [], arsiv = {};
g.supabaseServisRpc_ = (ad, govde) => {
  cagrilar.push([ad, d(govde)]);
  if (ad === 'arsiv_oku') return { ok: true, satirlar: arsiv[govde.p_sekme] };
  return { ok: true, sayilar: {}, farklar: [] };
};
/** Kaydedilen cagrilari sirayla gercek veritabaninda calistirir. */
const oynat = async () => {
  for (const [ad, govde] of cagrilar.splice(0)) {
    if (ad === 'ayna_nabiz' || ad === 'girdi_listesi') continue;
    const r = await servis(db, ad, govde);
    assert.equal(r.ok, true, `${ad} ${govde.p_sekme ?? ''} ${JSON.stringify(r).slice(0, 600)}`);
    if (ad === 'tasima_karsilastir') assert.deepEqual(r.farklar, []);
  }
};

test('prova ve gecis: gercek veritabani her cagriyi kabul eder, fark yok', async () => {
  const p = g.gecisProvasi_();
  assert.ok(p.ok, p.mesaj);
  await oynat();
  const y = g.gecisYap_();
  assert.ok(y.ok, y.mesaj);
  await oynat();
  assert.equal((await servis(db, 'kayit_yeri', { p_ciftlik_kod: 'pilot' })).kayit_yeri, 'vt');
  assert.equal(oz.getProperty('KAYIT_YERI'), 'vt');
});

test('gecisten sonra yapilanlar geri donuste eksiksiz Sheet te; iki taraf ayni isleme ayni sonucu verir', async () => {
  const tamam = async (kim, eylem, p) => { const y = await vt(kim, eylem, { istemci_islem_id: ISLEM(), ...p }); assert.equal(y.ok, true, eylem + JSON.stringify(y)); return y; };
  await new Promise((r) => setTimeout(r, 1100)); // gecis aniyla ayni saniyede kod degismesin
  await tamam('Hakkı', 'basla', { is_id: 'IE-10' });
  await tamam('Hakkı', 'tamamla', { is_id: 'IE-10' });
  await tamam('Hakkı', 'geri_al', { is_id: 'IE-10' });
  await tamam('Hakkı', 'tamamla', { is_id: 'IE-10' });
  await tamam('Hakkı', 'saat_gir', { makine_id: 'M001', saat: '9999', emin: true });
  await tamam('Yonetici', 'tarla_ekle', { ad: 'Yeni yer', koy: 'Köy', geometri: { type: 'Polygon', coordinates: [[[26.9, 40.6], [26.902, 40.6], [26.902, 40.602], [26.9, 40.602], [26.9, 40.6]]] } });
  await tamam('Yonetici', 'tarla_ek', { tarla_id: 'T001', ic_not: '12-14 arası taşlı' });
  await tamam('Yonetici', 'sofor_ekle', { ad: 'Can', telefon: '0500 9' });
  await tamam('Yonetici', 'sofor_kod_yenile', { ad: 'Ali' });
  await tamam('Yonetici', 'is_turu_kaydet', { is_turu: 'Çapa', girdi_gerekir: 'Hayır' });
  const [ali] = await sor(db, 'select kod_tuz from isletme.sofor_bilgileri where kisi_id = $1', [KISI.Ali]);
  await sor(db, 'update isletme.sofor_bilgileri set kod_ozet = $2 where kisi_id = $1', [KISI.Ali, sha(ali.kod_tuz + '1234')]);
  assert.deepEqual(await servis(db, 'giris_dene', { p_ciftlik_kod: 'pilot', p_ad: 'Ali', p_kod: '1234', p_token_ozet: sha(YENI_TELEFON) }), { ok: true });
  for (const s of [...SEKMELER, 'Cihazlar']) arsiv[s] = (await servis(db, 'arsiv_oku', { p_ciftlik_kod: 'pilot', p_sekme: s })).satirlar;

  const y = g.gecisGeriDon_();
  assert.ok(y.ok, y.mesaj);
  assert.match(y.mesaj, /Ali: \d{4}\nCan: \d{4}|Can: \d{4}\nAli: \d{4}/);
  assert.ok(!y.mesaj.includes('Hakkı:'));
  assert.equal(oz.getProperty('KAYIT_YERI'), 'sheet');
  // Sheets bastaki tek tirnagi hucreye yazmaz (metin isareti); sahte Sheet yazar.
  for (const x of Object.values(o.sayfalar)) x.d.forEach((r) => r.forEach((h, i) => { if (typeof h === 'string') r[i] = h.replace(/^'/, ''); }));
  // Veritabani burada 'vt' birakilir: ayni islem iki yerde calisir ve butun ekranlar, sekmeler karsilastirilir.
  ort.makineler = ort.tarlalar = true;
  await adim('Hakkı', 'not_ekle', { is_id: 'IE-10', not: 'geri dönüşten sonra' }, { ok: true });
  await adim('Yonetici', 'tarla_duzenle', { tarla_id: 'T001', ad: 'Kuyu yeni' }, { ok: true });
});

test('geri donusten sonra yeniden gecis: yeni kayitlarla da fark yok', async () => {
  cagrilar = [];
  await servis(db, 'kayit_yeri_degistir', { p_ciftlik_kod: 'pilot', p_yer: 'sheet' });
  // Finans tarafi yeni tarlayi tanir (tetikleyici eklemisti).
  assert.equal((await sor(db, "select count(*)::int as n from public.tarlalar where ad = 'Yeni yer'"))[0].n, 1);
  assert.ok(g.gecisProvasi_().ok);
  await oynat();
  assert.deepEqual(await sor(db, 'select kisi_id from isletme.cihaz_oturumlari where token_ozet = $1', [sha('gizli-token-Hakkı')]), [{ kisi_id: KISI.Hakkı }]);
  // Gecisten sonra giris yapan telefon geri donuste Apps Script'te, yeni geciste veritabaninda taninir.
  assert.equal(d(g.tokenDogrula_(YENI_TELEFON)).ad, 'Ali');
  assert.deepEqual(await sor(db, 'select kisi_id from isletme.cihaz_oturumlari where token_ozet = $1', [sha(YENI_TELEFON)]), [{ kisi_id: KISI.Ali }]);
});
