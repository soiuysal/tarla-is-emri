// Apps Script (.gs) dosyalarini Node'da yukler (saf fonksiyonlari test etmek icin).
// Apps Script servisleri (SpreadsheetApp vb.) burada YOKTUR; testler yalnizca
// bu servislere dokunmayan fonksiyonlari cagirir.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function yukle(dosyalar) {
  const baglam = vm.createContext({ console });
  dosyalar.forEach((ad) => {
    const kod = fs.readFileSync(path.join(__dirname, '..', ad), 'utf8');
    vm.runInContext(kod, baglam, { filename: ad });
  });
  return baglam;
}

module.exports = { yukle };
