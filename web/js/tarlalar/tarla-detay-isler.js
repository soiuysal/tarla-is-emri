// Tarla detayi: bu tarlanin isleri listesi ve yenilenmesi (03/04).

var TarlaDetayIsler = {
  kur: function (B) {
    function islerCiz(isler) {
      var el = B.bolum('isler');
      if (!isler.length) { el.textContent = 'Bu tarlada henüz iş emri yok.'; return; }
      el.classList.remove('td-bos');
      el.innerHTML = '<ul class="td-liste">' + isler.map(function (i, sira) {
        var girdiler = (i.girdiler || []).map(function (g) {
          return B.esc(g.ad) + (g.toplam !== '' && g.toplam != null ? ' ' + B.sayi(g.toplam) + ' ' + B.esc(g.birim) : '') +
            (g.doz !== '' && g.doz != null ? ' (' + B.esc(Arayuz.dozStr(g.doz)) + ' ' + B.esc(g.birim) + '/da)' : '');
        }).join(', ');
        return '<li class="td-is' + (sira < 3 ? '' : ' gizli') + '"><div><strong>' + B.esc(i.is_turu) + (i.alt_tur ? ' · ' + B.esc(i.alt_tur) : '') + '</strong>' +
          '<div class="td-alt">' + B.esc(i.planlanan_tarih) + (i.bitis_tarihi ? ' – ' + B.esc(i.bitis_tarihi) : '') + ' · ' + B.esc(i.durum) + (i.tamamlayan ? ' · ' + B.esc(i.tamamlayan) : '') + '</div>' +
          (girdiler ? '<div class="td-alt">' + girdiler + '</div>' : '') +
          (i.su_lt_da !== '' && i.su_lt_da != null ? '<div class="td-alt">Su: ' + B.esc(Arayuz.dozStr(i.su_lt_da)) + ' lt/da</div>' : '') +
          (i.durum === 'Tamamlandı' && i.hava ? '<div class="td-alt">Tamamlanırken hava: ' + B.esc(Arayuz.havaStr(i.hava)) + '</div>' : '') +
          '<div class="gecmis-liste gizli"></div></div>' +
          '<div class="td-is-eylem"><button type="button" class="td-sil" data-is="' + B.esc(i.is_id) + '">Geçmiş</button>' +
          (i.durum === 'Yapılacak' ? '<button type="button" class="td-sil" data-duzenle="' + B.esc(i.is_id) + '">Düzenle</button>' +
            '<button type="button" class="td-sil td-iptal" data-iptal="' + B.esc(i.is_id) + '">İptal et</button>' : '') + '</div></li>';
      }).join('') + '</ul>' +
        (isler.length > 3 ? '<button type="button" class="td-sil td-sil-genis td-notr td-tumu">Tümünü gör (' + isler.length + ')</button>' : '');
      var tumu = el.querySelector('.td-tumu');
      if (tumu) tumu.addEventListener('click', function () {
        el.querySelectorAll('.td-is.gizli').forEach(function (li) { li.classList.remove('gizli'); });
        tumu.remove();
      });
      el.querySelectorAll('[data-is]').forEach(function (b) {
        b.addEventListener('click', function () {
          var liste = b.closest('.td-is').querySelector('.gecmis-liste');
          if (!liste.classList.contains('gizli')) { liste.classList.add('gizli'); return; }
          liste.classList.remove('gizli');
          liste.textContent = 'Yükleniyor…';
          B.ctx.secenek.gecmisHtml(b.getAttribute('data-is'), function (html) { liste.innerHTML = html; });
        });
      });

      // Buradaki degisiklik yalniz bu tarlanin isini etkiler.
      function isBul(id) { return isler.filter(function (i) { return i.is_id === id; })[0]; }
      el.querySelectorAll('[data-duzenle]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = B.ctx.tarla.tarla_id;
          B.ctx.secenek.isDuzenle([isBul(b.getAttribute('data-duzenle'))], [B.ctx.tarla.ad], function () { islerYenile(id); });
        });
      });
      el.querySelectorAll('[data-iptal]').forEach(function (b) {
        b.addEventListener('click', function () {
          var is = isBul(b.getAttribute('data-iptal'));
          var id = B.ctx.tarla.tarla_id;
          var secenek = B.ctx.secenek;
          Arayuz.onayAc(is.is_turu + ' (' + Arayuz.tarihStr(is.planlanan_tarih) + ') iptal edilsin mi?', function () {
            b.disabled = true;
            Api.post('is_iptal', { is_id: is.is_id, istemci_islem_id: 'iptal-' + is.is_id + '-' + Date.now() }).then(function (y) {
              if (!y.ok) {
                b.disabled = false;
                secenek.toast(y.hata === 'is_baslamis' ? 'Bu iş başlamış, iptal edilemez.' : 'İptal edilemedi. İnternetini kontrol edip tekrar dene.', 'hata');
                return;
              }
              secenek.toast('İş iptal edildi.', 'bilgi');
              secenek.isDegisti();
              islerYenile(id);
            }).catch(function () {
              b.disabled = false;
              secenek.toast('Bağlantı yok, iptal edilmedi.', 'hata');
            });
          });
        });
      });
    }

    function islerYenile(id) {
      if (B.acikTarlaId !== id) return;
      TarlaVeri.isler(id).then(function (y) {
        if (B.acikTarlaId === id) islerCiz(y.isler);
      }).catch(function () { /* liste eski haliyle kalir */ });
    }

    return { islerCiz: islerCiz };
  }
};
