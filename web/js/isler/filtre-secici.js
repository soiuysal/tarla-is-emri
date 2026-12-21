// Isler sekmesi cok secenekli suzgec (yonetici ve sofor ortak): saf suzme
// mantigi + kucuk secici arayuzu. Secim nesnesi:
// { tur: [], urun: [], alt: [], sofor: [], urunMod: 'biri' | 'hepsi' }
// Bir alanin icinde VEYA, alanlar arasinda VE. Arayuz kismi dosyanin sonunda.

var FiltreSecici = (function () {
  var ALANLAR = ['tur', 'urun', 'alt', 'sofor'];

  function bos() {
    return { tur: [], urun: [], alt: [], sofor: [], urunMod: 'biri' };
  }

  // Aramada ve alt tur birlestirmede kullanilan anahtar: kirp, bosluklari
  // teke indir, Turkce kucuk harf (I -> ı, İ -> i).
  function anahtar(s) {
    return String(s == null ? '' : s).trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr');
  }

  function etkin(sec, soforGoster) {
    var k = Object.assign({}, sec);
    if (!soforGoster) k.sofor = [];
    return k;
  }

  // Isin bu alandaki degeri; urun icin liste.
  function degerler(is, alan) {
    if (alan === 'tur') return [is.is_turu || ''];
    if (alan === 'alt') return is.alt_tur && anahtar(is.alt_tur) ? [anahtar(is.alt_tur)] : [];
    if (alan === 'sofor') return [is.tamamlayan || ''];
    return (is.girdiler || []).map(function (g) { return g.ad; });
  }

  function alanaUyar(is, sec, alan) {
    var secili = sec[alan] || [];
    if (!secili.length) return true;
    var d = degerler(is, alan);
    if (alan === 'urun' && sec.urunMod === 'hepsi') {
      return secili.every(function (s) { return d.indexOf(s) > -1; });
    }
    return secili.some(function (s) { return d.indexOf(s) > -1; });
  }

  // haric: sayim icin kendi alanini yok say.
  function uyar(is, sec, haric) {
    return ALANLAR.every(function (a) { return a === haric || alanaUyar(is, sec, a); });
  }

  function suz(isler, sec) {
    return isler.filter(function (i) { return uyar(i, sec); });
  }

  function secenekler(isler, alan, sec) {
    var m = {}, sira = [];
    isler.forEach(function (i) {
      if (!uyar(i, sec, alan)) return;
      var ham = alan === 'alt' ? String(i.alt_tur || '').trim().replace(/\s+/g, ' ') : null;
      degerler(i, alan).forEach(function (d) {
        if (!m[d]) {
          var etiket = alan === 'alt' ? ham : (alan === 'sofor' && d === '' ? 'Belirtilmemiş' : d);
          m[d] = { deger: d, etiket: etiket, adet: 0 };
          sira.push(d);
        }
        m[d].adet++;
      });
    });
    var liste = sira.map(function (d) { return m[d]; }).sort(function (a, b) {
      return b.adet - a.adet || a.etiket.localeCompare(b.etiket, 'tr');
    });
    (sec[alan] || []).forEach(function (s) {
      if (!m[s]) liste.push({ deger: s, etiket: s === '' ? 'Belirtilmemiş' : s, adet: 0 });
    });
    return liste;
  }

  function gorunur(isler, alan) {
    return isler.some(function (i) {
      if (alan === 'urun') return (i.girdiler || []).length > 0;
      if (alan === 'alt') return !!anahtar(i.alt_tur);
      if (alan === 'sofor') return !!i.tamamlayan || i.durum === 'Tamamlandı';
      return true;
    });
  }

  // ---- Arayuz ----

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Panelin liste kismi. grupla(deger) -> kategori adi ('' = basliksiz, sonda).
  function panelHtml(liste, secili, ara, grupla) {
    var q = anahtar(ara);
    var gorunen = liste.filter(function (o) { return !q || anahtar(o.etiket).indexOf(q) > -1; });
    if (!gorunen.length) return '<p class="fs-bos">Eşleşen seçenek yok.</p>';
    var gruplar = {}, adlar = [];
    gorunen.forEach(function (o) {
      var g = grupla ? (grupla(o.deger) || '') : '';
      if (!gruplar[g]) { gruplar[g] = []; adlar.push(g); }
      gruplar[g].push(o);
    });
    adlar.sort(function (a, b) { return a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'tr'); });
    return adlar.map(function (g) {
      return (g ? '<div class="fs-grup">' + esc(g) + '</div>' : '') + gruplar[g].map(function (o) {
        return '<label class="fs-satir"><input type="checkbox" data-deger="' + esc(o.deger) + '"' +
          (secili.indexOf(o.deger) > -1 ? ' checked' : '') + '><span class="fs-ad">' + esc(o.etiket) +
          '</span><span class="fs-adet">' + o.adet + ' iş</span></label>';
      }).join('');
    }).join('');
  }

  // ayar: { durum: {etiket, liste()->[{deger,etiket,adet}], secili(), sec(deger)} (ops., ilk dugme), sec, alanlar, etiketler, soforGoster(), grupla(urunAdi) -> kategori (ops.), degisti() }
  function kur(kap, ayar) {
    var acik = null, ara = '', son = [];

    function listeler(alan) {
      return secenekler(son, alan, ayar.sec);
    }

    function listeHtml() {
      var g = ayar.grupla && acik === 'urun' ? function (d) { return ayar.grupla(d); } : null;
      return panelHtml(listeler(acik), ayar.sec[acik], ara, g);
    }

    function ciz(isler) {
      son = isler || [];
      var gorunenAlanlar = ayar.alanlar.filter(function (a) {
        return a === 'sofor' ? !!ayar.soforGoster() && gorunur(son, a) : gorunur(son, a);
      });
      if (ayar.durum) gorunenAlanlar.unshift('durum');
      if (acik && gorunenAlanlar.indexOf(acik) === -1) acik = null;
      var h = '<div class="fs-ust"><div class="fs-sira">' + gorunenAlanlar.map(function (a) {
        if (a === 'durum') {
          var dl = ayar.durum.liste(), ds = ayar.durum.secili();
          var dsec = dl.filter(function (x) { return x.deger === ds; })[0];
          return '<button type="button" class="fs-dugme' + (ds !== dl[0].deger ? ' secili' : '') + '" data-alan="durum" aria-expanded="' + (acik === 'durum') + '">' +
            esc(ds !== dl[0].deger && dsec ? dsec.etiket : ayar.durum.etiket) + ' ' + (acik === 'durum' ? '▴' : '▾') + '</button>';
        }
        var n = ayar.sec[a].length;
        return '<button type="button" class="fs-dugme' + (n ? ' secili' : '') + '" data-alan="' + a + '" aria-expanded="' + (acik === a) + '">' +
          esc(ayar.etiketler[a]) + (n ? ' (' + n + ')' : '') + ' ' + (acik === a ? '▴' : '▾') + '</button>';
      }).join('') + '</div>';
      // Liste butonlarin altinda acilir, alttaki icerigi iticamaz.
      if (acik === 'durum') {
        h += '<div class="fs-panel fs-durum">' + ayar.durum.liste().map(function (o) {
          return '<button type="button" class="fs-satir fs-durum-satir' + (o.deger === ayar.durum.secili() ? ' secili' : '') + '" data-durum="' + esc(o.deger) + '">' +
            '<span class="fs-ad">' + esc(o.etiket) + '</span><span class="fs-adet">' + o.adet + ' iş</span></button>';
        }).join('') + '</div>';
      } else if (acik) {
        h += '<div class="fs-panel"><input type="search" class="fs-ara" placeholder="Ara" value="' + esc(ara) + '" aria-label="Seçeneklerde ara">' +
          '<div class="fs-liste">' + listeHtml() + '</div>' +
          '<button type="button" class="fs-tamam" data-tamam="1">Tamam</button></div>';
      }
      h += '</div>';
      var cipler = '';
      gorunenAlanlar.forEach(function (a) {
        if (a === 'durum') return;
        var ol = listeler(a);
        ayar.sec[a].forEach(function (d) {
          var o = ol.filter(function (x) { return x.deger === d; })[0];
          cipler += '<button type="button" class="cip secili fs-cip" data-kaldir="' + a + '" data-deger="' + esc(d) + '" aria-label="Filtreyi kaldır">' +
            esc(o ? o.etiket : d) + ' ✕</button>';
        });
      });
      if (cipler) h += '<div class="fs-cipler">' + cipler + '</div>';
      if (ayar.sec.urun.length > 1) {
        h += '<div class="fs-mod" role="group" aria-label="Ürün eşleşmesi">' +
          '<button type="button" data-mod="biri" class="' + (ayar.sec.urunMod === 'biri' ? 'secili' : '') + '">Biri olsun</button>' +
          '<button type="button" data-mod="hepsi" class="' + (ayar.sec.urunMod === 'hepsi' ? 'secili' : '') + '">İkisi de olsun</button></div>';
      }
      kap.innerHTML = h;
      konumla();
    }

    // Liste, secilen dugmenin altinda acilir; tasarsa kutunun icine kayar.
    function konumla() {
      var p = kap.querySelector('.fs-panel'), b = acik && kap.querySelector('[data-alan="' + acik + '"]');
      if (!p || !b) return;
      var ust = p.parentNode, sol = b.offsetLeft;
      sol = Math.max(0, Math.min(sol, ust.clientWidth - p.offsetWidth - 12));
      p.style.left = sol + 'px';
    }

    kap.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-alan],[data-kaldir],[data-mod],[data-tamam],[data-durum]') : null;
      if (!t) return;
      if (t.hasAttribute('data-durum')) {
        ayar.durum.sec(t.getAttribute('data-durum'));
        acik = null;
        ayar.degisti();
      } else if (t.hasAttribute('data-alan')) {
        var a = t.getAttribute('data-alan');
        acik = acik === a ? null : a;
        ara = '';
        ciz(son);
      } else if (t.hasAttribute('data-tamam')) {
        acik = null;
        ciz(son);
      } else if (t.hasAttribute('data-mod')) {
        ayar.sec.urunMod = t.getAttribute('data-mod');
        ayar.degisti();
      } else {
        var al = t.getAttribute('data-kaldir'), d = t.getAttribute('data-deger');
        ayar.sec[al] = ayar.sec[al].filter(function (x) { return x !== d; });
        ayar.degisti();
      }
    });

    kap.addEventListener('change', function (e) {
      var d = e.target.getAttribute && e.target.getAttribute('data-deger');
      if (d === null || d === undefined || !acik || e.target.type !== 'checkbox') return;
      var l = ayar.sec[acik], i = l.indexOf(d);
      if (i > -1) l.splice(i, 1); else l.push(d);
      ayar.degisti();
    });

    // Yazarken yalniz liste yenilenir; kutu odagini kaybetmez.
    kap.addEventListener('input', function (e) {
      if (!e.target.classList || !e.target.classList.contains('fs-ara')) return;
      ara = e.target.value;
      var liste = kap.querySelector('.fs-liste');
      if (liste) liste.innerHTML = listeHtml();
    });

    // Disariya dokununca veya Esc ile liste kapanir.
    function kapat() { if (acik) { acik = null; ciz(son); } }
    if (typeof document !== 'undefined') {
      document.addEventListener('pointerdown', function (e) { if (acik && !kap.contains(e.target)) kapat(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') kapat(); });
    }

    return { ciz: ciz };
  }

  var api = { ALANLAR: ALANLAR, bos: bos, anahtar: anahtar, etkin: etkin, uyar: uyar, suz: suz, secenekler: secenekler, gorunur: gorunur, panelHtml: panelHtml, kur: kur };
  return api;
})();

if (typeof module !== 'undefined' && module.exports) module.exports = FiltreSecici;
