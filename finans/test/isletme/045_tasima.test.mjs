// Goc 045: Sheet -> yeni tablolar. Sorunlu tek hucre varsa hicbir sey yazilmaz; geri donus okumasi sekmeyi aynen verir.
import test from 'node:test';
import assert from 'node:assert/strict';
import { yeniVeritabani, sor } from '../yardimci.mjs';
import { temizSheet, finansKur, aktar, servis, hamSatirlar, sha, d, SEKMELER, KISI } from './isletme-ortam.mjs';

const o = temizSheet();
const db = await yeniVeritabani();
await finansKur(db, o);
const satirSayisi = (s) => o.sayfalar[s].d.length - 1;
const TABLO = { Tarlalar: 'tarlalar', Is_Emirleri: 'is_emirleri', Makineler: 'makineler', Servisler: 'servisler', Saat_Okumalari: 'saat_okumalari',
  Bakim_Planlari: 'bakim_planlari', Bakim_Kayitlari: 'bakim_kayitlari', Bakim_Anlatimlari: 'bakim_anlatimlari', Is_Makineleri: 'is_makineleri',
  Kayitlar: 'kayitlar', Ayarlar: 'ayarlar', Konumlar: 'konumlar', Is_Hizlari: 'is_hizlari', Soforler: 'sofor_bilgileri' };
const toplam = async () => (await sor(db, Object.values(TABLO).map((t) => `select '${t}' as t, count(*)::int as n from isletme.${t}`).join(' union all ')));

test('temiz sekmeler eksiksiz aktarilir; ikinci aktarma ayni sonucu verir', async () => {
  const r = await aktar(db, o);
  assert.equal(r.ok, true, JSON.stringify(r));
  for (const [s, t] of Object.entries(TABLO)) assert.equal(r.sayilar[t], satirSayisi(s), s);
  assert.equal(r.sayilar.is_turleri, 3); // İlaçlama iki kez yazili: son satir
  const oku = () => sor(db, "select to_jsonb(i) - 'son_guncelleme' as i from isletme.is_emirleri i order by is_id");
  const ilk = await oku();
  assert.equal((await aktar(db, o)).ok, true);
  assert.deepEqual(await oku(), ilk);
});

test('alanlar dogru yere dogru turde gider', async () => {
  const [i] = await sor(db, `select tarla_id, tarla_adi, durum, baslayanlar, su_lt_da::float8 as su, hava, planlanan_tarih::text as gun,
      isletme.z_an(tamamlanma_zamani) as bitis, tamamlama_kaynagi, baslama_kaynagi, hava_bekliyor from isletme.is_emirleri where is_id = 'IE-14'`);
  assert.deepEqual(i, { tarla_id: 'T001', tarla_adi: 'Kuyu Başı', durum: 'Tamamlandı', baslayanlar: ['Hakkı', 'Ali'], su: 20.5,
    hava: { durum: 'Açık', sicaklik_c: 12.3, nem_yuzde: 60 }, gun: o.gun(-1), bitis: o.gun(-1) + 'T16:00:00', tamamlama_kaynagi: 'yonetici', baslama_kaynagi: 'sofor', hava_bekliyor: false });
  assert.deepEqual(await sor(db, "select tarla_id, grup_id from isletme.is_emirleri where is_id in ('IE-11', 'IE-10') order by is_id"),
    [{ tarla_id: 'T001', grup_id: 'G1' }, { tarla_id: 'T001', grup_id: '' }]); // IE-11: kodu yok, adindan bulundu
  assert.deepEqual(await sor(db, "select girdi_adi, doz::float8 as doz from isletme.is_girdileri where is_id = 'IE-10' order by sira"),
    [{ girdi_adi: 'Üre', doz: 20 }, { girdi_adi: 'İlaç', doz: 0.15 }]);
  const [s] = await sor(db, "select telefon, sofor_gorebilir, kisiler from isletme.servisler where servis_id = 'S002'");
  assert.deepEqual(s, { telefon: '0500 000 00 00', sofor_gorebilir: true, kisiler: [{ ad: 'Ayşe', telefon: '0500 000 00 01', rol: 'muhasebe' }, { ad: 'Mehmet', telefon: '', rol: 'usta' }] });
});

test('islenmis istekler taninir; giris anahtari ve kod yalniz ozet olarak durur', async () => {
  assert.deepEqual(await sor(db, "select islem_id, yanit from isletme.islemler"), [{ islem_id: 'G1', yanit: { ok: true } }]);
  assert.deepEqual(await sor(db, 'select kisi_id from isletme.cihaz_oturumlari where token_ozet = $1', [sha('gizli-token-Ali')]), [{ kisi_id: KISI.Ali }]);
  const [{ h }] = await sor(db, `select (select string_agg(to_jsonb(x)::text, '') from isletme.sofor_bilgileri x) || (select string_agg(to_jsonb(x)::text, '') from isletme.cihaz_oturumlari x)
    || (select string_agg(veri::text, '') from isletme.tasima_ham where sekme = 'Soforler') as h`);
  assert.ok(!h.includes('gizli-token') && !h.includes('1234'));
  const r = await servis(db, 'tasima_yaz', { p_ciftlik_kod: 'pilot', p_sekme: 'Soforler', p_satirlar: [{ satir: 2, veri: { ad: 'X', kod: '1111' } }] });
  assert.deepEqual(r, { ok: false, hata: 'satir_gecersiz' });
});

test('geri donus okumasi her sekmeyi Sheet satirlariyla ayni verir (token ve kod haric)', async () => {
  const sade = (v) => (v === null || v === undefined || v === 'Hayır' ? '' : /^\d{4}-\d\d-\d\dT.*Z$/.test(v) ? new Date(v).getTime() : v);
  const an = (v) => (/^\d{4}-\d\d-\d\d$/.test(v) ? Date.parse(v + 'T00:00:00+03:00') : /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(v) ? Date.parse(v + '+03:00') : sade(v));
  for (const s of SEKMELER.filter((x) => !['Is_Turleri', 'Konumlar'].includes(x))) {
    const r = await servis(db, 'arsiv_oku', { p_ciftlik_kod: 'pilot', p_sekme: s });
    assert.equal(r.ok, true, s);
    const sirala = (l) => (['Ayarlar', 'Is_Hizlari', 'Bakim_Anlatimlari'].includes(s) ? [...l].sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)) : l);
    const beklenen = hamSatirlar(o, s).map((x) => x.veri);
    assert.equal(r.satirlar.length, beklenen.length, s);
    const ortak = (x, y) => Object.fromEntries(Object.keys(x).filter((k) => !/^(kod_|token|link|toplam_ozet|son_guncelleme|ada$|parsel$|geometri|_)/.test(k)).map((k) => {
      let v = an(y[k]);
      if (k === 'kisiler') v = String(v).replace(/\n\n/g, '\n');
      if (typeof v === 'string') v = v.replace(/^'/, '').replace(',', k === 'su_lt_da' ? '.' : ',');
      return [k, String(typeof v === 'number' ? Math.floor(v * 100) / 100 : v)];
    }));
    const tam = (l, kaynak) => sirala(l.map((x, i) => ortak(kaynak[i] ?? x, x)));
    const a = tam(beklenen, beklenen), b = tam(r.satirlar, beklenen);
    // Bos birakilmis onay/aktif ve durum hucreleri varsayilaniyla doner.
    a.forEach((x, i) => Object.keys(x).forEach((k) => { if (x[k] === '' && ['aktif', 'durum', 'tarla_id', 'zaman'].includes(k)) x[k] = b[i][k]; if (k === 'tarih' || k === 'zaman') { x[k] = x[k].slice(0, 9); b[i][k] = b[i][k].slice(0, 9); } }));
    assert.deepEqual(b, a, s);
  }
  assert.deepEqual(await servis(db, 'arsiv_oku', { p_ciftlik_kod: 'pilot', p_sekme: 'Girdiler' }), { ok: false, hata: 'bilinmeyen_sekme' });
});

// Her bozuk hucre turu: sorun yeriyle bildirilir, mevcut satirlara dokunulmaz, deger yanita girmez.
const BOZUK = [
  ['Is_Emirleri', 2, 'planlanan_tarih', 'haftaya', 'gun_degil'], ['Is_Emirleri', 2, 'doz_1', '10-12', 'sayi_degil'],
  ['Is_Emirleri', 2, 'alan_da', '1.250,5', 'sayi_degil'], ['Is_Emirleri', 2, 'tamamlanma_zamani', 'sabah', 'an_degil'],
  ['Is_Emirleri', 2, 'durum', 'Bitti', 'secim_degil'], ['Is_Emirleri', 2, 'is_id', '', 'bos'], ['Is_Emirleri', 3, 'is_id', 'IE-10', 'tekrar'],
  ['Is_Emirleri', 2, 'tarla_id', 'T999', 'karsiligi_yok'], ['Is_Emirleri', 4, 'tarla', 'Olmayan', 'karsiligi_yok'],
  ['Is_Emirleri', 2, 'ilerleme_yuzde', 130, 'aralik_disi'], ['Is_Emirleri', 2, 'doz_1', -1, 'eksi'],
  ['Tarlalar', 3, 'ad', 'KUYU BAŞI', 'tekrar'], ['Tarlalar', 2, 'geometri', '{bozuk', 'json_degil'], ['Tarlalar', 2, 'aktif', 'evet', 'secim_degil'],
  ['Tarlalar', 3, 'tarla_id', 'T777', 'finansta_yok'], ['Soforler', 2, 'kisi_id', 'x', 'kimlik_degil'], ['Soforler', 3, 'ad', 'veli', 'tekrar'],
  ['Makineler', 2, 'tur', 'Kamyon', 'secim_degil'], ['Makineler', 2, 'servis_id', 'S999', 'karsiligi_yok'], ['Saat_Okumalari', 2, 'makine_id', 'M999', 'karsiligi_yok'],
  ['Is_Hizlari', 2, 'dekar_saat', 0, 'sifir'], ['Konumlar', 2, 'sofor', 'Bilinmeyen', 'karsiligi_yok'], ['Kayitlar', 2, 'zaman', '', 'bos'],
];
test('bozuk hucre: yeri ve kodu bildirilir, hicbir sey yazilmaz', async () => {
  const once = await toplam();
  for (const [sekme, satir, sutun, deger, kod] of BOZUK) {
    const ham = hamSatirlar(o, sekme);
    ham.find((x) => x.satir === satir).veri[sutun] = deger;
    await servis(db, 'tasima_yaz', { p_ciftlik_kod: 'pilot', p_sekme: sekme, p_satirlar: ham });
    const r = await servis(db, 'tasima_uygula', { p_ciftlik_kod: 'pilot' });
    const ad = `${sekme} ${sutun} ${deger}`;
    assert.deepEqual([r.ok, r.hata], [false, 'sorun_var'], ad);
    assert.ok(r.sorunlar.some((s) => s.sekme === sekme && s.satir === satir && s.sutun === sutun && s.kod === kod), ad + ' ' + JSON.stringify(r.sorunlar));
    if (String(deger).length > 3) assert.ok(!JSON.stringify(r).includes(String(deger)), ad);
    assert.deepEqual(await toplam(), once, ad);
    await servis(db, 'tasima_yaz', { p_ciftlik_kod: 'pilot', p_sekme: sekme, p_satirlar: hamSatirlar(o, sekme) });
  }
  assert.equal((await servis(db, 'tasima_uygula', { p_ciftlik_kod: 'pilot' })).ok, true);
});

test('ciftlik veritabanina gecmisse aktarma calismaz; anahtar yalniz iki deger alir', async () => {
  const degistir = (yer) => servis(db, 'kayit_yeri_degistir', { p_ciftlik_kod: 'pilot', p_yer: yer });
  assert.deepEqual(await degistir('gecis'), { ok: false, hata: 'yer_gecersiz' });
  assert.deepEqual(await degistir('vt'), { ok: true, kayit_yeri: 'vt' });
  assert.deepEqual(await aktarDene(), { ok: false, hata: 'kayit_yeri' });
  assert.deepEqual(await servis(db, 'tasima_uygula', { p_ciftlik_kod: 'pilot' }), { ok: false, hata: 'kayit_yeri' });
  assert.deepEqual(await degistir('sheet'), { ok: true, kayit_yeri: 'sheet' });
});
const aktarDene = () => servis(db, 'tasima_yaz', { p_ciftlik_kod: 'pilot', p_sekme: 'Ayarlar', p_satirlar: d([]) });

test('hicbiri oturumlara acik degil', async () => {
  const acik = await sor(db, `select p.oid::regprocedure::text as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'api' and p.proname ~ '^(tasima|arsiv|kayit_yeri)' or n.nspname = 'isletme' and p.proname ~ '^(h_|z_|tasima|is_izi)')
      and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))`);
  assert.deepEqual(acik, []);
});
