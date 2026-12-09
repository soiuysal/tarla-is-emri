// Yonetici ekrani: tum is emirleri listesi (planlanan, devam eden, tamamlanan,
// iptal). Yalniz yonetici modunda, ilk acilista yuklenir.

var YoneticiFaaliyet = (function () {
  var GRUPLAR = [
    { anahtar: 'plan', etiket: 'Planlanan', durumlar: ['Yapılacak'] },
    { anahtar: 'devam', etiket: 'Devam eden', durumlar: ['Başlandı', 'Yarım kaldı'] },
    { anahtar: 'tamam', etiket: 'Tamamlanan', durumlar: ['Tamamlandı'] },
    { anahtar: 'iptal', etiket: 'İptal', durumlar: ['İptal'] }
  ];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function bugunStr() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
  }

  function tarihYaz(s) {
    var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + '.' + m[2] + '.' + m[1] : 'tarihsiz';
  }

  // Tek gunluk is: tarih; aralikli is: baslangic – bitis.
  function aralikYaz(i) {
    return tarihYaz(i.planlanan_tarih) + (i.bitis_tarihi ? ' – ' + tarihYaz(i.bitis_tarihi) : '');
  }

  // opts: { kap, tarla(id), gecmisHtml(isId, cb), detayAc(tarla), toast, degisti() }
  function baglan(opts) {
    var durum = { isler: null, grup: 'plan', tur: '', acikIs: null, hata: '' };

    function yukle() {
      if (!durum.isler) opts.kap.innerHTML = '<p class="yf-bos">Yükleniyor…</p>';
      return Api.get('durum', { tumu: '1' }).then(function (y) {
        if (!y.ok) throw new Error(y.hata);
        durum.isler = y.is_emirleri;
        durum.hata = '';
        ciz();
      }).catch(function () {
        durum.hata = 'Liste alınamadı, internetini kontrol et.';
        ciz();
      });
    }

    function adi(i) {
      var t = opts.tarla(i.tarla_id);
      return t ? t.ad : 'Bilinmeyen tarla';
    }

    function sirala(liste) {
      var tamam = durum.grup === 'tamam' || durum.grup === 'iptal';
      return liste.slice().sort(function (a, b) {
        var x = tamam ? (a.tamamlanma_zamani || a.planlanan_tarih) : a.planlanan_tarih;
        var y = tamam ? (b.tamamlanma_zamani || b.planlanan_tarih) : b.planlanan_tarih;
        if (x === y) return adi(a).localeCompare(adi(b), 'tr');
        return (x < y ? -1 : 1) * (tamam ? -1 : 1);
      });
    }

    function ciz() {
      if (!durum.isler) { opts.kap.innerHTML = '<p class="yf-bos">' + esc(durum.hata) + '</p>'; return; }
      var turler = [];
      durum.isler.forEach(function (i) { if (i.is_turu && turler.indexOf(i.is_turu) === -1) turler.push(i.is_turu); });
      if (durum.tur && turler.indexOf(durum.tur) === -1) durum.tur = '';
      var suzulu = durum.isler.filter(function (i) { return !durum.tur || i.is_turu === durum.tur; });
      var grup = GRUPLAR.filter(function (g) { return g.anahtar === durum.grup; })[0];
      var liste = sirala(suzulu.filter(function (i) { return grup.durumlar.indexOf(i.durum) > -1; }));
      var alan = liste.reduce(function (s, i) { return s + (Number(i.alan_da) || 0); }, 0);

      opts.kap.innerHTML = '<div class="yf-ust"><div class="yf-cipler">' + GRUPLAR.map(function (g) {
        var n = suzulu.filter(function (i) { return g.durumlar.indexOf(i.durum) > -1; }).length;
        return '<button type="button" class="cip' + (g.anahtar === durum.grup ? ' secili' : '') + '" data-grup="' + g.anahtar + '">' + g.etiket + ' (' + n + ')</button>';
      }).join('') + '</div>' +
        '<select class="tc-girdi yf-tur"><option value="">Tüm iş türleri</option>' + turler.map(function (t) {
          return '<option' + (t === durum.tur ? ' selected' : '') + '>' + esc(t) + '</option>';
        }).join('') + '</select>' +
        '<div class="yf-toplam">' + liste.length + ' iş · ' + Arayuz.sayiStr(Math.round(alan * 10) / 10) + ' da' +
        (durum.hata ? ' · ' + esc(durum.hata) : '') + '</div></div>' +
        '<ul class="yf-liste">' + (liste.length ? liste.map(satirHtml).join('') : '<li class="yf-bos">Bu grupta iş yok.</li>') + '</ul>';
      bagla();
    }

    function satirHtml(i) {
      var sonGun = i.bitis_tarihi || i.planlanan_tarih;
      var gecikti = i.durum === 'Yapılacak' && sonGun && sonGun < bugunStr();
      var kim = i.durum === 'Tamamlandı' ? i.tamamlayan : i.baslayanlar;
      var html = '<li class="yf-satir" data-is="' + esc(i.is_id) + '"><button type="button" class="yf-ozet">' +
        '<span class="yf-baslik"><strong>' + esc(adi(i)) + '</strong><span>' + Arayuz.sayiStr(i.alan_da) + ' da</span></span>' +
        '<span class="yf-alt">' + esc(i.is_turu) + (i.alt_tur ? ' · ' + esc(i.alt_tur) : '') + '</span>' +
        '<span class="yf-alt">' + aralikYaz(i) + (gecikti ? ' <b class="yf-gec">gecikti</b>' : '') +
        (i.durum === 'Yarım kaldı' && i.ilerleme_yuzde ? ' · %' + esc(i.ilerleme_yuzde) : '') +
        (kim ? ' · ' + esc(kim) : '') +
        (i.durum === 'Tamamlandı' ? ' · tamamlandı ' + tarihYaz(i.tamamlanma_zamani) : '') + '</span></button>';
      if (durum.acikIs !== i.is_id) return html + '</li>';

      html += '<div class="yf-detay">' + (i.girdiler || []).map(function (g) {
        return '<div>' + esc(g.ad) + (g.doz !== '' ? ' ' + Arayuz.sayiStr(g.doz) + ' ' + esc(g.birim) + '/da → toplam ' + Arayuz.sayiStr(g.toplam) + ' ' + esc(g.birim) : ' (doz yok)') + '</div>';
      }).join('') +
        (i.plan_notu ? '<div>Not: ' + esc(i.plan_notu) + '</div>' : '') +
        (i.sofor_notu ? '<div>Şoför notu: ' + esc(i.sofor_notu) + '</div>' : '') +
        '<div class="olcum-eylemler">' +
        '<button type="button" data-eylem="gecmis">Geçmiş</button>' +
        (opts.tarla(i.tarla_id) ? '<button type="button" data-eylem="tarla">Tarlayı aç</button>' : '') +
        (i.durum === 'Yapılacak' ? '<button type="button" data-eylem="iptal" class="yf-iptal">İptal et</button>' : '') +
        '</div><div class="yf-gecmis"></div></div></li>';
      return html;
    }

    function bagla() {
      opts.kap.querySelectorAll('[data-grup]').forEach(function (b) {
        b.addEventListener('click', function () { durum.grup = b.getAttribute('data-grup'); durum.acikIs = null; ciz(); });
      });
      opts.kap.querySelector('.yf-tur').addEventListener('change', function (e) { durum.tur = e.target.value; ciz(); });
      opts.kap.querySelectorAll('.yf-satir').forEach(function (li) {
        var isId = li.getAttribute('data-is');
        var is = durum.isler.filter(function (i) { return i.is_id === isId; })[0];
        li.querySelector('.yf-ozet').addEventListener('click', function () {
          durum.acikIs = durum.acikIs === isId ? null : isId;
          var kaydirma = opts.kap.scrollTop;
          ciz();
          opts.kap.scrollTop = kaydirma;
        });
        li.querySelectorAll('[data-eylem]').forEach(function (b) {
          b.addEventListener('click', function () {
            var eylem = b.getAttribute('data-eylem');
            if (eylem === 'tarla') opts.detayAc(opts.tarla(is.tarla_id));
            if (eylem === 'gecmis') {
              var kutu = li.querySelector('.yf-gecmis');
              kutu.textContent = 'Yükleniyor…';
              opts.gecmisHtml(isId, function (html) { kutu.innerHTML = html; });
            }
            if (eylem === 'iptal') iptalEt(b, is);
          });
        });
      });
    }

    function iptalEt(buton, is) {
      if (!window.confirm(adi(is) + ' · ' + is.is_turu + ' (' + aralikYaz(is) + ') iptal edilsin mi?')) return;
      buton.disabled = true;
      Api.post('is_iptal', { is_id: is.is_id, istemci_islem_id: 'iptal-' + is.is_id + '-' + Date.now() }).then(function (y) {
        if (!y.ok) {
          opts.toast(y.hata === 'is_baslamis' ? 'Bu iş başlamış, iptal edilemez.' : 'İptal edilemedi (' + y.hata + ').', 'hata');
        } else {
          opts.toast('İş iptal edildi.', 'bilgi');
          opts.degisti();
        }
        return yukle();
      }).catch(function () {
        buton.disabled = false;
        opts.toast('Bağlantı yok, iptal edilmedi.', 'hata');
      });
    }

    return { yukle: yukle };
  }

  return { baglan: baglan };
})();
