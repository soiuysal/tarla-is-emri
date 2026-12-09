// Yonetici tarla detay sayfasi (yalniz yonetici modunda, dinamik yuklenir):
// genel bilgi, mahsul gecmisi ve plani, yonetim sekli, kadastro, faaliyetler.
// Veri TarlaVeri uzerinden gelir. Veritabani girisi yoksa yalniz Sheet'ten
// gelen bolumler (genel bilgi, faaliyetler) gosterilir.

var TarlaDetay = (function () {
  var MAHSULLER = ['Buğday', 'Ayçiçeği', 'Kanola'];
  var YONETIM = [['', 'Seçilmedi'], ['kendi_yeri', 'Kendi yerim'], ['icar', 'İcar (kiralık)'], ['musterek', 'Müşterek']];
  var KADASTRO = [['ilce', 'İlçe'], ['koy', 'Köy'], ['mahalle', 'Mahalle'], ['ada', 'Ada'], ['parsel', 'Parsel'],
    ['pafta', 'Pafta'], ['tapu_cinsi', 'Tapu cinsi'], ['belge_baglantisi', 'Belge bağlantısı'], ['notlar', 'Not']];
  var HATALAR = {
    ad_gerekli: 'Tarla adını yaz.', ad_mevcut: 'Bu adda bir tarla zaten var.', ad_gecersiz: 'Tarla adı en fazla 80 karakter olabilir.',
    koseler_yetersiz: 'En az 3 köşe gerekir.', kose_fazla: 'Çok fazla köşe var (en fazla 200).',
    kendini_kesiyor: 'Sınır kendini kesiyor, köşeleri düzelt.', sunucu_yogun: 'Sunucu meşgul, tekrar dene.',
    tarla_bulunamadi: 'Tarla bulunamadı.'
  };

  var acikTarlaId = null;
  var ctx = null; // { tarla, secenek, sheetKadastro, detay, hissedarAcik }
  var harita = null; // { map, katman, noktalar, duzenleme }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function sayi(n) { return n === '' || n == null ? '' : String(n).replace('.', ','); }
  function kap() { return document.getElementById('tarla-detay'); }
  function bolum(id) { return kap().querySelector('#td-' + id); }

  // Hasat yili: eylulden itibaren bir sonraki yilin sezonu baslar.
  function sezonYili(tarih) {
    return tarih.getMonth() >= 8 ? tarih.getFullYear() + 1 : tarih.getFullYear();
  }

  function haritayiKaldir() {
    if (harita) { harita.map.remove(); harita = null; }
  }

  function kapat() {
    haritayiKaldir();
    acikTarlaId = null;
    ctx = null;
    kap().classList.add('gizli');
    kap().innerHTML = '';
  }

  // secenek: { gecmisHtml(isId, cb), mahsulDegisti(tarlaId, mahsul), tarlaDegisti(tarlaId), toast(metin, tur) }
  function ac(tarla, secenek) {
    haritayiKaldir();
    acikTarlaId = tarla.tarla_id;
    ctx = { tarla: tarla, secenek: secenek, sheetKadastro: null, detay: null, hissedarAcik: false };
    var el = kap();
    el.classList.remove('gizli');
    el.innerHTML =
      '<div class="td-ust"><button type="button" id="td-kapat" class="td-geri">← Harita</button>' +
      '<div class="td-baslik" id="td-baslik"><h2>' + esc(tarla.ad) + ' <button type="button" id="td-ad-duzenle" class="td-sil">✎ Ad</button></h2>' +
      '<div class="td-alt">' + esc([tarla.tarla_id, tarla.koy, tarla.alan_da ? sayi(tarla.alan_da) + ' da' : ''].filter(Boolean).join(' · ')) + '</div></div></div>' +
      '<div class="td-govde">' +
      '<section class="td-kart"><div id="td-harita"></div><div id="td-harita-eylem"></div></section>' +
      '<section class="td-kart"><h3>Bu sezon (' + sezonYili(new Date()) + ')</h3><div id="td-sezon">' + esc(tarla.mahsul || 'Mahsul girilmemiş') + '</div>' +
      (tarla.yol_tarifi_url ? '<a class="td-link" href="' + esc(tarla.yol_tarifi_url) + '" target="_blank" rel="noopener">Yol tarifi ↗</a>' : '') + '</section>' +
      '<section class="td-kart"><h3>Mahsul geçmişi ve planı</h3><div id="td-gecmis" class="td-bos">Yükleniyor…</div></section>' +
      '<section class="td-kart"><h3>Yönetim şekli</h3><div id="td-yonetim" class="td-bos">Yükleniyor…</div></section>' +
      '<section class="td-kart"><h3>İletişim kişisi</h3><div id="td-iletisim" class="td-bos">Yükleniyor…</div></section>' +
      '<section class="td-kart"><h3>Kadastro kaydı</h3><div id="td-kadastro" class="td-bos">Yükleniyor…</div></section>' +
      '<section class="td-kart"><h3>Faaliyetler</h3><div id="td-isler" class="td-bos">Yükleniyor…</div></section>' +
      '</div>';
    el.querySelector('#td-kapat').addEventListener('click', kapat);
    el.querySelector('#td-ad-duzenle').addEventListener('click', adFormu);
    el.scrollTop = 0;
    haritaKur();

    var id = tarla.tarla_id;
    var islerSozu = TarlaVeri.isler(id).then(function (y) {
      if (acikTarlaId !== id) return;
      ctx.sheetKadastro = y.kadastro;
      islerCiz(y.isler);
    }).catch(function (err) {
      if (acikTarlaId === id) bolum('isler').textContent = err.message || 'Faaliyetler alınamadı.';
    });
    // Kadastro formu Sheet'teki ada/parsel ile on dolduruldugu icin isler beklenir.
    islerSozu.then(function () { if (acikTarlaId === id) detayYukle(); });
  }

  function detayBolumleriMesaj(html) {
    ['gecmis', 'yonetim', 'iletisim', 'kadastro'].forEach(function (b) { bolum(b).innerHTML = html; });
  }

  function detayYukle() {
    var id = ctx.tarla.tarla_id;
    TarlaVeri.oturumVarMi().then(function (var_) {
      if (acikTarlaId !== id) return;
      if (!var_) {
        detayBolumleriMesaj('Bu bölüm için veritabanı girişi gerekli. <a class="td-link" href="finans.html" target="_blank" rel="noopener">Giriş yap ↗</a> ve bu sayfaya dönüp <button type="button" class="td-yeniden">yeniden dene</button>.');
        kap().querySelectorAll('.td-yeniden').forEach(function (b) { b.addEventListener('click', detayYukle); });
        return;
      }
      return TarlaVeri.detayGetir(ctx.tarla).then(function (detay) {
        if (acikTarlaId !== id) return;
        ctx.detay = detay;
        gecmisCiz();
        yonetimCiz();
        iletisimCiz();
        kadastroCiz();
      });
    }).catch(function (err) {
      if (acikTarlaId === id) detayBolumleriMesaj(esc(err.message || 'Veritabanına ulaşılamadı.'));
    });
  }

  // Kaydet dugmesi: istek surerken kilitler, sonucu bildirir, bolumleri tazeler.
  function kaydet(buton, sozUret, basariMetni) {
    buton.disabled = true;
    var id = ctx.tarla.tarla_id;
    sozUret().then(function () {
      ctx.secenek.toast(basariMetni, 'bilgi');
      if (acikTarlaId === id) detayYukle();
    }).catch(function (err) {
      buton.disabled = false;
      ctx.secenek.toast('Kaydedilemedi: ' + (err.message || 'bağlantı yok'), 'hata');
    });
  }

  // xFarm'daki gibi yil seridi: son 4 yil, bu sezon, gelecek 2 yil ve kayitli diger yillar.
  function seritYillari(buYil, liste) {
    var yillar = {};
    for (var y = buYil - 4; y <= buYil + 2; y++) yillar[y] = true;
    liste.forEach(function (k) { yillar[k.yil] = true; });
    return Object.keys(yillar).map(Number).sort(function (a, b) { return a - b; });
  }

  function gecmisCiz() {
    var el = bolum('gecmis');
    var buYil = sezonYili(new Date());
    var kayitlar = {};
    ctx.detay.gecmis.forEach(function (k) { kayitlar[k.yil] = k; });
    var buSezon = kayitlar[buYil];
    if (buSezon) bolum('sezon').textContent = buSezon.mahsul + (buSezon.cins ? ' · ' + buSezon.cins : '');

    el.innerHTML = '<div class="td-serit">' + seritYillari(buYil, ctx.detay.gecmis).map(function (yil) {
      var k = kayitlar[yil] || (yil === buYil && ctx.tarla.mahsul ? { mahsul: ctx.tarla.mahsul } : null);
      var etiket = yil > buYil ? 'Plan' : (yil === buYil ? 'Bu sezon' : 'Geçmiş');
      return '<button type="button" class="td-yil' + (yil === buYil ? ' bu' : (yil > buYil ? ' plan' : '')) + '" data-yil="' + yil + '">' +
        '<span class="td-yil-no">' + yil + '</span><span class="td-yil-etiket">' + etiket + '</span>' +
        (k ? '<strong>' + esc(k.mahsul) + '</strong>' + (k.cins ? '<span class="td-yil-cins">' + esc(k.cins) + '</span>' : '') : '<span class="td-yil-ekle">+ Mahsul</span>') +
        '</button>';
    }).join('') + '</div><div id="td-yil-form"></div>';
    el.classList.remove('td-bos');

    el.querySelectorAll('[data-yil]').forEach(function (b) {
      b.addEventListener('click', function () {
        el.querySelectorAll('.td-yil').forEach(function (x) { x.classList.toggle('secili', x === b); });
        var yil = Number(b.getAttribute('data-yil'));
        yilFormu(yil, kayitlar[yil], buYil);
      });
    });
    var serit = el.querySelector('.td-serit');
    var buKart = serit.querySelector('.td-yil.bu');
    serit.scrollLeft = buKart.offsetLeft - serit.offsetLeft - serit.clientWidth / 2 + buKart.clientWidth / 2;
  }

  function yilFormu(yil, kayit, buYil) {
    var el = bolum('yil-form');
    var k = kayit || (yil === buYil && ctx.tarla.mahsul ? { mahsul: ctx.tarla.mahsul } : {});
    el.innerHTML = '<div class="td-izgara">' +
      '<label>' + yil + ' mahsulü<input id="td-mahsul" class="tc-girdi" list="td-mahsuller" maxlength="40" value="' + esc(k.mahsul || '') + '"><datalist id="td-mahsuller">' +
      MAHSULLER.map(function (m) { return '<option value="' + m + '">'; }).join('') + '</datalist></label>' +
      '<label>Çeşit (cins)<input id="td-cins" class="tc-girdi" maxlength="60" value="' + esc(k.cins || '') + '"></label>' +
      '</div><div class="td-izgara td-tek"><label>Not<input id="td-mnot" class="tc-girdi" maxlength="200" value="' + esc(k.notlar || '') + '"></label></div>' +
      '<button type="button" id="td-mahsul-kaydet" class="tc-birincil">' + yil + ' yılını kaydet</button>' +
      (kayit ? '<button type="button" id="td-mahsul-sil" class="td-sil td-sil-genis">' + yil + ' kaydını sil</button>' : '');

    el.querySelector('#td-mahsul-kaydet').addEventListener('click', function () {
      var yeni = {
        yil: yil,
        mahsul: el.querySelector('#td-mahsul').value.trim(),
        cins: el.querySelector('#td-cins').value.trim() || null,
        notlar: el.querySelector('#td-mnot').value.trim() || null
      };
      if (!yeni.mahsul) { ctx.secenek.toast('Mahsulü yaz.', 'hata'); return; }
      var tarla = ctx.tarla;
      var secenek = ctx.secenek;
      kaydet(this, function () {
        return TarlaVeri.mahsulKaydet(tarla, yeni).then(function () {
          if (yil === buYil) secenek.mahsulDegisti(tarla.tarla_id, yeni.mahsul);
        });
      }, yil + ' kaydedildi.');
    });
    var sil = el.querySelector('#td-mahsul-sil');
    if (sil) sil.addEventListener('click', function () {
      if (!window.confirm(yil + ' yılı kaydı silinsin mi?')) return;
      kaydet(sil, function () { return TarlaVeri.mahsulSil(kayit.id); }, 'Kayıt silindi.');
    });
  }

  // ---- Harita, sinir ve ad duzenleme ----

  function halkaNoktalari(geometri) {
    if (!geometri || geometri.type !== 'Polygon') return [];
    var halka = geometri.coordinates[0].slice();
    var ilk = halka[0], son = halka[halka.length - 1];
    if (halka.length > 1 && ilk[0] === son[0] && ilk[1] === son[1]) halka.pop();
    return halka.map(function (c) { return { enlem: c[1], boylam: c[0] }; });
  }

  function haritaKur() {
    var noktalar = halkaNoktalari(ctx.tarla.geometri);
    var map = L.map(bolum('harita'), { maxZoom: 20, scrollWheelZoom: false });
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 20, maxNativeZoom: 18, attribution: 'Esri, Maxar, Earthstar Geographics'
    }).addTo(map);
    harita = { map: map, katman: L.layerGroup().addTo(map), noktalar: noktalar, duzenleme: false };
    if (noktalar.length) map.fitBounds(noktalar.map(function (n) { return [n.enlem, n.boylam]; }), { padding: [20, 20] });
    else map.setView([40.4, 26.6], 13);
    haritaCiz();
    haritaEylemleri();
  }

  function koseIsareti(n, sinif) {
    return L.marker([n.enlem, n.boylam], {
      draggable: sinif === 'olcum-nokta',
      icon: L.divIcon({ className: 'olcum-nokta-isaret', html: '<div class="' + sinif + '"></div>', iconSize: [22, 22] })
    }).addTo(harita.katman);
  }

  function haritaCiz() {
    harita.katman.clearLayers();
    var n = harita.noktalar;
    if (!n.length) return;
    var cokgen = L.polygon(n.map(function (p) { return [p.enlem, p.boylam]; }),
      { color: harita.duzenleme ? '#1565c0' : '#ffeb3b', weight: 3, fillOpacity: 0.15, interactive: false }).addTo(harita.katman);
    if (!harita.duzenleme) return;
    n.forEach(function (p, i) {
      var m = koseIsareti(p, 'olcum-nokta');
      m.on('drag', function (e) {
        var y = e.target.getLatLng();
        n[i] = { enlem: y.lat, boylam: y.lng };
        cokgen.setLatLngs(n.map(function (q) { return [q.enlem, q.boylam]; }));
        alanYaz();
      });
      m.on('dragend', haritaCiz);
      m.on('click', function () {
        if (n.length <= 3) { ctx.secenek.toast('En az 3 köşe kalmalı.', 'bilgi'); return; }
        n.splice(i, 1);
        haritaCiz();
      });
      var s = n[(i + 1) % n.length];
      var orta = { enlem: (p.enlem + s.enlem) / 2, boylam: (p.boylam + s.boylam) / 2 };
      koseIsareti(orta, 'td-orta').on('click', function () { n.splice(i + 1, 0, orta); haritaCiz(); });
    });
    alanYaz();
  }

  function alanYaz() {
    var el = bolum('sinir-alan');
    if (el) el.textContent = 'Yeni alan: ' + Olcum.metin.alan(Olcum.alanMetrekare(harita.noktalar)) + ' · şu an: ' + sayi(ctx.tarla.alan_da) + ' da';
  }

  function haritaEylemleri() {
    var el = bolum('harita-eylem');
    if (!harita.duzenleme) {
      el.innerHTML = harita.noktalar.length ? '<button type="button" id="td-sinir" class="tc-birincil">Sınırı düzenle</button>' : '<p class="td-alt">Bu tarlanın sınırı yok.</p>';
      var b = el.querySelector('#td-sinir');
      if (b) b.addEventListener('click', function () { harita.duzenleme = true; haritaEylemleri(); haritaCiz(); });
      return;
    }
    el.innerHTML = '<p class="td-alt">Köşeyi sürükle. Küçük noktaya dokunursan köşe eklenir, büyük noktaya dokunursan silinir.</p>' +
      '<div id="td-sinir-alan" class="olcum-sonuc"></div><div class="olcum-eylemler">' +
      '<button type="button" id="td-sinir-vazgec">Vazgeç</button><button type="button" id="td-sinir-kaydet" class="tc-birincil-satir">Sınırı kaydet</button></div>';
    el.querySelector('#td-sinir-vazgec').addEventListener('click', function () {
      harita.noktalar = halkaNoktalari(ctx.tarla.geometri);
      harita.duzenleme = false;
      haritaCiz();
      haritaEylemleri();
    });
    el.querySelector('#td-sinir-kaydet').addEventListener('click', function () {
      var yeniAlan = Olcum.metin.alan(Olcum.alanMetrekare(harita.noktalar));
      if (!window.confirm('Alan ' + sayi(ctx.tarla.alan_da) + ' da → ' + yeniAlan + ' olacak. Açık iş emirlerinin alanı ve miktarları da güncellenir. Kaydedilsin mi?')) return;
      var halka = harita.noktalar.map(function (p) { return [p.boylam, p.enlem]; });
      halka.push(halka[0]);
      duzenlemeGonder(this, { geometri: { type: 'Polygon', coordinates: [halka] } });
    });
  }

  function duzenlemeGonder(buton, degisiklik) {
    var id = ctx.tarla.tarla_id;
    var secenek = ctx.secenek;
    buton.disabled = true;
    TarlaVeri.tarlaDuzenle(id, degisiklik).then(function (y) {
      if (!y.ok) {
        buton.disabled = false;
        secenek.toast(HATALAR[y.hata] || 'Kaydedilemedi (' + y.hata + ').', 'hata');
        return;
      }
      secenek.toast('Tarla güncellendi' + (y.guncellenen_is ? ' · ' + y.guncellenen_is + ' iş emri yenilendi' : '') + '.', 'bilgi');
      if (acikTarlaId === id) secenek.tarlaDegisti(id);
    }).catch(function () {
      buton.disabled = false;
      secenek.toast('Bağlantı yok, değişiklik kaydedilmedi.', 'hata');
    });
  }

  function adFormu() {
    var el = bolum('baslik');
    el.innerHTML = '<input id="td-yeni-ad" class="tc-girdi" maxlength="80" value="' + esc(ctx.tarla.ad) + '">' +
      '<div class="olcum-eylemler"><button type="button" id="td-ad-vazgec">Vazgeç</button><button type="button" id="td-ad-kaydet" class="tc-birincil-satir">Adı kaydet</button></div>';
    el.querySelector('#td-ad-vazgec').addEventListener('click', function () { ac(ctx.tarla, ctx.secenek); });
    el.querySelector('#td-ad-kaydet').addEventListener('click', function () {
      var ad = el.querySelector('#td-yeni-ad').value.trim();
      if (!ad) { ctx.secenek.toast('Tarla adını yaz.', 'hata'); return; }
      if (ad === ctx.tarla.ad) { ac(ctx.tarla, ctx.secenek); return; }
      duzenlemeGonder(this, { ad: ad });
    });
  }

  // ---- Kisi karti ----

  function kisiBul(id) {
    return ctx.detay.kisiler.filter(function (k) { return k.id === id; })[0] || null;
  }

  function tcMaske(tc) { return '•••••••' + String(tc).slice(-4); }

  function kisiKartiHtml(k, alt) {
    var tel = k.telefon ? '<a class="td-link" href="tel:' + esc(k.telefon.replace(/[^+0-9]/g, '')) + '">' + esc(k.telefon) + '</a>' : '';
    return '<div class="td-kisi"><strong>' + esc(k.ad) + '</strong>' + (alt ? '<div class="td-alt">' + alt + '</div>' : '') +
      (k.tc_no ? '<div class="td-alt">TC: <button type="button" class="td-tc" data-tc="' + esc(k.tc_no) + '">' + tcMaske(k.tc_no) + '</button></div>' : '<div class="td-alt">TC girilmemiş</div>') +
      (tel ? '<div>' + tel + '</div>' : '') + (k.notlar ? '<div class="td-alt">' + esc(k.notlar) + '</div>' : '') +
      '<div class="td-kisi-eylem" data-kisi="' + k.id + '"><button type="button" class="td-sil td-kisi-duzenle">Düzenle</button></div></div>';
  }

  function kisiAlanlariHtml(k) {
    k = k || {};
    return '<div class="td-izgara">' +
      '<label>Ad soyad<input class="tc-girdi" data-k="ad" maxlength="80" value="' + esc(k.ad || '') + '"></label>' +
      '<label>TC kimlik no<input class="tc-girdi" data-k="tc_no" inputmode="numeric" maxlength="11" autocomplete="off" value="' + esc(k.tc_no || '') + '"></label>' +
      '<label>Telefon<input class="tc-girdi" data-k="telefon" type="tel" maxlength="30" value="' + esc(k.telefon || '') + '"></label>' +
      '<label>Not<input class="tc-girdi" data-k="notlar" maxlength="200" value="' + esc(k.notlar || '') + '"></label></div>';
  }

  // Hatali girisde Error firlatir.
  function kisiOku(kap) {
    var k = {};
    kap.querySelectorAll('[data-k]').forEach(function (g) { k[g.getAttribute('data-k')] = g.value.trim(); });
    if (!k.ad) throw new Error('Kişinin adını yaz.');
    if (k.tc_no && !/^[0-9]{11}$/.test(k.tc_no)) throw new Error('TC kimlik no 11 rakam olmalı.');
    return k;
  }

  // Kayitli kisilerden secim ya da yeni kisi. degerAl() -> Promise<kisi id>
  function kisiSecici(kap, tur) {
    kap.innerHTML = '<select class="tc-girdi td-secici"><option value="">Kişi seç…</option>' +
      ctx.detay.kisiler.map(function (k) { return '<option value="' + k.id + '">' + esc(k.ad) + '</option>'; }).join('') +
      '<option value="yeni">+ Yeni kişi</option></select><div class="td-yeni gizli">' + kisiAlanlariHtml() + '</div>';
    var sec = kap.querySelector('.td-secici');
    var yeni = kap.querySelector('.td-yeni');
    var olusanId = null; // baglama basarisiz olursa tekrar denemede ikinci kart acilmasin
    sec.addEventListener('change', function () { yeni.classList.toggle('gizli', sec.value !== 'yeni'); });
    return {
      degerAl: function () {
        if (!sec.value) return Promise.reject(new Error('Kişi seç ya da yeni kişi ekle.'));
        if (sec.value !== 'yeni') return Promise.resolve(Number(sec.value));
        var kisi;
        try { kisi = kisiOku(yeni); } catch (e) { return Promise.reject(e); }
        kisi.id = olusanId;
        return TarlaVeri.kisiKaydet(kisi, tur).then(function (id) { olusanId = id; return id; });
      }
    };
  }

  // Bir bolumdeki TC gosterme ve kisi duzenleme dugmelerini baglar.
  function kisiKartlariniBagla(el) {
    el.querySelectorAll('.td-tc').forEach(function (b) {
      b.addEventListener('click', function () {
        var tc = b.getAttribute('data-tc');
        b.textContent = b.textContent === tc ? tcMaske(tc) : tc;
      });
    });
    el.querySelectorAll('.td-kisi-duzenle').forEach(function (b) {
      b.addEventListener('click', function () {
        var kap = b.parentNode;
        var kisi = kisiBul(Number(kap.getAttribute('data-kisi')));
        kap.innerHTML = kisiAlanlariHtml(kisi) + '<button type="button" class="tc-birincil">Kişiyi kaydet</button>';
        kap.querySelector('.tc-birincil').addEventListener('click', function () {
          var yeni;
          try { yeni = kisiOku(kap); } catch (e) { ctx.secenek.toast(e.message, 'hata'); return; }
          yeni.id = kisi.id;
          kaydet(this, function () { return TarlaVeri.kisiKaydet(yeni); }, 'Kişi kaydedildi.');
        });
      });
    });
  }

  function iletisimCiz() {
    var el = bolum('iletisim');
    var kisi = ctx.detay.iletisimId ? kisiBul(ctx.detay.iletisimId) : null;
    el.classList.remove('td-bos');
    var tarla = ctx.tarla;
    if (kisi) {
      el.innerHTML = kisiKartiHtml(kisi) + '<button type="button" id="td-iletisim-kaldir" class="td-sil">Bu tarladan kaldır</button>';
      el.querySelector('#td-iletisim-kaldir').addEventListener('click', function () {
        kaydet(this, function () { return TarlaVeri.iletisimAyarla(tarla, null); }, 'İletişim kişisi kaldırıldı.');
      });
      kisiKartlariniBagla(el);
      return;
    }
    el.innerHTML = '<div id="td-iletisim-secici"></div><button type="button" id="td-iletisim-kaydet" class="tc-birincil">İletişim kişisi yap</button>';
    var secici = kisiSecici(el.querySelector('#td-iletisim-secici'), 'diger');
    el.querySelector('#td-iletisim-kaydet').addEventListener('click', function () {
      kaydet(this, function () {
        return secici.degerAl().then(function (id) { return TarlaVeri.iletisimAyarla(tarla, id); });
      }, 'İletişim kişisi kaydedildi.');
    });
  }

  function hissedarCiz(el) {
    var tarla = ctx.tarla;
    el.innerHTML = (ctx.detay.hissedarlar.length ? ctx.detay.hissedarlar.map(function (h) {
      var k = kisiBul(h.muhatap_id);
      if (!k) return '';
      return kisiKartiHtml(k, h.hisse ? 'Hisse: ' + esc(h.hisse) : '') +
        '<button type="button" class="td-sil" data-hissedar="' + h.id + '">Hissedarlıktan çıkar</button>';
    }).join('') : '<p class="td-alt">Henüz hissedar eklenmemiş.</p>') +
      '<h4>Hissedar ekle</h4><div id="td-hissedar-secici"></div>' +
      '<div class="td-izgara td-tek"><label>Hisse payı (isteğe bağlı, örn. 1/4)<input id="td-hisse" class="tc-girdi" maxlength="30"></label></div>' +
      '<button type="button" id="td-hissedar-ekle" class="tc-birincil">Hissedarı ekle</button>';
    var secici = kisiSecici(el.querySelector('#td-hissedar-secici'), 'mal_sahibi');
    el.querySelector('#td-hissedar-ekle').addEventListener('click', function () {
      var hisse = el.querySelector('#td-hisse').value.trim();
      kaydet(this, function () {
        return secici.degerAl().then(function (id) { return TarlaVeri.hissedarEkle(tarla, id, hisse); });
      }, 'Hissedar eklendi.');
    });
    el.querySelectorAll('[data-hissedar]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!window.confirm('Bu kişi hissedar listesinden çıkarılsın mı?')) return;
        kaydet(b, function () { return TarlaVeri.hissedarSil(Number(b.getAttribute('data-hissedar'))); }, 'Hissedar çıkarıldı.');
      });
    });
    kisiKartlariniBagla(el);
  }

  function yonetimCiz() {
    var el = bolum('yonetim');
    var tur = ctx.detay.yonetimTuru;
    var html = '<select id="td-tur" class="tc-girdi">' + YONETIM.map(function (y) {
      return '<option value="' + y[0] + '"' + (y[0] === tur ? ' selected' : '') + '>' + y[1] + '</option>';
    }).join('') + '</select><button type="button" id="td-tur-kaydet" class="tc-birincil">Kaydet</button>';
    var kiralik = tur === 'icar' || tur === 'musterek';
    if (kiralik) {
      html += '<h4>Mal sahibi (bu sezon)</h4>' + (ctx.detay.kiralar.length ? ctx.detay.kiralar.map(function (k) {
        var sz = k.kira_sozlesmeleri;
        var kisi = kisiBul(sz.muhatap_id) || { id: sz.muhatap_id, ad: 'Mal sahibi' };
        var alt = (sz.tur === 'muvafakatname' ? 'Muvafakatname' : 'Kira') + ' · ' + sayi(k.kira_alani_da) + ' da' +
          (sz.anlasilan_tutar != null ? ' · ' + Number(sz.anlasilan_tutar).toLocaleString('tr-TR') + ' TL' : ' · tutar girilmemiş') +
          (sz.bitis ? ' · bitiş ' + esc(sz.bitis) : '');
        return kisiKartiHtml(kisi, alt) + '<button type="button" class="td-sil" data-kira="' + k.kira_id + '">Sözleşmeyi iptal et</button>';
      }).join('') : '<p class="td-alt">Henüz mal sahibi eklenmemiş.</p>') +
        '<h4>Mal sahibi ekle</h4><div id="td-sahip-secici"></div>' +
        '<div class="td-izgara td-tek"><label>Kira tutarı TL (isteğe bağlı)<input id="td-kira-tutar" class="tc-girdi" type="number" inputmode="decimal" min="0" step="0.01"></label></div>' +
        '<button type="button" id="td-sahip-ekle" class="tc-birincil">Mal sahibini ekle</button>' +
        '<a class="td-link" href="finans.html" target="_blank" rel="noopener">Ödemeler: finans Kira ekranı ↗</a>';
    }
    el.innerHTML = html;
    el.classList.remove('td-bos');
    el.querySelector('#td-tur-kaydet').addEventListener('click', function () {
      var secilen = el.querySelector('#td-tur').value;
      var tarla = ctx.tarla;
      kaydet(this, function () { return TarlaVeri.yonetimKaydet(tarla, secilen); }, 'Yönetim şekli kaydedildi.');
    });
    if (!kiralik) return;
    var secici = kisiSecici(el.querySelector('#td-sahip-secici'), 'mal_sahibi');
    el.querySelector('#td-sahip-ekle').addEventListener('click', function () {
      var ham = el.querySelector('#td-kira-tutar').value;
      var tutar = ham === '' ? null : Number(ham);
      var tarla = ctx.tarla;
      kaydet(this, function () {
        return secici.degerAl().then(function (id) { return TarlaVeri.kiraEkle(tarla, id, tutar); });
      }, 'Mal sahibi eklendi.');
    });
    el.querySelectorAll('[data-kira]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!window.confirm('Bu kira sözleşmesi iptal edilsin mi?')) return;
        kaydet(b, function () { return TarlaVeri.kiraKaldir(Number(b.getAttribute('data-kira'))); }, 'Sözleşme iptal edildi.');
      });
    });
    kisiKartlariniBagla(el);
  }

  function daKarsiligi(m2) {
    return m2 === '' || isNaN(Number(m2)) ? '' : '= ' + sayi(Math.round(Number(m2) / 100) / 10) + ' da';
  }

  function kadastroCiz() {
    var el = bolum('kadastro');
    var kayitli = ctx.detay.kadastro;
    var deger = Object.assign({}, kayitli || ctx.sheetKadastro || {});
    if (!deger.koy) deger.koy = ctx.tarla.koy || '';
    var hisseli = kayitli && kayitli.hisseli != null ? String(kayitli.hisseli) : '';
    var html = '<div class="td-izgara">' + KADASTRO.map(function (a) {
      return '<label>' + a[1] + '<input class="tc-girdi" data-kadastro="' + a[0] + '" maxlength="300" value="' + esc(deger[a[0]] || '') + '"></label>';
    }).join('') +
      '<label>Hisseli mi?<select id="td-hisseli" class="tc-girdi">' + [['', 'Seçilmedi'], ['true', 'Evet'], ['false', 'Hayır']].map(function (o) {
        return '<option value="' + o[0] + '"' + (o[0] === hisseli ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select></label>' +
      [['tapu_alani_m2', 'Tapu alanı (m²)'], ['kullanilan_alan_m2', 'Kullanılan alan (m²)']].map(function (a) {
        var v = deger[a[0]] != null ? deger[a[0]] : '';
        return '<label>' + a[1] + '<input class="tc-girdi" type="number" inputmode="decimal" min="0" step="0.01" data-m2="' + a[0] + '" value="' + esc(v) + '"><span class="td-alt">' + daKarsiligi(v) + '</span></label>';
      }).join('') +
      '</div><button type="button" id="td-kad-kaydet" class="tc-birincil">Kaydet</button>';
    if (!kayitli && (deger.ada || deger.parsel)) html += '<p class="td-alt">Ada, parsel ve köy Sheet\'ten geldi, henüz veritabanına kaydedilmedi.</p>';
    if (kayitli && /^https:\/\//.test(kayitli.belge_baglantisi || '')) {
      html += '<a class="td-link" href="' + esc(kayitli.belge_baglantisi) + '" target="_blank" rel="noopener">Belgeyi aç ↗</a>';
    }
    html += '<button type="button" id="td-hissedar-ac" class="td-sil td-sil-genis td-notr">Hissedarlar (' + ctx.detay.hissedarlar.length + ') ' + (ctx.hissedarAcik ? '▲' : '▼') + '</button><div id="td-hissedarlar" class="gizli"></div>';
    el.innerHTML = html;
    el.classList.remove('td-bos');

    el.querySelectorAll('[data-m2]').forEach(function (g) {
      g.addEventListener('input', function () { g.nextSibling.textContent = daKarsiligi(g.value); });
    });
    el.querySelector('#td-kad-kaydet').addEventListener('click', function () {
      var alanlar = {};
      el.querySelectorAll('[data-kadastro]').forEach(function (g) {
        alanlar[g.getAttribute('data-kadastro')] = g.value.trim() || null;
      });
      el.querySelectorAll('[data-m2]').forEach(function (g) {
        alanlar[g.getAttribute('data-m2')] = g.value === '' ? null : Number(g.value);
      });
      var h = el.querySelector('#td-hisseli').value;
      alanlar.hisseli = h === '' ? null : h === 'true';
      var tarla = ctx.tarla;
      kaydet(this, function () { return TarlaVeri.kadastroKaydet(tarla, alanlar); }, 'Kadastro kaydedildi.');
    });

    var kap = el.querySelector('#td-hissedarlar');
    var dugme = el.querySelector('#td-hissedar-ac');
    function goster() {
      kap.classList.toggle('gizli', !ctx.hissedarAcik);
      dugme.textContent = 'Hissedarlar (' + ctx.detay.hissedarlar.length + ') ' + (ctx.hissedarAcik ? '▲' : '▼');
      if (ctx.hissedarAcik) hissedarCiz(kap);
    }
    dugme.addEventListener('click', function () { ctx.hissedarAcik = !ctx.hissedarAcik; goster(); });
    goster();
  }

  function islerCiz(isler) {
    var el = bolum('isler');
    if (!isler.length) { el.textContent = 'Bu tarlada henüz iş emri yok.'; return; }
    el.classList.remove('td-bos');
    el.innerHTML = '<ul class="td-liste">' + isler.map(function (i) {
      var girdiler = (i.girdiler || []).map(function (g) {
        return esc(g.ad) + (g.toplam !== '' && g.toplam != null ? ' ' + sayi(g.toplam) + ' ' + esc(g.birim) : '');
      }).join(', ');
      return '<li class="td-is"><div><strong>' + esc(i.is_turu) + (i.alt_tur ? ' · ' + esc(i.alt_tur) : '') + '</strong>' +
        '<div class="td-alt">' + esc(i.planlanan_tarih) + ' · ' + esc(i.durum) + (i.tamamlayan ? ' · ' + esc(i.tamamlayan) : '') + '</div>' +
        (girdiler ? '<div class="td-alt">' + girdiler + '</div>' : '') +
        '<div class="gecmis-liste gizli"></div></div>' +
        '<button type="button" class="td-sil" data-is="' + esc(i.is_id) + '">Geçmiş</button></li>';
    }).join('') + '</ul>';
    el.querySelectorAll('[data-is]').forEach(function (b) {
      b.addEventListener('click', function () {
        var liste = b.parentNode.querySelector('.gecmis-liste');
        if (!liste.classList.contains('gizli')) { liste.classList.add('gizli'); return; }
        liste.classList.remove('gizli');
        liste.textContent = 'Yükleniyor…';
        ctx.secenek.gecmisHtml(b.getAttribute('data-is'), function (html) { liste.innerHTML = html; });
      });
    });
  }

  return { ac: ac, kapat: kapat, sezonYili: sezonYili };
})();
