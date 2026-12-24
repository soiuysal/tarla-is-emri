// Goc 048: yazma kapisi. Yetki, tek sefer isleme, es zamanli dokunus, Apps Script gecidi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sor, kullaniciOlarak } from '../yardimci.mjs';
import { yazmaOrtami, ISLEM } from './yazma-ortam.mjs';
import { servis, sha, KISI, AUTH } from './isletme-ortam.mjs';

const { o, db, oku, vt } = await yazmaOrtami();
const kayitSayisi = async () => (await sor(db, 'select count(*)::int as n from isletme.kayitlar'))[0].n;
const adina = (kim, eylem, p = {}) => servis(db, 'eylem_adina', { p_ciftlik_kod: 'pilot', p_token_ozet: kim.token ? sha(kim.token) : null, p_kisi: kim.kisi ?? null, p_eylem: eylem, p_params: p });

test('yetki: rol, oturum, bilinmeyen eylem, sheet ciftligi', async () => {
  const once = await kayitSayisi();
  assert.deepEqual(await vt('Hakkı', 'is_iptal', { is_id: 'IE-10' }), { ok: false, hata: 'yetkisiz' });
  assert.deepEqual(await vt('Yonetici', 'basla', { is_id: 'IE-10' }), { ok: false, hata: 'yetkisiz' });
  assert.deepEqual(await vt('Eski', 'basla', { is_id: 'IE-10' }), { ok: false, hata: 'yetkisiz' });
  assert.deepEqual(await vt('Hakkı', 'yok', {}), { ok: false, hata: 'bilinmeyen_eylem' });
  await assert.rejects(kullaniciOlarak(db, null, (x) => sor(x, "select api.yaz('basla', '{}')")), /permission denied/);
  await assert.rejects(kullaniciOlarak(db, AUTH.Yonetici, (x) => sor(x, "select api.eylem_adina('pilot', null, null, 'durum', '{}')")), /permission denied/);
  await assert.rejects(kullaniciOlarak(db, AUTH.Yonetici, (x) => sor(x, "select isletme.e_basla(null, null, '', '', '{}')")), /permission denied/);
  await servis(db, 'kayit_yeri_degistir', { p_ciftlik_kod: 'pilot', p_yer: 'sheet' });
  assert.deepEqual(await vt('Hakkı', 'basla', { is_id: 'IE-10' }), { ok: false, hata: 'kayit_yeri' });
  assert.deepEqual(await adina({ token: 'gizli-token-Ali' }, 'basla', { is_id: 'IE-10' }), { ok: false, hata: 'kayit_yeri' });
  await servis(db, 'kayit_yeri_degistir', { p_ciftlik_kod: 'pilot', p_yer: 'vt' });
  assert.equal(await kayitSayisi(), once);
});

test('iki sofor ayni anda bitirir: tek tamamlayan, digeri zatenTamam', async () => {
  const [a, b] = await Promise.all(['Ali', 'Hakkı'].map((ad) => vt(ad, 'tamamla', { is_id: 'IE-10', istemci_islem_id: ISLEM() })));
  assert.deepEqual([a.ok, b.ok, !!a.zatenTamam + !!b.zatenTamam], [true, true, 1]);
  const [{ n }] = await sor(db, "select count(*)::int as n from isletme.kayitlar where konu_id = 'IE-10' and eylem = 'tamamla'");
  assert.equal(n, 1);
  assert.deepEqual(await sor(db, "select hava_bekliyor from isletme.is_emirleri where is_id = 'IE-10'"), [{ hava_bekliyor: true }]);
});

test('ayni istek iki kapidan: bir kez yazilir, ikinci yanit birinciyle ayni + tekrar', async () => {
  const p = { is_id: 'IE-11', istemci_islem_id: ISLEM() };
  const ilk = await vt('Hakkı', 'basla', p);
  const once = await kayitSayisi();
  assert.deepEqual(await adina({ token: 'gizli-token-Hakkı' }, 'basla', p), { ...ilk, tekrar: true });
  assert.equal(await kayitSayisi(), once);
  const yeni = { planlanan_tarih: o.gun(1), is_turu: 'Ekim', tarla_idler: ['T001', 'T002'], istemci_islem_id: ISLEM() };
  assert.deepEqual(await adina({ kisi: KISI.Yonetici }, 'is_olustur', yeni), { ok: true, adet: 2 });
  assert.deepEqual(await vt('Yonetici', 'is_olustur', yeni), { ok: true, adet: 2, tekrar: true });
});

test('gecit: oturumu olmayan sofor da kendi adiyla yazar ve okur; kimlik istekten sonra kalmaz', async () => {
  await sor(db, 'update isletme.kisiler set auth_kullanici_id = null where kisi_id = $1', [KISI.Ali]);
  const p = { is_id: 'IE-13', istemci_islem_id: ISLEM(), istemci_zamani: Date.now() - 7200000 };
  assert.deepEqual(await adina({ token: 'gizli-token-Ali' }, 'basla', p), { ok: true });
  const [k] = await sor(db, "select sofor, kisi_id from isletme.kayitlar where konu_id = 'IE-13' order by kayit_no desc limit 1");
  assert.deepEqual(k, { sofor: 'Ali', kisi_id: KISI.Ali });
  const [i] = await sor(db, "select extract(epoch from now() - baslama_zamani)::int as sn from isletme.is_emirleri where is_id = 'IE-13'");
  assert.ok(Math.abs(i.sn - 7200) < 10, 'dokunma ani yazilir');
  const durum = await adina({ token: 'gizli-token-Ali' }, 'durum');
  assert.deepEqual([durum.ok, durum.kullanici_adi, 'sheet_url' in durum], [true, 'Ali', false]);
  assert.equal((await adina({ kisi: KISI.Yonetici }, 'makine_listesi')).ok, true);
  assert.deepEqual(await adina({ token: 'gizli-token-Ali' }, 'makine_listesi'), { ok: false, hata: 'yetkisiz' });
  assert.equal((await sor(db, "select coalesce(current_setting('isletme.adina', true), '') as a"))[0].a, '');
  for (const kim of [{ token: 'yanlis' }, {}, { kisi: AUTH.Ali }, { kisi: KISI.Eski }, { token: 'gizli-token-Eski' }]) assert.deepEqual(await adina(kim, 'durum'), { ok: false, hata: 'yetkisiz' }, JSON.stringify(kim));
  await sor(db, 'update isletme.uyelikler set aktif = false where kisi_id = $1', [KISI.Ali]);
  assert.deepEqual(await adina({ token: 'gizli-token-Ali' }, 'tamamla', { is_id: 'IE-13' }), { ok: false, hata: 'yetkisiz' });
  await sor(db, 'update isletme.uyelikler set aktif = true where kisi_id = $1', [KISI.Ali]);
  await sor(db, 'update isletme.kisiler set auth_kullanici_id = $2 where kisi_id = $1', [KISI.Ali, AUTH.Ali]);
});

test('kimlik degiskenini yalniz gecit yazar', async () => {
  const f = await sor(db, "select p.oid::regprocedure::text as f, p.prosrc as govde from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('api', 'isletme', 'public') and p.prosrc ~ 'set_config|set local'");
  const adlar = f.map((r) => [r.f, [...r.govde.matchAll(/set_config\(\s*([^,]+),/g)].map((m) => m[1])]);
  assert.ok(f.length > 0 && !f.some((r) => /set local/i.test(r.govde)));
  for (const [ad, degiskenler] of adlar) for (const x of degiskenler) {
    assert.match(x, /^'[a-z_.]+'$/, ad + ' degisken adi sabit olmali');
    assert.equal(x === "'isletme.adina'", ad === 'api.eylem_adina(text,text,uuid,text,jsonb)', ad + ' ' + x);
  }
});

test('formul gibi metin oldugu gibi saklanir; bozuk istek hicbir sey yazmaz', async () => {
  assert.equal((await vt('Yonetici', 'is_guncelle', { is_id: 'IE-15', plan_notu: '=A1', istemci_islem_id: ISLEM() })).atlanan, 1);
  const r = await vt('Yonetici', 'is_olustur', { planlanan_tarih: o.gun(1), is_turu: 'Ekim', plan_notu: '=1+1', tarla_idler: ['T002'], istemci_islem_id: ISLEM() });
  assert.equal(r.ok, true);
  assert.deepEqual(await sor(db, 'select plan_notu from isletme.is_emirleri order by sira desc limit 1'), [{ plan_notu: '=1+1' }]);
  for (const p of [null, '[]', '"x"']) {
    const y = await oku('Hakkı', 'yaz($1, $2)', ['basla', p]);
    assert.equal(y.ok, false, String(p));
  }
  const once = await kayitSayisi();
  await db.exec("create function pg_temp.patla() returns trigger language plpgsql as $$ begin raise exception 'gizli ayrinti'; end $$; create trigger patla before insert on isletme.kayitlar for each row execute function pg_temp.patla()");
  assert.deepEqual(await vt('Ali', 'basla', { is_id: 'IE-9', istemci_islem_id: ISLEM() }).catch((e) => e.message), await vt('Hakkı', 'basla', { is_id: 'IE-9', istemci_islem_id: ISLEM() }));
  await db.exec('drop trigger patla on isletme.kayitlar');
  assert.equal(await kayitSayisi(), once);
  assert.deepEqual(await sor(db, "select durum from isletme.is_emirleri where is_id = 'IE-9'"), [{ durum: 'İptal' }]);
});

test('gecersiz konum yazilmaz; gecmis tutulmaz', async () => {
  for (const p of [{}, { enlem: 'x', boylam: 1 }, { enlem: 95, boylam: 26 }, { enlem: null, boylam: null }]) assert.deepEqual(await vt('Ali', 'konum', p), { ok: false, hata: 'konum_gecersiz' }, JSON.stringify(p));
  for (const e of [40.1, 40.2]) assert.deepEqual(await vt('Ali', 'konum', { enlem: e, boylam: 26.1 }), { ok: true });
  assert.deepEqual(await sor(db, 'select enlem from isletme.konumlar where kisi_id = $1', [KISI.Ali]), [{ enlem: 40.2 }]);
});

// Asistanin onay karti: baska bir fonksiyon, yoneticinin oturumuyla, tek islemde birden cok kez cagirir.
test('yaz baska bir fonksiyonun icinden tek islemde birden cok kez cagrilir; hata firlatilirsa hepsi geri alinir', async () => {
  await db.exec(`create function api.deneme_kart(p jsonb, p_hepsi boolean) returns jsonb language plpgsql security definer set search_path = isletme, pg_temp as $$
    declare e jsonb; y jsonb; r jsonb := '[]';
    begin
      for e in select * from jsonb_array_elements(p) loop
        y := api.yaz(e ->> 'eylem', e -> 'params'); r := r || y;
        if p_hepsi and not (y ->> 'ok')::boolean then raise exception 'kart_uygulanamadi'; end if;
      end loop;
      return r;
    end $$; grant execute on function api.deneme_kart(jsonb, boolean) to authenticated`);
  const kart = (adimlar, hepsi) => oku('Yonetici', 'deneme_kart($1, $2)', [JSON.stringify(adimlar), hepsi]);
  const yeni = () => ({ eylem: 'is_olustur', params: { planlanan_tarih: o.gun(1), is_turu: 'Ekim', tarla_idler: ['T002'], istemci_islem_id: ISLEM() } });
  const say = async () => (await sor(db, 'select count(*)::int as n from isletme.is_emirleri'))[0].n;
  const once = await say(), iki = [yeni(), yeni()];
  assert.deepEqual((await kart(iki, true)).map((y) => y.ok), [true, true]);
  assert.equal(await say(), once + 2);
  assert.deepEqual((await kart(iki, true)).map((y) => y.tekrar), [true, true]);
  // Mantik hatasi firlatilmaz: donen `ok` denetlenmezse onceki adimlar kalir, firlatilirsa hepsi geri alinir.
  const bozuk = { eylem: 'is_olustur', params: { istemci_islem_id: ISLEM() } };
  await assert.rejects(kart([yeni(), bozuk], true), /kart_uygulanamadi/);
  assert.equal(await say(), once + 2);
  assert.deepEqual((await kart([yeni(), bozuk], false)).map((y) => y.ok), [true, false]);
  assert.equal(await say(), once + 3);
  await db.exec('drop function api.deneme_kart(jsonb, boolean)');
});
