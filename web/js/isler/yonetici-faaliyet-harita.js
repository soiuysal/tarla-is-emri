// Yonetici Isler paneli: harita (cizim, sigdirma, odak, vurgu) ve telefonda
// Harita | Liste gecisi (06-manager-app.md).

var YoneticiFaaliyetHarita = {
  kur: function (B) {
    // ---- Harita ----

    function haritaGorunurMu() {
      return B.dom.haritaEl.clientWidth > 0 && B.dom.haritaEl.clientHeight > 0;
    }

    // Bekleyen hareketi yapar: odak varsa ona yaklasir, yoksa suzgecteki
    // tarlalara sigdirir. Odak kalktiysa eski yaklasma istegi duser.
    function boyutGuncelle() {
      if (!B.harita || !haritaGorunurMu()) return;
      B.harita.boyutGuncelle();
      var yaklas = B.bekliyor.yaklas && !!B.durum.odak;
      var sigdir = B.bekliyor.sigdir;
      B.bekliyor.yaklas = false;
      B.bekliyor.sigdir = false;
      if (yaklas) odagaYaklas();
      else if (sigdir) listeyeSigdir();
    }

    function odagaYaklas() {
      var b = sinirlar(B.durum.odak.tarlaIdler);
      if (b) B.harita.harita().fitBounds(b, { padding: [40, 40], maxZoom: 17 });
    }

    function listeyeSigdir() {
      var ids = Object.keys(B.islerTarlaGore(B.sonListe));
      var b = sinirlar(ids);
      if (b) B.harita.harita().fitBounds(b, { padding: [30, 30], maxZoom: 17 });
      else B.harita.ilkGorunumeSigdir(B.opts.tarlalar() || []);
    }

    function sinirlar(tarlaIdler) {
      var b = L.latLngBounds([]);
      tarlaIdler.forEach(function (id) {
        var t = B.opts.tarla(id);
        if (t && t.geometri) b.extend(L.geoJSON(t.geometri).getBounds());
      });
      return b.isValid() ? b : null;
    }

    function haritaCiz(liste) {
      var tarlalar = B.opts.tarlalar() || [];
      var gore = B.islerTarlaGore(liste);
      // Listede isi olmayan tarlalar mahsulsuz verilir: ciz() onlari soluk
      // cizgiyle, rozetsiz cizer; boylece planli tarlalar one cikar.
      var cizilecek = tarlalar.map(function (t) {
        return gore[t.tarla_id] ? t : Object.assign({}, t, { mahsul: '' });
      });
      B.harita.ciz(cizilecek, gore, tarlaTiklandi);

      // Yenilemede (sorgu, duzenleme) odak, tarlalarinin isi kaldiysa korunur.
      if (B.durum.odak) {
        B.durum.odak.tarlaIdler = B.durum.odak.tarlaIdler.filter(function (id) { return gore[id]; });
        if (!B.durum.odak.tarlaIdler.length) B.durum.odak = null;
      }
      vurguCiz(false);
      odakSeridiCiz();

      if (B.durum.sigdir && tarlalar.length) {
        B.durum.sigdir = false;
        B.bekliyor.sigdir = true;
        boyutGuncelle();
      }
    }

    function vurguCiz(yaklas) {
      B.vurguKatman.clearLayers();
      if (!B.durum.odak) return;
      B.durum.odak.tarlaIdler.forEach(function (id) {
        var t = B.opts.tarla(id);
        if (!t || !t.geometri) return;
        L.geoJSON(t.geometri, { interactive: false, style: function () { return { color: '#ffffff', weight: 5, fill: false }; } }).addTo(B.vurguKatman);
      });
      if (yaklas) {
        B.bekliyor.yaklas = true;
        boyutGuncelle();
      }
    }

    function odakSeridiCiz() {
      if (!B.durum.odak) { B.dom.odak.classList.add('gizli'); B.dom.odak.innerHTML = ''; return; }
      B.dom.odak.innerHTML = '<span class="yf-odak-yazi">' + B.esc(B.durum.odak.etiket) + '</span>' +
        '<button type="button" class="yf-odak-don">Listeye dön</button>';
      B.dom.odak.classList.remove('gizli');
      B.dom.odak.querySelector('.yf-odak-don').addEventListener('click', function () { gorunumAyarla('liste'); });
    }

    // odak null ise vurgu kalkar. haritayaGec: telefonda Harita'ya gecer.
    function odakla(odak, haritayaGec) {
      B.durum.odak = odak;
      if (haritayaGec && !B.genisMi()) gorunumAyarla('harita');
      vurguCiz(!!odak);
      odakSeridiCiz();
    }

    function gorunumAyarla(g) {
      B.durum.gorunum = g;
      B.dom.govde.setAttribute('data-gorunum', g);
      B.dom.ust.querySelectorAll('.yf-gecis [data-gorunum]').forEach(function (b) {
        b.classList.toggle('aktif', b.getAttribute('data-gorunum') === g);
      });
      if (g === 'harita') boyutGuncelle();
    }

    // Haritada renkli tarlaya dokunuldu: listede o tarlanin isi acilir.
    function tarlaTiklandi(tarlaId) {
      var o = B.odakBul(B.sonListe, tarlaId);
      if (!o) return;
      var is = B.sonListe.filter(function (i) { return i.is_id === o.isId; })[0];
      // Ayni grup zaten aciksa isareti kaldirilan isler korunur.
      if (B.durum.acikGrup !== o.grupId) B.durum.haric = {};
      B.durum.acikGrup = o.grupId;
      B.durum.acikIs = o.isId;
      B.durum.odak = { tarlaIdler: [tarlaId], etiket: B.tekEtiket(is) };
      if (!B.genisMi()) gorunumAyarla('liste');
      B.ciz();
      var satir = [].filter.call(B.dom.liste.querySelectorAll('.yf-satir'), function (li) {
        return li.getAttribute('data-is') === o.isId;
      })[0];
      if (satir && satir.scrollIntoView) satir.scrollIntoView({ block: 'center' });
    }

    function haritadaVar(tarlaIdler) {
      return tarlaIdler.some(function (id) { var t = B.opts.tarla(id); return t && t.geometri; });
    }

    function pinHtml() {
      return '<button type="button" class="yf-pin" aria-label="Haritada göster" title="Haritada göster">' + B.PIN_SVG + '</button>';
    }

    return { boyutGuncelle: boyutGuncelle, gorunumAyarla: gorunumAyarla, haritaCiz: haritaCiz, haritadaVar: haritadaVar, odakla: odakla, pinHtml: pinHtml, vurguCiz: vurguCiz };
  }
};
