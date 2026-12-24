// Goc 047: tahmini saat, saat sorusu ve bakim durumu SQL'de Apps Script ile ayni sonucu ayni sirada verir.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sor } from '../yardimci.mjs';
import { vtOrtam, aktar, d } from './isletme-ortam.mjs';

const { o, db } = await vtOrtam({ vt: false });
const [{ c: C }] = await sor(db, "select ciftlik_id as c from isletme.ciftlikler where kod = 'pilot'");
const BUGUN = o.gun(0);
const yakin = (a, b, ad) => assert.ok(Math.abs(a - b) < 1e-9, `${ad}: ${a} / ${b}`);

async function karsilastir(ad) {
  const js = d(o.g.bakimDurumlariHesapla_());
  const sql = await sor(db, `select makine_id, makine_ad, tur, plan_id, ad, durum, kalan_saat, kalan_gun, oncelik, coalesce(aralik_saat::text, '') as aralik_saat,
    coalesce(aralik_ay::text, '') as aralik_ay, bitis, kalan_dekar, coalesce(aralik_dekar::text, '') as aralik_dekar, anahtar
    from isletme.bakim_durumlari($1, $2) order by sira`, [C, BUGUN]);
  assert.deepEqual(sql.map((x) => x.anahtar), js.map((x) => x.anahtar), ad);
  js.forEach((x, i) => {
    yakin(sql[i].oncelik, x.oncelik, ad + ' ' + x.anahtar);
    delete x.oncelik; delete sql[i].oncelik;
    for (const k of ['aralik_saat', 'aralik_ay', 'aralik_dekar']) x[k] = String(x[k]);
    assert.deepEqual(sql[i], x, ad + ' ' + x.anahtar);
  });
  const okumalar = o.g.makineSatirlari_('Saat_Okumalari');
  const tahmin = d(o.g.tahminiSaatler_(okumalar));
  const sirala = (n) => Object.entries(n).sort(([a], [b]) => (a < b ? -1 : 1));
  assert.deepEqual(sirala(Object.fromEntries((await sor(db, 'select makine_id, saat from isletme.tahmini_saatler($1)', [C])).map((r) => [r.makine_id, r.saat]))), sirala(tahmin), ad);
  const soru = d(o.g.saatSorulari_(o.g.secilebilirMakineler_()));
  const sqlSoru = await sor(db, 'select makine_id, son_saat, son_saat_tarihi, bakima_kalan_saat from isletme.saat_sorulari($1, $2) order by sira', [C, BUGUN]);
  assert.deepEqual(sqlSoru.map(({ makine_id, ...s }) => { if (s.bakima_kalan_saat === null) delete s.bakima_kalan_saat; return [makine_id, s]; }), Object.entries(soru), ad);
  const saatler = o.g.makineSatirlari_('Makineler').map((m) => [m.makine_id, d(o.g.makineSaatBilgisi_(m, okumalar, tahmin, 'Europe/Istanbul'))]);
  assert.deepEqual((await sor(db, 'select makine_id, son_saat, son_saat_tarihi, tahmini_saat from isletme.makine_saatleri($1) order by sira', [C]))
    .map(({ makine_id, ...s }) => [makine_id, s]), saatler, ad);
  return { bakim: js, soru, tahmin };
}

test('elle kurulmus parkur: Apps Script ile ayni', async () => {
  const r = await karsilastir('parkur');
  assert.equal(r.bakim.length, 12);
  assert.ok(Object.keys(r.tahmin).length > 0);
});

test('ay sonu: 31 Ocak + 1 ay, subatin son gunu', async () => {
  const [r] = await sor(db, "select (isletme.ay_ekle('2027-01-31', 1))::text as a, (isletme.ay_ekle('2028-01-31', 1))::text as b, (isletme.ay_ekle('2027-11-30', 3))::text as c");
  assert.deepEqual(r, { a: '2027-02-28', b: '2028-02-29', c: '2028-02-29' });
  assert.deepEqual([o.g.ayEkle_('2027-01-31', 1), o.g.ayEkle_('2028-01-31', 1), o.g.ayEkle_('2027-11-30', 3)], Object.values(r));
});

// Sabit tohumlu uretec: her sayfada 20 makine. Esit zamanlar, gecersiz satirlar, bos/sifir araliklar, esik sinirlari bilerek sik.
function uretec(tohum) {
  let s = tohum;
  const r = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  const tam = (a, b) => a + Math.floor(r() * (b - a + 1));
  return { tam, sec: (l) => l[tam(0, l.length - 1)], olasi: (p) => r() < p };
}
function sayfaUret(tohum) {
  const { tam, sec, olasi } = uretec(tohum);
  const T = (n, saat = '00:00') => new o.GDate(o.gun(n) + 'T' + saat + ':00+03:00');
  const no = (h, i) => h + String(i).padStart(4, '0');
  const makineler = [], okumalar = [], planlar = [], kayitlar = [], isler = [], secim = [];
  for (let i = 1; i <= 20; i++) {
    const id = no('M', i), tur = sec(['Traktör', 'Traktör', 'Ekipman']);
    makineler.push({ makine_id: id, ad: 'Makine ' + i, tur, sayac: tur === 'Traktör' ? 'saat' : 'dekar', durum: sec(['Çalışıyor', 'Çalışıyor', 'Çalışıyor', 'Satıldı']),
      aktif: sec(['Evet', 'Evet', 'Evet', '', 'Hayır']), muayene_bitis: olasi(0.4) ? T(tam(-40, 60)) : '', sigorta_bitis: olasi(0.4) ? T(tam(-40, 60)) : '', garanti_bitis: olasi(0.4) ? T(tam(-40, 60)) : '' });
    let saat = tam(0, 900);
    for (let j = tam(0, 5); j > 0; j--) {
      okumalar.push({ okuma_id: no('O', okumalar.length + 1), makine_id: id, zaman: T(-tam(0, 90), sec(['08:00', '08:00', '17:30'])), saat: saat += tam(0, 120) / 2, gecersiz: olasi(0.15) ? 'Evet' : '' });
    }
    for (let j = tam(0, 3); j > 0; j--) {
      planlar.push({ plan_id: no('P', planlar.length + 1), makine_id: id, bakim_adi: 'Bakım ' + j, aralik_saat: sec(['', 0, 10, 50, 100, 250, 500]), aralik_ay: sec(['', '', 0, 1, 6, 12]),
        aralik_dekar: sec(['', '', 40, 400]), ilk_saat: sec(['', '', 50, 600]), onayli: olasi(0.85) ? 'Evet' : 'Hayır', aktif: sec(['Evet', 'Evet', '', 'Hayır']) });
      for (let n = tam(0, 3); n > 0; n--) {
        kayitlar.push({ kayit_id: no('K', kayitlar.length + 1), makine_id: id, tarih: T(-sec([3, 3, 20, 45, 200, 370])), saat: olasi(0.5) ? '' : tam(0, 1200),
          plan_idler: olasi(0.3) ? 'P9999,' + no('P', planlar.length) : no('P', planlar.length), gecersiz: olasi(0.2) ? 'Evet' : '' });
      }
    }
  }
  for (let i = 1; i <= 60; i++) {
    const id = no('IE-', i), durum = sec(['Tamamlandı', 'Tamamlandı', 'Tamamlandı', 'Yapılacak']);
    isler.push({ is_id: id, planlanan_tarih: T(-3), is_turu: sec(['Sürüm', 'İLAÇLAMA', 'Ekim']), alt_tur: sec(['', 'Pulluk']), alan_da: tam(0, 900) / 10, durum,
      tamamlanma_zamani: durum === 'Tamamlandı' ? T(-tam(0, 90), sec(['08:00', '12:15'])) : '' });
    for (const s of ['Hakkı', 'Ali'].slice(0, tam(0, 2))) secim.push({ is_id: id, sofor: s, traktor_id: no('M', tam(1, 20)), ekipman_id: olasi(0.5) ? no('M', tam(1, 20)) : '' });
  }
  o.sekme('Makineler', makineler); o.sekme('Saat_Okumalari', okumalar); o.sekme('Bakim_Planlari', planlar); o.sekme('Bakim_Kayitlari', kayitlar);
  o.sekme('Is_Emirleri', isler); o.sekme('Is_Makineleri', secim); o.sekme('Bakim_Anlatimlari', []); o.sekme('Kayitlar', []);
  o.sekme('Is_Hizlari', [{ is_turu: 'ilaçlama', alt_tur: '', dekar_saat: 35 }, { is_turu: 'Sürüm', alt_tur: 'pulluk', dekar_saat: '7,5' }, { is_turu: 'Sürüm', alt_tur: '', dekar_saat: 20 }]);
  o.sekme('Ayarlar', olasi(0.5) ? [] : [{ anahtar: 'yakin_esik_saat', deger: sec([0, 15, 80]) }, { anahtar: 'yakin_esik_gun', deger: '5' }, { anahtar: 'yakin_esik_dekar', deger: 'x' },
    { anahtar: 'saat_sor_saat', deger: 10 }, { anahtar: 'saat_sor_gun', deger: 30 }, { anahtar: 'yakin_sor_saat', deger: 60 }, { anahtar: 'yakin_sor_gun', deger: 2 }]);
}

test('600 uretilmis makine: Apps Script ile ayni', async () => {
  const gorulen = {};
  for (let t = 1; t <= 30; t++) {
    sayfaUret(t * 7919);
    const r = await aktar(db, o);
    assert.equal(r.ok, true, JSON.stringify(r));
    const k = await karsilastir('tohum ' + t);
    for (const x of k.bakim) { const g = x.tur + ' ' + x.durum; gorulen[g] = (gorulen[g] ?? 0) + 1; }
    gorulen.soru = (gorulen.soru ?? 0) + Object.values(k.soru).filter((s) => 'bakima_kalan_saat' in s).length;
  }
  for (const g of ['bakim geldi', 'bakim yaklasiyor', 'bakim sonra', 'bakim bilinmiyor', 'muayene geldi', 'garanti sonra', 'soru']) assert.ok(gorulen[g] > 2, g + ' ' + JSON.stringify(gorulen));
});

test('hesap cekirdegi oturumlara kapali', async () => {
  const acik = await sor(db, `select p.oid::regprocedure::text as f from pg_proc p where p.pronamespace = 'isletme'::regnamespace
    and p.proname in ('bakim_durumlari', 'tahmini_saatler', 'saat_sorulari', 'makine_saatleri', 'son_okumalar', 'dekar_kayitlari', 'ayar_sayi', 'ay_ekle')
    and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))`);
  assert.deepEqual(acik, []);
});
