// Sofor girisi veritabaninda (01 §1.7): deneme sinirlari, cihaz anahtari, kodun hicbir yere sizmamasi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sor, kullaniciOlarak } from '../yardimci.mjs';
import { yazmaOrtami, ISLEM } from './yazma-ortam.mjs';
import { servis, sha, AUTH, KISI } from './isletme-ortam.mjs';

const { db, vt } = await yazmaOrtami({ sheetHazirla: (o) => {
  const [b, ...s] = o.sayfalar.Soforler.d;
  s.forEach((r) => { r[b.indexOf('kod')] = r[0] === 'Hakkı' ? '0427' : r[0] === 'Ali' ? 427 : r[0] === 'Eski' ? '1111' : ''; });
} });
const gorulen = {}; // her giriste yeni cihaz anahtari: ilki 'yeni-cihaz-Ad'
const gir = (ad, kod, token = 'yeni-cihaz-' + ad + ((gorulen[ad] = (gorulen[ad] ?? 0) + 1) > 1 ? gorulen[ad] : '')) => servis(db, 'giris_dene', { p_ciftlik_kod: 'pilot', p_ad: ad, p_kod: kod, p_token_ozet: sha(token) });
const kim = (token) => servis(db, 'eylem_adina', { p_ciftlik_kod: 'pilot', p_token_ozet: sha(token), p_kisi: null, p_eylem: 'durum', p_params: {} });
const YANLIS = { ok: false, hata: 'kod_yanlis' };

test('dogru kod cihazi tanitir; bastaki sifir ve sayi hucresi', async () => {
  assert.deepEqual(await gir('Hakkı', '0427'), { ok: true });
  assert.equal((await kim('yeni-cihaz-Hakkı')).kullanici_adi, 'Hakkı');
  assert.equal((await kim('gizli-token-Hakkı')).kullanici_adi, 'Hakkı', 'eski telefon acik kalir');
  assert.deepEqual(await gir('Ali', '0427'), { ok: true });
  assert.deepEqual(await gir('Ali', '427'), YANLIS);
});

test('kodu olmayan, pasif ve bilinmeyen ad; eksik parametre', async () => {
  for (const [ad, kod] of [['Veli', '0000'], ['Eski', '1111'], ['Yok', '0427'], ['Iso', '0000']]) assert.deepEqual(await gir(ad, kod), YANLIS, ad);
  for (const [ad, kod] of [['', '1'], ['Ali', ''], [null, null]]) assert.deepEqual(await gir(ad, kod), { ok: false, hata: 'eksik_parametre' });
  assert.equal((await sor(db, 'select count(*)::int n from isletme.cihaz_oturumlari where token_ozet = $1', [sha('yeni-cihaz-Yok')]))[0].n, 0);
});

test('5 yanlis: 60 saniye kilit; gunde 20 yanlis: ertesi gune kadar', async () => {
  for (let i = 0; i < 5; i++) assert.deepEqual(await gir('Hakkı', '9999'), YANLIS);
  const k = await gir('Hakkı', '0427');
  assert.deepEqual([k.ok, k.hata, k.kalan_saniye > 50 && k.kalan_saniye <= 60], [false, 'kilitli', true]);
  await sor(db, "update isletme.sofor_bilgileri set kilit_bitis = now() - interval '1 second' where kisi_id = $1", [KISI.Hakkı]);
  assert.deepEqual(await gir('Hakkı', '0427'), { ok: true });
  await sor(db, 'update isletme.sofor_bilgileri set gunluk_yanlis = 19 where kisi_id = $1', [KISI.Hakkı]);
  assert.deepEqual(await gir('Hakkı', '9999'), YANLIS);
  assert.deepEqual(await gir('Hakkı', '0427'), { ok: false, hata: 'gunluk_sinir' });
  await sor(db, 'update isletme.sofor_bilgileri set gun = gun - 1 where kisi_id = $1', [KISI.Hakkı]);
  assert.deepEqual(await gir('Hakkı', '0427'), { ok: true });
});

// Ali'nin ilk yanlisi ilk testte: 5. yanlis burada.
test('ayar_kod ayni sinira tabi; yenilenen kod sinirlari sifirlar ve acik telefonu kapatmaz', async () => {
  for (let i = 0; i < 4; i++) assert.deepEqual(await vt('Ali', 'ayar_kod', { eski_kod: '1', yeni_kod: '1234', istemci_islem_id: ISLEM() }), YANLIS);
  assert.equal((await gir('Ali', '0427')).hata, 'kilitli');
  const id = ISLEM(), y = await vt('Yonetici', 'sofor_kod_yenile', { ad: 'Ali', istemci_islem_id: id });
  assert.deepEqual(await vt('Yonetici', 'sofor_kod_yenile', { ad: 'Ali', istemci_islem_id: id }), { ok: true, tekrar: true });
  assert.deepEqual(await gir('Ali', y.kod), { ok: true });
  assert.equal((await kim('gizli-token-Ali')).ok, true);
  const yeni = await vt('Yonetici', 'sofor_ekle', { ad: 'Cem', istemci_islem_id: ISLEM() });
  assert.deepEqual(await gir('Cem', yeni.kod), { ok: true });
  assert.equal((await kim('yeni-cihaz-Cem')).kullanici_adi, 'Cem');
  // Kodlar ne kayitta, ne saklanan yanitta, ne tabloda acik durur.
  const metin = JSON.stringify([await sor(db, 'select yanit from isletme.islemler'), await sor(db, "select deger, konu_id from isletme.kayitlar where eylem like 'sofor_%' or eylem like 'ayar_%'"),
    await sor(db, 'select kod_ozet = kod_tuz as acik from isletme.sofor_bilgileri')]);
  for (const kod of [y.kod, yeni.kod]) assert.ok(!metin.includes(`"${kod}"`));
});

test('pasif yapilan sofor hemen disarida; geri alinabilir', async () => {
  assert.deepEqual(await vt('Yonetici', 'sofor_guncelle', { ad: 'Cem', aktif: 'Hayır', istemci_islem_id: ISLEM() }), { ok: true });
  assert.equal((await kim('yeni-cihaz-Cem')).hata, 'yetkisiz');
  assert.deepEqual(await vt('Yonetici', 'sofor_guncelle', { ad: 'Cem', aktif: 'Evet', istemci_islem_id: ISLEM() }), { ok: true });
  assert.equal((await kim('yeni-cihaz-Cem')).ok, true);
});

test('profiller: yalniz etkin soforlerin adi ve fotografi; yalniz servis anahtari', async () => {
  const r = await servis(db, 'profiller', { p_ciftlik_kod: 'pilot' });
  assert.deepEqual(r.profiller.map((p) => p.ad), ['Veli', 'Hakkı', 'Ali', 'Cem']);
  for (const p of r.profiller) assert.ok(Object.keys(p).every((k) => ['ad', 'foto'].includes(k)));
  for (const cagri of ["api.profiller('pilot')", "api.giris_dene('pilot', 'Ali', '1', 'x')"]) await assert.rejects(kullaniciOlarak(db, AUTH.Yonetici, (x) => sor(x, 'select ' + cagri)), /permission denied/);
  await servis(db, 'kayit_yeri_degistir', { p_ciftlik_kod: 'pilot', p_yer: 'sheet' });
  assert.deepEqual(await gir('Ali', '0427'), { ok: false, hata: 'kayit_yeri' });
});
