// Yoneticinin "Soforler" ekrani: fotograf, telefon, not, yeni ekip arkadasi,
// bilgi guncelleme, kod yenileme (docs/features/06-manager-app.md).
// Gerektiginde yuklenir, sofor paketinde yoktur. Numaralar, notlar ve yeni
// kod cihaza yazilmaz.

var YoneticiSoforler = (function () {
  function yeni(etiket, sinif, metin) {
    var o = document.createElement(etiket);
    if (sinif) o.className = sinif;
    if (metin) o.textContent = metin;
    return o;
  }

  function dugme(kap, sinif, metin, tiklaninca) {
    var b = yeni('button', 'buton ' + sinif, metin);
    b.type = 'button';
    b.addEventListener('click', tiklaninca);
    kap.appendChild(b);
    return b;
  }

  function kodYenile(ad, buton, mesaj) {
    buton.disabled = true;
    mesaj.textContent = 'Yenileniyor…';
    Api.post('sofor_kod_yenile', { istemci_islem_id: Kuyruk.uuid(), ad: ad }).then(function (yanit) {
      buton.disabled = false;
      mesaj.textContent = yanit.ok && yanit.kod
        ? 'Yeni kod: ' + yanit.kod + '. Şoföre sen ilet.'
        : 'Kod yenilenemedi, tekrar dene.';
    }).catch(function () {
      buton.disabled = false;
      mesaj.textContent = 'Kod yenilenemedi. İnternet bağlantını kontrol et.';
    });
  }

  var HATALAR = {
    ad_gecersiz: 'Ad yalnız harf içermeli (en fazla 40 karakter).',
    ad_kullanimda: 'Bu isimde bir ekip arkadaşı zaten var.',
    telefon_gecersiz: 'Telefon yalnız rakam, +, boşluk, - ve parantez içerebilir.',
    not_cok_uzun: 'Not en fazla 300 karakter olabilir.',
    sofor_bulunamadi: 'Kişi bulunamadı, listeyi yenile.'
  };

  function girdi(kap, etiket, alan) {
    var l = yeni('label', 'ayar-etiket', etiket);
    l.appendChild(alan);
    kap.appendChild(l);
    return alan;
  }

  // sofor verilirse güncelleme (ad değişmez), yoksa yeni kişi.
  // kap verilirse form o kartın içinde açılır.
  function form(sofor, bitince, kap) {
    var b = kap || yeni('section', 'ayar-bolum');
    if (kap) b.innerHTML = '';
    b.appendChild(yeni('h3', '', sofor ? sofor.ad + ' — bilgiler' : 'Yeni ekip arkadaşı'));
    var ad = yeni('input', 'ayar-girdi');
    ad.type = 'text';
    ad.maxLength = 40;
    ad.autocomplete = 'off';
    if (sofor) { ad.value = sofor.ad; ad.readOnly = true; }
    girdi(b, 'Ad', ad);
    var tel = yeni('input', 'ayar-girdi');
    tel.type = 'tel';
    tel.maxLength = 20;
    tel.autocomplete = 'off';
    tel.value = sofor ? sofor.telefon : '';
    girdi(b, 'Telefon', tel);
    var not = yeni('textarea', 'ayar-girdi');
    not.maxLength = 300;
    not.rows = 3;
    not.value = sofor ? sofor.not : '';
    girdi(b, 'Not (yalnız sen görürsün)', not);
    var mesaj = yeni('p', 'ayar-mesaj');
    var kaydet = dugme(b, 'buton-birincil', sofor ? 'Kaydet' : 'Ekle', function () {
      kaydet.disabled = true;
      mesaj.textContent = 'Kaydediliyor…';
      var veri = { istemci_islem_id: Kuyruk.uuid(), ad: ad.value.trim(), telefon: tel.value.trim(), not: not.value.trim() };
      Api.post(sofor ? 'sofor_guncelle' : 'sofor_ekle', veri).then(function (yanit) {
        if (!yanit.ok) {
          kaydet.disabled = false;
          mesaj.textContent = HATALAR[yanit.hata] || 'Kaydedilemedi, tekrar dene.';
          return;
        }
        bitince(yanit.kod ? veri.ad + ' eklendi. Kodu: ' + yanit.kod + '. Şoföre sen ilet.' : 'Bilgiler kaydedildi.');
      }).catch(function () {
        kaydet.disabled = false;
        mesaj.textContent = 'Kaydedilemedi. İnternet bağlantını kontrol et.';
      });
    });
    dugme(b, 'buton-ikincil', 'Vazgeç', function () { bitince(''); });
    b.appendChild(mesaj);
    return b;
  }

  // Pasif kisi giris yapamaz; kayitlari durur. Yalniz kayit veritabanindayken (oncesinde Sheet'ten yapilir).
  function aktifYap(ad, aktif, buton, mesaj, yenile) {
    buton.disabled = true;
    mesaj.textContent = 'Kaydediliyor…';
    Api.post('sofor_guncelle', { istemci_islem_id: Kuyruk.uuid(), ad: ad, aktif: aktif ? 'Evet' : 'Hayır' }).then(function (yanit) {
      if (!yanit.ok) throw new Error('yanit');
      yenile(ad + (aktif ? ' yeniden etkin, aynı koduyla girebilir.' : ' pasife alındı.'));
    }).catch(function () {
      buton.disabled = false;
      mesaj.textContent = 'Kaydedilemedi. İnternet bağlantını kontrol et.';
    });
  }

  function kart(sofor, yenile) {
    var b = yeni('section', 'ayar-bolum');
    var avatar = yeni('div', 'ayar-avatar');
    SoforGiris.avatarEkle(avatar, sofor.ad, sofor.foto);
    b.appendChild(avatar);
    b.appendChild(yeni('h3', '', sofor.ad));
    if (sofor.telefon) {
      var tel = yeni('a', 'sofor-telefon', sofor.telefon);
      tel.href = 'tel:' + sofor.telefon.replace(/[^0-9+]/g, '');
      b.appendChild(tel);
    } else {
      b.appendChild(yeni('p', 'ayar-not', 'Telefon girilmemiş'));
    }
    if (sofor.not) b.appendChild(yeni('p', 'ayar-not', 'Not: ' + sofor.not));
    dugme(b, 'buton-ikincil', 'Bilgileri güncelle', function () {
      form(sofor, yenile, b);
    });
    var buton = dugme(b, 'buton-ikincil', 'Kodu yenile', function () {
      Arayuz.onayAc(sofor.ad + ' için yeni kod üretilsin mi? Eski kod artık çalışmaz.', function () {
        kodYenile(sofor.ad, buton, mesaj);
      });
    });
    if (Api.kayitVt()) {
      var pasif = dugme(b, 'buton-tehlike', 'Pasife al', function () {
        Arayuz.onayAc(sofor.ad + ' pasife alınsın mı? Artık uygulamaya giremez. Eski işleri ve kayıtları silinmez, istediğinde geri açabilirsin.', function () {
          aktifYap(sofor.ad, false, pasif, mesaj, yenile);
        });
      });
    }
    var mesaj = yeni('p', 'ayar-mesaj');
    b.appendChild(mesaj);
    return b;
  }

  function pasifKart(ad, yenile) {
    var b = yeni('section', 'ayar-bolum');
    b.appendChild(yeni('h3', '', ad));
    b.appendChild(yeni('p', 'ayar-not', 'Pasif: uygulamaya giremez.'));
    var buton = dugme(b, 'buton-ikincil', 'Yeniden etkinleştir', function () { aktifYap(ad, true, buton, mesaj, yenile); });
    var mesaj = yeni('p', 'ayar-mesaj');
    b.appendChild(mesaj);
    return b;
  }

  // kap verilirse ekran uygulama kabugunun kutusunda acilir: geri ve baslik
  // kabuktadir (ust bar, menu, telefonun geri tusu). Verilmezse tam ekran katman.
  function ac(kap) {
    var ekran = kap || document.getElementById('sofor-ayarlar-ekran');
    ekran.innerHTML = '';
    ekran.classList.remove('gizli');
    if (!kap) {
      dugme(ekran, 'buton-ikincil ayar-geri', '← Geri', function () {
        ekran.classList.add('gizli');
        ekran.innerHTML = '';
      });
      ekran.appendChild(yeni('h2', 'sofor-giris-baslik', 'Şoförler'));
    }
    var ekle = dugme(ekran, 'buton-birincil', '+ Yeni ekip arkadaşı', function () {
      ekle.classList.add('gizli');
      liste.insertBefore(form(null, yukle), liste.firstChild);
    });
    var liste = yeni('div', 'sofor-listesi');
    ekran.appendChild(liste);

    // Kayıt sonrası ya da vazgeçince listeyi yeniler; ileti en üstte kalır.
    function yukle(ileti) {
      ekle.classList.remove('gizli');
      liste.innerHTML = '';
      liste.appendChild(yeni('p', 'ayar-mesaj', 'Yükleniyor…'));
      var ust = typeof ileti === 'string' ? ileti : '';
      Api.get('sofor_listesi').then(function (yanit) {
        if (!yanit.ok) throw new Error('yanit');
        liste.innerHTML = '';
        if (ust) liste.appendChild(yeni('p', 'ayar-mesaj', ust));
        if (!yanit.soforler.length) {
          liste.appendChild(yeni('p', 'ayar-mesaj', 'Kayıtlı ekip arkadaşı yok. Yukarıdan ekleyebilirsin.'));
        }
        yanit.soforler.forEach(function (s) { liste.appendChild(kart(s, yukle)); });
        if (Api.kayitVt()) (yanit.pasifler || []).forEach(function (ad) { liste.appendChild(pasifKart(ad, yukle)); });
      }).catch(function () {
        liste.innerHTML = '';
        liste.appendChild(yeni('p', 'ayar-mesaj', 'Şoförler yüklenemedi. İnternet bağlantını kontrol et.'));
        dugme(liste, 'buton-ikincil', 'Tekrar dene', function () { yukle(); });
      });
    }
    yukle();
  }

  return { ac: ac };
})();
