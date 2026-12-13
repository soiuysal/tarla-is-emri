// Soforun is eylemleri (docs/features/04-work-orders.md): iyimser guncelleme
// + cevrimdisi kuyruk. Sofor ana ekrani olustur() ile baglar.

var SoforIsEylemleri = (function () {
  function olustur(bag) {
    var hal = Uygulama.hal;
    var bulIs = bag.bulIs, guncelleEkrani = bag.guncelleEkrani, yerelZamanDamgasi = bag.yerelZamanDamgasi;

    // ---- Is eylemleri (iyimser guncelleme + kuyruk) ----

    // Makine planlanmis iste, gerekiyorsa once "hangi traktor / ekipman" sorulur.
    // devam(secim) kuyruga girecek traktor_id / ekipman_id alanlarini alir.
    function makineIle(isId, devam) {
      var h = MakineSecim.baslarken(bulIs(isId), hal.makineler);
      function bitir(secim) {
        var is = bulIs(isId);
        if (is && Object.keys(secim).length) is.makinem = Object.assign({}, secim);
        devam(secim);
      }
      if (!h.gruplar.length) bitir(h.secim);
      else MakineSecim.sor(h.gruplar, {}, function (secilen) { bitir(Object.assign({}, h.secim, secilen)); });
    }

    function eylemMakineDegistir(isId) {
      var is = bulIs(isId);
      if (!is) return;
      MakineSecim.sor(MakineSecim.degistirme(is.planli_makineler, hal.makineler), is.makinem, function (secim) {
        var guncel = bulIs(isId) || is;
        guncel.makinem = Object.assign({}, guncel.makinem, secim);
        guncelleEkrani();
        Kuyruk.ekle('is_makine', Object.assign({ is_id: isId }, secim));
      });
    }

    function eylemBasla(isId) {
      makineIle(isId, function (secim) { baslaUygula(isId, secim); });
    }

    function baslaUygula(isId, secim) {
      var is = bulIs(isId);
      if (is) {
        is.durum = 'Başlandı';
        var isimler = String(is.baslayanlar || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        if (isimler.indexOf(hal.kullaniciAdi) === -1) isimler.push(hal.kullaniciAdi);
        is.baslayanlar = isimler.join(', ');
        guncelleEkrani();
      }
      Kuyruk.ekle('basla', Object.assign({ is_id: isId }, secim));
    }

    function eylemYarimAc(isId) {
      Arayuz.yarimModalAc(function (yuzde, not) {
        makineIle(isId, function (secim) { yarimUygula(isId, yuzde, not, secim); });
      });
    }

    function yarimUygula(isId, yuzde, not, secim) {
      var is = bulIs(isId);
      if (is) {
        is.durum = 'Yarım kaldı';
        is.ilerleme_yuzde = yuzde;
        if (not) is.sofor_notu = not;
        guncelleEkrani();
      }
      Kuyruk.ekle('yarim', Object.assign({ is_id: isId, yuzde: yuzde, not: not || '' }, secim));
    }

    function eylemTamamla(isId) {
      Arayuz.onayAc('Bu işi tamamlandı olarak işaretlemek istiyor musun?', function () {
        makineIle(isId, function (secim) { tamamlaUygula(isId, secim); });
      });
    }

    function tamamlaUygula(isId, secim) {
      var is = bulIs(isId);
      if (is) {
        // Geri al optimistik guncellemesinde kullanilmak uzere, tamamlanmadan
        // onceki durumu is nesnesinin uzerinde saklariz (sunucudaki deger
        // kolonunun istemci tarafindaki karsiligi).
        is._oncekiDurum = is.durum;
        is._oncekiYuzde = is.ilerleme_yuzde;
        is.durum = 'Tamamlandı';
        is.ilerleme_yuzde = 100;
        is.tamamlayan = hal.kullaniciAdi;
        is.tamamlanma_zamani = yerelZamanDamgasi();
        guncelleEkrani();
      }
      Kuyruk.ekle('tamamla', Object.assign({ is_id: isId }, secim));
      // Is gonderildikten sonra: gerekiyorsa traktor saati sorulur (12.5).
      MakineSecim.saatIste(is, hal.makineler, Arayuz.bugunIstanbul(), function (cevap) {
        Kuyruk.ekle('saat_gir', cevap);
        Arayuz.toastGoster('Saat kaydedildi.', 'bilgi');
      });
    }

    function eylemGeriAl(isId) {
      Arayuz.onayAc('Son durumu geri almak istiyor musun?', function () {
        var is = bulIs(isId);
        if (is) {
          // Buton tekrar tekrar tiklanip ayni istegi defalarca kuyruga
          // eklemesin diye ekran hemen guncellenir (bir sonraki durum
          // taramasi sunucudaki kesin degerle duzeltir).
          is.durum = is._oncekiDurum || 'Yapılacak';
          is.ilerleme_yuzde = is._oncekiYuzde || '';
          is.tamamlayan = '';
          is.tamamlanma_zamani = '';
          guncelleEkrani();
        }
        Kuyruk.ekle('geri_al', { is_id: isId });
        Arayuz.toastGoster('Geri alma gönderildi, kısa süre içinde güncellenecek.', 'bilgi');
      });
    }

    return { basla: eylemBasla, yarimAc: eylemYarimAc, tamamla: eylemTamamla, geriAl: eylemGeriAl, makineDegistir: eylemMakineDegistir };
  }

  return { olustur: olustur };
})();
