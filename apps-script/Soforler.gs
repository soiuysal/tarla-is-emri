// Sofor tokeni uretimi (CLAUDE.md bolum 6.5 ve 6.9). Web App URL'si henuz
// yayinlanmadigi icin link formulu su an icin GitHub Pages adresini
// kullanir; Asama 2/3'te API_URL ile birlikte dogrulanacaktir.

function yeniSoforTokenUret() {
  var ui = SpreadsheetApp.getUi();
  var adCevap = ui.prompt('Yeni sofor', 'Soforun adini yazin:', ui.ButtonSet.OK_CANCEL);
  if (adCevap.getSelectedButton() !== ui.Button.OK || !adCevap.getResponseText()) return;
  var telefonCevap = ui.prompt('Yeni sofor', 'Telefon numarasi (istege bagli, bos gecilebilir):', ui.ButtonSet.OK_CANCEL);
  if (telefonCevap.getSelectedButton() !== ui.Button.OK) return;

  var sheet = sablonSheetGetir_(SEKME.SOFORLER);
  var baslik = BASLIKLAR.Soforler;
  var satirNo = sheet.getLastRow() + 1;
  var token = rastgeleToken_(32);

  var satir = new Array(baslik.length).fill('');
  satir[baslik.indexOf('ad')] = adCevap.getResponseText().trim();
  satir[baslik.indexOf('telefon')] = telefonCevap.getResponseText().trim();
  satir[baslik.indexOf('token')] = token;
  satir[baslik.indexOf('aktif')] = 'Evet';
  sheet.getRange(satirNo, 1, 1, baslik.length).setValues([satir]);

  var tokenKolonHarfi = String.fromCharCode(65 + baslik.indexOf('token'));
  var linkFormul = '="https://soiuysal.github.io/tarla-is-emri/?s=" & ' + tokenKolonHarfi + satirNo;
  sheet.getRange(satirNo, baslik.indexOf('link') + 1).setFormula(linkFormul);

  SpreadsheetApp.getUi().alert('Yeni sofor eklendi: ' + satir[baslik.indexOf('ad')] +
    '\nLink icin Soforler sekmesindeki ilgili satirin "link" kolonuna bakin, WhatsApp\'tan gonderin.');
}
