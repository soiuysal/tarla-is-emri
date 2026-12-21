// Ayna itmesi: yazma sonrasi, denetci, gece karsilastirmasi, tetikleyiciler. Ag sahte UrlFetchApp ile.
const test = require('node:test');
const assert = require('node:assert');
const { ANAHTAR, S, kur, yazilar, sekmeler, IS_SEKMELERI, kopyayiEsitle } = require('./ayna-ortam');

test('yazma sonrasi eslenen sekmeler kilit disinda itilir; yanit itme kapaliyken ayniyla ayni', () => {
  const a = kur();
  const sonA = a.g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'x1' }, S);
  assert.deepStrictEqual(sekmeler(a), IS_SEKMELERI);
  const c = yazilar(a, 'ayna_yaz')[0];
  assert.strictEqual(c.govde.p_ciftlik_kod, 'pilot');
  assert.ok(c.govde.p_okuma_ms > 0 && Array.isArray(c.govde.p_satirlar));
  assert.ok(c.url.endsWith('/rest/v1/rpc/ayna_yaz'));
  assert.strictEqual(c.secenek.headers['Content-Profile'], 'api');
  // itme calisirken kilit bos olmali: kilit birakildiktan sonra
  assert.strictEqual(a.olaylar.lastIndexOf('birak') >= 0, true);

  const b = kur({ ayarli: false });
  const sonB = b.g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'x1' }, S);
  assert.strictEqual(yazilar(b, 'ayna_yaz').length, 0);
  assert.strictEqual(JSON.stringify(sonA), JSON.stringify(sonB));
  // bilinmeyen eylem / tekrar: itme yok
  const n = a.cagrilar.length;
  a.g.aynaEylemSonrasi_('bilinmeyen', { ok: true });
  a.g.aynaEylemSonrasi_('tamamla', { ok: true, tekrar: true });
  a.g.aynaEylemSonrasi_('tamamla', { ok: false });
  assert.strictEqual(a.cagrilar.length, n);
});

test('itme basarisiz: yazma bozulmaz, sekme kirli; sonraki denetci yeniden dener ve temizler', () => {
  const o = kur();
  o.sunucu.kod = 500;
  const sonuc = o.g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'x2' }, S);
  assert.strictEqual(sonuc.ok, true);
  assert.strictEqual(o.ozellik.ayna_kirli_Is_Emirleri, '1');
  o.sunucu.kod = 200;
  o.g.aynaKontrol();
  assert.strictEqual(o.ozellik.ayna_kirli_Is_Emirleri, undefined);
  const nabiz = yazilar(o, 'ayna_nabiz').pop();
  assert.deepStrictEqual(nabiz.govde.p_kirli, []);
});

test('aynaKontrol yalniz degisen sekmeleri iter ve her seferinde nabiz atar', () => {
  const o = kur();
  o.g.kopyayiBastanKur();
  o.cagrilar.length = 0;
  o.g.aynaKontrol();
  assert.strictEqual(yazilar(o, 'ayna_yaz').length, 0);
  assert.strictEqual(yazilar(o, 'ayna_nabiz').length, 1);
  o.sayfalar.Is_Emirleri.d[1][o.B.Is_Emirleri.indexOf('durum')] = 'Başladı';
  o.cagrilar.length = 0;
  o.g.aynaKontrol();
  assert.deepStrictEqual(yazilar(o, 'ayna_yaz').map((c) => c.govde.p_sekme), ['Is_Emirleri']);
  assert.strictEqual(yazilar(o, 'ayna_nabiz').length, 1);
  // gun degisince saat sorulari yeniden gider
  o.ozellik.ayna_saat_gun = '2000-01-01';
  o.cagrilar.length = 0;
  o.g.aynaKontrol();
  assert.deepStrictEqual(yazilar(o, 'ayna_yaz').map((c) => c.govde.p_sekme), ['Saat_Sorulari']);
});

test('gece karsilastirmasi: Senkron_Durumu satirlari, farkta yeniden itme ve degersiz e-posta', () => {
  const o = kur();
  o.g.kopyayiBastanKur();
  // kopya = Sheet yuku, yalniz Is_Emirleri'nde bir satir farkli
  kopyayiEsitle(o);
  o.sunucu.oku.Is_Emirleri[0].veri.durum = 'GIZLI-DEGER-XYZ';
  o.cagrilar.length = 0;
  const r = o.g.aynaGeceKarsilastir();
  assert.strictEqual(r.fark, 1);
  const d = o.sayfalar.Senkron_Durumu.d;
  assert.deepStrictEqual(JSON.parse(JSON.stringify(d[0])), o.B.Senkron_Durumu);
  const satir = (sekme) => d.find((x) => x[1] === sekme);
  assert.strictEqual(satir('Tarlalar')[2], 'tamam');
  assert.strictEqual(satir('Is_Emirleri')[2], 'fark');
  assert.strictEqual(satir('Is_Emirleri')[3], 1);
  assert.strictEqual(satir('Is_Emirleri')[4], 'IE-0001');
  assert.ok(!d.some((x) => x[1] === 'Soforler'));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(satir('golge_farklari').slice(2, 5))), ['son_24_saat', 3, '']);
  assert.ok(!yazilar(o, 'ayna_oku').some((c) => c.govde.p_sekme === 'Soforler'));
  assert.deepStrictEqual(yazilar(o, 'ayna_yaz').map((c) => c.govde.p_sekme), ['Is_Emirleri']);
  assert.strictEqual(o.postalar.length, 1);
  assert.strictEqual(o.postalar[0][0], 'yonetici@ornek.test');
  assert.strictEqual(o.postalar[0][1], 'Kopya farkı bulundu ve onarıldı');
  assert.ok(!/GIZLI-DEGER|Dere|IE-0001/.test(o.postalar[0][2]));
  // fark yoksa e-posta yok
  o.postalar.length = 0;
  o.sunucu.oku.Is_Emirleri = JSON.parse(JSON.stringify(o.g.aynaSatirlari_('Is_Emirleri')));
  o.g.aynaGeceKarsilastir();
  assert.strictEqual(o.postalar.length, 0);
});

test('kopyayiKur iki kez: her tetikleyici bir tane; 03:30 Istanbul', () => {
  const o = kur();
  o.g.kopyayiKur();
  o.g.kopyayiKur();
  assert.deepStrictEqual(o.tetik.map((t) => t.ad).sort(), ['aynaDuzenlendi', 'aynaGeceKarsilastir', 'aynaKontrol']);
  assert.ok(o.tetik.find((t) => t.ad === 'aynaGeceKarsilastir').tur.includes("inTimezone(Europe/Istanbul);atHour(3);nearMinute(30)"));
  assert.ok(o.tetik.find((t) => t.ad === 'aynaKontrol').tur.includes('everyMinutes(5)'));
  assert.ok(o.tetik.find((t) => t.ad === 'aynaDuzenlendi').tur.includes('onEdit'));
  assert.ok(yazilar(o, 'ayna_yaz').some((c) => c.govde.p_sekme === 'Soforler'));
});

test('elle duzenleme: AYNA sekmesi itilir, baska sekme yok sayilir', () => {
  const o = kur();
  const e = (ad) => ({ range: { getSheet: () => ({ getName: () => ad }) } });
  o.g.aynaDuzenlendi(e('Kayitlar'));
  assert.strictEqual(o.cagrilar.length, 0);
  o.g.aynaDuzenlendi(e('Girdiler'));
  assert.deepStrictEqual(yazilar(o, 'ayna_yaz').map((c) => c.govde.p_sekme), ['Girdiler']);
});

test('servis anahtari hicbir gunluge girmez', () => {
  const o = kur();
  o.g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'x3' }, S);
  o.sunucu.kod = 500;
  o.g.yaziEylemi_('basla', { is_id: 'IE-0001', istemci_islem_id: 'x4' }, S);
  o.g.aynaKontrol();
  o.g.aynaGeceKarsilastir();
  o.g.kopyayiKur();
  assert.ok(!o.gunluk.some((s) => s.includes(ANAHTAR)));
  const hepsi = JSON.stringify(o.sayfalar.Senkron_Durumu.d) + JSON.stringify(o.ozellik).replace(ANAHTAR, '');
  assert.ok(!hepsi.includes(ANAHTAR));
});

test('ilk basarisizlik cagriyi durdurur, kalanlar fetch edilmeden kirli', () => {
  const o = kur();
  o.sunucu.kod = 500;
  const r = o.g.aynaIt_(['Is_Emirleri', 'Is_Makineleri', 'Saat_Sorulari']);
  assert.strictEqual(r.ok, false);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r.basarisiz)), ['Is_Emirleri', 'Is_Makineleri', 'Saat_Sorulari']);
  assert.strictEqual(yazilar(o, 'ayna_yaz').length, 1);
  ['Is_Emirleri', 'Is_Makineleri', 'Saat_Sorulari'].forEach((s) => assert.strictEqual(o.ozellik['ayna_kirli_' + s], '1'));
});

test('devre: yavas basarisizliktan sonra 5 dk yazma yolu fetch yapmaz, yalniz kirli isaretler', () => {
  const o = kur();
  o.sunucu.kod = 500;
  o.sunucu.yavasMs = 6000; // zaman asimi gibi: cevap 5 sn'den gec
  o.g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'd1' }, S);
  assert.ok(o.ozellik.ayna_ag_hatasi_ms);
  // yavas agda kopyaya ikinci bir cagri (kirli bildirimi) yapilmaz; 5 dk'lik denetci bildirir.
  assert.strictEqual(yazilar(o, 'ayna_kirli').length, 0);
  o.sunucu.kod = 200;
  o.sunucu.yavasMs = 0;
  o.cagrilar.length = 0;
  const sonuc = o.g.yaziEylemi_('basla', { is_id: 'IE-0001', istemci_islem_id: 'd2' }, S);
  assert.strictEqual(sonuc.ok, true);
  assert.strictEqual(o.cagrilar.length, 0);
  assert.strictEqual(o.ozellik.ayna_kirli_Is_Emirleri, '1');
  // 5 dakika sonra yeniden denenir
  o.ozellik.ayna_ag_hatasi_ms = String(Date.now() - 6 * 60000);
  o.g.aynaEylemSonrasi_('yarim', { ok: true });
  assert.ok(yazilar(o, 'ayna_yaz').length > 0);
});

test('aynaKontrol devreyi yok sayar ve basariyla temizler', () => {
  const o = kur();
  o.ozellik.ayna_ag_hatasi_ms = String(Date.now());
  o.ozellik.ayna_kirli_Is_Emirleri = '1';
  o.g.aynaKontrol();
  assert.ok(yazilar(o, 'ayna_yaz').some((c) => c.govde.p_sekme === 'Is_Emirleri'));
  assert.strictEqual(o.ozellik.ayna_ag_hatasi_ms, undefined);
  assert.strictEqual(o.ozellik.ayna_kirli_Is_Emirleri, undefined);
});

test('ayar_telefon hicbir sey itmez', () => {
  const o = kur();
  o.g.aynaEylemSonrasi_('ayar_telefon', { ok: true });
  o.g.aynaEylemSonrasi_('ayar_foto', { ok: true });
  o.g.aynaEylemSonrasi_('ayar_kod', { ok: true });
  assert.strictEqual(o.cagrilar.length, 0);
});

test('hizli basarisizlik (HTTP 500): sekmeler hemen kopyada kirli, devre acilmaz, sonraki yazma yine iter', () => {
  const o = kur();
  o.sunucu.kod = 500;
  const sonuc = o.g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'h1' }, S);
  assert.strictEqual(sonuc.ok, true);
  assert.strictEqual(o.ozellik.ayna_ag_hatasi_ms, undefined);
  const kirli = yazilar(o, 'ayna_kirli');
  assert.strictEqual(kirli.length, 1);
  assert.deepStrictEqual(kirli[0].govde.p_kirli, IS_SEKMELERI);
  assert.strictEqual(kirli[0].govde.p_ciftlik_kod, 'pilot');
  // p_okuma_ms: itme denemesinin basi; basarisiz okumadan once ya da ayni an.
  assert.ok(kirli[0].govde.p_okuma_ms > 0 && kirli[0].govde.p_okuma_ms <= yazilar(o, 'ayna_yaz')[0].govde.p_okuma_ms);
  assert.strictEqual(yazilar(o, 'ayna_nabiz').length, 0); // nabiz yalniz denetcinin: durmus denetci gizlenmez
  o.cagrilar.length = 0;
  o.g.yaziEylemi_('basla', { is_id: 'IE-0001', istemci_islem_id: 'h2' }, S);
  assert.strictEqual(yazilar(o, 'ayna_yaz').length, 1);
});

test('ok:false cevabi da hizli basarisizliktir: kirli bildirilir, devre acilmaz', () => {
  const o = kur();
  o.sunucu.yazCevap = { ok: false, hata: 'tekrar_anahtar' };
  o.g.yaziEylemi_('tamamla', { is_id: 'IE-0001', istemci_islem_id: 'k1' }, S);
  assert.strictEqual(o.ozellik.ayna_ag_hatasi_ms, undefined);
  assert.strictEqual(o.ozellik.ayna_kirli_Is_Emirleri, '1');
  assert.deepStrictEqual(yazilar(o, 'ayna_kirli')[0].govde.p_kirli, IS_SEKMELERI);
  // elle duzenleme de ayni: devre acilmaz, kirli bildirilir
  o.cagrilar.length = 0;
  o.g.aynaDuzenlendi({ range: { getSheet: () => ({ getName: () => 'Girdiler' }) } });
  assert.strictEqual(o.ozellik.ayna_ag_hatasi_ms, undefined);
  assert.deepStrictEqual(yazilar(o, 'ayna_kirli')[0].govde.p_kirli, ['Girdiler']);
});

test('sekme okunamazsa (istisna) devre acilmaz, kirli bildirilir', () => {
  const o = kur();
  o.g.aynaOkuSekme_ = () => { throw new Error('kilit_alinamadi'); };
  const r = o.g.aynaIt_(['Soforler']);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(o.ozellik.ayna_ag_hatasi_ms, undefined);
  assert.strictEqual(o.ozellik.ayna_kirli_Soforler, '1');
  assert.deepStrictEqual(yazilar(o, 'ayna_kirli')[0].govde.p_kirli, ['Soforler']);
});

test('gece karsilastirmasi: yeniden itme basarisizsa e-posta onarilamadi der, Senkron_Durumu hata yazar', () => {
  const o = kur();
  o.g.kopyayiBastanKur();
  kopyayiEsitle(o);
  o.sunucu.oku.Is_Emirleri[0].veri.durum = 'GIZLI-DEGER-XYZ';
  o.sunucu.yazCevap = { ok: false, hata: 'tekrar_anahtar' };
  o.g.aynaGeceKarsilastir();
  const d = o.sayfalar.Senkron_Durumu.d.filter((x) => x[1] === 'Is_Emirleri');
  assert.deepStrictEqual(d.map((x) => x[2]), ['fark', 'hata']);
  assert.strictEqual(o.postalar.length, 1);
  assert.strictEqual(o.postalar[0][1], 'Kopya farkı bulundu, onarılamadı');
  assert.ok(/Yeniden gönderilemeyen sekmeler: Is_Emirleri/.test(o.postalar[0][2]));
  assert.ok(!/GIZLI-DEGER|Dere|IE-0001/.test(o.postalar[0][2]));
});
