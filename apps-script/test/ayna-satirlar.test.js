// Ayna (Supabase kopyasi) yukleri: yalniz beyaz listedeki sutunlar, Apps Script ile ayni metinler.
const test = require('node:test');
const assert = require('node:assert');
const { ortamKur } = require('./sahte-sheet');

const d = (x) => JSON.parse(JSON.stringify(x));
const YASAK = ['ic_not', 'telefon', 'token', 'kod', 'link', 'foto', 'not', 'yonetici_eposta', 'ada', 'parsel', 'yonetim_turu'];
const TUM = ['Tarlalar', 'Is_Emirleri', 'Is_Turleri', 'Girdiler', 'Konumlar', 'Makineler', 'Is_Makineleri', 'Ayarlar', 'Soforler'];

function kur() {
  const o = ortamKur();
  const g = o.g;
  let uuid = 0;
  g.Utilities.getUuid = () => 'uuid-' + (++uuid);
  const tarih = vm_(g, 'new Date("2026-12-13T09:00:00Z")');
  o.sekme('Tarlalar', [
    { tarla_id: 'T001', ad: 'Dere', koy: 'K', mahsul: 'Buğday', ada: '12', parsel: '3', alan_da: 40, geometri: '{"type":"Polygon"}', aktif: 'Evet', ic_not: 'GIZLI' },
    { tarla_id: 'T002', ad: 'Bozuk', geometri: '{bozuk', aktif: 'Evet' }
  ]);
  o.sekme('Is_Emirleri', [
    { is_id: 'IE-0001', planlanan_tarih: tarih, tarla: 'Dere', is_turu: 'İlaçlama', alan_da: 40, durum: 'Tamamlandı', tamamlanma_zamani: tarih, su_lt_da: '20,5', planli_makineler: 'M001, M003', baslama_zamani: 'dün' },
    { is_id: 'IE-0002', planlanan_tarih: 'yarın', tarla: 'Bozuk', tamamlanma_zamani: 'yarın', su_lt_da: tarih }
  ]);
  o.sekme('Is_Turleri', [{ is_turu: 'İlaçlama', girdi_gerekir: 'Evet', kisaltma: 'İL' }]);
  o.sekme('Girdiler', [{ girdi_adi: 'Gübre', kategori: 'k', birim: 'kg', doz_bugday: 5, aktif: 'Evet' }]);
  o.sekme('Konumlar', [{ sofor: 'Ali', enlem: 1, boylam: 2, dogruluk_m: 9, zaman: tarih }, { sofor: '', zaman: tarih }, { sofor: 'Veli', zaman: '' }]);
  o.sekme('Kayitlar', [
    { is_id: 'IE-0001', eylem: 'is_olustur', istemci_islem_id: 'G1' },
    { is_id: 'IE-0001', eylem: 'yonetici_tamamla' }
  ]);
  o.sekme('Soforler', [
    { ad: 'Ali', telefon: '555', token: 't', aktif: 'Evet', link: 'l', kod: '1234', foto: 'f', not: 'n' },
    { ad: 'Veli', aktif: 'Hayır', kisi_id: 'K-9' }
  ]);
  o.sekme('Ayarlar', [
    { anahtar: 'yonetici_eposta', deger: 'x@y.z' }, { anahtar: 'yenileme_saniye', deger: '20' },
    { anahtar: 'saat_dilimi', deger: 'Europe/Istanbul' }, { anahtar: 'gun_sonu_raporu', deger: 'Evet' }
  ]);
  return o;
}
function vm_(g, kod) { return require('vm').runInContext(kod, g); }

test('hicbir yukte yasak sutun yok', () => {
  const o = kur();
  TUM.concat(['Saat_Sorulari']).forEach((ad) => {
    o.g.aynaSatirlari_(ad).forEach((s) => {
      const anahtarlar = Object.keys(s.veri);
      assert.deepStrictEqual(anahtarlar.filter((k) => YASAK.includes(k)), [], ad);
      assert.strictEqual(typeof s.veri.sira === 'number' || ad === 'Saat_Sorulari', true, ad);
    });
  });
  const ay = d(o.g.aynaSatirlari_('Ayarlar'));
  assert.ok(!ay.some((s) => s.anahtar === 'yonetici_eposta' || s.anahtar === 'gun_sonu_raporu'));
  assert.deepStrictEqual(ay.map((s) => s.anahtar), ['yenileme_saniye', 'saat_dilimi', 'okuma_kaynagi', 'sheet_url']);
  assert.strictEqual(ay[2].veri.deger, 'sheet');
  assert.strictEqual(ay[3].veri.deger, 'url');
});

test('tarihler Apps Script metni olarak; elle yazilan metin oldugu gibi', () => {
  const [a, b] = d(vm_(kur().g, 'aynaSatirlari_("Is_Emirleri")')).map((s) => s.veri);
  assert.strictEqual(a.planlanan_tarih, '2026-12-13');
  assert.strictEqual(a.tamamlanma_zamani, '2026-12-13T09:00:00');
  assert.strictEqual(a.baslama_zamani, 'dün');
  assert.strictEqual(b.planlanan_tarih, 'yarın');
  assert.strictEqual(b.tamamlanma_zamani, 'yarın');
  assert.strictEqual(b.su_lt_da, '');
  assert.strictEqual(a.su_lt_da, 20.5);
});

test('is emri ek alanlari: tarla kodu, grup, kaynaklar, makineler', () => {
  const [a, b] = d(kur().g.aynaSatirlari_('Is_Emirleri'));
  assert.strictEqual(a.anahtar, 'IE-0001');
  assert.strictEqual(a.veri._tarla_id, 'T001');
  assert.strictEqual(a.veri._grup_id, 'G1');
  assert.strictEqual(a.veri._tamamlama_kaynagi, 'yonetici');
  assert.strictEqual(a.veri._baslama_kaynagi, '');
  assert.strictEqual(a.veri.planli_makineler, 'M001, M003');
  assert.strictEqual(a.veri.sira, 0);
  assert.strictEqual(b.veri._grup_id, '');
  assert.strictEqual(b.veri._tarla_id, 'T002');
});

test('geometri: ayristirilir, bozuksa null', () => {
  const [a, b] = d(kur().g.aynaSatirlari_('Tarlalar'));
  assert.deepStrictEqual(a.veri.geometri, { type: 'Polygon' });
  assert.strictEqual(b.veri.geometri, null);
  assert.strictEqual(a.anahtar, 'T001');
  assert.strictEqual(a.veri.ada, undefined);
});

test('konumlar: bos sofor ya da zaman atlanir; zaman metin', () => {
  const k = d(kur().g.aynaSatirlari_('Konumlar'));
  assert.strictEqual(k.length, 1);
  assert.strictEqual(k[0].anahtar, 'Ali');
  assert.strictEqual(k[0].veri.zaman, '2026-12-13T09:00:00');
  assert.strictEqual(k[0].veri.dogruluk_m, undefined);
});

test('soforler: anahtar kisi_id; Is_Makineleri bilesik anahtar', () => {
  const o = kur();
  o.g.kisiKimligiGarantile_();
  const s = d(o.g.aynaSatirlari_('Soforler'));
  assert.strictEqual(s[1].anahtar, 'K-9');
  assert.deepStrictEqual(Object.keys(s[0].veri).sort(), ['ad', 'aktif', 'kisi_id', 'sira']);
  const o2 = kur();
  o2.sekme('Is_Makineleri', [{ is_id: 'IE-1', sofor: 'Ali', traktor_id: 'M001', ekipman_id: 'M003' }]);
  assert.strictEqual(d(o2.g.aynaSatirlari_('Is_Makineleri'))[0].anahtar, 'IE-1|Ali');
});

test('eksik makine sekmeleri bos liste doner, sekme olusturmaz', () => {
  const o = kur();
  ['Makineler', 'Is_Makineleri', 'Saat_Sorulari'].forEach((ad) => assert.deepStrictEqual(d(o.g.aynaSatirlari_(ad)), []));
  assert.strictEqual(o.sayfalar.Makineler, undefined);
  assert.strictEqual(o.sayfalar.Is_Makineleri, undefined);
});

test('bilinmeyen sekme hata verir', () => {
  assert.throws(() => kur().g.aynaSatirlari_('Kayitlar'), /bilinmeyen_sekme/);
});

test('kisiKimligiGarantile_ bosluklari bir kez doldurur', () => {
  const o = kur();
  assert.strictEqual(o.g.kisiKimligiGarantile_(), 1);
  const once = o.sayfalar.Soforler.d.map((r) => r.slice());
  assert.strictEqual(o.oku('Soforler', 1, 'kisi_id'), 'uuid-1');
  assert.strictEqual(o.g.kisiKimligiGarantile_(), 0);
  assert.deepStrictEqual(o.sayfalar.Soforler.d, once);
});

test('sozluk sekmelerinde tekrar anahtar: son satir kalir (JS sozlukleri gibi), sira korunur', () => {
  const o = kur();
  o.sekme('Is_Turleri', [
    { is_turu: 'İlaçlama', kisaltma: 'İL' }, { is_turu: 'Sürüm', kisaltma: 'SR' }, { is_turu: 'İlaçlama', kisaltma: 'İ2' }
  ]);
  o.sekme('Girdiler', [{ girdi_adi: 'Gübre', birim: 'kg' }, { girdi_adi: 'Gübre', birim: 'ton' }]);
  assert.deepStrictEqual(d(o.g.aynaSatirlari_('Is_Turleri')), [
    { anahtar: 'Sürüm', veri: { is_turu: 'Sürüm', kisaltma: 'SR', sira: 1 } },
    { anahtar: 'İlaçlama', veri: { is_turu: 'İlaçlama', kisaltma: 'İ2', sira: 2 } }
  ]);
  assert.deepStrictEqual(d(o.g.aynaSatirlari_('Girdiler')), [{ anahtar: 'Gübre', veri: { girdi_adi: 'Gübre', birim: 'ton', sira: 1 } }]);
});
