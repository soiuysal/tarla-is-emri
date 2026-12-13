// Netflix tarzi profil + kod giris ekrani (sofor-girisi tasarim dokumani,
// 2026-12-09-sofor-girisi-design.md). avatarSlug saf fonksiyondur ve
// otomatik test edilir; baslat() DOM/Api/Depo gerektirdigi icin
// tarayicida elle dogrulanir (bkz. planin Adim 7'si).

var SoforGiris = (function () {
  var HARF_ESLEME = {
    'ü': 'u', 'Ü': 'u', 'ö': 'o', 'Ö': 'o', 'ç': 'c', 'Ç': 'c',
    'ş': 's', 'Ş': 's', 'ğ': 'g', 'Ğ': 'g', 'ı': 'i', 'İ': 'i'
  };
  var RENK_PALETI = ['#2e7d32', '#1565c0', '#6a1b9a', '#ad1457', '#e65100', '#00695c'];

  function avatarSlug(ad) {
    var s = (ad || '').split('').map(function (h) {
      return HARF_ESLEME[h] !== undefined ? HARF_ESLEME[h] : h;
    }).join('');
    s = s.toLowerCase();
    s = s.replace(/\s+/g, '-');
    s = s.replace(/[^a-z0-9-]/g, '');
    return s;
  }

  function renkSec(ad) {
    var toplam = 0;
    for (var i = 0; i < (ad || '').length; i++) toplam += ad.charCodeAt(i);
    return RENK_PALETI[toplam % RENK_PALETI.length];
  }

  // Yuklenen fotograf, yoksa depodaki dosya, o da yoksa bas harf.
  function avatarEkle(kap, ad, foto) {
    var avatar = document.createElement('img');
    avatar.className = 'avatar';
    avatar.alt = ad;
    var dosya = 'img/soforler/' + avatarSlug(ad) + '.webp';
    avatar.src = foto || dosya;
    avatar.onerror = function () {
      if (avatar.src === foto) { avatar.src = dosya; return; }
      avatar.onerror = null;
      avatar.style.display = 'none';
      var daire = document.createElement('div');
      daire.className = 'avatar avatar-harf';
      daire.style.background = renkSec(ad);
      daire.textContent = (ad || '?').charAt(0).toUpperCase();
      kap.insertBefore(daire, avatar);
    };
    kap.appendChild(avatar);
  }

  function profilKartiOlustur(ad, foto, tiklaninca) {
    var kart = document.createElement('button');
    kart.type = 'button';
    kart.className = 'profil-kart';

    var isim = document.createElement('div');
    isim.className = 'profil-isim';
    isim.textContent = ad;

    avatarEkle(kart, ad, foto);
    kart.appendChild(isim);
    kart.addEventListener('click', function () { tiklaninca(ad); });
    return kart;
  }

  function profilleriCiz(container, profiller, tiklaninca) {
    container.innerHTML = '';
    var baslik = document.createElement('h2');
    baslik.className = 'sofor-giris-baslik';
    baslik.textContent = 'Kimsin?';
    container.appendChild(baslik);

    var izgara = document.createElement('div');
    izgara.className = 'profil-izgara';
    profiller.forEach(function (p) {
      izgara.appendChild(profilKartiOlustur(p.ad, p.foto, tiklaninca));
    });
    container.appendChild(izgara);
  }

  function kodEkraniCiz(container, ad, geriDon, tamamlandi) {
    container.innerHTML = '';
    var baslik = document.createElement('h2');
    baslik.className = 'sofor-giris-baslik';
    baslik.textContent = 'Merhaba ' + ad;
    container.appendChild(baslik);

    var hataSatir = document.createElement('div');
    hataSatir.className = 'kod-hata';
    container.appendChild(hataSatir);

    var goster = document.createElement('div');
    goster.className = 'kod-goster';
    container.appendChild(goster);

    var girilen = '';
    var kilitliMi = false;

    function kilitle(saniye) {
      kilitliMi = true;
      hataSatir.textContent = 'Çok fazla deneme, ' + saniye + ' saniye sonra tekrar dene';
      setTimeout(function () {
        kilitliMi = false;
        hataSatir.textContent = '';
      }, saniye * 1000);
    }

    function guncelle() {
      var dolgu = girilen;
      while (dolgu.length < 4) dolgu += '•';
      goster.textContent = dolgu.split('').join(' ');
    }
    guncelle();

    function gonder() {
      Api.postGenel('sofor_girisi', { ad: ad, kod: girilen }).then(function (yanit) {
        if (yanit.ok) {
          tamamlandi(ad, yanit.token);
          return;
        }
        if (yanit.hata === 'kilitli') kilitle(yanit.kalan_saniye);
        else if (yanit.hata === 'gunluk_sinir') {
          kilitliMi = true;
          hataSatir.textContent = 'Bugün çok fazla yanlış deneme oldu. Yöneticine haber ver ya da yarın tekrar dene.';
        } else hataSatir.textContent = yanit.hata === 'kod_yanlis' ? 'Kod yanlış' : 'Bir sorun oldu, tekrar dene';
        girilen = '';
        guncelle();
      }).catch(function () {
        hataSatir.textContent = 'Bağlantı hatası, tekrar dene';
        girilen = '';
        guncelle();
      });
    }

    var tusTakimi = document.createElement('div');
    tusTakimi.className = 'kod-tus-takimi';
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'geri', '0', 'sil'].forEach(function (tus) {
      var buton = document.createElement('button');
      buton.type = 'button';
      if (tus === 'geri') {
        buton.className = 'kod-tus kod-tus-ikincil';
        buton.textContent = '←';
        buton.setAttribute('aria-label', 'Geri');
        buton.addEventListener('click', geriDon);
      } else if (tus === 'sil') {
        buton.className = 'kod-tus kod-tus-ikincil';
        buton.textContent = '⌫';
        buton.setAttribute('aria-label', 'Sil');
        buton.addEventListener('click', function () {
          girilen = girilen.slice(0, -1);
          if (!kilitliMi) hataSatir.textContent = '';
          guncelle();
        });
      } else {
        buton.className = 'kod-tus';
        buton.textContent = tus;
        buton.addEventListener('click', function () {
          if (kilitliMi || girilen.length >= 4) return;
          girilen += tus;
          hataSatir.textContent = '';
          guncelle();
          if (girilen.length === 4) gonder();
        });
      }
      tusTakimi.appendChild(buton);
    });
    container.appendChild(tusTakimi);
  }

  function mesajGoster(container, metin, tekrarDene) {
    container.innerHTML = '';
    var satir = document.createElement('p');
    satir.className = 'sofor-giris-baslik';
    satir.textContent = metin;
    container.appendChild(satir);
    if (!tekrarDene) return;
    var buton = document.createElement('button');
    buton.type = 'button';
    buton.className = 'buton buton-birincil';
    buton.textContent = 'Tekrar dene';
    buton.addEventListener('click', tekrarDene);
    container.appendChild(buton);
  }

  function baslat(container, tamamlandi) {
    var profiller = null; // bilinen en guncel liste
    var cizilen = null; // ekrandaki izgaranin listesi (JSON)
    var kodEkraninda = false;

    function profilleriGoster() {
      kodEkraninda = false;
      cizilen = JSON.stringify(profiller);
      if (!profiller.length) {
        mesajGoster(container, 'Kayıtlı şoför yok. Yöneticine haber ver.', yukle);
        return;
      }
      profilleriCiz(container, profiller, function (ad) {
        kodEkraninda = true;
        kodEkraniCiz(container, ad, profilleriGoster, tamamlandi);
      });
    }

    // Gec gelen yanit, kod yazan soforu ekrandan atmaz; liste geri donunce cizilir.
    function yukle() {
      if (!profiller) mesajGoster(container, 'Yükleniyor…');
      Api.getGenel('sofor_profilleri').then(function (yanit) {
        if (!yanit.ok) throw new Error('yanit');
        Depo.kaydet('sofor_profilleri', yanit);
        profiller = yanit.profiller;
        if (!kodEkraninda && JSON.stringify(profiller) !== cizilen) profilleriGoster();
      }).catch(function () {
        if (!profiller) mesajGoster(container, 'İsimler yüklenemedi. İnternet bağlantını kontrol et.', yukle);
      });
    }

    var onbellek = Depo.oku('sofor_profilleri');
    if (onbellek && onbellek.veri && onbellek.veri.profiller) {
      profiller = onbellek.veri.profiller;
      profilleriGoster();
    }
    yukle();
  }

  return { avatarSlug: avatarSlug, avatarEkle: avatarEkle, baslat: baslat };
})();
