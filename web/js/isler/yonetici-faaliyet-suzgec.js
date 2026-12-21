// Yonetici Isler paneli: iskelet, veri cekme, suzgecler (grup, tur, tarih,
// sezon), ozet ve cizim akisi (docs/features/06-manager-app.md). Ortak durum B
// uzerinden gelir (yonetici-faaliyet.js baglan() kurar).

var YoneticiFaaliyetSuzgec = {
  kur: function (B) {
    function iskelet() {
      if (B.dom) return;
      var haritaId = 'yf-harita-' + B.haritaNo();
      B.opts.kap.innerHTML = '<div class="yf-ust"><div class="yf-ust-sira"><div class="yf-tarih"></div><div class="yf-sezon-kap"></div></div><div class="yf-secici"></div><div class="yf-suzgec-alan"></div></div>' +
        '<div class="yf-govde" data-gorunum="' + B.durum.gorunum + '">' +
        '<div class="yf-harita-alan"><div class="yf-harita" id="' + haritaId + '"></div>' +
        '<div class="yf-odak gizli"></div></div>' +
        '<div class="yf-liste-kap"></div></div>';
      B.dom = {
        ust: B.opts.kap.querySelector('.yf-ust'),
        tarih: B.opts.kap.querySelector('.yf-tarih'),
        suzgec: B.opts.kap.querySelector('.yf-suzgec-alan'),
        secici: B.opts.kap.querySelector('.yf-secici'),
        sezonKap: B.opts.kap.querySelector('.yf-sezon-kap'),
        govde: B.opts.kap.querySelector('.yf-govde'),
        haritaEl: B.opts.kap.querySelector('.yf-harita'),
        odak: B.opts.kap.querySelector('.yf-odak'),
        liste: B.opts.kap.querySelector('.yf-liste-kap')
      };
      B.secici = FiltreSecici.kur(B.dom.secici, {
        sec: B.durum.sec,
        alanlar: ['tur', 'urun', 'alt', 'sofor'],
        etiketler: { tur: 'İş türü', urun: 'Ürün', alt: 'Alt tür', sofor: 'Tamamlayan' },
        soforGoster: soforGorunur,
        durum: {
          etiket: 'Durum',
          liste: function () { return B.grupSayilari || B.GRUPLAR.map(function (g) { return { deger: g.anahtar, etiket: g.etiket, adet: 0 }; }); },
          secili: function () { return B.durum.grup; },
          sec: function (g) { B.durum.grup = g; }
        },
        grupla: function (ad) { return B.durum.kategoriler ? B.durum.kategoriler[ad] || '' : ''; },
        degisti: function () { B.suzgecDegisti(); }
      });
      B.harita = _haritaOlustur();
      B.harita.baslat(haritaId);
      B.harita.konumlariGuncelle(B.opts.konumlar());
      B.vurguKatman = L.layerGroup().addTo(B.harita.harita());
      // Ust bolum yukseklik degistirince ya da gizli harita acilinca Leaflet
      // kendi boyutunu bilmez; kutu boyutu her degistiginde tazelenir.
      if (window.ResizeObserver) new ResizeObserver(function () { B.boyutGuncelle(); }).observe(B.dom.haritaEl);
      else if (window.matchMedia) {
        var mq = window.matchMedia(B.GENIS_EKRAN);
        var degisince = function () { B.boyutGuncelle(); };
        if (mq.addEventListener) mq.addEventListener('change', degisince);
        else if (mq.addListener) mq.addListener(degisince);
      }
    }

    function yukle() {
      iskelet();
      B.sonCekim = Date.now();
      if (!B.durum.isler) ciz();
      return Api.get('durum', { tumu: '1' }).then(function (y) {
        if (!y.ok) throw new Error(y.hata);
        B.durum.isler = y.is_emirleri;
        B.durum.makineler = y.makineler || [];
        B.durum.hata = '';
        ciz();
        kategorileriGetir();
      }).catch(function () {
        B.durum.hata = 'Liste alınamadı, internetini kontrol et.';
        ciz();
      });
    }

    // Urun paneli kategoriye gore gruplanir; alinamazsa duz liste kalir.
    function kategorileriGetir() {
      if (B.durum.kategoriler) return;
      Api.get('is_secenekleri').then(function (y) {
        if (!y || !y.ok) return;
        var m = {};
        (y.girdiler || []).forEach(function (g) { if (g.ad && g.kategori) m[g.ad] = g.kategori; });
        B.durum.kategoriler = m;
        if (B.seciciGirdi) B.secici.ciz(B.seciciGirdi);
      }).catch(function () {});
    }

    function soforGorunur() {
      return B.durum.grup === 'tamam' || B.durum.grup === 'hepsi';
    }

    function etkinSec() {
      return FiltreSecici.etkin(B.durum.sec, soforGorunur());
    }

    // Sunucu yoklamasinda: veri degistiyse yeniden cizer, degismediyse dokunmaz.
    // minSn: bu kadar saniyeden once cekildiyse sunucuya gidilmez.
    function tazele(minSn) {
      if (!B.durum.isler) return;
      if (minSn && Date.now() - B.sonCekim < minSn * 1000) return;
      B.sonCekim = Date.now();
      Api.get('durum', { tumu: '1' }).then(function (y) {
        if (!y.ok || JSON.stringify(y.is_emirleri) === JSON.stringify(B.durum.isler)) return;
        B.durum.isler = y.is_emirleri;
        B.durum.makineler = y.makineler || [];
        yenidenCiz();
      }).catch(function () {});
    }

    function buSezon() {
      return ArsivYardimci.sezonYili({ planlanan_tarih: B.bugunStr() });
    }

    function secilenSezonda(i) {
      return (ArsivYardimci.sezonYili(i) || buSezon()) === B.durum.sezon;
    }

    // Acik isler her zaman gorunur; biten ve iptal isler secilen sezondakiler.
    function ekrandakiler() {
      var aralik = B.tarihAraligi(B.durum.tarih, B.bugunStr(), B.durum.gun, B.durum.gunSon);
      return B.durum.isler.filter(function (i) {
        return B.tarihteMi(i, aralik) && ((i.durum !== 'Tamamlandı' && i.durum !== 'İptal') || secilenSezonda(i));
      });
    }

    function sezonlar() {
      var yillar = [buSezon()];
      B.durum.isler.forEach(function (i) {
        var y = ArsivYardimci.sezonYili(i);
        if (y && (i.durum === 'Tamamlandı' || i.durum === 'İptal') && yillar.indexOf(y) === -1) yillar.push(y);
      });
      return yillar.sort(function (a, b) { return b - a; });
    }

    // Sunucu henuz guncellenmediyse isaretleme dugmeleri hic gorunmez.
    function isaretVar() {
      return B.durum.isler.some(function (i) { return i.tamamlama_kaynagi !== undefined; });
    }

    // Secilen sezonun butun isleri (is turu suzgeciyle) Excel icin indirilir.
    function indir() {
      var sec = etkinSec();
      var isler = B.durum.isler.filter(function (i) { return FiltreSecici.uyar(i, sec) && secilenSezonda(i); });
      if (!isler.length) { B.opts.toast('Bu sezonda indirilecek iş yok.', 'bilgi'); return; }
      isler.sort(function (a, b) { return a.is_id < b.is_id ? -1 : 1; });
      var url = URL.createObjectURL(new Blob([ArsivYardimci.csv(isler, function (id) {
        var t = B.opts.tarla(id);
        return t ? t.ad : '';
      })], { type: 'text/csv;charset=utf-8' }));
      var a = document.createElement('a');
      a.href = url;
      a.download = 'isler-' + ArsivYardimci.sezonEtiketi(B.durum.sezon).replace('–', '-') + '.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
      B.opts.toast(isler.length + ' iş indirildi.', 'bilgi');
    }

    function adi(i) {
      var t = B.opts.tarla(i.tarla_id);
      return t ? t.ad : 'Bilinmeyen tarla';
    }

    function tekEtiket(i) {
      return adi(i) + ' · ' + i.is_turu + ' · ' + B.aralikYaz(i);
    }

    function grupUyeleri(grupId) {
      return B.sonListe.filter(function (i) { return i.grup_id === grupId; });
    }

    function grupOdagi(grupId) {
      var uyeler = grupUyeleri(grupId);
      return {
        tarlaIdler: uyeler.map(function (i) { return i.tarla_id; }),
        etiket: uyeler[0].is_turu + ' · ' + uyeler.length + ' tarla · ' + B.grupTarihi(uyeler)
      };
    }

    function sirala(liste) {
      var tamam = B.durum.grup === 'tamam' || B.durum.grup === 'iptal';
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
      if (!B.durum.isler) {
        B.dom.suzgec.innerHTML = '<p class="yf-bos yf-durum">' + B.esc(B.durum.hata || 'Yükleniyor…') + '</p>';
        B.dom.liste.innerHTML = '';
        return;
      }
      if (!B.durum.sezon) B.durum.sezon = buSezon();
      var gorunen = ekrandakiler();
      var arsivde = B.durum.grup === 'tamam' || B.durum.grup === 'iptal';
      var sec = etkinSec();
      var liste = sirala(B.filtrele(gorunen, B.durum.grup, sec));
      B.grupSayilari = B.GRUPLAR.map(function (g) {
        return { deger: g.anahtar, etiket: g.etiket, adet: B.filtrele(gorunen, g.anahtar, sec).length };
      });
      B.seciciGirdi = B.filtrele(gorunen, B.durum.grup, FiltreSecici.bos());
      B.secici.ciz(B.seciciGirdi);
      B.sonListe = liste;
      var alan = liste.reduce(function (s, i) { return s + (Number(i.alan_da) || 0); }, 0);

      var aralik = B.tarihAraligi(B.durum.tarih, B.bugunStr(), B.durum.gun, B.durum.gunSon);
      tarihCiz();
      // Sezon: her grupta en ustte, tarih cipleriyle ayni satirda sagda kucuk secim.
      B.dom.sezonKap.innerHTML = '<select class="tc-girdi yf-sezon" aria-label="Sezon">' + sezonlar().map(function (y) {
        return '<option value="' + y + '"' + (y === B.durum.sezon ? ' selected' : '') + '>' + ArsivYardimci.sezonEtiketi(y) + '</option>';
      }).join('') + '</select>';
      B.dom.suzgec.innerHTML = (aralik ? '<button type="button" class="faaliyet-ozet-satir yf-ozet-satir"></button>' : '') +
        '<div class="yf-toplam"><span>' + liste.length + ' iş · ' + Arayuz.sayiStr(Math.round(alan * 10) / 10) + ' da' +
        (B.durum.hata ? ' · ' + B.esc(B.durum.hata) : '') + '</span>' +
        '<span class="yf-eylemler"><button type="button" class="yf-eylem yf-eylem-ana" data-eylem="is-olustur">İş oluştur</button>' +
        (B.durum.grup === 'tamam' ? '<button type="button" class="yf-indir">Excel\'e indir</button>' : '') + '</span></div>' +
        '<nav class="yf-gecis">' + ['harita', 'liste'].map(function (g) {
          return '<button type="button" class="sekme-buton' + (B.durum.gorunum === g ? ' aktif' : '') + '" data-gorunum="' + g + '">' +
            (g === 'harita' ? 'Harita' : 'Liste') + '</button>';
        }).join('') + '</nav>';
      B.dom.liste.innerHTML = '<ul class="yf-liste">' + (liste.length ? B.kayitlarHtml(liste) : '<li class="yf-bos">' + (aralik ? 'Bu tarihte iş yok.' : arsivde ? 'Bu sezonda iş yok.' : 'Bu grupta iş yok.') + '</li>') + '</ul>';
      B.dom.govde.setAttribute('data-gorunum', B.durum.gorunum);
      if (aralik) {
        Arayuz.yoneticiOzetGuncelle(B.dom.ust.querySelector('.yf-ozet-satir'), gorunen.filter(function (i) {
          return i.durum !== 'İptal' && FiltreSecici.uyar(i, sec);
        }), aralik.etiket);
      }
      B.haritaCiz(liste);
      B.bagla();
    }

    // Tarih cipleri ve aralik kutulari. Yalniz secili cip degisince kurulur,
    // boylece tarih yazilirken kutu yerinde kalir.
    function tarihCiz() {
      if (B.dom.tarih.getAttribute('data-secili') === B.durum.tarih) return;
      B.dom.tarih.setAttribute('data-secili', B.durum.tarih);
      function kutu(ad, etiket, deger) {
        return '<label>' + etiket + '<input type="date" class="tc-girdi" data-aralik="' + ad + '" value="' + B.esc(deger) + '"></label>';
      }
      B.dom.tarih.innerHTML = '<div class="yf-cipler">' + B.TARIHLER.map(function (t) {
        return '<button type="button" class="cip' + (t.anahtar === B.durum.tarih ? ' secili' : '') + '" data-tarih="' + t.anahtar + '">' + t.etiket + '</button>';
      }).join('') + '</div>' + (B.durum.tarih === 'sec' ? '<div class="yf-aralik">' +
        kutu('gun', 'Başlangıç', B.durum.gun || B.bugunStr()) + kutu('gunSon', 'Bitiş', B.durum.gunSon || B.durum.gun || B.bugunStr()) + '</div>' : '');
      // Gun secilince o gunlerin butun isleri (yapilacak + biten) birlikte gorunur.
      B.dom.tarih.querySelectorAll('[data-tarih]').forEach(function (b) {
        b.addEventListener('click', function () {
          // Secili duguyeye yeniden basmak suzgeci kaldirir (tumu).
          var yeni = b.getAttribute('data-tarih');
          B.durum.tarih = B.durum.tarih === yeni ? 'tumu' : yeni;
          if (B.durum.tarih !== 'tumu') B.durum.grup = 'hepsi';
          B.suzgecDegisti();
        });
      });
      B.dom.tarih.querySelectorAll('[data-aralik]').forEach(function (girdi) {
        girdi.addEventListener('change', function () {
          // Yil elle yazilirken ara degerler (0002 gibi) gelir.
          if (girdi.value && girdi.value < '2000') return;
          B.durum[girdi.getAttribute('data-aralik')] = girdi.value;
          B.suzgecDegisti();
        });
      });
    }

    function yenidenCiz() {
      var kaydirma = B.dom.liste.scrollTop;
      ciz();
      B.dom.liste.scrollTop = kaydirma;
    }

    return { adi: adi, ciz: ciz, grupOdagi: grupOdagi, grupUyeleri: grupUyeleri, indir: indir, isaretVar: isaretVar, tazele: tazele, tekEtiket: tekEtiket, yenidenCiz: yenidenCiz, yukle: yukle };
  }
};
