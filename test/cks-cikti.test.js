// CKS ciktilari: form B, dilekce ve .xlsx yazici (docs/features/14-cks.md).
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const baglam = vm.createContext({});
for (const f of ['cks-xlsx.js', 'cks-cikti.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'cks', f), 'utf8'), baglam);
}
const X = vm.runInContext('CksXlsx', baglam);
const C = vm.runInContext('CksCikti', baglam);

const satir = (o) => Object.assign({ koy: 'Evreşe', mahalle: 'Keşanoğlu', ada: '143', parsel: '36', parsel_alani_m2: 7515,
  kullanilan_m2: 7515, pay: 1, payda: 1, vasif: 'Tarla', tarim_parsel_no: '108709614', urun: 'BUĞDAY / EKMEKLİK',
  ekim_tarihi: '2026-11-14', sulu: true, tasarruf_sekli: 'Kendi Malı' }, o);

// Uretilen ZIP'i okur: { ad: veri } ve her girdinin CRC'si dogru mu.
function zipOku(b) {
  const buf = Buffer.from(b);
  const dosyalar = {};
  let o = 0;
  while (buf.readUInt32LE(o) === 0x04034b50) {
    const crc = buf.readUInt32LE(o + 14), boy = buf.readUInt32LE(o + 18), adBoy = buf.readUInt16LE(o + 26);
    const ad = buf.slice(o + 30, o + 30 + adBoy).toString('utf8');
    const veri = buf.slice(o + 30 + adBoy, o + 30 + adBoy + boy);
    assert.strictEqual(zlib.crc32(veri), crc, ad + ' CRC');
    dosyalar[ad] = veri.toString('utf8');
    o += 30 + adBoy + boy;
  }
  assert.strictEqual(buf.readUInt32LE(o), 0x02014b50, 'merkez dizin');
  return dosyalar;
}

test('daM2: formdaki da ve m2 sutunlari', () => {
  assert.deepStrictEqual(Array.from(C.daM2(7515.22)), [7, 515]);
  assert.deepStrictEqual(Array.from(C.daM2(969)), [0, 969]);
  assert.deepStrictEqual(Array.from(C.daM2(null)), ['', '']);
});

test('gruplar: koy/mahalle sirasi ve ada/parsel sayisal sirasi', () => {
  const g = C.gruplar([satir({ parsel: '36' }), satir({ parsel: '9' }), satir({ mahalle: 'Çeşme', ada: '215', parsel: '1' })]);
  assert.deepStrictEqual(Array.from(g, (x) => x.baslik), ['EVREŞE / ÇEŞME', 'EVREŞE / KEŞANOĞLU']);
  assert.deepStrictEqual(Array.from(g[1].satirlar, (s) => s.parsel), ['9', '36']);
});

test('xlsx: gecerli ZIP, kacisli metin, sayi hucresi, sayfa adi', () => {
  const d = zipOku(X.olustur([{ ad: 'A & B', satirlar: [['x<y', 3]] }, { ad: 'A & B', satirlar: [] }]));
  assert.ok(d['[Content_Types].xml'].includes('sheet2.xml'));
  assert.ok(d['xl/worksheets/sheet1.xml'].includes('x&lt;y'));
  assert.ok(d['xl/worksheets/sheet1.xml'].includes('<v>3</v>'));
  assert.ok(d['xl/workbook.xml'].includes('name="A &amp; B"'));
  assert.ok(d['xl/workbook.xml'].includes('name="A &amp; B (2)"'), 'ayni ad iki kez olmaz');
});

test('sayfaAdi: yasak karakter yok, 31 karakteri gecmez', () => {
  const ad = X.sayfaAdi('EVREŞE / KEŞANOĞLU MAHALLESİ ÇOK UZUN BİR AD');
  assert.ok(!/[\/\\?*\[\]:]/.test(ad));
  assert.ok(ad.length <= 31);
  assert.strictEqual(X.sayfaAdi(''), 'Sayfa');
});

test('beyan sayfalari: her blok bir sayfa, baslik, Toplam ve bos TC', () => {
  const s = C.beyanSayfalari([satir(), satir({ parsel: '37', parsel_alani_m2: 1000, kullanilan_m2: 500 })], { il: 'Çanakkale', ilce: 'Gelibolu' }, 2028);
  assert.strictEqual(s.length, 1);
  const rows = s[0].satirlar;
  assert.ok(rows[1].includes('İl Adı: ÇANAKKALE') && rows[1].includes('Köy Adı: EVREŞE / KEŞANOĞLU'));
  const toplam = rows.find((r) => r[5] === 'Toplam');
  assert.deepStrictEqual([toplam[6], toplam[7], toplam[10], toplam[11]], [8, 515, 8, 15]);
  const veri = rows[3];
  assert.strictEqual(veri[12], 'TARLA');
  assert.strictEqual(veri[16], '14.11.2026');
  assert.strictEqual(veri[19], '', 'TC sutunu bos');
  assert.strictEqual(veri[18], 'Sulu');
});

test('dilekce: makam, kacisli aciklama, TOPLAM, TC numarasi yok', () => {
  const h = C.dilekceHtml('cikar', [satir({ kullanilan_m2: 13014 })], { makam: 'GELİBOLU ZİRAAT ODASI BAŞKANLIĞINA', ciftci_adi: 'Ad Soyad' },
    2028, 2027, 'Ek <b>açıklama</b>', '22.12.2026');
  assert.ok(h.includes('ZİRAAT ODASI'));
  assert.ok(h.includes('Ek &lt;b&gt;açıklama'));
  assert.ok(h.includes('TOPLAM'));
  assert.ok(h.includes('13.014'));
  assert.ok(h.includes('2027 üretim yılı ÇKS kaydımda'));
  assert.ok(!/\d{11}/.test(h), 'TC benzeri 11 haneli sayi basilmaz');
  const e = C.dilekceHtml('ekle', [satir()], {}, 2028, 2027, '', '22.12.2026');
  assert.ok(e.includes('beyanıma eklenmesini'));
});

test('beyan HTML: her blok basligi ve Toplam satiri', () => {
  const h = C.beyanHtml([satir(), satir({ mahalle: 'Çeşme' })], {}, 2028);
  assert.ok(h.includes('EVREŞE / ÇEŞME') && h.includes('EVREŞE / KEŞANOĞLU'));
  assert.strictEqual((h.match(/Toplam/g) || []).length, 2);
});
