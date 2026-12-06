// Yonetici ekraninda haritadan yeni tarla cizme (CLAUDE.md bolum 9). Akis:
// "Tarla ekle" > haritadan ciz > nokta nokta > alani kapat > ad > kaydet
// (tarla_ekle) > Kapat ya da "Daha fazla veri ekle" (koy, mahsul, ada, parsel;
// tarla_guncelle). Sahiplik/kira Sheet'e yazilmaz, bkz. EylemTarlaGuncelle.gs.
// Cizim icin Olcum modulunun Alan kipi kullanilir.

var TarlaCiz = (function () {
  var HATA_METNI = {
    ad_gerekli: 'Tarla adını yaz.',
    ad_mevcut: 'Bu adda bir tarla zaten var, başka bir ad yaz.',
    ad_gecersiz: 'Tarla adı en fazla 80 karakter olabilir.',
    koseler_yetersiz: 'En az 3 köşe gerekir.',
    kose_fazla: 'Çok fazla köşe var (en fazla 200).',
    kendini_kesiyor: 'Çizim kendini kesiyor. "Çizime dön" ile köşeleri düzelt.',
    koordinat_gecersiz: 'Köşe koordinatları geçersiz.',
    geometri_hatali: 'Çizim okunamadı, yeniden çiz.',
    alan_gecersiz: 'Girilen değerlerden biri çok uzun.',
    tarla_kaynakli: 'Bu tarla Mahsul Planı\'ndan geldiği için buradan düzenlenemez.',
    tarla_bulunamadi: 'Tarla bulunamadı.',
    sunucu_yogun: 'Sunucu meşgul, birkaç saniye sonra tekrar dene.',
    yetkisiz: 'Yönetici bağlantın geçersiz.'
  };
  var MAHSULLER = ['Buğday', 'Ayçiçeği', 'Kanola'];

  function uuid() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    return 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // noktalar: [{enlem, boylam}] -> GeoJSON Polygon (kapali halka, [boylam, enlem]).
  function geoJsonPoligon(noktalar) {
    var halka = noktalar.map(function (n) { return [n.boylam, n.enlem]; });
    halka.push([noktalar[0].boylam, noktalar[0].enlem]);
    return { type: 'Polygon', coordinates: [halka] };
  }

  // secenek: { acilisTiklamasiEngelle(bool), tarlalarYenile(), toast(metin, tur) }
  function baglan(map, secenek) {
    var buton = document.getElementById('tarla-ekle-buton');
    var menu = document.getElementById('tarla-ekle-menu');
    var panel = document.getElementById('tarla-ciz-panel');
    var cizim = Olcum.baglan(map, { kip: 'alan' });
    var kapaliKatman = L.layerGroup().addTo(map);
    var durum = { adim: null, noktalar: [], ad: '', hata: '', islemId: '', tarlaId: '', alanDa: null, mesgul: false };

    function engelle(acik) {
      if (secenek.acilisTiklamasiEngelle) secenek.acilisTiklamasiEngelle(acik);
      ['olcum-buton', 'tarla-ekle-buton'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.classList.toggle('gizli', acik);
      });
    }

    function alanDa(noktalar) { return Olcum.alanMetrekare(noktalar) / 1000; }
    function alanMetni(noktalar) { return Olcum.metin.alan(Olcum.alanMetrekare(noktalar)); }

    function menuAc() {
      menu.classList.toggle('gizli', !menu.classList.contains('gizli'));
    }

    function bitir() {
      cizim.kapat();
      kapaliKatman.clearLayers();
      durum.adim = null;
      durum.noktalar = [];
      durum.ad = '';
      durum.hata = '';
      panel.classList.add('gizli');
      panel.innerHTML = '';
      engelle(false);
    }

    function cizimeBasla() {
      menu.classList.add('gizli');
      kapaliKatman.clearLayers();
      durum.adim = 'ciz';
      durum.hata = '';
      engelle(true);
      cizim.ac('alan');
      cizim.noktalarAyarla(durum.noktalar);
      panelCiz();
    }

    function alaniKapat() {
      var n = cizim.noktalar();
      if (n.length < 3) return;
      durum.noktalar = n;
      cizim.kapat();
      L.polygon(n.map(function (p) { return [p.enlem, p.boylam]; }),
        { color: '#2e7d32', weight: 3, fillOpacity: 0.25, interactive: false }).addTo(kapaliKatman);
      durum.adim = 'ad';
      durum.islemId = uuid();
      panelCiz();
    }

    function cizimeDon() {
      kapaliKatman.clearLayers();
      durum.hata = '';
      durum.adim = 'ciz';
      cizim.ac('alan');
      cizim.noktalarAyarla(durum.noktalar);
      panelCiz();
    }

    function panelHtml(icerik) {
      panel.classList.remove('gizli');
      panel.innerHTML = icerik;
    }

    function panelCiz() {
      if (durum.adim === 'ciz') cizPaneli();
      else if (durum.adim === 'ad') adPaneli();
      else if (durum.adim === 'eklendi') eklendiPaneli();
      else if (durum.adim === 'ek') ekPaneli();
    }

    function bagla(secici, fn) {
      var el = panel.querySelector(secici);
      if (el) el.addEventListener('click', fn);
    }

    function cizPaneli() {
      var n = cizim.noktalar();
      var bilgi = n.length === 0 ? 'Haritaya dokunarak köşe noktası ekle.' :
        n.length < 3 ? n.length + ' köşe. En az 3 köşe gerekir.' :
          n.length + ' köşe · Alan: ' + alanMetni(n);
      panelHtml(
        '<div class="olcum-sonuc">' + esc(bilgi) + '</div>' +
        '<div class="olcum-eylemler">' +
        '<button type="button" id="tc-geri">↶ Geri al</button>' +
        '<button type="button" id="tc-temizle">Temizle</button>' +
        '<button type="button" id="tc-vazgec">Vazgeç</button>' +
        '</div>' +
        '<button type="button" id="tc-kapat" class="tc-birincil"' + (n.length < 3 ? ' disabled' : '') + '>Alanı kapat</button>'
      );
      bagla('#tc-geri', function () { cizim.geriAl(); });
      bagla('#tc-temizle', function () { cizim.temizle(); });
      bagla('#tc-vazgec', bitir);
      bagla('#tc-kapat', alaniKapat);
    }

    function adPaneli() {
      panelHtml(
        '<div class="olcum-sonuc">Alan: ' + esc(alanMetni(durum.noktalar)) + '</div>' +
        '<label class="tc-etiket" for="tc-ad">Tarla adı</label>' +
        '<input type="text" id="tc-ad" class="tc-girdi" maxlength="80" autocomplete="off" value="' + esc(durum.ad) + '">' +
        '<div class="tc-hata" id="tc-hata">' + esc(durum.hata) + '</div>' +
        '<div class="olcum-eylemler">' +
        '<button type="button" id="tc-don">↶ Çizime dön</button>' +
        '<button type="button" id="tc-vazgec">Vazgeç</button>' +
        '</div>' +
        '<button type="button" id="tc-kaydet" class="tc-birincil">Kaydet</button>'
      );
      bagla('#tc-don', function () {
        durum.ad = document.getElementById('tc-ad').value;
        cizimeDon();
      });
      bagla('#tc-vazgec', bitir);
      bagla('#tc-kaydet', kaydet);
      document.getElementById('tc-ad').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') kaydet();
      });
    }

    function hataGoster(kod) {
      durum.hata = HATA_METNI[kod] || 'Kaydedilemedi (' + kod + ').';
      var el = document.getElementById('tc-hata');
      if (el) el.textContent = durum.hata;
    }

    function mesgulAyarla(m) {
      durum.mesgul = m;
      panel.querySelectorAll('button').forEach(function (b) { b.disabled = m; });
    }

    function kaydet() {
      if (durum.mesgul) return;
      durum.ad = document.getElementById('tc-ad').value.trim();
      if (!durum.ad) { hataGoster('ad_gerekli'); return; }
      mesgulAyarla(true);
      Api.post('tarla_ekle', {
        ad: durum.ad,
        geometri: geoJsonPoligon(durum.noktalar),
        istemci_islem_id: durum.islemId
      }).then(function (yanit) {
        mesgulAyarla(false);
        if (!yanit.ok) { hataGoster(yanit.hata); return; }
        durum.tarlaId = yanit.tarla_id;
        durum.alanDa = yanit.alan_da;
        durum.adim = 'eklendi';
        if (secenek.tarlalarYenile) secenek.tarlalarYenile();
        panelCiz();
      }).catch(function () {
        mesgulAyarla(false);
        durum.hata = 'Bağlantı yok. İnternet gelince tekrar dene; çizim henüz kaydedilmedi.';
        var el = document.getElementById('tc-hata');
        if (el) el.textContent = durum.hata;
      });
    }

    function eklendiPaneli() {
      var alan = durum.alanDa != null ? String(durum.alanDa).replace('.', ',') + ' da' : '';
      panelHtml(
        '<div class="olcum-sonuc">✓ ' + esc(durum.ad) + ' eklendi' + (alan ? ' · ' + esc(alan) : '') + '</div>' +
        '<div class="tc-not">Şoförler yeni tarlayı uygulamayı bir sonraki açışlarında görür.</div>' +
        '<div class="olcum-eylemler">' +
        '<button type="button" id="tc-bitti">Kapat</button>' +
        '<button type="button" id="tc-ek" class="tc-birincil-satir">Daha fazla veri ekle</button>' +
        '</div>'
      );
      bagla('#tc-bitti', bitir);
      bagla('#tc-ek', function () { durum.adim = 'ek'; durum.hata = ''; panelCiz(); });
    }

    function ekPaneli() {
      var secenekler = '<option value="">Seçilmedi</option>' + MAHSULLER.map(function (m) {
        return '<option value="' + esc(m) + '">' + esc(m) + '</option>';
      }).join('');
      panelHtml(
        '<div class="olcum-sonuc">' + esc(durum.ad) + ': ek bilgiler</div>' +
        '<div class="tc-izgara">' +
        '<div><label class="tc-etiket" for="tc-koy">Köy / mahalle</label><input type="text" id="tc-koy" class="tc-girdi" maxlength="60"></div>' +
        '<div><label class="tc-etiket" for="tc-mahsul">Bu yılın mahsulü</label><select id="tc-mahsul" class="tc-girdi">' + secenekler + '</select></div>' +
        '<div><label class="tc-etiket" for="tc-ada">Ada</label><input type="text" id="tc-ada" class="tc-girdi" maxlength="20" inputmode="numeric"></div>' +
        '<div><label class="tc-etiket" for="tc-parsel">Parsel</label><input type="text" id="tc-parsel" class="tc-girdi" maxlength="20" inputmode="numeric"></div>' +
        '</div>' +
        '<div class="tc-not">Sahiplik, kira ve kira sahibi bilgisi gizlilik kuralı gereği bu Sheet\'e yazılmaz; sonraki adımda finans veritabanına eklenecek.</div>' +
        '<div class="tc-hata" id="tc-hata"></div>' +
        '<div class="olcum-eylemler">' +
        '<button type="button" id="tc-bitti">Kapat</button>' +
        '<button type="button" id="tc-ek-kaydet" class="tc-birincil-satir">Kaydet</button>' +
        '</div>'
      );
      bagla('#tc-bitti', bitir);
      bagla('#tc-ek-kaydet', ekKaydet);
    }

    function ekKaydet() {
      if (durum.mesgul) return;
      var alanlar = {
        koy: document.getElementById('tc-koy').value,
        mahsul: document.getElementById('tc-mahsul').value,
        ada: document.getElementById('tc-ada').value,
        parsel: document.getElementById('tc-parsel').value
      };
      var dolu = Object.keys(alanlar).some(function (k) { return alanlar[k].trim() !== ''; });
      if (!dolu) { bitir(); return; }
      mesgulAyarla(true);
      Api.post('tarla_guncelle', Object.assign({ tarla_id: durum.tarlaId, istemci_islem_id: uuid() }, alanlar)).then(function (yanit) {
        mesgulAyarla(false);
        if (!yanit.ok) { hataGoster(yanit.hata); return; }
        if (secenek.tarlalarYenile) secenek.tarlalarYenile();
        if (secenek.toast) secenek.toast('Tarla bilgileri kaydedildi.', 'bilgi');
        bitir();
      }).catch(function () {
        mesgulAyarla(false);
        hataGoster('Bağlantı yok, tekrar dene.');
      });
    }

    buton.addEventListener('click', menuAc);
    document.getElementById('tarla-ekle-haritadan').addEventListener('click', cizimeBasla);
    cizim.dinle(function () { if (durum.adim === 'ciz') cizPaneli(); });

    return { acikMi: function () { return durum.adim !== null; } };
  }

  return { baglan: baglan, geoJsonPoligon: geoJsonPoligon };
})();
