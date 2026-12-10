// Yoneticinin "Soforler" ekrani: fotograf, telefon, kod yenileme
// (docs/features/06-manager-app.md). Gerektiginde yuklenir, sofor paketinde
// yoktur. Numaralar ve yeni kod cihaza yazilmaz.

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

  function kart(sofor) {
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
    var buton = dugme(b, 'buton-ikincil', 'Kodu yenile', function () {
      Arayuz.onayAc(sofor.ad + ' için yeni kod üretilsin mi? Eski kod artık çalışmaz.', function () {
        kodYenile(sofor.ad, buton, mesaj);
      });
    });
    var mesaj = yeni('p', 'ayar-mesaj');
    b.appendChild(mesaj);
    return b;
  }

  function ac() {
    var ekran = document.getElementById('sofor-ayarlar-ekran');
    ekran.innerHTML = '';
    ekran.classList.remove('gizli');
    dugme(ekran, 'buton-ikincil ayar-geri', '← Geri', function () {
      ekran.classList.add('gizli');
      ekran.innerHTML = '';
    });
    ekran.appendChild(yeni('h2', 'sofor-giris-baslik', 'Şoförler'));
    var liste = yeni('div', 'sofor-listesi');
    ekran.appendChild(liste);

    function yukle() {
      liste.innerHTML = '';
      liste.appendChild(yeni('p', 'ayar-mesaj', 'Yükleniyor…'));
      Api.get('sofor_listesi').then(function (yanit) {
        if (!yanit.ok) throw new Error('yanit');
        liste.innerHTML = '';
        if (!yanit.soforler.length) {
          liste.appendChild(yeni('p', 'ayar-mesaj', 'Kayıtlı şoför yok. Sheet’te Operasyon menüsünden yeni şoför ekle.'));
        }
        yanit.soforler.forEach(function (s) { liste.appendChild(kart(s)); });
      }).catch(function () {
        liste.innerHTML = '';
        liste.appendChild(yeni('p', 'ayar-mesaj', 'Şoförler yüklenemedi. İnternet bağlantını kontrol et.'));
        dugme(liste, 'buton-ikincil', 'Tekrar dene', yukle);
      });
    }
    yukle();
  }

  return { ac: ac };
})();
