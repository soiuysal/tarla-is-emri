function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Operasyon')
    .addItem('Ilk kurulumu yap', 'ilkKurulum')
    .addSeparator()
    .addItem('Tarlalari ice aktar / guncelle', 'tarlalariIceAktar')
    .addItem('Girdileri ice aktar / guncelle', 'girdileriIceAktar')
    .addItem('Is emirlerine tarla kodu yaz', 'isEmriKodlariniYazMenu')
    .addItem('Gunluk mahsul guncellemesini kur', 'gunlukMahsulKur')
    .addSeparator()
    .addItem('Yeni sofor ekle', 'yeniSoforEkle')
    .addItem('Sofor kodunu yenile', 'soforKoduYenile')
    .addItem('Yonetici tokenini goster / uret', 'yoneticiTokeniGosterVeyaUret')
    .addItem('Bugunun ozeti', 'bugununOzeti')
    .addSeparator()
    .addItem('Finans yedegini simdi al', 'finansYedegiAl_')
    .addItem('Haftalik finans yedegini kur', 'haftalikYedekKur_')
    .addToUi();
}
