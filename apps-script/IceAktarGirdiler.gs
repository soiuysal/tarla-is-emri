// "2027 Mahsul Plani" > "Girdi Tablosu" sekmesinden Girdiler'e aktarir.
// Basliklar 5. satirda, veri 6. satirdan baslar (CLAUDE.md bolum 5.3).
// Fiyat kolonu (D) ve sonrasindaki kolonlar KESINLIKLE okunmaz.

var GIRDI_IZINLI_KATEGORILER = ['Tohum', 'Gübre', 'Herbisit', 'Fungisit', 'İnsektisit', 'Yaprak gübresi'];

function girdileriIceAktar() {
  var planId = ozellikGetirVeSor_('MAHSUL_PLANI_ID',
    '"2027 Mahsul Plani" dosyasinin Drive ID\'sini yapistirin:');
  var planSS = SpreadsheetApp.openById(planId);
  var sheet = planSS.getSheetByName('Girdi Tablosu');
  if (!sheet) throw new Error('"Girdi Tablosu" sekmesi bulunamadi.');

  var sonSatir = sheet.getLastRow();
  // D (fiyat) kolonunu atlamak icin A:C ve E:G'yi ayri okuyoruz.
  var solTaraf = sheet.getRange(6, 1, sonSatir - 5, 3).getValues(); // A kategori, B girdi, C birim
  var sagTaraf = sheet.getRange(6, 5, sonSatir - 5, 3).getValues(); // E,F,G dozlar

  var girdiSatirlari = [];
  for (var i = 0; i < solTaraf.length; i++) {
    var kategori = String(solTaraf[i][0] || '').trim();
    var girdiAdi = String(solTaraf[i][1] || '').trim();
    if (!kategori || GIRDI_IZINLI_KATEGORILER.indexOf(kategori) === -1) continue;
    if (!girdiAdi) continue;
    var birim = String(solTaraf[i][2] || '').trim();
    var parantezIdx = birim.indexOf('(');
    if (parantezIdx > -1) birim = birim.substring(0, parantezIdx).trim();
    girdiSatirlari.push({
      girdiAdi: girdiAdi,
      kategori: kategori,
      birim: birim,
      dozBugday: sagTaraf[i][0],
      dozAycicegi: sagTaraf[i][1],
      dozKanola: sagTaraf[i][2]
    });
  }

  var girdilerSheet = sablonSheetGetir_(SEKME.GIRDILER);
  var baslik = BASLIKLAR.Girdiler;
  var adiIdx = baslik.indexOf('girdi_adi');
  var aktifIdx = baslik.indexOf('aktif');

  var mevcutSonSatir = girdilerSheet.getLastRow();
  var mevcutVeri = mevcutSonSatir > 1
    ? girdilerSheet.getRange(2, 1, mevcutSonSatir - 1, baslik.length).getValues()
    : [];
  var mevcutAdaGore = {};
  mevcutVeri.forEach(function (row) {
    if (row[adiIdx]) mevcutAdaGore[row[adiIdx]] = row;
  });

  var yeniSayisi = 0, guncellenenSayisi = 0;
  var cikacakSatirlar = girdiSatirlari.map(function (g) {
    var mevcutSatir = mevcutAdaGore[g.girdiAdi];
    var aktif = mevcutSatir ? (mevcutSatir[aktifIdx] || 'Evet') : 'Evet';
    if (mevcutSatir) guncellenenSayisi++; else yeniSayisi++;
    var satir = new Array(baslik.length).fill('');
    satir[adiIdx] = g.girdiAdi;
    satir[baslik.indexOf('kategori')] = g.kategori;
    satir[baslik.indexOf('birim')] = g.birim;
    satir[baslik.indexOf('doz_bugday')] = g.dozBugday;
    satir[baslik.indexOf('doz_aycicegi')] = g.dozAycicegi;
    satir[baslik.indexOf('doz_kanola')] = g.dozKanola;
    satir[aktifIdx] = aktif;
    return satir;
  });

  if (mevcutSonSatir > 1) {
    girdilerSheet.getRange(2, 1, mevcutSonSatir - 1, baslik.length).clearContent();
  }
  if (cikacakSatirlar.length) {
    girdilerSheet.getRange(2, 1, cikacakSatirlar.length, baslik.length).setValues(cikacakSatirlar);
  }

  SpreadsheetApp.getUi().alert('Girdiler ice aktarildi.\nToplam: ' + cikacakSatirlar.length +
    ' girdi (' + yeniSayisi + ' yeni, ' + guncellenenSayisi + ' guncellendi).\nFiyat kolonu okunmadi.');
}
