// Soforun ust menusu ve ayarlar ekrani (docs/features/05-driver-app.md).
// Kayitlar dogrudan gonderilir, cevrimdisi kuyruga girmez: giris kodu
// cihazda saklanmamali. Telefon numarasi da cihaza yazilmaz.

var SoforAyarlar = (function () {
  var FOTO_KENAR = 192;
  var FOTO_MAX_UZUNLUK = 40000; // sunucudaki sinirla ayni
  var ad = null;

  function el(id) { return document.getElementById(id); }

  function yeni(etiket, sinif, metin) {
    var o = document.createElement(etiket);
    if (sinif) o.className = sinif;
    if (metin) o.textContent = metin;
    return o;
  }

  function profilOnbellegi() {
    var o = Depo.oku('sofor_profilleri');
    return o && o.veri && o.veri.profiller ? o.veri.profiller : [];
  }

  function onbellekFotosu() {
    var p = profilOnbellegi().filter(function (x) { return x.ad === ad; })[0];
    return p && p.foto ? p.foto : '';
  }

  function onbellegeFotoYaz(foto) {
    var profiller = profilOnbellegi();
    if (!profiller.length) return;
    profiller.forEach(function (p) {
      if (p.ad !== ad) return;
      if (foto) p.foto = foto;
      else delete p.foto;
    });
    Depo.kaydet('sofor_profilleri', { ok: true, profiller: profiller });
  }

  function avatarCiz(kap, foto) {
    kap.innerHTML = '';
    SoforGiris.avatarEkle(kap, ad, foto);
  }

  // Ad her durum yenilemesinde yeniden gelir; ayniysa tekrar cizilmez.
  function ustGuncelle(yeniAd) {
    var buton = el('profil-buton');
    if (!buton) return;
    var goster = !!(Oturum.mod() === 'sofor' && Oturum.gecerliMi() && yeniAd);
    buton.classList.toggle('gizli', !goster);
    el('ust-bar').classList.toggle('profilli', goster);
    if (!goster || yeniAd === ad) return;
    ad = yeniAd;
    avatarCiz(buton, onbellekFotosu());
  }

  function bagla() {
    var buton = el('profil-buton');
    var menu = el('profil-menu');
    buton.addEventListener('click', function () { menu.classList.toggle('gizli'); });
    el('profil-ayarlar').addEventListener('click', function () {
      menu.classList.add('gizli');
      ac();
    });
    el('profil-makineler').addEventListener('click', function () {
      menu.classList.add('gizli');
      SoforMakineler.ac();
    });
    el('profil-cikis').addEventListener('click', function () { Uygulama.cikisYap(); });
    document.addEventListener('click', function (e) {
      if (!buton.contains(e.target) && !menu.contains(e.target)) menu.classList.add('gizli');
    });
  }

  function hataMetni(yanit) {
    if (yanit.hata === 'telefon_gecersiz') return 'Numarada yalnız rakam, boşluk ve + ( ) - olabilir.';
    if (yanit.hata === 'foto_gecersiz') return 'Bu fotoğraf kaydedilemedi, başka bir tane dene.';
    if (yanit.hata === 'kod_yanlis') return 'Şimdiki kod yanlış.';
    if (yanit.hata === 'kilitli') return 'Çok fazla deneme, ' + yanit.kalan_saniye + ' saniye sonra tekrar dene.';
    if (yanit.hata === 'gunluk_sinir') return 'Bugün çok fazla yanlış deneme oldu. Yöneticine haber ver ya da yarın tekrar dene.';
    return 'Kaydedilemedi, tekrar dene.';
  }

  // Kaydederken dugme kapali kalir; sonuc ayni bolumun mesaj satirina yazilir.
  function kaydet(eylem, params, buton, mesaj, basariMetni, basarili) {
    buton.disabled = true;
    mesaj.textContent = 'Kaydediliyor…';
    Api.post(eylem, Object.assign({ istemci_islem_id: Kuyruk.uuid() }, params)).then(function (yanit) {
      buton.disabled = false;
      if (Uygulama.yetkisizse(yanit)) return;
      if (!yanit.ok) { mesaj.textContent = hataMetni(yanit); return; }
      mesaj.textContent = basariMetni;
      if (basarili) basarili();
    }).catch(function () {
      buton.disabled = false;
      mesaj.textContent = 'Kaydedilemedi. İnternet bağlantını kontrol et.';
    });
  }

  // Kare kirpip kucultur; saydam gorseller beyaz zemine cizilir.
  function fotoKucult(dosya) {
    return new Promise(function (coz, reddet) {
      var adres = URL.createObjectURL(dosya);
      var gorsel = new Image();
      gorsel.onload = function () {
        var kenar = Math.min(gorsel.naturalWidth, gorsel.naturalHeight);
        var tuval = document.createElement('canvas');
        tuval.width = FOTO_KENAR;
        tuval.height = FOTO_KENAR;
        var c = tuval.getContext('2d');
        c.fillStyle = '#fff';
        c.fillRect(0, 0, FOTO_KENAR, FOTO_KENAR);
        c.drawImage(gorsel, (gorsel.naturalWidth - kenar) / 2, (gorsel.naturalHeight - kenar) / 2, kenar, kenar,
          0, 0, FOTO_KENAR, FOTO_KENAR);
        URL.revokeObjectURL(adres);
        var kalite = 0.85;
        var veri = tuval.toDataURL('image/jpeg', kalite);
        while (veri.length > FOTO_MAX_UZUNLUK && kalite > 0.4) {
          kalite -= 0.15;
          veri = tuval.toDataURL('image/jpeg', kalite);
        }
        coz(veri);
      };
      gorsel.onerror = function () {
        URL.revokeObjectURL(adres);
        reddet(new Error('okunamadi'));
      };
      gorsel.src = adres;
    });
  }

  function bolum(ekran, baslik) {
    var b = yeni('section', 'ayar-bolum');
    b.appendChild(yeni('h3', '', baslik));
    ekran.appendChild(b);
    return b;
  }

  function girdi(kap, id, etiket, tur) {
    var l = yeni('label', 'ayar-etiket', etiket);
    var g = yeni('input', 'ayar-girdi');
    g.id = id;
    g.type = tur;
    g.autocomplete = 'off';
    l.appendChild(g);
    kap.appendChild(l);
    return g;
  }

  function dugme(kap, sinif, metin, tiklaninca) {
    var b = yeni('button', 'buton ' + sinif, metin);
    b.type = 'button';
    b.addEventListener('click', tiklaninca);
    kap.appendChild(b);
    return b;
  }

  function fotoBolumu(ekran) {
    var kap = bolum(ekran, 'Fotoğrafım');
    var onizleme = yeni('div', 'ayar-avatar');
    kap.appendChild(onizleme);

    var dosya = yeni('input', 'gizli');
    dosya.id = 'ayar-foto-dosya';
    dosya.type = 'file';
    dosya.accept = 'image/*';
    kap.appendChild(dosya);

    var sec = dugme(kap, 'buton-ikincil', 'Fotoğraf seç', function () { dosya.click(); });
    var kaldir = dugme(kap, 'buton-tehlike', 'Fotoğrafı kaldır', function () {
      Arayuz.onayAc('Fotoğrafın kaldırılsın mı?', function () { gonder('', kaldir, 'Fotoğraf kaldırıldı'); });
    });
    kap.appendChild(yeni('p', 'ayar-not', 'Bu fotoğraf giriş ekranında, uygulama linkini bilen herkese görünür.'));
    var mesaj = yeni('p', 'ayar-mesaj');
    kap.appendChild(mesaj);

    function goster(foto) {
      avatarCiz(onizleme, foto);
      kaldir.classList.toggle('gizli', !foto);
    }

    function gonder(foto, buton, basariMetni) {
      kaydet('ayar_foto', { foto: foto }, buton, mesaj, basariMetni, function () {
        onbellegeFotoYaz(foto);
        goster(foto);
        avatarCiz(el('profil-buton'), foto);
      });
    }

    dosya.addEventListener('change', function () {
      var secilen = dosya.files && dosya.files[0];
      if (!secilen) return;
      fotoKucult(secilen).then(function (veri) {
        gonder(veri, sec, 'Fotoğraf kaydedildi');
      }).catch(function () {
        mesaj.textContent = 'Bu fotoğraf okunamadı, başka bir tane dene.';
      });
      dosya.value = ''; // ayni dosya tekrar secilebilsin
    });

    goster(onbellekFotosu());
    return goster;
  }

  function telefonBolumu(ekran, yukle) {
    var kap = bolum(ekran, 'Telefonum');
    var telefon = girdi(kap, 'ayar-telefon', 'Telefon numarası', 'tel');
    telefon.maxLength = 20;
    telefon.disabled = true;
    var buton = dugme(kap, 'buton-birincil', 'Telefonu kaydet', function () {
      kaydet('ayar_telefon', { telefon: telefon.value }, buton, mesaj, 'Kaydedildi');
    });
    buton.disabled = true;
    var mesaj = yeni('p', 'ayar-mesaj', 'Yükleniyor…');
    kap.appendChild(mesaj);
    var tekrar = dugme(kap, 'buton-ikincil', 'Tekrar dene', function () { yukle(); });
    tekrar.classList.add('gizli');

    return {
      yukleniyor: function () {
        mesaj.textContent = 'Yükleniyor…';
        tekrar.classList.add('gizli');
      },
      doldur: function (deger) {
        telefon.value = deger;
        telefon.disabled = false;
        buton.disabled = false;
        mesaj.textContent = '';
      },
      hata: function () {
        mesaj.textContent = 'Bilgiler yüklenemedi. İnternet bağlantını kontrol et.';
        tekrar.classList.remove('gizli');
      }
    };
  }

  function kodBolumu(ekran) {
    var kap = bolum(ekran, 'Giriş kodum');
    var alanlar = [
      girdi(kap, 'ayar-eski-kod', 'Şimdiki kod', 'password'),
      girdi(kap, 'ayar-yeni-kod', 'Yeni kod (4 rakam)', 'password'),
      girdi(kap, 'ayar-yeni-kod2', 'Yeni kod tekrar', 'password')
    ];
    alanlar.forEach(function (g) {
      g.inputMode = 'numeric';
      g.maxLength = 4;
    });
    var buton = dugme(kap, 'buton-birincil', 'Kodu değiştir', function () {
      var eski = alanlar[0].value, yeniKod = alanlar[1].value, tekrar = alanlar[2].value;
      if (!/^\d{4}$/.test(eski) || !/^\d{4}$/.test(yeniKod)) { mesaj.textContent = 'Kodlar 4 rakam olmalı.'; return; }
      if (yeniKod !== tekrar) { mesaj.textContent = 'Yeni kodlar aynı değil.'; return; }
      kaydet('ayar_kod', { eski_kod: eski, yeni_kod: yeniKod }, buton, mesaj, 'Kodun değişti', function () {
        alanlar.forEach(function (g) { g.value = ''; });
      });
    });
    var mesaj = yeni('p', 'ayar-mesaj');
    kap.appendChild(mesaj);
  }

  function kapat() {
    var ekran = el('sofor-ayarlar-ekran');
    ekran.classList.add('gizli');
    ekran.innerHTML = '';
  }

  function ac() {
    var ekran = el('sofor-ayarlar-ekran');
    ekran.innerHTML = '';
    ekran.classList.remove('gizli');
    dugme(ekran, 'buton-ikincil ayar-geri', '← Geri', kapat);
    ekran.appendChild(yeni('h2', 'sofor-giris-baslik', 'Ayarlar · ' + ad));

    var fotoGoster = fotoBolumu(ekran);
    var telefon = telefonBolumu(ekran, yukle);
    kodBolumu(ekran);

    function yukle() {
      telefon.yukleniyor();
      Api.get('ayarlarim').then(function (yanit) {
        if (Uygulama.yetkisizse(yanit)) return;
        if (!yanit.ok) throw new Error('yanit');
        telefon.doldur(yanit.telefon);
        onbellegeFotoYaz(yanit.foto);
        fotoGoster(yanit.foto);
        avatarCiz(el('profil-buton'), yanit.foto);
      }).catch(telefon.hata);
    }
    yukle();
  }

  return { bagla: bagla, ustGuncelle: ustGuncelle, ac: ac };
})();
