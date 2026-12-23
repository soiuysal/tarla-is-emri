// Yonetici sekmelerinin itilmesi: hesaplanan (gune bagli) ve hassas sekmeler, ortak okuma bellegi (13-copy.md 13.2).
const test = require('node:test');
const assert = require('node:assert');
const { S, kur, yazilar, sekmeler, HESAPLI, HASSAS, IS_SEKMELERI, kopyayiEsitle, elle, isDuzenle, makineEkle, ayriCalisma } = require('./ayna-ortam');

test('servis_kaydet Servisler sekmesini ayna_hassas_yaz ile gonderir', () => {
  const o = makineEkle(kur());
  o.g.aynaEylemSonrasi_('servis_kaydet', { ok: true });
  assert.deepStrictEqual(sekmeler(o, 'ayna_hassas_yaz'), ['Servisler']);
  assert.deepStrictEqual(sekmeler(o), ['Makineler', 'Is_Makineleri'].concat(HESAPLI));
  const govde = yazilar(o, 'ayna_hassas_yaz')[0].govde;
  assert.strictEqual(govde.p_ciftlik_kod, 'pilot');
  assert.strictEqual(govde.p_satirlar[0].veri.telefon, '0500 000 00 00');
});

test('hassas sekme hicbir yoldan ayna_yaz ile gitmez', () => {
  const o = makineEkle(kur());
  const yollar = [() => o.g.kopyayiBastanKur(), () => o.g.kopyayiKur(), () => elle(o, 'Servisler'), () => elle(o, 'Tarlalar'),
    () => o.g.aynaEylemSonrasi_('tarla_guncelle', { ok: true }),
    () => { HASSAS.forEach((s) => { o.ozellik['ayna_kirli_' + s] = '1'; }); o.g.aynaKontrol(); },
    () => o.g.aynaGeceKarsilastir()]; // sahte kopya bos: hepsi fark, hepsi yeniden itilir
  yollar.forEach((yol, i) => {
    o.cagrilar.length = 0;
    yol();
    assert.deepStrictEqual(sekmeler(o).filter((s) => HASSAS.includes(s)), [], 'yol ' + i);
    const hassas = sekmeler(o, 'ayna_hassas_yaz');
    assert.ok(hassas.length && hassas.every((s) => HASSAS.includes(s)), 'yol ' + i);
  });
});

test('aynaIt_ sirasi: ham, hesaplanan, hassas; aynaTumSekmeler_ de oyle', () => {
  const o = kur();
  o.g.aynaIt_(['Tarla_Kadastro', 'Bakim_Durumlari', 'Tarlalar', 'Saat_Sorulari', 'Is_Emirleri']);
  assert.deepStrictEqual(o.cagrilar.map((c) => c.govde.p_sekme), ['Tarlalar', 'Is_Emirleri', 'Saat_Sorulari', 'Bakim_Durumlari', 'Tarla_Kadastro']);
  assert.deepStrictEqual(Array.from(o.g.aynaTumSekmeler_()), Object.keys(o.g.AYNA_SEKMELERI).concat(HESAPLI, HASSAS));
});

test('Bakim_Durumlari gitmezse yalniz o kirli: ret ya da hesap hatasi', () => {
  [(o) => { o.sunucu.sekmeCevap.Bakim_Durumlari = { ok: false, hata: 'satir_gecersiz' }; },
    (o) => { o.g.aynaBakimDurumlari_ = () => { throw new Error('hesap'); }; }].forEach((boz) => {
    const o = makineEkle(kur());
    boz(o);
    assert.strictEqual(o.g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'b1' }, S).ok, true);
    assert.deepStrictEqual(Object.keys(o.ozellik).filter((k) => k.startsWith('ayna_kirli_')), ['ayna_kirli_Bakim_Durumlari']);
    assert.deepStrictEqual(yazilar(o, 'ayna_kirli').map((c) => c.govde.p_kirli), [['Bakim_Durumlari']]);
    assert.strictEqual(o.g.AYNA_BELLEK_, null);
  });
});

test('gun degisince gunluk sekmeler ozet ayni olsa da itilir; ayni gun itilmez', () => {
  const o = kur(); // makine sekmesi yok: Bakim_Durumlari bos, ozeti gunle degismez
  o.g.kopyayiBastanKur();
  o.cagrilar.length = 0;
  o.g.aynaKontrol();
  assert.deepStrictEqual(sekmeler(o), []);
  o.ozellik.ayna_bakim_gun = '2000-01-01';
  o.g.aynaKontrol();
  assert.deepStrictEqual(sekmeler(o), ['Bakim_Durumlari']);
  assert.strictEqual(o.ozellik.ayna_bakim_gun, o.g.aynaIstanbulGunu_());
});

test('gunluk sekme satirlarin kuruldugu gunu saklar, itmenin bittigi gunu degil', () => {
  const o = kur();
  let gun = '2026-01-01';
  o.g.aynaIstanbulGunu_ = () => gun;
  o.g.aynaBakimDurumlari_ = () => { gun = '2026-01-02'; return []; }; // hesap sirasinda gece yarisi
  o.g.aynaIt_(['Bakim_Durumlari']);
  assert.strictEqual(o.ozellik.ayna_bakim_gun, '2026-01-01');
  o.cagrilar.length = 0;
  o.g.aynaKontrol();
  assert.ok(sekmeler(o).includes('Bakim_Durumlari'));
  assert.strictEqual(o.ozellik.ayna_bakim_gun, '2026-01-02');
});

test('elle duzenleme: kopyalanmayan makine sekmesi hesaplananlari iter', () => {
  const o = makineEkle(kur());
  const giden = (ad) => { o.cagrilar.length = 0; elle(o, ad); return o.cagrilar.map((c) => c.govde.p_sekme); };
  ['Saat_Okumalari', 'Bakim_Planlari', 'Bakim_Kayitlari', 'Bakim_Anlatimlari', 'Is_Hizlari'].forEach((ad) =>
    assert.deepStrictEqual(giden(ad), HESAPLI, ad));
  assert.deepStrictEqual(giden('Makine_Belgeleri'), []);
  assert.deepStrictEqual(giden('Servisler'), ['Servisler']);
  assert.deepStrictEqual(giden('Tarlalar'), ['Tarlalar', 'Is_Emirleri', 'Tarla_Kadastro']);
  assert.deepStrictEqual(giden('Makineler'), ['Makineler'].concat(HESAPLI));
  assert.deepStrictEqual(giden('Is_Emirleri'), ['Is_Emirleri'].concat(HESAPLI));
  assert.deepStrictEqual(giden('Is_Makineleri'), ['Is_Makineleri', 'Is_Emirleri'].concat(HESAPLI));
  assert.deepStrictEqual(giden('Ayarlar'), ['Ayarlar', 'Saat_Sorulari', 'Bakim_Durumlari']);
});

test('okuma zamani bellegin acilisi: paylasilan eski okuma yeni sayilmaz; kirli bildirimi ayni an', () => {
  const o = makineEkle(kur());
  o.sunucu.yavasMs = 1000; // her cagri saati 1 sn ilerletir
  o.sunucu.sekmeCevap.Bakim_Durumlari = { ok: false, hata: 'satir_gecersiz' };
  o.g.aynaIt_(IS_SEKMELERI);
  const zamanlar = yazilar(o, 'ayna_yaz').map((c) => c.govde.p_okuma_ms);
  assert.strictEqual(zamanlar.length, 5);
  assert.ok(zamanlar.every((z) => z === zamanlar[0]));
  assert.strictEqual(yazilar(o, 'ayna_kirli')[0].govde.p_okuma_ms, zamanlar[0]);
});

test('aynaKontrol ortak okur: her sekme en cok eski sayida okunur, bellek hatada da kapanir', () => {
  const o = makineEkle(kur());
  o.sekme('Kayitlar', [{ is_id: 'IE-0001', eylem: 'is_olustur', istemci_islem_id: 'x1' }]);
  const okunan = {};
  Object.keys(o.sayfalar).forEach((ad) => {
    const asil = o.sayfalar[ad].getRange;
    o.sayfalar[ad].getRange = function (...a) { okunan[ad] = (okunan[ad] || 0) + 1; return asil.apply(this, a); };
  });
  o.g.aynaKontrol();
  ['Tarlalar', 'Servisler', 'Saat_Okumalari', 'Bakim_Planlari', 'Is_Emirleri', 'Kayitlar'].forEach((ad) => assert.strictEqual(okunan[ad], 1, ad));
  ['Makineler', 'Ayarlar'].forEach((ad) => assert.ok(okunan[ad] <= 2, ad + ' ' + okunan[ad]));
  o.g.supabaseServisRpc_ = () => { throw new Error('ag'); };
  assert.throws(() => o.g.aynaKontrol(), /ag/);
  assert.strictEqual(o.g.AYNA_BELLEK_, null);
});

test('aynaKontrol makine hesaplarini ve Servisler\'i 15 dakikada bir okur; digerlerini her calismada', () => {
  const o = makineEkle(kur());
  o.g.aynaKontrol(); // ilk calisma hepsini okur
  const okunan = {};
  ['Saat_Okumalari', 'Bakim_Planlari', 'Bakim_Kayitlari', 'Servisler', 'Is_Emirleri', 'Tarlalar'].forEach((ad) => {
    const asil = o.sayfalar[ad].getRange;
    o.sayfalar[ad].getRange = function (...a) { okunan[ad] = (okunan[ad] || 0) + 1; return asil.apply(this, a); };
  });
  o.sayfalar.Saat_Okumalari.d[1][o.B.Saat_Okumalari.indexOf('saat')] = 150; // betikle yapilan degisiklik: itme tetiklenmez
  const calistir = (dk) => { o.saat.ek += dk * 60000; o.cagrilar.length = 0; o.g.aynaKontrol(); };
  [5, 5].forEach((dk) => {
    calistir(dk);
    assert.deepStrictEqual(sekmeler(o), []);
    assert.strictEqual(yazilar(o, 'ayna_nabiz').length, 1);
  });
  assert.deepStrictEqual(okunan, { Is_Emirleri: 2, Tarlalar: 2 });
  calistir(4.9); // tetikleyici birkac saniye erken
  assert.ok(sekmeler(o).includes('Makine_Saatleri'));
  calistir(5); // sayac yeniden basladi
  assert.strictEqual(okunan.Saat_Okumalari, 1);
});

test('denetci hesaplarin kaynagini degismis bulursa hesaplari ayni calismada iter', () => {
  const o = makineEkle(kur());
  const b = o.B.Is_Emirleri;
  o.sekme('Is_Makineleri', [{ is_id: 'IE-0002', sofor: 'Hakkı', traktor_id: 'M001' }]);
  o.sekme('Is_Hizlari', [{ is_turu: 'Sürüm', dekar_saat: 10 }]);
  const satir = o.sayfalar.Is_Emirleri.d.find((r) => r[b.indexOf('is_id')] === 'IE-0002');
  satir[b.indexOf('is_turu')] = 'Sürüm';
  satir[b.indexOf('tamamlanma_zamani')] = '2099-01-01T10:00:00';
  o.g.aynaKontrol();
  o.saat.ek += 5 * 60000; o.cagrilar.length = 0;
  satir[b.indexOf('alan_da')] = 40; // betik yazdi, itme tetiklenmedi
  o.g.aynaKontrol();
  assert.deepStrictEqual(sekmeler(o).slice(0, 1), ['Is_Emirleri']);
  assert.ok(sekmeler(o).includes('Makine_Saatleri'));
});

test('seyrek sekme kirliyse ya da gunu eskiyse sirasini beklemez', () => {
  const o = makineEkle(kur());
  o.g.aynaKontrol();
  const calistir = () => { o.saat.ek += 60000; o.cagrilar.length = 0; o.g.aynaKontrol(); };
  o.ozellik.ayna_kirli_Servisler = '1';
  calistir();
  assert.deepStrictEqual(sekmeler(o, 'ayna_hassas_yaz'), ['Servisler']);
  assert.deepStrictEqual(sekmeler(o), []);
  o.ozellik.ayna_bakim_gun = '2000-01-01';
  calistir();
  assert.deepStrictEqual(sekmeler(o), ['Bakim_Durumlari']);
});

test('gece karsilastirmasi yeni sekmeleri kapsar; ornek yalniz anahtar; dunun satirlari fark sayilmaz', () => {
  const o = makineEkle(kur());
  o.g.kopyayiBastanKur();
  kopyayiEsitle(o);
  assert.strictEqual(o.g.aynaGeceKarsilastir().fark, 0);
  const d = o.sayfalar.Senkron_Durumu.d;
  HESAPLI.concat(HASSAS).forEach((s) => assert.deepStrictEqual(d.filter((x) => x[1] === s).map((x) => x[2]), ['tamam'], s));
  o.sunucu.oku.Servisler[0].veri.telefon = '0500 999 99 99';
  o.g.aynaGeceKarsilastir();
  assert.deepStrictEqual(Array.from(d.filter((x) => x[1] === 'Servisler')[1].slice(2)), ['fark', 1, 'S001']);
  assert.ok(!/0500|Usta/.test(JSON.stringify(d) + JSON.stringify(o.postalar)));
  // Denetci bugun henuz itmemis: once itilir, sonra karsilastirilir.
  o.ozellik.ayna_bakim_gun = '2000-01-01';
  o.cagrilar.length = 0;
  o.g.aynaGeceKarsilastir();
  const bakim = o.cagrilar.filter((c) => c.govde.p_sekme === 'Bakim_Durumlari').map((c) => c.ad);
  assert.deepStrictEqual(bakim, ['ayna_yaz', 'ayna_oku']);
});

// Denetci (okuma ani T0) calisirken baska bir yazma gelir ve itmesi basarisiz olur: isareti silinmemeli.
function araGiris(yavas, tetikleyen, oncekiYazmaGider) {
  const o = makineEkle(kur());
  o.g.kopyayiBastanKur();
  o.sunucu.yavasMs = 10;
  o.ozellik['ayna_kirli_' + tetikleyen] = '1'; // denetci bu sekmeyi iter, kanca o anda calisir
  const yaz = (eylem, ek) => ayriCalisma(o, () =>
    o.g.yaziEylemi_(eylem, Object.assign({ is_id: 'IE-0001', istemci_islem_id: eylem }, ek), S));
  o.sunucu.kanca = (govde) => {
    if (govde.p_sekme !== tetikleyen) return;
    o.sunucu.kanca = null;
    if (oncekiYazmaGider) yaz('basla');
    Object.assign(o.sunucu, { kod: 500, yavasMs: yavas ? 6000 : 10 });
    assert.strictEqual(yaz('not_ekle', { not: 'yeni' }).ok, true);
    Object.assign(o.sunucu, { kod: 200, yavasMs: 10 });
  };
  o.g.aynaKontrol();
  return o;
}

[['A: denetcinin yuku eski sayilir', 'Tarlalar', true], ['B: denetcinin eski satirlari kabul edilir', 'Is_Emirleri', false]].forEach(([ad, tetikleyen, once]) => {
  test('denetci sirasinda konan kirli isareti silinmez, sonraki calismada temizlenir; ' + ad, () => {
    [true, false].forEach((yavas) => {
      const o = araGiris(yavas, tetikleyen, once);
      assert.ok(yazilar(o, 'ayna_nabiz').pop().govde.p_kirli.includes('Is_Emirleri'), 'yavas ' + yavas);
      o.cagrilar.length = 0;
      o.g.aynaKontrol();
      const giden = yazilar(o, 'ayna_yaz').filter((c) => c.govde.p_sekme === 'Is_Emirleri');
      assert.strictEqual(giden[0].govde.p_satirlar[0].veri.sofor_notu, 'yeni');
      assert.deepStrictEqual(yazilar(o, 'ayna_nabiz')[0].govde.p_kirli, []);
      assert.deepStrictEqual(Object.keys(o.ozellik).filter((k) => k.startsWith('ayna_kirli_')), []);
    });
  });
});

test('basarisiz itmenin kendi isareti sonraki basarili itmede silinir', () => {
  const o = makineEkle(kur());
  o.sunucu.kod = 500;
  o.sunucu.yavasMs = 10;
  o.g.aynaIt_(IS_SEKMELERI);
  assert.ok(Number(o.ozellik.ayna_kirli_Bakim_Durumlari) > 1);
  o.sunucu.kod = 200;
  o.g.aynaIt_(IS_SEKMELERI);
  assert.deepStrictEqual(Object.keys(o.ozellik).filter((k) => k.startsWith('ayna_kirli_')), []);
});

test('eski cevabi gunu saklamaz', () => {
  const o = kur();
  o.sunucu.sonOkuma.Bakim_Durumlari = Date.now() + 60000;
  assert.strictEqual(o.g.aynaIt_(['Bakim_Durumlari']).ok, true);
  assert.strictEqual(o.ozellik.ayna_bakim_gun, undefined);
});

test('zaten tamamlanmis iste basla ve yarim makineyi degistirir: hesaplanan sekmeler de gider', () => {
  const o = makineEkle(kur());
  const giden = (eylem, isId) => {
    o.cagrilar.length = 0;
    const s = o.g.yaziEylemi_(eylem, { is_id: isId, yuzde: 50, traktor_id: 'M001', istemci_islem_id: eylem + isId }, S);
    assert.strictEqual(s.zatenTamam, isId === 'IE-0002' ? true : undefined);
    return sekmeler(o);
  };
  ['basla', 'yarim'].forEach((eylem) => {
    assert.deepStrictEqual(giden(eylem, 'IE-0002'), IS_SEKMELERI);
    assert.deepStrictEqual(giden(eylem, 'IE-0001'), ['Is_Emirleri', 'Is_Makineleri', 'Saat_Sorulari']);
  });
});

test('ust uste binen iki yazma: digerinin eski satirlari kabul edilse de kopya kirli kalir, denetci temizler', () => {
  const o = makineEkle(kur());
  o.g.kopyayiBastanKur();
  o.sunucu.yavasMs = 10;
  o.sunucu.kanca = (govde) => { // A'nin itmesi yoldayken B yazar, B'nin itmesi basarisiz
    if (govde.p_sekme !== 'Is_Emirleri') return;
    o.sunucu.kanca = null;
    o.sunucu.kod = 500;
    ayriCalisma(o, () => o.g.yaziEylemi_('not_ekle', { is_id: 'IE-0001', not: 'yeni', istemci_islem_id: 'B' }, S));
    o.sunucu.kod = 200;
  };
  o.cagrilar.length = 0;
  assert.strictEqual(o.g.yaziEylemi_('basla', { is_id: 'IE-0001', istemci_islem_id: 'A' }, S).ok, true);
  assert.ok(o.sunucu.kirli.has('Is_Emirleri'));
  const son = yazilar(o, 'ayna_kirli').pop().govde;
  assert.deepStrictEqual(son.p_kirli.length, 1);
  assert.strictEqual(yazilar(o, 'ayna_nabiz').length, 0);
  o.g.aynaKontrol();
  assert.deepStrictEqual([...o.sunucu.kirli], []);
  assert.strictEqual(o.ozellik.ayna_kirli_Is_Emirleri, undefined);
  // Olagan yolda ek cagri yok.
  o.cagrilar.length = 0;
  o.g.yaziEylemi_('yarim', { is_id: 'IE-0001', yuzde: 50, istemci_islem_id: 'C' }, S);
  assert.deepStrictEqual(o.cagrilar.map((c) => c.ad), ['ayna_yaz', 'ayna_yaz', 'ayna_yaz']);
});

test('Is_Emirleri elle duzenleme: hesaplanan sekmeler yalniz tamamlanan isi etkileyebilecek degisiklikte gider', () => {
  const o = makineEkle(kur()); // satir 2: Yapilacak, satir 3: Tamamlandi
  const giden = (...a) => { o.cagrilar.length = 0; isDuzenle(o, ...a); return sekmeler(o); };
  const hepsi = ['Is_Emirleri'].concat(HESAPLI);
  assert.deepStrictEqual(giden(2, 'plan_notu'), ['Is_Emirleri']);
  assert.deepStrictEqual(giden(2, 'durum'), hepsi);
  assert.deepStrictEqual(giden(3, 'plan_notu'), hepsi);
  assert.deepStrictEqual(giden(2, 'plan_notu', 2, 1), hepsi);
  assert.deepStrictEqual(giden(2, 'plan_notu', 1, 2), hepsi);
  o.cagrilar.length = 0;
  elle(o, 'Is_Emirleri'); // aralik bilgisi yok
  assert.deepStrictEqual(sekmeler(o), hepsi);
});

test('korunan isaretin bildirimi atarsa itme yine basarili sayilir', () => {
  const o = kur();
  const asil = o.g.supabaseServisRpc_;
  let denendi = 0;
  o.g.supabaseServisRpc_ = (ad, p) => { if (ad === 'ayna_kirli') { denendi++; throw new Error('ag'); } return asil(ad, p); };
  o.ozellik.ayna_kirli_Girdiler = String(Date.now() + 60000);
  assert.strictEqual(o.g.aynaIt_(['Girdiler']).ok, true);
  assert.strictEqual(denendi, 1);
});
