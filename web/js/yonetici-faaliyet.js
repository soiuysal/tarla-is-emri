// Yonetici ekrani: tum is emirleri listesi (planlanan, devam eden, tamamlanan,
// iptal) ve ayni suzgecle ciziln harita. Birlikte acilan isler tek satirda
// toplanir; gruba ya da tek ise islem yapilabilir. Telefonda Harita | Liste
// gecisi, genis ekranda (>=900 px) harita solda, liste sagda. Yalniz yonetici
// modunda, ilk acilista yuklenir.

var YoneticiFaaliyet = (function () {
  var GRUPLAR = [
    { anahtar: 'plan', etiket: 'Planlanan', durumlar: ['Yapılacak'] },
    { anahtar: 'devam', etiket: 'Devam eden', durumlar: ['Başlandı', 'Yarım kaldı'] },
    { anahtar: 'tamam', etiket: 'Tamamlanan', durumlar: ['Tamamlandı'] },
    { anahtar: 'iptal', etiket: 'İptal', durumlar: ['İptal'] }
  ];

  var GENIS_EKRAN = '(min-width: 900px)';
  var PIN_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
    '<path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>';
  var haritaSayac = 0;

  // Is turu ('' = hepsi) ve durum grubuna gore suzer; sira korunur.
  function filtrele(isler, grupAnahtar, tur) {
    var grup = GRUPLAR.filter(function (g) { return g.anahtar === grupAnahtar; })[0];
    return isler.filter(function (i) {
      return (!tur || i.is_turu === tur) && !!grup && grup.durumlar.indexOf(i.durum) > -1;
    });
  }

  // Haritada dokunulan tarlanin listede acilacak isi: sirali listedeki ilk
  // eslesen. Grup, listede en az iki uyesi varsa tek satirda toplandigi icin
  // ancak o zaman grup olarak acilir.
  function odakBul(liste, tarlaId) {
    var is = liste.filter(function (i) { return i.tarla_id === tarlaId; })[0];
    if (!is) return null;
    var grupId = is.grup_id && liste.filter(function (i) { return i.grup_id === is.grup_id; }).length > 1 ? is.grup_id : null;
    return { isId: is.is_id, grupId: grupId };
  }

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

  function grupTarihi(uyeler) {
    var ilk = uyeler[0];
    if (uyeler.every(function (i) { return aralikYaz(i) === aralikYaz(ilk); })) return aralikYaz(ilk);
    var baslar = uyeler.map(function (i) { return i.planlanan_tarih; }).sort();
    var bitisler = uyeler.map(function (i) { return i.bitis_tarihi || i.planlanan_tarih; }).sort();
    return tarihYaz(baslar[0]) + ' – ' + tarihYaz(bitisler[bitisler.length - 1]) + ' · farklı tarihler';
  }

  function islerTarlaGore(liste) {
    var m = {};
    liste.forEach(function (i) { (m[i.tarla_id] = m[i.tarla_id] || []).push(i); });
    return m;
  }

  function genisMi() {
    return !!(window.matchMedia && window.matchMedia(GENIS_EKRAN).matches);
  }

  // opts: { kap, tarla(id), tarlalar(), gecmisHtml(isId, cb), detayAc(tarla), duzenle(isler, adlar), toast, degisti() }
  function baglan(opts) {
    // haric: acik grupta isareti kaldirilan isler. odak: haritada vurgulanan
    // tarlalar { tarlaIdler, etiket }. sigdir: bir sonraki cizimde harita
    // listedeki tarlalara sigdirilir (ilk acilis ve suzgec degisince).
    var durum = {
      isler: null, grup: 'plan', tur: '', acikIs: null, acikGrup: null, haric: {}, hata: '',
      gorunum: 'harita', sigdir: true, odak: null
    };
    var dom = null;
    var harita = null;
    var vurguKatman = null;
    // Harita gizliyken (telefonda Liste) fitBounds yanlis olcer; istenen
    // hareket isaretlenir, harita gorunur olunca o anki duruma gore yapilir.
    var bekliyor = { sigdir: false, yaklas: false };
    var sonListe = [];

    function iskelet() {
      if (dom) return;
      var haritaId = 'yf-harita-' + (++haritaSayac);
      opts.kap.innerHTML = '<div class="yf-ust"></div>' +
        '<div class="yf-govde" data-gorunum="' + durum.gorunum + '">' +
        '<div class="yf-harita-alan"><div class="yf-harita" id="' + haritaId + '"></div>' +
        '<div class="yf-odak gizli"></div></div>' +
        '<div class="yf-liste-kap"></div></div>';
      dom = {
        ust: opts.kap.querySelector('.yf-ust'),
        govde: opts.kap.querySelector('.yf-govde'),
        haritaEl: opts.kap.querySelector('.yf-harita'),
        odak: opts.kap.querySelector('.yf-odak'),
        liste: opts.kap.querySelector('.yf-liste-kap')
      };
      harita = _haritaOlustur();
      harita.baslat(haritaId);
      vurguKatman = L.layerGroup().addTo(harita.harita());
      // Ust bolum yukseklik degistirince ya da gizli harita acilinca Leaflet
      // kendi boyutunu bilmez; kutu boyutu her degistiginde tazelenir.
      if (window.ResizeObserver) new ResizeObserver(function () { boyutGuncelle(); }).observe(dom.haritaEl);
      else if (window.matchMedia) {
        var mq = window.matchMedia(GENIS_EKRAN);
        var degisince = function () { boyutGuncelle(); };
        if (mq.addEventListener) mq.addEventListener('change', degisince);
        else if (mq.addListener) mq.addListener(degisince);
      }
    }

    function yukle() {
      iskelet();
      if (!durum.isler) ciz();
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

    function tekEtiket(i) {
      return adi(i) + ' · ' + i.is_turu + ' · ' + aralikYaz(i);
    }

    function grupUyeleri(grupId) {
      return sonListe.filter(function (i) { return i.grup_id === grupId; });
    }

    function grupOdagi(grupId) {
      var uyeler = grupUyeleri(grupId);
      return {
        tarlaIdler: uyeler.map(function (i) { return i.tarla_id; }),
        etiket: uyeler[0].is_turu + ' · ' + uyeler.length + ' tarla · ' + grupTarihi(uyeler)
      };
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
      iskelet();
      // Ilk veri gelmeden mesaj her gorunumde gorunsun diye ust bolumde durur.
      if (!durum.isler) {
        dom.ust.innerHTML = '<p class="yf-bos yf-durum">' + esc(durum.hata || 'Yükleniyor…') + '</p>';
        dom.liste.innerHTML = '';
        return;
      }
      var turler = [];
      durum.isler.forEach(function (i) { if (i.is_turu && turler.indexOf(i.is_turu) === -1) turler.push(i.is_turu); });
      if (durum.tur && turler.indexOf(durum.tur) === -1) durum.tur = '';
      var liste = sirala(filtrele(durum.isler, durum.grup, durum.tur));
      sonListe = liste;
      var alan = liste.reduce(function (s, i) { return s + (Number(i.alan_da) || 0); }, 0);

      dom.ust.innerHTML = '<div class="yf-cipler">' + GRUPLAR.map(function (g) {
        var n = filtrele(durum.isler, g.anahtar, durum.tur).length;
        return '<button type="button" class="cip' + (g.anahtar === durum.grup ? ' secili' : '') + '" data-grup="' + g.anahtar + '">' + g.etiket + ' (' + n + ')</button>';
      }).join('') + '</div>' +
        '<select class="tc-girdi yf-tur"><option value="">Tüm iş türleri</option>' + turler.map(function (t) {
          return '<option' + (t === durum.tur ? ' selected' : '') + '>' + esc(t) + '</option>';
        }).join('') + '</select>' +
        '<div class="yf-toplam">' + liste.length + ' iş · ' + Arayuz.sayiStr(Math.round(alan * 10) / 10) + ' da' +
        (durum.hata ? ' · ' + esc(durum.hata) : '') + '</div>' +
        '<nav class="yf-gecis">' + ['harita', 'liste'].map(function (g) {
          return '<button type="button" class="sekme-buton' + (durum.gorunum === g ? ' aktif' : '') + '" data-gorunum="' + g + '">' +
            (g === 'harita' ? 'Harita' : 'Liste') + '</button>';
        }).join('') + '</nav>';
      dom.liste.innerHTML = '<ul class="yf-liste">' + (liste.length ? kayitlarHtml(liste) : '<li class="yf-bos">Bu grupta iş yok.</li>') + '</ul>';
      dom.govde.setAttribute('data-gorunum', durum.gorunum);
      haritaCiz(liste);
      bagla();
    }

    function yenidenCiz() {
      var kaydirma = dom.liste.scrollTop;
      ciz();
      dom.liste.scrollTop = kaydirma;
    }

    // ---- Harita ----

    function haritaGorunurMu() {
      return dom.haritaEl.clientWidth > 0 && dom.haritaEl.clientHeight > 0;
    }

    // Bekleyen hareketi yapar: odak varsa ona yaklasir, yoksa suzgecteki
    // tarlalara sigdirir. Odak kalktiysa eski yaklasma istegi duser.
    function boyutGuncelle() {
      if (!harita || !haritaGorunurMu()) return;
      harita.boyutGuncelle();
      var yaklas = bekliyor.yaklas && !!durum.odak;
      var sigdir = bekliyor.sigdir;
      bekliyor.yaklas = false;
      bekliyor.sigdir = false;
      if (yaklas) odagaYaklas();
      else if (sigdir) listeyeSigdir();
    }

    function odagaYaklas() {
      var b = sinirlar(durum.odak.tarlaIdler);
      if (b) harita.harita().fitBounds(b, { padding: [40, 40], maxZoom: 17 });
    }

    function listeyeSigdir() {
      var ids = Object.keys(islerTarlaGore(sonListe));
      var b = sinirlar(ids);
      if (b) harita.harita().fitBounds(b, { padding: [30, 30], maxZoom: 17 });
      else harita.ilkGorunumeSigdir(opts.tarlalar() || []);
    }

    function sinirlar(tarlaIdler) {
      var b = L.latLngBounds([]);
      tarlaIdler.forEach(function (id) {
        var t = opts.tarla(id);
        if (t && t.geometri) b.extend(L.geoJSON(t.geometri).getBounds());
      });
      return b.isValid() ? b : null;
    }

    function haritaCiz(liste) {
      var tarlalar = opts.tarlalar() || [];
      var gore = islerTarlaGore(liste);
      // Listede isi olmayan tarlalar mahsulsuz verilir: ciz() onlari soluk
      // cizgiyle, rozetsiz cizer; boylece planli tarlalar one cikar.
      var cizilecek = tarlalar.map(function (t) {
        return gore[t.tarla_id] ? t : Object.assign({}, t, { mahsul: '' });
      });
      harita.ciz(cizilecek, gore, tarlaTiklandi);

      // Yenilemede (sorgu, duzenleme) odak, tarlalarinin isi kaldiysa korunur.
      if (durum.odak) {
        durum.odak.tarlaIdler = durum.odak.tarlaIdler.filter(function (id) { return gore[id]; });
        if (!durum.odak.tarlaIdler.length) durum.odak = null;
      }
      vurguCiz(false);
      odakSeridiCiz();

      if (durum.sigdir && tarlalar.length) {
        durum.sigdir = false;
        bekliyor.sigdir = true;
        boyutGuncelle();
      }
    }

    function vurguCiz(yaklas) {
      vurguKatman.clearLayers();
      if (!durum.odak) return;
      durum.odak.tarlaIdler.forEach(function (id) {
        var t = opts.tarla(id);
        if (!t || !t.geometri) return;
        L.geoJSON(t.geometri, { interactive: false, style: function () { return { color: '#ffffff', weight: 5, fill: false }; } }).addTo(vurguKatman);
      });
      if (yaklas) {
        bekliyor.yaklas = true;
        boyutGuncelle();
      }
    }

    function odakSeridiCiz() {
      if (!durum.odak) { dom.odak.classList.add('gizli'); dom.odak.innerHTML = ''; return; }
      dom.odak.innerHTML = '<span class="yf-odak-yazi">' + esc(durum.odak.etiket) + '</span>' +
        '<button type="button" class="yf-odak-don">Listeye dön</button>';
      dom.odak.classList.remove('gizli');
      dom.odak.querySelector('.yf-odak-don').addEventListener('click', function () { gorunumAyarla('liste'); });
    }

    // odak null ise vurgu kalkar. haritayaGec: telefonda Harita'ya gecer.
    function odakla(odak, haritayaGec) {
      durum.odak = odak;
      if (haritayaGec && !genisMi()) gorunumAyarla('harita');
      vurguCiz(!!odak);
      odakSeridiCiz();
    }

    function gorunumAyarla(g) {
      durum.gorunum = g;
      dom.govde.setAttribute('data-gorunum', g);
      dom.ust.querySelectorAll('.yf-gecis [data-gorunum]').forEach(function (b) {
        b.classList.toggle('aktif', b.getAttribute('data-gorunum') === g);
      });
      if (g === 'harita') boyutGuncelle();
    }

    // Haritada renkli tarlaya dokunuldu: listede o tarlanin isi acilir.
    function tarlaTiklandi(tarlaId) {
      var o = odakBul(sonListe, tarlaId);
      if (!o) return;
      var is = sonListe.filter(function (i) { return i.is_id === o.isId; })[0];
      // Ayni grup zaten aciksa isareti kaldirilan isler korunur.
      if (durum.acikGrup !== o.grupId) durum.haric = {};
      durum.acikGrup = o.grupId;
      durum.acikIs = o.isId;
      durum.odak = { tarlaIdler: [tarlaId], etiket: tekEtiket(is) };
      if (!genisMi()) gorunumAyarla('liste');
      ciz();
      var satir = [].filter.call(dom.liste.querySelectorAll('.yf-satir'), function (li) {
        return li.getAttribute('data-is') === o.isId;
      })[0];
      if (satir && satir.scrollIntoView) satir.scrollIntoView({ block: 'center' });
    }

    function haritadaVar(tarlaIdler) {
      return tarlaIdler.some(function (id) { var t = opts.tarla(id); return t && t.geometri; });
    }

    function pinHtml() {
      return '<button type="button" class="yf-pin" aria-label="Haritada göster" title="Haritada göster">' + PIN_SVG + '</button>';
    }

    // ---- Liste ----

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

      var tumu = durum.isler.filter(function (i) { return i.grup_id === grupId; });
      var dagilim = tumu.length === uyeler.length ? '' : GRUPLAR.map(function (g) {
        var n = tumu.filter(function (i) { return g.durumlar.indexOf(i.durum) > -1; }).length;
        return n ? n + ' ' + g.etiket.toLocaleLowerCase('tr') : '';
      }).filter(Boolean).join(', ');

      var html = '<li class="yf-grup' + (acik ? ' acik' : '') + '" data-grup-id="' + esc(grupId) + '"><div class="yf-bas">' +
        '<button type="button" class="yf-ozet yf-grup-ozet">' +
        '<span class="yf-baslik"><strong>' + esc(ilk.is_turu) + (altTur ? ' · ' + esc(altTur) : '') + '</strong>' +
        '<span>' + uyeler.length + ' tarla · ' + Arayuz.sayiStr(Math.round(alan * 10) / 10) + ' da ' + (acik ? '▲' : '▼') + '</span></span>' +
        '<span class="yf-alt">' + grupTarihi(uyeler) + (uyeler.some(gecikmisMi) ? ' <b class="yf-gec">gecikti</b>' : '') + '</span>' +
        (dagilim ? '<span class="yf-alt">Grubun tamamı: ' + dagilim + '</span>' : '') + '</button>' +
        (haritadaVar(uyeler.map(function (i) { return i.tarla_id; })) ? pinHtml() : '') + '</div>';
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
        (i.durum === 'Tamamlandı' ? ' · tamamlandı ' + tarihYaz(i.tamamlanma_zamani) : '') + '</span></button>' +
        (haritadaVar([i.tarla_id]) ? pinHtml() : '');
      if (durum.acikIs !== i.is_id) return html + '</li>';

      html += '<div class="yf-detay">' + (i.girdiler || []).map(function (g) {
        return '<div>' + esc(g.ad) + (g.doz !== '' ? ' ' + Arayuz.dozStr(g.doz) + ' ' + esc(g.birim) + '/da → toplam ' + Arayuz.sayiStr(g.toplam) + ' ' + esc(g.birim) : ' (doz yok)') + '</div>';
      }).join('') +
        (i.plan_notu ? '<div>Not: ' + esc(i.plan_notu) + '</div>' : '') +
        (i.sofor_notu ? '<div>Şoför notu: ' + esc(i.sofor_notu) + '</div>' : '') +
        (i.durum === 'Tamamlandı' && i.hava ? '<div>Tamamlanırken hava: ' + esc(Arayuz.havaStr(i.hava)) + '</div>' : '') +
        '<div class="olcum-eylemler">' +
        (i.durum === 'Yapılacak' ? '<button type="button" data-eylem="duzenle">Düzenle</button>' : '') +
        '<button type="button" data-eylem="gecmis">Geçmiş</button>' +
        (opts.tarla(i.tarla_id) ? '<button type="button" data-eylem="tarla">Tarlayı aç</button>' : '') +
        (i.durum === 'Yapılacak' ? '<button type="button" data-eylem="iptal" class="yf-iptal">İptal et</button>' : '') +
        '</div><div class="yf-gecmis"></div></div></li>';
      return html;
    }

    function suzgecDegisti() {
      durum.acikIs = null;
      durum.acikGrup = null;
      durum.haric = {};
      durum.odak = null;
      durum.sigdir = true;
      ciz();
    }

    function bagla() {
      dom.ust.querySelectorAll('[data-grup]').forEach(function (b) {
        b.addEventListener('click', function () { durum.grup = b.getAttribute('data-grup'); suzgecDegisti(); });
      });
      dom.ust.querySelector('.yf-tur').addEventListener('change', function (e) { durum.tur = e.target.value; suzgecDegisti(); });
      dom.ust.querySelectorAll('.yf-gecis [data-gorunum]').forEach(function (b) {
        b.addEventListener('click', function () { gorunumAyarla(b.getAttribute('data-gorunum')); });
      });
      dom.liste.querySelectorAll('.yf-grup').forEach(function (li) {
        var grupId = li.getAttribute('data-grup-id');
        li.querySelector('.yf-grup-ozet').addEventListener('click', function () {
          durum.acikGrup = durum.acikGrup === grupId ? null : grupId;
          durum.acikIs = null;
          durum.haric = {};
          durum.odak = durum.acikGrup ? grupOdagi(grupId) : null;
          yenidenCiz();
          if (durum.odak) vurguCiz(true);
        });
        var pin = li.querySelector('.yf-bas > .yf-pin');
        if (pin) pin.addEventListener('click', function () { odakla(grupOdagi(grupId), true); });
        li.querySelectorAll('[data-g]').forEach(function (b) {
          b.addEventListener('click', function () {
            var secili = secililer(durum.isler.filter(function (i) { return i.grup_id === grupId && i.durum === 'Yapılacak'; }));
            if (b.getAttribute('data-g') === 'duzenle') opts.duzenle(secili, secili.map(adi));
            else iptalEt(b, secili);
          });
        });
      });
      dom.liste.querySelectorAll('.yf-satir').forEach(function (li) {
        var isId = li.getAttribute('data-is');
        var is = durum.isler.filter(function (i) { return i.is_id === isId; })[0];
        li.querySelector('.yf-ozet').addEventListener('click', function () {
          durum.acikIs = durum.acikIs === isId ? null : isId;
          durum.odak = durum.acikIs ? { tarlaIdler: [is.tarla_id], etiket: tekEtiket(is) } : null;
          yenidenCiz();
          if (durum.odak) vurguCiz(true);
        });
        var pin = li.querySelector(':scope > .yf-pin');
        if (pin) pin.addEventListener('click', function () {
          odakla({ tarlaIdler: [is.tarla_id], etiket: tekEtiket(is) }, true);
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
      Arayuz.onayAc(soru, function () { iptalGonder(buton, isler); });
    }

    function iptalGonder(buton, isler) {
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

    return { yukle: yukle, boyutGuncelle: boyutGuncelle };
  }

  return { baglan: baglan, GRUPLAR: GRUPLAR, filtrele: filtrele, odakBul: odakBul };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = YoneticiFaaliyet;
