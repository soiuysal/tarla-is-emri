// Yonetici ekrani: tum is emirleri listesi (planlanan, devam eden, tamamlanan,
// iptal) ve ayni suzgecle ciziln harita. Birlikte acilan isler tek satirda
// toplanir; gruba ya da tek ise islem yapilabilir. Telefonda Harita | Liste
// gecisi, genis ekranda (>=900 px) harita solda, liste sagda. Tamamlanan ve
// Iptal listeleri sezona gore suzulur (arsiv-yardimci.js). Yalniz yonetici
// modunda, ilk acilista yuklenir.

var YoneticiFaaliyet = (function () {
  var TARIHLER = [
    { anahtar: 'tumu', etiket: 'Tümü' }, { anahtar: 'bugun', etiket: 'Bugün' }, { anahtar: 'yarin', etiket: 'Yarın' },
    { anahtar: 'hafta', etiket: 'Bu hafta' }, { anahtar: 'sec', etiket: 'Tarih seç' }
  ];

  var GRUPLAR = [
    { anahtar: 'hepsi', etiket: 'Hepsi', durumlar: ['Yapılacak', 'Başlandı', 'Yarım kaldı', 'Tamamlandı'] },
    { anahtar: 'plan', etiket: 'Planlanan', durumlar: ['Yapılacak'] },
    { anahtar: 'devam', etiket: 'Devam eden', durumlar: ['Başlandı', 'Yarım kaldı'] },
    { anahtar: 'tamam', etiket: 'Tamamlanan', durumlar: ['Tamamlandı'] },
    { anahtar: 'iptal', etiket: 'İptal', durumlar: ['İptal'] }
  ];

  var GENIS_EKRAN = '(min-width: 900px)';
  var PIN_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
    '<path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>';
  var haritaSayac = 0;

  function gunEkle(gun, n) {
    var d = new Date(gun + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  // Secilen tarih suzgecinin ilk ve son gunu; 'tumu' icin null. "Bu hafta"
  // Pazartesi'den Pazar'a.
  function tarihAraligi(anahtar, bugun, secilen, secilenSon) {
    function aralik(bas, son, etiket) { return { baslangic: bas, bitis: son, etiket: etiket }; }
    if (anahtar === 'bugun') return aralik(bugun, bugun, 'Bugün');
    if (anahtar === 'yarin') return aralik(gunEkle(bugun, 1), gunEkle(bugun, 1), 'Yarın');
    if (anahtar === 'hafta') {
      var pzt = gunEkle(bugun, -((new Date(bugun + 'T00:00:00Z').getUTCDay() + 6) % 7));
      return aralik(pzt, gunEkle(pzt, 6), 'Bu hafta');
    }
    if (anahtar === 'sec') {
      var bas = secilen || bugun;
      var son = secilenSon || bas;
      if (son < bas) { var t = bas; bas = son; son = t; }
      return aralik(bas, son, bas === son ? tarihYaz(bas) : tarihYaz(bas) + ' – ' + tarihYaz(son));
    }
    return null;
  }

  // Aralikli is, araligin herhangi bir gunu secilince gorunur.
  function tarihteMi(i, aralik) {
    if (!aralik) return true;
    return !!i.planlanan_tarih && i.planlanan_tarih <= aralik.bitis && (i.bitis_tarihi || i.planlanan_tarih) >= aralik.baslangic;
  }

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

  function zamanSatiri(etiket, zaman, kim, kaynak) {
    if (!zaman) return '';
    return '<div>' + etiket + ': ' + tarihYaz(zaman) + ' ' + esc(String(zaman).slice(11, 16)) +
      (kim ? ' · ' + esc(kim) : '') + (kaynak === 'yonetici' ? ' · yönetici girdi' : '') + '</div>';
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

  // opts: { kap, tarla(id), tarlalar(), konumlar(), gecmisHtml(isId, cb), detayAc(tarla), duzenle(isler, adlar), isaretle(isler, adlar, hedef), toast, degisti() }
  function baglan(opts) {
    // haric: acik grupta isareti kaldirilan isler. odak: haritada vurgulanan
    // tarlalar { tarlaIdler, etiket }. sigdir: bir sonraki cizimde harita
    // listedeki tarlalara sigdirilir (ilk acilis ve suzgec degisince).
    var durum = {
      isler: null, grup: 'plan', tur: '', acikIs: null, acikGrup: null, haric: {}, hata: '',
      gorunum: 'harita', sigdir: true, odak: null, sezon: null, tarih: 'tumu', gun: '', gunSon: ''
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
      opts.kap.innerHTML = '<div class="yf-ust"><div class="yf-tarih"></div><div class="yf-suzgec-alan"></div></div>' +
        '<div class="yf-govde" data-gorunum="' + durum.gorunum + '">' +
        '<div class="yf-harita-alan"><div class="yf-harita" id="' + haritaId + '"></div>' +
        '<div class="yf-odak gizli"></div></div>' +
        '<div class="yf-liste-kap"></div></div>';
      dom = {
        ust: opts.kap.querySelector('.yf-ust'),
        tarih: opts.kap.querySelector('.yf-tarih'),
        suzgec: opts.kap.querySelector('.yf-suzgec-alan'),
        govde: opts.kap.querySelector('.yf-govde'),
        haritaEl: opts.kap.querySelector('.yf-harita'),
        odak: opts.kap.querySelector('.yf-odak'),
        liste: opts.kap.querySelector('.yf-liste-kap')
      };
      harita = _haritaOlustur();
      harita.baslat(haritaId);
      harita.konumlariGuncelle(opts.konumlar());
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

    var sonCekim = 0;

    function yukle() {
      iskelet();
      sonCekim = Date.now();
      if (!durum.isler) ciz();
      return Api.get('durum', { tumu: '1' }).then(function (y) {
        if (!y.ok) throw new Error(y.hata);
        durum.isler = y.is_emirleri;
        durum.makineler = y.makineler || [];
        durum.hata = '';
        ciz();
      }).catch(function () {
        durum.hata = 'Liste alınamadı, internetini kontrol et.';
        ciz();
      });
    }

    // Sunucu yoklamasinda: veri degistiyse yeniden cizer, degismediyse dokunmaz.
    // minSn: bu kadar saniyeden once cekildiyse sunucuya gidilmez.
    function tazele(minSn) {
      if (!durum.isler) return;
      if (minSn && Date.now() - sonCekim < minSn * 1000) return;
      sonCekim = Date.now();
      Api.get('durum', { tumu: '1' }).then(function (y) {
        if (!y.ok || JSON.stringify(y.is_emirleri) === JSON.stringify(durum.isler)) return;
        durum.isler = y.is_emirleri;
        durum.makineler = y.makineler || [];
        yenidenCiz();
      }).catch(function () {});
    }

    function buSezon() {
      return ArsivYardimci.sezonYili({ planlanan_tarih: bugunStr() });
    }

    function secilenSezonda(i) {
      return (ArsivYardimci.sezonYili(i) || buSezon()) === durum.sezon;
    }

    // Acik isler her zaman gorunur; biten ve iptal isler secilen sezondakiler.
    function ekrandakiler() {
      var aralik = tarihAraligi(durum.tarih, bugunStr(), durum.gun, durum.gunSon);
      return durum.isler.filter(function (i) {
        return tarihteMi(i, aralik) && ((i.durum !== 'Tamamlandı' && i.durum !== 'İptal') || secilenSezonda(i));
      });
    }

    function sezonlar() {
      var yillar = [buSezon()];
      durum.isler.forEach(function (i) {
        var y = ArsivYardimci.sezonYili(i);
        if (y && (i.durum === 'Tamamlandı' || i.durum === 'İptal') && yillar.indexOf(y) === -1) yillar.push(y);
      });
      return yillar.sort(function (a, b) { return b - a; });
    }

    // Sunucu henuz guncellenmediyse isaretleme dugmeleri hic gorunmez.
    function isaretVar() {
      return durum.isler.some(function (i) { return i.tamamlama_kaynagi !== undefined; });
    }

    // Secilen sezonun butun isleri (is turu suzgeciyle) Excel icin indirilir.
    function indir() {
      var isler = durum.isler.filter(function (i) { return (!durum.tur || i.is_turu === durum.tur) && secilenSezonda(i); });
      if (!isler.length) { opts.toast('Bu sezonda indirilecek iş yok.', 'bilgi'); return; }
      isler.sort(function (a, b) { return a.is_id < b.is_id ? -1 : 1; });
      var url = URL.createObjectURL(new Blob([ArsivYardimci.csv(isler, function (id) {
        var t = opts.tarla(id);
        return t ? t.ad : '';
      })], { type: 'text/csv;charset=utf-8' }));
      var a = document.createElement('a');
      a.href = url;
      a.download = 'isler-' + ArsivYardimci.sezonEtiketi(durum.sezon).replace('–', '-') + '.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
      opts.toast(isler.length + ' iş indirildi.', 'bilgi');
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
        dom.suzgec.innerHTML = '<p class="yf-bos yf-durum">' + esc(durum.hata || 'Yükleniyor…') + '</p>';
        dom.liste.innerHTML = '';
        return;
      }
      var turler = [];
      durum.isler.forEach(function (i) { if (i.is_turu && turler.indexOf(i.is_turu) === -1) turler.push(i.is_turu); });
      if (durum.tur && turler.indexOf(durum.tur) === -1) durum.tur = '';
      if (!durum.sezon) durum.sezon = buSezon();
      var gorunen = ekrandakiler();
      var arsivde = durum.grup === 'tamam' || durum.grup === 'iptal';
      var liste = sirala(filtrele(gorunen, durum.grup, durum.tur));
      sonListe = liste;
      var alan = liste.reduce(function (s, i) { return s + (Number(i.alan_da) || 0); }, 0);

      var aralik = tarihAraligi(durum.tarih, bugunStr(), durum.gun, durum.gunSon);
      tarihCiz();
      dom.suzgec.innerHTML = (aralik ? '<button type="button" class="faaliyet-ozet-satir yf-ozet-satir"></button>' : '') +
        '<div class="yf-cipler">' + GRUPLAR.map(function (g) {
        var n = filtrele(gorunen, g.anahtar, durum.tur).length;
        return '<button type="button" class="cip' + (g.anahtar === durum.grup ? ' secili' : '') + '" data-grup="' + g.anahtar + '">' + g.etiket + ' (' + n + ')</button>';
      }).join('') + '</div>' +
        '<div class="yf-suzgec"><select class="tc-girdi yf-tur" aria-label="İş türü"><option value="">Tüm iş türleri</option>' + turler.map(function (t) {
          return '<option' + (t === durum.tur ? ' selected' : '') + '>' + esc(t) + '</option>';
        }).join('') + '</select>' +
        (arsivde ? '<select class="tc-girdi yf-sezon" aria-label="Sezon">' + sezonlar().map(function (y) {
          return '<option value="' + y + '"' + (y === durum.sezon ? ' selected' : '') + '>' + ArsivYardimci.sezonEtiketi(y) + ' sezonu</option>';
        }).join('') + '</select>' : '') + '</div>' +
        '<div class="yf-toplam"><span>' + liste.length + ' iş · ' + Arayuz.sayiStr(Math.round(alan * 10) / 10) + ' da' +
        (durum.hata ? ' · ' + esc(durum.hata) : '') + '</span>' +
        (durum.grup === 'tamam' ? '<button type="button" class="yf-indir">Excel\'e indir</button>' : '') + '</div>' +
        '<nav class="yf-gecis">' + ['harita', 'liste'].map(function (g) {
          return '<button type="button" class="sekme-buton' + (durum.gorunum === g ? ' aktif' : '') + '" data-gorunum="' + g + '">' +
            (g === 'harita' ? 'Harita' : 'Liste') + '</button>';
        }).join('') + '</nav>';
      dom.liste.innerHTML = '<ul class="yf-liste">' + (liste.length ? kayitlarHtml(liste) : '<li class="yf-bos">' + (aralik ? 'Bu tarihte iş yok.' : arsivde ? 'Bu sezonda iş yok.' : 'Bu grupta iş yok.') + '</li>') + '</ul>';
      dom.govde.setAttribute('data-gorunum', durum.gorunum);
      if (aralik) {
        Arayuz.yoneticiOzetGuncelle(dom.ust.querySelector('.yf-ozet-satir'), gorunen.filter(function (i) {
          return i.durum !== 'İptal' && (!durum.tur || i.is_turu === durum.tur);
        }), aralik.etiket);
      }
      haritaCiz(liste);
      bagla();
    }

    // Tarih cipleri ve aralik kutulari. Yalniz secili cip degisince kurulur,
    // boylece tarih yazilirken kutu yerinde kalir.
    function tarihCiz() {
      if (dom.tarih.getAttribute('data-secili') === durum.tarih) return;
      dom.tarih.setAttribute('data-secili', durum.tarih);
      function kutu(ad, etiket, deger) {
        return '<label>' + etiket + '<input type="date" class="tc-girdi" data-aralik="' + ad + '" value="' + esc(deger) + '"></label>';
      }
      dom.tarih.innerHTML = '<div class="yf-cipler">' + TARIHLER.map(function (t) {
        return '<button type="button" class="cip' + (t.anahtar === durum.tarih ? ' secili' : '') + '" data-tarih="' + t.anahtar + '">' + t.etiket + '</button>';
      }).join('') + '</div>' + (durum.tarih === 'sec' ? '<div class="yf-aralik">' +
        kutu('gun', 'Başlangıç', durum.gun || bugunStr()) + kutu('gunSon', 'Bitiş', durum.gunSon || durum.gun || bugunStr()) + '</div>' : '');
      // Gun secilince o gunlerin butun isleri (yapilacak + biten) birlikte gorunur.
      dom.tarih.querySelectorAll('[data-tarih]').forEach(function (b) {
        b.addEventListener('click', function () {
          durum.tarih = b.getAttribute('data-tarih');
          if (durum.tarih !== 'tumu') durum.grup = 'hepsi';
          suzgecDegisti();
        });
      });
      dom.tarih.querySelectorAll('[data-aralik]').forEach(function (girdi) {
        girdi.addEventListener('change', function () {
          // Yil elle yazilirken ara degerler (0002 gibi) gelir.
          if (girdi.value && girdi.value < '2000') return;
          durum[girdi.getAttribute('data-aralik')] = girdi.value;
          suzgecDegisti();
        });
      });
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
      var dagilim = tumu.length === uyeler.length ? '' : GRUPLAR.filter(function (g) { return g.anahtar !== 'hepsi'; }).map(function (g) {
        var n = tumu.filter(function (i) { return g.durumlar.indexOf(i.durum) > -1; }).length;
        return n ? n + ' ' + g.etiket.toLocaleLowerCase('tr') : '';
      }).filter(Boolean).join(', ');

      var html = '<li class="yf-grup' + (acik ? ' acik' : '') + '" data-grup-id="' + esc(grupId) + '"><div class="yf-bas">' +
        '<button type="button" class="yf-ozet yf-grup-ozet">' +
        '<span class="yf-baslik"><strong>' + esc(ilk.is_turu) + (altTur ? ' · ' + esc(altTur) : '') + '</strong>' +
        '<span>' + uyeler.length + ' tarla · ' + Arayuz.sayiStr(Math.round(alan * 10) / 10) + ' da ' + (acik ? '▲' : '▼') + '</span></span>' +
        '<span class="yf-alt">' + grupTarihi(uyeler) + (uyeler.some(gecikmisMi) ? ' <b class="yf-gec">gecikti</b>' : '') + '</span>' +
        (durum.grup === 'tamam' ? '<span class="yf-alt">' + ArsivYardimci.soforDagilimi(uyeler).map(function (s) {
          return esc(s.sofor) + ' ' + s.adet + ' tarla · ' + Arayuz.sayiStr(s.alan) + ' da';
        }).join(', ') + '</span>' : '') +
        (dagilim ? '<span class="yf-alt">Grubun tamamı: ' + dagilim + '</span>' : '') + '</button>' +
        (haritadaVar(uyeler.map(function (i) { return i.tarla_id; })) ? pinHtml() : '') + '</div>';
      if (!acik) return html + '</li>';

      var isaret = isaretVar();
      var secimli = durum.grup === 'plan' || (durum.grup === 'devam' && isaret);
      if (secimli) {
        var n = secililer(uyeler).length;
        var kapali = n ? '' : ' disabled';
        if (isaret) {
          html += '<div class="olcum-eylemler yf-grup-eylem">' +
            (durum.grup === 'plan' ? '<button type="button" data-g="isaret-basla"' + kapali + '>Başladı işaretle (' + n + ')</button>' : '') +
            '<button type="button" data-g="isaret-tamam"' + kapali + '>Tamamlandı işaretle (' + n + ')</button></div>';
        }
        if (durum.grup === 'plan') {
          html += '<div class="olcum-eylemler yf-grup-eylem"><button type="button" data-g="duzenle"' + kapali + '>Düzenle (' + n + ')</button>' +
            '<button type="button" data-g="iptal" class="yf-iptal"' + kapali + '>İptal et (' + n + ')</button></div>';
        }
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
        (i.su_lt_da !== '' && i.su_lt_da != null ? '<div>Su: ' + esc(Arayuz.dozStr(i.su_lt_da)) + ' lt/da</div>' : '') +
        makineHtml(i) +
        (i.plan_notu ? '<div>Not: ' + esc(i.plan_notu) + '</div>' : '') +
        (i.sofor_notu ? '<div>Şoför notu: ' + esc(i.sofor_notu) + '</div>' : '') +
        zamanSatiri('Başlama', i.baslama_zamani, i.baslayanlar, i.baslama_kaynagi) +
        zamanSatiri('Bitiş', i.tamamlanma_zamani, i.tamamlayan, i.tamamlama_kaynagi) +
        isaretHtml(i) +
        (i.durum === 'Tamamlandı' && i.hava ? '<div>Tamamlanırken hava: ' + esc(Arayuz.havaStr(i.hava)) + '</div>' : '') +
        '<div class="olcum-eylemler">' +
        (i.durum === 'Yapılacak' ? '<button type="button" data-eylem="duzenle">Düzenle</button>' : '') +
        '<button type="button" data-eylem="gecmis">Geçmiş</button>' +
        (opts.tarla(i.tarla_id) ? '<button type="button" data-eylem="tarla">Tarlayı aç</button>' : '') +
        (i.durum === 'Yapılacak' ? '<button type="button" data-eylem="iptal" class="yf-iptal">İptal et</button>' : '') +
        '</div><div class="yf-gecmis"></div></div></li>';
      return html;
    }

    // Kim hangi makineyle calisti; henuz secim yoksa planlananlar.
    function makineHtml(i) {
      if ((i.makine_kullanimi || []).length) {
        return i.makine_kullanimi.map(function (k) {
          return '<div>Makine: ' + esc(MakineSecim.etiket(k, durum.makineler)) + ' · ' + esc(k.sofor) + '</div>';
        }).join('');
      }
      var planli = (i.planli_makineler || []).length ? MakineSecim.adlar(i.planli_makineler, durum.makineler) : '';
      return planli ? '<div>Planlanan makine: ' + esc(planli) + '</div>' : '';
    }

    // Acik iste isaretleme; yoneticinin girdigi son adimda geri alma.
    function isaretHtml(i) {
      if (!isaretVar() || i.durum === 'İptal') return '';
      var dugmeler = '';
      if (i.durum === 'Yapılacak') dugmeler += '<button type="button" data-eylem="isaret-basla">Başladı işaretle</button>';
      if (i.durum !== 'Tamamlandı') dugmeler += '<button type="button" data-eylem="isaret-tamam">Tamamlandı işaretle</button>';
      if ((i.durum === 'Tamamlandı' && i.tamamlama_kaynagi === 'yonetici') || (i.durum === 'Başlandı' && i.baslama_kaynagi === 'yonetici')) {
        dugmeler += '<button type="button" data-eylem="gerial" class="yf-iptal">İşareti geri al</button>';
      }
      return dugmeler ? '<div class="olcum-eylemler">' + dugmeler + '</div>' : '';
    }

    function geriAl(is) {
      Arayuz.onayAc(adi(is) + ' · ' + is.is_turu + ': "' + is.durum + '" işareti geri alınsın mı?', function () {
        Api.post('geri_al', { is_id: is.is_id, istemci_islem_id: 'gerial-' + Date.now() + '-' + Math.random().toString(36).slice(2) }).then(function (y) {
          if (!y.ok) opts.toast('Geri alınamadı, listeyi yenileyip tekrar dene.', 'hata');
          else { opts.toast('İşaret geri alındı.', 'bilgi'); opts.degisti(); }
          return yukle();
        }).catch(function () { opts.toast('Bağlantı yok, geri alınmadı.', 'hata'); });
      });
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
      var sezonSec = dom.ust.querySelector('.yf-sezon');
      if (sezonSec) sezonSec.addEventListener('change', function () { durum.sezon = Number(sezonSec.value); suzgecDegisti(); });
      var indirButon = dom.ust.querySelector('.yf-indir');
      if (indirButon) indirButon.addEventListener('click', indir);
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
            var secili = secililer(grupUyeleri(grupId));
            var eylem = b.getAttribute('data-g');
            if (eylem === 'duzenle') opts.duzenle(secili, secili.map(adi));
            if (eylem === 'iptal') iptalEt(b, secili);
            if (eylem === 'isaret-basla') opts.isaretle(secili, secili.map(adi), 'Başlandı');
            if (eylem === 'isaret-tamam') opts.isaretle(secili, secili.map(adi), 'Tamamlandı');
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
            if (eylem === 'isaret-basla') opts.isaretle([is], [adi(is)], 'Başlandı');
            if (eylem === 'isaret-tamam') opts.isaretle([is], [adi(is)], 'Tamamlandı');
            if (eylem === 'gerial') geriAl(is);
          });
        });
      });
    }

    function iptalEt(buton, isler) {
      var is = isler[0];
      var soru = isler.length > 1 ? isler.length + ' iş iptal edilsin mi?'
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
          opts.toast((isler.length > 1 ? y.adet + ' iş iptal edildi' : 'İş iptal edildi') +
            (y.atlanan ? ' · ' + y.atlanan + ' başlamış iş kaldı' : '') + '.', 'bilgi');
          opts.degisti();
        }
        return yukle();
      }).catch(function () {
        buton.disabled = false;
        opts.toast('Bağlantı yok, iptal edilmedi.', 'hata');
      });
    }

    function konumlariGuncelle(konumlar) {
      if (harita) harita.konumlariGuncelle(konumlar);
    }

    return { yukle: yukle, tazele: tazele, boyutGuncelle: boyutGuncelle, konumlariGuncelle: konumlariGuncelle };
  }

  return { baglan: baglan, GRUPLAR: GRUPLAR, filtrele: filtrele, odakBul: odakBul, tarihAraligi: tarihAraligi, tarihteMi: tarihteMi };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = YoneticiFaaliyet;
