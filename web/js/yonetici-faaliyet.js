// Yonetici ekrani: tum is emirleri listesi (planlanan, devam eden, tamamlanan,
// iptal). Birlikte acilan isler tek satirda toplanir; gruba ya da tek ise
// islem yapilabilir. Yalniz yonetici modunda, ilk acilista yuklenir.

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

  // opts: { kap, tarla(id), gecmisHtml(isId, cb), detayAc(tarla), duzenle(isler, adlar), toast, degisti() }
  function baglan(opts) {
    // haric: acik grupta isareti kaldirilan isler.
    var durum = { isler: null, grup: 'plan', tur: '', acikIs: null, acikGrup: null, haric: {}, hata: '' };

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
        '<ul class="yf-liste">' + (liste.length ? kayitlarHtml(liste) : '<li class="yf-bos">Bu grupta iş yok.</li>') + '</ul>';
      bagla();
    }

    function yenidenCiz() {
      var kaydirma = opts.kap.scrollTop;
      ciz();
      opts.kap.scrollTop = kaydirma;
    }

    // Ayni grubun listede en az iki isi varsa tek satirda toplanir.
    function kayitlarHtml(liste) {
      var uyeler = {};
      liste.forEach(function (i) { if (i.grup_id) (uyeler[i.grup_id] = uyeler[i.grup_id] || []).push(i); });
      var yazilan = {};
      return liste.map(function (i) {
        var g = uyeler[i.grup_id];
        if (!g || g.length < 2) return satirHtml(i, false);
        if (yazilan[i.grup_id]) return '';
        yazilan[i.grup_id] = true;
        return grupHtml(i.grup_id, g);
      }).join('');
    }

    function secililer(uyeler) {
      return uyeler.filter(function (i) { return !durum.haric[i.is_id]; });
    }

    function gecikmisMi(i) {
      var sonGun = i.bitis_tarihi || i.planlanan_tarih;
      return i.durum === 'Yapılacak' && !!sonGun && sonGun < bugunStr();
    }

    function grupHtml(grupId, uyeler) {
      var acik = durum.acikGrup === grupId;
      var ilk = uyeler[0];
      var altTur = uyeler.every(function (i) { return i.alt_tur === ilk.alt_tur; }) ? ilk.alt_tur : '';
      var alan = uyeler.reduce(function (s, i) { return s + (Number(i.alan_da) || 0); }, 0);
      var tarihAyni = uyeler.every(function (i) { return aralikYaz(i) === aralikYaz(ilk); });
      var baslar = uyeler.map(function (i) { return i.planlanan_tarih; }).sort();
      var bitisler = uyeler.map(function (i) { return i.bitis_tarihi || i.planlanan_tarih; }).sort();
      var tarih = tarihAyni ? aralikYaz(ilk)
        : tarihYaz(baslar[0]) + ' – ' + tarihYaz(bitisler[bitisler.length - 1]) + ' · farklı tarihler';

      var tumu = durum.isler.filter(function (i) { return i.grup_id === grupId; });
      var dagilim = tumu.length === uyeler.length ? '' : GRUPLAR.map(function (g) {
        var n = tumu.filter(function (i) { return g.durumlar.indexOf(i.durum) > -1; }).length;
        return n ? n + ' ' + g.etiket.toLocaleLowerCase('tr') : '';
      }).filter(Boolean).join(', ');

      var html = '<li class="yf-grup' + (acik ? ' acik' : '') + '" data-grup-id="' + esc(grupId) + '"><button type="button" class="yf-ozet yf-grup-ozet">' +
        '<span class="yf-baslik"><strong>' + esc(ilk.is_turu) + (altTur ? ' · ' + esc(altTur) : '') + '</strong>' +
        '<span>' + uyeler.length + ' tarla · ' + Arayuz.sayiStr(Math.round(alan * 10) / 10) + ' da ' + (acik ? '▲' : '▼') + '</span></span>' +
        '<span class="yf-alt">' + tarih + (uyeler.some(gecikmisMi) ? ' <b class="yf-gec">gecikti</b>' : '') + '</span>' +
        (dagilim ? '<span class="yf-alt">Grubun tamamı: ' + dagilim + '</span>' : '') + '</button>';
      if (!acik) return html + '</li>';

      var secimli = durum.grup === 'plan';
      if (secimli) {
        var n = secililer(uyeler).length;
        html += '<div class="olcum-eylemler yf-grup-eylem"><button type="button" data-g="duzenle"' + (n ? '' : ' disabled') + '>Düzenle (' + n + ')</button>' +
          '<button type="button" data-g="iptal" class="yf-iptal"' + (n ? '' : ' disabled') + '>İptal et (' + n + ')</button></div>';
      }
      return html + '<ul class="yf-liste">' + uyeler.map(function (i) { return satirHtml(i, secimli); }).join('') + '</ul></li>';
    }

    function satirHtml(i, secimli) {
      var gecikti = gecikmisMi(i);
      var kim = i.durum === 'Tamamlandı' ? i.tamamlayan : i.baslayanlar;
      var html = '<li class="yf-satir' + (secimli ? ' secimli' : '') + '" data-is="' + esc(i.is_id) + '">' +
        (secimli ? '<input type="checkbox" class="yf-sec" aria-label="Seç"' + (durum.haric[i.is_id] ? '' : ' checked') + '>' : '') +
        '<button type="button" class="yf-ozet">' +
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
        (i.durum === 'Yapılacak' ? '<button type="button" data-eylem="duzenle">Düzenle</button>' : '') +
        '<button type="button" data-eylem="gecmis">Geçmiş</button>' +
        (opts.tarla(i.tarla_id) ? '<button type="button" data-eylem="tarla">Tarlayı aç</button>' : '') +
        (i.durum === 'Yapılacak' ? '<button type="button" data-eylem="iptal" class="yf-iptal">İptal et</button>' : '') +
        '</div><div class="yf-gecmis"></div></div></li>';
      return html;
    }

    function bagla() {
      opts.kap.querySelectorAll('[data-grup]').forEach(function (b) {
        b.addEventListener('click', function () { durum.grup = b.getAttribute('data-grup'); durum.acikIs = null; durum.acikGrup = null; durum.haric = {}; ciz(); });
      });
      opts.kap.querySelector('.yf-tur').addEventListener('change', function (e) { durum.tur = e.target.value; ciz(); });
      opts.kap.querySelectorAll('.yf-grup').forEach(function (li) {
        var grupId = li.getAttribute('data-grup-id');
        li.querySelector('.yf-grup-ozet').addEventListener('click', function () {
          durum.acikGrup = durum.acikGrup === grupId ? null : grupId;
          durum.acikIs = null;
          durum.haric = {};
          yenidenCiz();
        });
        li.querySelectorAll('[data-g]').forEach(function (b) {
          b.addEventListener('click', function () {
            var secili = secililer(durum.isler.filter(function (i) { return i.grup_id === grupId && i.durum === 'Yapılacak'; }));
            if (b.getAttribute('data-g') === 'duzenle') opts.duzenle(secili, secili.map(adi));
            else iptalEt(b, secili);
          });
        });
      });
      opts.kap.querySelectorAll('.yf-satir').forEach(function (li) {
        var isId = li.getAttribute('data-is');
        var is = durum.isler.filter(function (i) { return i.is_id === isId; })[0];
        li.querySelector('.yf-ozet').addEventListener('click', function () {
          durum.acikIs = durum.acikIs === isId ? null : isId;
          yenidenCiz();
        });
        var kutu = li.querySelector('.yf-sec');
        if (kutu) kutu.addEventListener('change', function () {
          if (kutu.checked) delete durum.haric[isId];
          else durum.haric[isId] = true;
          yenidenCiz();
        });
        li.querySelectorAll('[data-eylem]').forEach(function (b) {
          b.addEventListener('click', function () {
            var eylem = b.getAttribute('data-eylem');
            if (eylem === 'tarla') opts.detayAc(opts.tarla(is.tarla_id));
            if (eylem === 'duzenle') opts.duzenle([is], [adi(is)]);
            if (eylem === 'gecmis') {
              var liste = li.querySelector('.yf-gecmis');
              liste.textContent = 'Yükleniyor…';
              opts.gecmisHtml(isId, function (html) { liste.innerHTML = html; });
            }
            if (eylem === 'iptal') iptalEt(b, [is]);
          });
        });
      });
    }

    function iptalEt(buton, isler) {
      var is = isler[0];
      var soru = isler.length > 1 ? isler.length + ' faaliyet iptal edilsin mi?'
        : adi(is) + ' · ' + is.is_turu + ' (' + aralikYaz(is) + ') iptal edilsin mi?';
      if (!window.confirm(soru)) return;
      buton.disabled = true;
      Api.post('is_iptal', {
        is_idler: isler.map(function (i) { return i.is_id; }),
        istemci_islem_id: 'iptal-' + Date.now() + '-' + Math.random().toString(36).slice(2)
      }).then(function (y) {
        if (!y.ok) {
          opts.toast(y.hata === 'is_baslamis' ? 'Bu iş başlamış, iptal edilemez.' : 'İptal edilemedi (' + y.hata + ').', 'hata');
        } else {
          opts.toast((isler.length > 1 ? y.adet + ' faaliyet iptal edildi' : 'İş iptal edildi') +
            (y.atlanan ? ' · ' + y.atlanan + ' başlamış iş kaldı' : '') + '.', 'bilgi');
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
