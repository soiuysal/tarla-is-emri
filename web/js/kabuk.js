// Uygulama kabugu: ust bardaki menu dugmesi, yandan acilan menu, ekran kaydi,
// adres (#isler) ve telefonun geri tusu (docs/features/11-ui-guidelines.md 11.8).
// Role ozgu satir icermez: satirlari ekranEkle ile rol dosyalari kaydeder.
// baslat cagrilmadikca hicbir seye dokunmaz (sofor ekrani bugunku haliyle kalir).
var Kabuk = (function () {
  var kayitlar = [];
  var bas = null;        // { kap, toast, katman }
  var mevcut = null;     // acik ekranin kodu; null: henuz yok
  var istenen = '';      // adreste istenip henuz kaydolmamis ekran
  var menuAcik = false;
  var istekNo = 0;
  var kaplar = {};       // kod -> ekranin kendi kutusu (#kabuk-ekran icinde)
  var acilis = Promise.resolve(); // kayitla gelen acilislar sirayla (once ana ekran)
  // Kart, detay ya da form acikken gecmise bir koruma kaydi eklenir: telefonun
  // geri tusu once onu kapatir, uygulamadan cikmaz.
  var koruma = false;
  var korumaZamani = null;
  var yoksay = 0;        // kendi history.back() cagrilarimizin popstate'leri

  var HATA_METNI = 'Ekran açılamadı. İnternet bağlantını kontrol et.';

  function rotaCoz(hash, kodlar) {
    var kod = String(hash || '').replace(/^#/, '');
    return kod && kodlar.indexOf(kod) !== -1 ? kod : '';
  }

  function gorunurMu(k) { return !k.gorunur || !!k.gorunur(); }

  function menuGruplari(liste) {
    var sirali = liste.filter(gorunurMu).slice().sort(function (a, b) { return (a.sira || 0) - (b.sira || 0); });
    var gruplar = [];
    sirali.forEach(function (k) {
      var grup = k.grup || null;
      var son = gruplar[gruplar.length - 1];
      if (!son || son.grup !== grup) gruplar.push(son = { grup: grup, satirlar: [] });
      son.satirlar.push(k);
    });
    return gruplar;
  }

  function geriKarari(d) {
    if (d.menuAcik) return 'menu';
    if (d.katmanAcik) return 'katman';
    if (d.ekranGeri) return 'ekranIci';
    return 'onceki';
  }

  function $(id) { return document.getElementById(id); }
  function bul(kod) { for (var i = 0; i < kayitlar.length; i++) if (kayitlar[i].kod === kod) return kayitlar[i]; return null; }
  function kodlar() { return kayitlar.map(function (k) { return k.kod; }); }
  function yol(kod) { return location.pathname + location.search + (kod ? '#' + kod : ''); }
  function kapKullanir(k) { return k.kapKullan !== false; }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Menu ikonlari index.html'deki satir ici <symbol id="ik-..."> tanimlarindan gelir.
  function ikon(ad) {
    return ad ? '<svg class="ik" aria-hidden="true"><use href="#ik-' + esc(ad) + '"/></svg>' : '';
  }

  function menuCiz() {
    if (!bas) return;
    var html = menuGruplari(kayitlar).map(function (g) {
      return (g.grup ? '<li class="kabuk-menu-grup">' + esc(g.grup) + '</li>' : '') + g.satirlar.map(function (k) {
        var secili = k.kod === mevcut && !k.href;
        return '<li><button type="button" class="kabuk-menu-satir' + (secili ? ' secili' : '') + '" data-kod="' + esc(k.kod) + '"' +
          (secili ? ' aria-current="page"' : '') + (k.rozet ? ' data-sayi="' + esc(k.rozet) + '"' : '') + '>' +
          ikon(k.ikon) + '<span>' + esc(k.baslik) + '</span></button></li>';
      }).join('');
    }).join('');
    $('kabuk-menu-liste').innerHTML = html;
  }

  function menuGoster(acik) {
    menuAcik = acik;
    $('kabuk-menu').classList.toggle('gizli', !acik);
    $('kabuk-menu-arkaplan').classList.toggle('gizli', !acik);
    $('menu-buton').setAttribute('aria-expanded', acik ? 'true' : 'false');
  }

  function menuAc() {
    if (!bas || menuAcik) return;
    menuCiz();
    menuGoster(true);
    history.pushState({ kabuk: mevcut, kabukMenu: true }, '', yol(mevcut));
  }

  // Menu kendi gecmis kaydiyla acildi; kapatmak o kaydi geri almaktir (popstate kapatir).
  function menuKapat() { if (menuAcik) history.back(); }

  function kutusu(k) {
    if (!kapKullanir(k)) return null;
    if (!kaplar[k.kod]) {
      var d = document.createElement('div');
      d.classList.add('kabuk-ekran-kutu');
      d.classList.add('gizli'); // acilis basarili olunca gorunur
      d.setAttribute('data-ekran', k.kod);
      bas.kap.appendChild(d);
      kaplar[k.kod] = d;
    }
    return kaplar[k.kod];
  }

  // Ekrani acar; acma basarisiz olursa onceki ekran oldugu gibi kalir.
  // gecmis: 'push' | 'replace' | 'yok'
  function ekraniAc(k, gecmis) {
    var no = ++istekNo;
    var onceki = mevcut === null ? null : bul(mevcut);
    var kutu = kutusu(k);
    var sonuc;
    try { sonuc = k.ac(kutu); } catch (e) { sonuc = Promise.reject(e); }
    return Promise.resolve(sonuc).then(function () {
      if (no !== istekNo) return;
      if (onceki && onceki !== k && onceki.kapat) onceki.kapat();
      Object.keys(kaplar).forEach(function (kod) { kaplar[kod].classList.toggle('gizli', kod !== k.kod); });
      bas.kap.classList.toggle('gizli', !kapKullanir(k));
      mevcut = k.kod;
      // Eski ekranin karti kapandiysa koruma kaydi altta kalir; geri alinmaz,
      // yoksa yeni ekranin kaydi silinirdi.
      if (gecmis !== 'yok' && koruma) { koruma = false; clearTimeout(korumaZamani); }
      if (gecmis === 'push') history.pushState({ kabuk: k.kod }, '', yol(k.kod));
      else if (gecmis === 'replace') history.replaceState({ kabuk: k.kod }, '', yol(k.kod));
      $('ekran-baslik').textContent = k.kod === '' ? 'Fieldmate' : k.baslik;
      $('ust-bar').classList.toggle('ana-ekranda', k.kod === ''); // ana ekranda tam logo
      menuCiz();
      return true;
    }, function () {
      if (no === istekNo && bas.toast) bas.toast(HATA_METNI, 'hata');
      return false;
    });
  }

  // Acilislar sirayla yurur: bir onceki bitmeden sonraki baslamaz.
  function sirala(is) {
    var p = acilis.then(is);
    acilis = p;
    return p;
  }

  function git(kod) {
    var k = bul(kod);
    if (!k || !bas) return Promise.resolve(false);
    return sirala(function () { return k.kod === mevcut ? true : ekraniAc(k, 'push'); });
  }

  function satiraDokunuldu(kod) {
    var k = bul(kod);
    if (!k) return;
    var href = typeof k.href === 'function' ? k.href() : k.href;
    if (href) {
      if (k.yeniSekme) { menuKapat(); window.open(href, '_blank', 'noopener'); return; }
      menuGoster(false);
      history.replaceState({ kabuk: mevcut }, '', yol(mevcut));
      location.href = href;
      return;
    }
    if (k.kod === mevcut) { menuKapat(); return; }
    // Menunun gecmis kaydi yeni ekranin kaydina donusur: geri tusu onceki ekrana doner.
    menuGoster(false);
    sirala(function () { return ekraniAc(k, 'replace'); }).then(function (oldu) {
      if (!oldu) { yoksay++; history.back(); }
    });
  }

  function geriIsle(e) {
    if (yoksay > 0) { yoksay--; return; }
    if (menuAcik) { menuGoster(false); return; }
    var katmanAcik = !!(bas.katman && bas.katman.acikMi());
    var ekran = mevcut === null ? null : bul(mevcut);
    var karar = geriKarari({
      menuAcik: false,
      katmanAcik: katmanAcik,
      ekranGeri: !katmanAcik && !!(ekran && ekran.geri && ekran.geri())
    });
    if (karar === 'katman' && koruma) {
      // Koruma kaydi zaten geri alindi; yalniz katman kapanir.
      koruma = false;
      clearTimeout(korumaZamani);
      bas.katman.kapat();
      return;
    }
    if (karar === 'katman') bas.katman.kapat();
    if (karar === 'katman' || karar === 'ekranIci') {
      history.pushState({ kabuk: mevcut }, '', yol(mevcut));
      return;
    }
    var durum = e && e.state;
    var hedef = durum && typeof durum.kabuk === 'string' ? durum.kabuk : rotaCoz(location.hash, kodlar());
    var k = bul(hedef) || bul('');
    if (!k || k.kod === mevcut) return;
    sirala(function () { return ekraniAc(k, 'yok'); }).then(function (oldu) {
      if (!oldu) history.pushState({ kabuk: mevcut }, '', yol(mevcut));
    });
  }

  function baslat(o) {
    bas = { kap: o.kap, toast: o.toast, katman: o.katman || null };
    istenen = rotaCoz(location.hash, [location.hash.replace(/^#/, '')]);
    $('menu-buton').classList.remove('gizli');
    $('ekran-baslik').classList.remove('gizli');
    $('ust-bar').classList.add('kabuklu');
    $('menu-buton').addEventListener('click', menuAc);
    $('kabuk-menu-arkaplan').addEventListener('click', menuKapat);
    $('kabuk-menu-kapat').addEventListener('click', menuKapat);
    $('kabuk-menu-liste').addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-kod]') : null;
      if (b) satiraDokunuldu(b.getAttribute('data-kod'));
    });
    window.addEventListener('popstate', geriIsle);
  }

  function ekranEkle(k) {
    kayitlar.push(k);
    if (!bas) return;
    if (mevcut === null && k.kod === '') {
      sirala(function () { return ekraniAc(k, 'replace'); });
    } else if (istenen && k.kod === istenen) {
      istenen = '';
      sirala(function () { return ekraniAc(k, 'push'); });
    } else {
      menuCiz();
    }
  }

  // Uygulama bir katmanin (kart, detay, form, onay) acilip kapandigini bildirir.
  function katmanDegisti() {
    if (!bas || !bas.katman) return;
    clearTimeout(korumaZamani);
    if (bas.katman.acikMi()) {
      if (!koruma) {
        koruma = true;
        history.pushState({ kabuk: mevcut, kabukKatman: true }, '', yol(mevcut));
      }
      return;
    }
    if (!koruma) return;
    // Kart kapanip hemen detay acilabilir; kisa bekleyip hala kapaliysa kaydi geri al.
    korumaZamani = setTimeout(function () {
      if (!koruma || bas.katman.acikMi()) return;
      koruma = false;
      yoksay++;
      history.back();
    }, 400);
  }

  function rozetAyarla(kod, sayi) {
    var k = bul(kod);
    if (!k) return;
    k.rozet = sayi || 0;
    menuCiz();
  }

  function menuBasligiAyarla(ust, alt) {
    $('kabuk-menu-ust').textContent = ust || '';
    $('kabuk-menu-alt').textContent = alt || '';
  }

  return {
    rotaCoz: rotaCoz, menuGruplari: menuGruplari, geriKarari: geriKarari,
    baslat: baslat, ekranEkle: ekranEkle, git: git, menuAc: menuAc, menuKapat: menuKapat,
    katmanDegisti: katmanDegisti, rozetAyarla: rozetAyarla, menuBasligiAyarla: menuBasligiAyarla, menuyuYenile: menuCiz,
    mevcut: function () { return mevcut; }
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Kabuk;
