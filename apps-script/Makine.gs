// Makine parkuru: sekme kurulumu ve saf dogrulama yardimcilari
// (docs/features/12-machinery.md). Eylemler EylemMakineOku.gs / EylemMakineYaz.gs.

function makineSekmeleriniGarantile_() {
  MAKINE_SEKMELERI.forEach(function (ad) {
    basliklariYazCiz_(sablonSheetGetir_(ad), BASLIKLAR[ad]);
  });
}
