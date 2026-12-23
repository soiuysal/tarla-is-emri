// Tarla detayi: yonetim sekli ve "Kira odenen kisiler" (03-fields.md). Kayit sezonsuzdur; bu sezonun
// sozlesmesine yansitma ve kurallar veritabanindadir (goc 039). Tutar bu ekranda gosterilmez.

var TarlaDetayYonetim = {
  kur: function (B) {
    var YENI_SEZON = 'Bu sezon ödeme yapıldığı için yeni sezonda geçerli olur.';

    function kiralikMi(tur) { return tur === 'icar' || tur === 'musterek'; }
    function kisiAl(id) { return B.kisiBul(id) || { id: id, ad: 'Kira alıcısı' }; }
    // sonuc: 'simdi' ya da 'yeni_sezon'
    function kiraMesaji(metin) {
      return function (sonuc) { return sonuc === 'yeni_sezon' ? metin + ' ' + YENI_SEZON : metin; };
    }

    function payMetni(k) {
      if (k.ozel) return 'Tarlanın bir kısmı · ' + B.sayi(k.alan_da) + ' da';
      if (k.oran > 0.995) return 'Tüm alan';
      return 'Pay ' + B.sayi(Math.round(k.oran * 10000) / 10000) + ' · ' + B.sayi(k.alan_da) + ' da';
    }

    function kisilerHtml(d) {
      // Bu sezonun sozlesmesi kayittan farkliysa (odeme yapildiktan sonra degisti) acikca yazilir.
      return d.sezonKiralari.map(function (k) {
        return '<p class="td-alt">Bu sezon: <strong>' + B.esc(kisiAl(k.muhatap_id).ad) + '</strong> · ' + payMetni(k) + (k.odendi ? ' (ödeme yapıldı)' : '') + '</p>';
      }).join('') + (d.kiralar.length ? d.kiralar.map(function (k) {
        var alt = (k.tur === 'muvafakatname' ? 'Muvafakatname' : 'Kira') + ' · ' + payMetni(k) + (k.bu_sezon ? '' : ' · Yeni sezondan itibaren');
        return '<div data-alici="' + k.muhatap_id + '">' + B.kisiKartiHtml(kisiAl(k.muhatap_id), alt,
          '<button type="button" class="td-sil" data-cikar="' + k.muhatap_id + '">Bu tarladan çıkar</button>') + '</div>';
      }).join('') : '<p class="td-alt">Henüz kira ödenen kişi eklenmemiş.</p>');
    }

    function yonetimCiz() {
      var el = B.bolum('yonetim');
      var d = B.ctx.detay;
      var tarla = B.ctx.tarla;
      var tur = d.yonetimTuru;
      var kiralik = kiralikMi(tur);
      var html = '<select id="td-tur" class="tc-girdi">' + B.YONETIM.map(function (y) {
        return '<option value="' + y[0] + '"' + (y[0] === tur ? ' selected' : '') + '>' + y[1] + '</option>';
      }).join('') + '</select>';
      if (kiralik) {
        html += '<h4>Kira ödenen kişiler</h4>' + kisilerHtml(d) +
          '<h4>Kira ödenen kişi ekle</h4><div id="td-sahip-secici"></div>' +
          '<div class="td-izgara td-tek"><label>Pay (boş bırakırsan tüm alan; örn. 1/2 ya da 0.5)<input id="td-kira-pay" class="tc-girdi" maxlength="30"></label></div>' +
          '<button type="button" id="td-sahip-ekle" class="tc-birincil">Kişiyi ekle</button>';
      }
      // Kiralik olmasa da bu sezon odenmis sozlesme kalmis olabilir.
      else html += d.sezonKiralari.length ? kisilerHtml({ kiralar: [], sezonKiralari: d.sezonKiralari }).replace(/<p class="td-alt">Henüz.*$/, '') : '';
      if (kiralik || d.sezonKiralari.length) {
        html += '<a class="td-link" href="finans.html#kira" target="_blank" rel="noopener">Sözleşme ve ödemeler: finans Kira ekranı ↗</a>';
      }
      el.innerHTML = html;
      el.classList.remove('td-bos');
      var turAdi = (B.YONETIM.filter(function (y) { return y[0] === tur; })[0] || [0, 'Seçilmedi'])[1];
      B.bolum('yon-ozet').textContent = turAdi + (kiralik && d.kiralar.length ? ' · ' + d.kiralar.length + ' kişi' : '');
      B.yonetimAcKapa();

      el.querySelector('#td-tur').addEventListener('change', function () {
        var secici = this;
        function kaydet() {
          B.kaydet(secici, function () {
            return TarlaVeri.yonetimKaydet(tarla, secici.value).catch(function (err) {
              secici.value = tur; // kaydedilmediyse eski deger gorunsun
              throw err;
            });
          }, 'Yönetim şekli kaydedildi.');
        }
        if (!d.kiralar.length || kiralikMi(secici.value)) { kaydet(); return; }
        Arayuz.onayAc('Bu tarladaki kira ödenen kişiler (' + d.kiralar.length + ') de çıkarılacak. Bu sezon ödemesi yapılmış sözleşme sezon sonuna kadar kalır. Devam edilsin mi?',
          kaydet, function () { secici.value = tur; });
      });
      if (!kiralik) return;

      var secici = B.kisiSecici(el.querySelector('#td-sahip-secici'), 'mal_sahibi');
      el.querySelector('#td-sahip-ekle').addEventListener('click', function () {
        var payMetin = el.querySelector('#td-kira-pay').value.trim();
        var oran = payMetin === '' ? 1 : B.hisseOrani(payMetin);
        if (oran == null) { B.ctx.secenek.toast('Payı 1/2 ya da 0.5 gibi yaz.', 'hata'); return; }
        B.kaydet(this, function () {
          return secici.degerAl().then(function (id) { return TarlaVeri.aliciEkle(tarla, id, oran); });
        }, kiraMesaji('Kira ödenen kişi eklendi.'));
      });
      el.querySelectorAll('[data-cikar]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = Number(b.getAttribute('data-cikar'));
          Arayuz.onayAc(kisiAl(id).ad + ' bu tarladan çıkarılsın mı? Diğer tarlaları etkilenmez.', function () {
            B.kaydet(b, function () { return TarlaVeri.aliciCikar(tarla, id); }, kiraMesaji('Kişi bu tarladan çıkarıldı.'));
          });
        });
      });
      B.kisiKartlariniBagla(el, function (kutu) {
        var eski = Number(kutu.closest('[data-alici]').getAttribute('data-alici'));
        var kayit = d.kiralar.filter(function (k) { return k.muhatap_id === eski; })[0];
        return {
          tur: 'mal_sahibi', pay: String(Math.round(kayit.oran * 10000) / 10000), mesaj: kiraMesaji('Kaydedildi.'),
          bagla: function (id, oran) {
            if (id === eski && Math.abs(oran - kayit.oran) <= 0.00005) return null;
            return TarlaVeri.aliciDegistir(tarla, eski, id, oran);
          }
        };
      });
    }

    return { yonetimCiz: yonetimCiz };
  }
};
