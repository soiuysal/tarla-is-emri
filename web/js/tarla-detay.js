// Yonetici tarla detay sayfasi (yalniz yonetici modunda, dinamik yuklenir):
// genel bilgi, mahsul gecmisi ve plani, yonetim sekli, kadastro, faaliyetler.
// Veri TarlaVeri uzerinden gelir. Veritabani girisi yoksa yalniz Sheet'ten
// gelen bolumler (genel bilgi, faaliyetler) gosterilir.

var TarlaDetay = (function () {
  var YONETIM = [['', 'Seçilmedi'], ['kendi_yeri', 'Kendi yerim'], ['icar', 'İcar'], ['musterek', 'Müşterek']];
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

  // secenek: { gecmisHtml(isId, cb), isDuzenle(isler, adlar, bitti), isDegisti(), mahsulDegisti(tarlaIdleri),
  //            tarlaDegisti(tarlaId), toast(metin, tur) }
  function ac(tarla, secenek) {
    haritayiKaldir();
    acikTarlaId = tarla.tarla_id;
    ctx = { tarla: tarla, secenek: secenek, sheetKadastro: null, detay: null, hissedarAcik: false, kadastroAcik: false };
    var el = kap();
    el.classList.remove('gizli');
    el.innerHTML =
      '<div class="td-ust"><button type="button" id="td-kapat" class="td-geri">← Harita</button>' +
      '<div class="td-baslik" id="td-baslik"><h2>' + esc(tarla.ad) + ' <button type="button" id="td-ad-duzenle" class="td-sil">✎ Ad</button></h2>' +
      '<div class="td-alt">' + esc([tarla.tarla_id, tarla.koy, tarla.alan_da ? sayi(tarla.alan_da) + ' da' : ''].filter(Boolean).join(' · ')) + '</div></div></div>' +
      '<div class="td-govde">' +
      '<section class="td-kart"><div id="td-harita"></div><div id="td-harita-eylem"></div>' +
      (tarla.yol_tarifi_url ? '<a class="td-link td-yol" href="' + esc(tarla.yol_tarifi_url) + '" target="_blank" rel="noopener">Yol tarifi ↗</a>' : '') + '</section>' +
      '<section class="td-kart"><h3>Mahsul geçmişi ve planı</h3><div id="td-gecmis" class="td-bos">Yükleniyor…</div></section>' +
      '<section class="td-kart"><h3>Yönetim şekli</h3><div id="td-yonetim" class="td-bos">Yükleniyor…</div></section>' +
      '<section class="td-kart"><h3>İletişim kişisi</h3><div id="td-iletisim" class="td-bos">Yükleniyor…</div></section>' +
      '<section class="td-kart"><button type="button" id="td-kad-ac" class="td-acilir" aria-expanded="false"><h3>Kadastro kaydı</h3><span>▼</span></button>' +
      '<div id="td-kad-ozet" class="td-alt">Yükleniyor…</div><div id="td-kadastro" class="td-bos gizli">Yükleniyor…</div></section>' +
      '<section class="td-kart"><h3>İşler</h3><div id="td-isler" class="td-bos">Yükleniyor…</div></section>' +
      '</div>';
    el.querySelector('#td-kapat').addEventListener('click', kapat);
    el.querySelector('#td-ad-duzenle').addEventListener('click', adFormu);
    el.querySelector('#td-kad-ac').addEventListener('click', function () {
      ctx.kadastroAcik = !ctx.kadastroAcik;
      kadastroAcKapa();
    });
    el.scrollTop = 0;
    haritaKur();

    var id = tarla.tarla_id;
    var islerSozu = TarlaVeri.isler(id).then(function (y) {
      if (acikTarlaId !== id) return;
      ctx.sheetKadastro = y.kadastro;
      islerCiz(y.isler);
    }).catch(function (err) {
      if (acikTarlaId === id) bolum('isler').textContent = err.message || 'İşler alınamadı.';
    });
    // Kadastro formu Sheet'teki ada/parsel ile on dolduruldugu icin isler beklenir.
    islerSozu.then(function () { if (acikTarlaId === id) detayYukle(); });
  }

  function detayBolumleriMesaj(html) {
    ['gecmis', 'yonetim', 'iletisim', 'kadastro'].forEach(function (b) { bolum(b).innerHTML = html; });
    // Giris yokken de bu sezonun mahsulu (Sheet'ten) gorunsun.
    if (ctx.tarla.mahsul) bolum('gecmis').insertAdjacentHTML('afterbegin', '<div>Bu sezon: <strong>' + esc(ctx.tarla.mahsul) + '</strong></div>');
    bolum('kad-ozet').textContent = 'Ayrıntı için dokun.';
  }

  function kadastroAcKapa() {
    var buton = bolum('kad-ac');
    buton.setAttribute('aria-expanded', String(ctx.kadastroAcik));
    buton.querySelector('span').textContent = ctx.kadastroAcik ? '▲' : '▼';
    bolum('kadastro').classList.toggle('gizli', !ctx.kadastroAcik);
  }

  // Cubuk kapaliyken gorunen satir: yer, ada ve parsel.
  function kadastroOzeti(deger) {
    return [deger.mahalle && deger.mahalle + ' Mah.', deger.koy, deger.ilce,
      deger.ada && 'Ada ' + deger.ada, deger.parsel && 'Parsel ' + deger.parsel].filter(Boolean).join(' · ') || 'Bilgi girilmemiş';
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
    var buYil = Arayuz.sezonYili(Arayuz.bugunIstanbul());
    // kayitlar[yil][sira]: ayni yil art arda ekilen urunler.
    var kayitlar = {};
    ctx.detay.gecmis.forEach(function (k) {
      if (!kayitlar[k.yil]) kayitlar[k.yil] = {};
      kayitlar[k.yil][k.sira] = k;
    });

    // Bu sezonun ilk urunu kayitli degilse Sheet'teki mahsul gosterilir.
    function urunler(yil) {
      var yilKaydi = kayitlar[yil] || {};
      return [1, 2, 3].map(function (sira) {
        return yilKaydi[sira] || (sira === 1 && yil === buYil && ctx.tarla.mahsul ? { sira: 1, mahsul: ctx.tarla.mahsul } : null);
      }).filter(Boolean);
    }

    el.innerHTML = '<div class="td-serit">' + seritYillari(buYil, ctx.detay.gecmis).map(function (yil) {
      var liste = urunler(yil);
      var etiket = yil > buYil ? 'Plan' : (yil === buYil ? 'Bu sezon' : 'Geçmiş');
      return '<button type="button" class="td-yil' + (yil === buYil ? ' bu' : (yil > buYil ? ' plan' : '')) + '" data-yil="' + yil + '">' +
        '<span class="td-yil-no">' + yil + '</span><span class="td-yil-etiket">' + etiket + '</span>' +
        (liste.length ? liste.map(function (k) {
          return '<strong>' + (k.sira > 1 ? '→ ' : '') + esc(k.mahsul) + '</strong>' + (k.cins ? '<span class="td-yil-cins">' + esc(k.cins) + '</span>' : '') +
            (k.ekim_tarihi ? '<span class="td-yil-cins">ekim ' + esc(Arayuz.tarihStr(k.ekim_tarihi)) + '</span>' : '');
        }).join('') : '<span class="td-yil-ekle">+ Mahsul</span>') +
        '</button>';
    }).join('') + '</div><div id="td-yil-form"></div>';
    el.classList.remove('td-bos');

    el.querySelectorAll('[data-yil]').forEach(function (b) {
      b.addEventListener('click', function () {
        el.querySelectorAll('.td-yil').forEach(function (x) { x.classList.toggle('secili', x === b); });
        yilFormu(Number(b.getAttribute('data-yil')), 1, kayitlar, buYil);
      });
    });
    var serit = el.querySelector('.td-serit');
    var buKart = serit.querySelector('.td-yil.bu');
    serit.scrollLeft = buKart.offsetLeft - serit.offsetLeft - serit.clientWidth / 2 + buKart.clientWidth / 2;
  }

  function yilFormu(yil, sira, kayitlar, buYil) {
    var el = bolum('yil-form');
    var yilKaydi = kayitlar[yil] || {};
    var kayit = yilKaydi[sira];
    var k = kayit || (sira === 1 && yil === buYil && ctx.tarla.mahsul ? { mahsul: ctx.tarla.mahsul } : {});
    var adi = sira + '. ürün';
    // 3. urun ancak 2. urun varsa teklif edilir.
    var siralar = yilKaydi[2] || yilKaydi[3] ? [1, 2, 3] : [1, 2];
    el.innerHTML = '<div class="td-siralar">' + siralar.map(function (n) {
      return '<button type="button" class="cip' + (n === sira ? ' secili' : '') + '" data-sira="' + n + '">' + n + '. ürün' + (yilKaydi[n] ? ' ✓' : '') + '</button>';
    }).join('') + '</div><div class="td-izgara">' +
      '<label>' + yil + ' · ' + adi + mahsulSeciciHtml('yil', k.mahsul || '') + '</label>' +
      '<label>Çeşit (cins)<input id="td-cins" class="tc-girdi" maxlength="60" value="' + esc(k.cins || '') + '"></label>' +
      '</div><div class="td-izgara"><label>Ekim tarihi<input type="date" id="td-ekim" class="tc-girdi" value="' +
      esc(kayit ? (kayit.ekim_tarihi || '') : (yil === buYil ? Arayuz.bugunIstanbul() : '')) + '"></label>' +
      '<label>Not<input id="td-mnot" class="tc-girdi" maxlength="200" value="' + esc(k.notlar || '') + '"></label></div>' +
      '<button type="button" id="td-mahsul-kaydet" class="tc-birincil">' + yil + ' ' + adi + 'ü kaydet</button>' +
      (kayit ? '<button type="button" id="td-mahsul-sil" class="td-sil td-sil-genis">' + yil + ' ' + adi + 'ü sil</button>' : '');

    el.querySelectorAll('[data-sira]').forEach(function (b) {
      b.addEventListener('click', function () { yilFormu(yil, Number(b.getAttribute('data-sira')), kayitlar, buYil); });
    });
    mahsulSeciciBagla(el, 'yil');
    el.querySelector('#td-mahsul-kaydet').addEventListener('click', function () {
      var yeni = {
        yil: yil,
        sira: sira,
        mahsul: mahsulSeciciDeger(el, 'yil'),
        cins: el.querySelector('#td-cins').value.trim() || null,
        notlar: el.querySelector('#td-mnot').value.trim() || null
      };
      if (!yeni.mahsul) { ctx.secenek.toast('Ürün seç.', 'hata'); return; }
      var ekim = Arayuz.ekimTarihiKontrol(yil, el.querySelector('#td-ekim').value, Arayuz.bugunIstanbul());
      if (!ekim.ok) { ctx.secenek.toast(ekim.hata, 'hata'); return; }
      yeni.ekim_tarihi = ekim.tarih;
      var tarla = ctx.tarla;
      var secenek = ctx.secenek;
      kaydet(this, function () {
        // Harita yalniz veritabani kaydi basarili olursa tazelenir.
        return TarlaVeri.mahsulKaydet(tarla, yeni).then(function () { secenek.mahsulDegisti([tarla.tarla_id]); });
      }, yil + ' ' + adi + ' kaydedildi.');
    });
    var sil = el.querySelector('#td-mahsul-sil');
    if (sil) sil.addEventListener('click', function () {
      Arayuz.onayAc(yil + ' ' + adi + ' (' + kayit.mahsul + ') silinsin mi?', function () {
        var tarlaId = ctx.tarla.tarla_id;
        var secenek = ctx.secenek;
        kaydet(sil, function () {
          return TarlaVeri.mahsulSil(kayit.id).then(function () { secenek.mahsulDegisti([tarlaId]); });
        }, 'Kayıt silindi.');
      });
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
    haritayiOrtala();
    haritaCiz();
    haritaEylemleri();
  }

  function haritayiOrtala() {
    var n = harita.noktalar;
    if (n.length) harita.map.fitBounds(n.map(function (p) { return [p.enlem, p.boylam]; }), { padding: [30, 30], animate: false });
    else harita.map.setView([40.4, 26.6], 13);
  }

  // Sinir duzenlenirken harita tum ekrani kaplar.
  function haritaBuyut(acik) {
    bolum('harita').parentNode.classList.toggle('td-harita-tam', acik);
    harita.map.scrollWheelZoom[acik ? 'enable' : 'disable']();
    harita.map.invalidateSize();
    haritayiOrtala();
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
      { color: harita.duzenleme ? temaRengi('--marka', '#0b4f66') : '#ffeb3b', weight: 3, fillOpacity: 0.15, interactive: false }).addTo(harita.katman);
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
      if (b) b.addEventListener('click', function () { harita.duzenleme = true; haritaEylemleri(); haritaBuyut(true); haritaCiz(); });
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
      haritaBuyut(false);
    });
    el.querySelector('#td-sinir-kaydet').addEventListener('click', function () {
      var yeniAlan = Olcum.metin.alan(Olcum.alanMetrekare(harita.noktalar));
      var buton = this;
      var halka = harita.noktalar.map(function (p) { return [p.boylam, p.enlem]; });
      halka.push(halka[0]);
      Arayuz.onayAc('Alan ' + sayi(ctx.tarla.alan_da) + ' da → ' + yeniAlan + ' olacak. Açık iş emirlerinin alanı ve miktarları da güncellenir. Kaydedilsin mi?', function () {
        duzenlemeGonder(buton, { geometri: { type: 'Polygon', coordinates: [halka] } });
      });
    });
  }

  function duzenlemeGonder(buton, degisiklik) {
    var id = ctx.tarla.tarla_id;
    var secenek = ctx.secenek;
    buton.disabled = true;
    TarlaVeri.tarlaDuzenle(id, degisiklik).then(function (y) {
      if (!y.ok) {
        buton.disabled = false;
        secenek.toast(HATALAR[y.hata] || 'Kaydedilemedi. İnternetini kontrol edip tekrar dene.', 'hata');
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

  // Tapu hissedarlari kalabalik oldugu icin listenin sonunda ayri grupta durur.
  function kisiSecenekleri(seciliId) {
    function secenek(k) {
      return '<option value="' + k.id + '"' + (k.id === seciliId ? ' selected' : '') + '>' + esc(k.ad) + '</option>';
    }
    var digerleri = ctx.detay.kisiler.filter(function (k) { return k.tur !== 'hissedar'; });
    var hissedarlar = ctx.detay.kisiler.filter(function (k) { return k.tur === 'hissedar'; });
    return digerleri.map(secenek).join('') +
      (hissedarlar.length ? '<optgroup label="Tapu hissedarları">' + hissedarlar.map(secenek).join('') + '</optgroup>' : '');
  }

  // Kayitli kisilerden secim ya da yeni kisi. degerAl() -> Promise<kisi id>
  function kisiSecici(kap, tur) {
    kap.innerHTML = '<select class="tc-girdi td-secici"><option value="">Kişi seç…</option>' +
      kisiSecenekleri() +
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

  // degisim null ise yalniz kart bilgisi duzenlenir. Degilse kisi de
  // degistirilir: { tur, tutar (kira ise), bagla(kisiId, tutar) -> Promise }
  function kisiDuzenleFormu(kap, kisi, degisim) {
    var html = degisim ? '<label class="td-alt">Kişi<select class="tc-girdi td-degistir">' + kisiSecenekleri(kisi.id) +
      '<option value="yeni">+ Yeni kişi</option></select></label>' : '';
    html += '<div class="td-alanlar">' + kisiAlanlariHtml(kisi) + '</div>';
    if (degisim && degisim.tutar !== undefined) {
      html += '<div class="td-izgara td-tek"><label>Kira tutarı TL (isteğe bağlı)<input class="tc-girdi td-tutar" type="number" inputmode="decimal" min="0" step="0.01" value="' +
        esc(degisim.tutar == null ? '' : degisim.tutar) + '"></label></div>';
    }
    kap.innerHTML = html + '<div class="olcum-eylemler"><button type="button" class="td-vazgec">Vazgeç</button><button type="button" class="tc-birincil-satir">Kaydet</button></div>';

    var secici = kap.querySelector('.td-degistir');
    var alanlar = kap.querySelector('.td-alanlar');
    var olusanId = null; // baglama basarisiz olursa tekrar denemede ikinci kart acilmasin
    if (secici) secici.addEventListener('change', function () {
      alanlar.innerHTML = kisiAlanlariHtml(kisiBul(Number(secici.value)));
    });
    kap.querySelector('.td-vazgec').addEventListener('click', function () {
      yonetimCiz();
      iletisimCiz();
      kadastroCiz();
    });
    kap.querySelector('.tc-birincil-satir').addEventListener('click', function () {
      var yeni;
      try { yeni = kisiOku(alanlar); } catch (e) { ctx.secenek.toast(e.message, 'hata'); return; }
      if (!secici) yeni.id = kisi.id;
      else yeni.id = secici.value === 'yeni' ? olusanId : Number(secici.value);
      var girdi = kap.querySelector('.td-tutar');
      var tutar = !girdi || girdi.value === '' ? null : Number(girdi.value);
      kaydet(this, function () {
        return TarlaVeri.kisiKaydet(yeni, degisim ? degisim.tur : undefined).then(function (id) {
          if (secici && secici.value === 'yeni') olusanId = id;
          return degisim ? degisim.bagla(id, tutar) : null;
        });
      }, 'Kaydedildi.');
    });
  }

  // Bir bolumdeki TC gosterme ve kisi duzenleme dugmelerini baglar.
  // degisimAl(kisiKutusu) verilirse duzenlerken kisi de degistirilebilir.
  function kisiKartlariniBagla(el, degisimAl) {
    el.querySelectorAll('.td-tc').forEach(function (b) {
      b.addEventListener('click', function () {
        var tc = b.getAttribute('data-tc');
        b.textContent = b.textContent === tc ? tcMaske(tc) : tc;
      });
    });
    el.querySelectorAll('.td-kisi-duzenle').forEach(function (b) {
      b.addEventListener('click', function () {
        var kap = b.parentNode;
        var id = Number(kap.getAttribute('data-kisi'));
        var kisi = kisiBul(id) || { id: id, ad: '' };
        kisiDuzenleFormu(kap, kisi, degisimAl ? degisimAl(kap) : null);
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
      kisiKartlariniBagla(el, function () {
        return { tur: 'diger', bagla: function (id) { return id === kisi.id ? null : TarlaVeri.iletisimAyarla(tarla, id); } };
      });
      return;
    }
    var kiralik = ctx.detay.yonetimTuru === 'icar' || ctx.detay.yonetimTuru === 'musterek';
    var sahipler = [];
    if (kiralik) ctx.detay.kiralar.forEach(function (k) {
      var sahip = kisiBul(k.kira_sozlesmeleri.muhatap_id);
      if (sahip && sahipler.indexOf(sahip) === -1) sahipler.push(sahip);
    });
    el.innerHTML = sahipler.map(function (k) {
      return '<button type="button" class="td-sil td-sil-genis td-notr" data-sahip="' + k.id + '">Mal sahibiyle aynı: ' + esc(k.ad) + '</button>';
    }).join('') + '<button type="button" id="td-iletisim-ac" class="td-sil td-sil-genis td-notr">+ Ekle</button>';
    el.querySelectorAll('[data-sahip]').forEach(function (b) {
      b.addEventListener('click', function () {
        kaydet(b, function () { return TarlaVeri.iletisimAyarla(tarla, Number(b.getAttribute('data-sahip'))); }, 'İletişim kişisi kaydedildi.');
      });
    });
    el.querySelector('#td-iletisim-ac').addEventListener('click', function () {
      el.innerHTML = '<div id="td-iletisim-secici"></div><div class="olcum-eylemler"><button type="button" id="td-iletisim-vazgec">Vazgeç</button>' +
        '<button type="button" id="td-iletisim-kaydet" class="tc-birincil-satir">İletişim kişisi yap</button></div>';
      var secici = kisiSecici(el.querySelector('#td-iletisim-secici'), 'diger');
      el.querySelector('#td-iletisim-vazgec').addEventListener('click', iletisimCiz);
      el.querySelector('#td-iletisim-kaydet').addEventListener('click', function () {
        kaydet(this, function () {
          return secici.degerAl().then(function (id) { return TarlaVeri.iletisimAyarla(tarla, id); });
        }, 'İletişim kişisi kaydedildi.');
      });
    });
  }

  function m2Metni(m2) { return Number(m2).toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' m²'; }

  function hissedarCiz(el) {
    var tarla = ctx.tarla;
    el.innerHTML = (ctx.detay.hissedarlar.length ? ctx.detay.hissedarlar.map(function (h) {
      var k = kisiBul(h.muhatap_id);
      if (!k) return '';
      var pay = [h.hisse ? esc(h.hisse) : '', h.hisse_m2 != null ? m2Metni(h.hisse_m2) : ''].filter(Boolean).join(' · ');
      return kisiKartiHtml(k, pay ? 'Hisse: ' + pay : '') +
        '<button type="button" class="td-sil" data-hissedar="' + h.id + '">Hissedarlıktan çıkar</button>';
    }).join('') : '<p class="td-alt">Henüz hissedar eklenmemiş.</p>') +
      '<h4>Hissedar ekle</h4><div id="td-hissedar-secici"></div>' +
      '<div class="td-izgara"><label>Hisse payı (isteğe bağlı, örn. 1/4)<input id="td-hisse" class="tc-girdi" maxlength="30"></label>' +
      '<label>Hisse alanı m² (isteğe bağlı)<input id="td-hisse-m2" class="tc-girdi" type="number" inputmode="decimal" min="0" step="0.01"></label></div>' +
      '<button type="button" id="td-hissedar-ekle" class="tc-birincil">Hissedarı ekle</button>';
    var secici = kisiSecici(el.querySelector('#td-hissedar-secici'), 'hissedar');
    el.querySelector('#td-hissedar-ekle').addEventListener('click', function () {
      var hisse = el.querySelector('#td-hisse').value.trim();
      var ham = el.querySelector('#td-hisse-m2').value;
      var m2 = ham === '' ? null : Number(ham);
      kaydet(this, function () {
        return secici.degerAl().then(function (id) { return TarlaVeri.hissedarEkle(tarla, id, hisse, m2); });
      }, 'Hissedar eklendi.');
    });
    el.querySelectorAll('[data-hissedar]').forEach(function (b) {
      b.addEventListener('click', function () {
        Arayuz.onayAc('Bu kişi hissedar listesinden çıkarılsın mı?', function () {
          kaydet(b, function () { return TarlaVeri.hissedarSil(Number(b.getAttribute('data-hissedar'))); }, 'Hissedar çıkarıldı.');
        });
      });
    });
    kisiKartlariniBagla(el);
  }

  function yonetimCiz() {
    var el = bolum('yonetim');
    var tur = ctx.detay.yonetimTuru;
    var html = '<select id="td-tur" class="tc-girdi">' + YONETIM.map(function (y) {
      return '<option value="' + y[0] + '"' + (y[0] === tur ? ' selected' : '') + '>' + y[1] + '</option>';
    }).join('') + '</select>';
    var kiralik = tur === 'icar' || tur === 'musterek';
    if (kiralik) {
      html += '<h4>Mal sahibi (bu sezon)</h4>' + (ctx.detay.kiralar.length ? ctx.detay.kiralar.map(function (k) {
        var sz = k.kira_sozlesmeleri;
        var kisi = kisiBul(sz.muhatap_id) || { id: sz.muhatap_id, ad: 'Mal sahibi' };
        var alt = (sz.tur === 'muvafakatname' ? 'Muvafakatname' : 'Kira') + ' · ' + sayi(k.kira_alani_da) + ' da' +
          (sz.anlasilan_tutar != null ? ' · ' + Number(sz.anlasilan_tutar).toLocaleString('tr-TR') + ' TL' : ' · tutar girilmemiş') +
          (sz.bitis ? ' · bitiş ' + esc(sz.bitis) : '');
        return '<div data-sozlesme="' + k.kira_id + '">' + kisiKartiHtml(kisi, alt) + '<button type="button" class="td-sil" data-kira="' + k.kira_id + '">Sözleşmeyi iptal et</button></div>';
      }).join('') : '<div id="td-sahip-secici"></div>' +
        '<div class="td-izgara td-tek"><label>Kira tutarı TL (isteğe bağlı)<input id="td-kira-tutar" class="tc-girdi" type="number" inputmode="decimal" min="0" step="0.01"></label></div>' +
        '<button type="button" id="td-sahip-ekle" class="tc-birincil">Mal sahibini ekle</button>') +
        '<a class="td-link" href="finans.html" target="_blank" rel="noopener">Ödemeler: finans Kira ekranı ↗</a>';
    }
    el.innerHTML = html;
    el.classList.remove('td-bos');
    el.querySelector('#td-tur').addEventListener('change', function () {
      var secici = this;
      var tarla = ctx.tarla;
      kaydet(secici, function () {
        return TarlaVeri.yonetimKaydet(tarla, secici.value).catch(function (err) {
          secici.value = tur; // kaydedilmediyse eski deger gorunsun
          throw err;
        });
      }, 'Yönetim şekli kaydedildi.');
    });
    if (!kiralik) return;
    if (!ctx.detay.kiralar.length) {
      var secici = kisiSecici(el.querySelector('#td-sahip-secici'), 'mal_sahibi');
      el.querySelector('#td-sahip-ekle').addEventListener('click', function () {
        var ham = el.querySelector('#td-kira-tutar').value;
        var tutar = ham === '' ? null : Number(ham);
        var tarla = ctx.tarla;
        kaydet(this, function () {
          return secici.degerAl().then(function (id) { return TarlaVeri.kiraEkle(tarla, id, tutar); });
        }, 'Mal sahibi eklendi.');
      });
    }
    el.querySelectorAll('[data-kira]').forEach(function (b) {
      b.addEventListener('click', function () {
        Arayuz.onayAc('Bu kira sözleşmesi iptal edilsin mi?', function () {
          kaydet(b, function () { return TarlaVeri.kiraKaldir(Number(b.getAttribute('data-kira'))); }, 'Sözleşme iptal edildi.');
        });
      });
    });
    kisiKartlariniBagla(el, function (kutu) {
      var kiraId = Number(kutu.closest('[data-sozlesme]').getAttribute('data-sozlesme'));
      var sz = ctx.detay.kiralar.filter(function (k) { return k.kira_id === kiraId; })[0].kira_sozlesmeleri;
      var eskiTutar = sz.anlasilan_tutar == null ? null : Number(sz.anlasilan_tutar);
      return {
        tur: 'mal_sahibi', tutar: eskiTutar,
        bagla: function (id, tutar) {
          if (id === sz.muhatap_id && tutar === eskiTutar) return null;
          return TarlaVeri.kiraDegistir(kiraId, { muhatap_id: id, anlasilan_tutar: tutar });
        }
      };
    });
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
    bolum('kad-ozet').textContent = kadastroOzeti(deger) + (ctx.detay.hissedarlar.length ? ' · ' + ctx.detay.hissedarlar.length + ' hissedar' : '');
    kadastroAcKapa();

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
    el.innerHTML = '<ul class="td-liste">' + isler.map(function (i, sira) {
      var girdiler = (i.girdiler || []).map(function (g) {
        return esc(g.ad) + (g.toplam !== '' && g.toplam != null ? ' ' + sayi(g.toplam) + ' ' + esc(g.birim) : '');
      }).join(', ');
      return '<li class="td-is' + (sira < 3 ? '' : ' gizli') + '"><div><strong>' + esc(i.is_turu) + (i.alt_tur ? ' · ' + esc(i.alt_tur) : '') + '</strong>' +
        '<div class="td-alt">' + esc(i.planlanan_tarih) + (i.bitis_tarihi ? ' – ' + esc(i.bitis_tarihi) : '') + ' · ' + esc(i.durum) + (i.tamamlayan ? ' · ' + esc(i.tamamlayan) : '') + '</div>' +
        (girdiler ? '<div class="td-alt">' + girdiler + '</div>' : '') +
        (i.su_lt_da !== '' && i.su_lt_da != null ? '<div class="td-alt">Su: ' + esc(Arayuz.dozStr(i.su_lt_da)) + ' lt/da</div>' : '') +
        (i.durum === 'Tamamlandı' && i.hava ? '<div class="td-alt">Tamamlanırken hava: ' + esc(Arayuz.havaStr(i.hava)) + '</div>' : '') +
        '<div class="gecmis-liste gizli"></div></div>' +
        '<div class="td-is-eylem"><button type="button" class="td-sil" data-is="' + esc(i.is_id) + '">Geçmiş</button>' +
        (i.durum === 'Yapılacak' ? '<button type="button" class="td-sil" data-duzenle="' + esc(i.is_id) + '">Düzenle</button>' +
          '<button type="button" class="td-sil td-iptal" data-iptal="' + esc(i.is_id) + '">İptal et</button>' : '') + '</div></li>';
    }).join('') + '</ul>' +
      (isler.length > 3 ? '<button type="button" class="td-sil td-sil-genis td-notr td-tumu">Tümünü gör (' + isler.length + ')</button>' : '');
    var tumu = el.querySelector('.td-tumu');
    if (tumu) tumu.addEventListener('click', function () {
      el.querySelectorAll('.td-is.gizli').forEach(function (li) { li.classList.remove('gizli'); });
      tumu.remove();
    });
    el.querySelectorAll('[data-is]').forEach(function (b) {
      b.addEventListener('click', function () {
        var liste = b.closest('.td-is').querySelector('.gecmis-liste');
        if (!liste.classList.contains('gizli')) { liste.classList.add('gizli'); return; }
        liste.classList.remove('gizli');
        liste.textContent = 'Yükleniyor…';
        ctx.secenek.gecmisHtml(b.getAttribute('data-is'), function (html) { liste.innerHTML = html; });
      });
    });

    // Buradaki degisiklik yalniz bu tarlanin isini etkiler.
    function isBul(id) { return isler.filter(function (i) { return i.is_id === id; })[0]; }
    el.querySelectorAll('[data-duzenle]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = ctx.tarla.tarla_id;
        ctx.secenek.isDuzenle([isBul(b.getAttribute('data-duzenle'))], [ctx.tarla.ad], function () { islerYenile(id); });
      });
    });
    el.querySelectorAll('[data-iptal]').forEach(function (b) {
      b.addEventListener('click', function () {
        var is = isBul(b.getAttribute('data-iptal'));
        var id = ctx.tarla.tarla_id;
        var secenek = ctx.secenek;
        Arayuz.onayAc(is.is_turu + ' (' + Arayuz.tarihStr(is.planlanan_tarih) + ') iptal edilsin mi?', function () {
          b.disabled = true;
          Api.post('is_iptal', { is_id: is.is_id, istemci_islem_id: 'iptal-' + is.is_id + '-' + Date.now() }).then(function (y) {
            if (!y.ok) {
              b.disabled = false;
              secenek.toast(y.hata === 'is_baslamis' ? 'Bu iş başlamış, iptal edilemez.' : 'İptal edilemedi. İnternetini kontrol edip tekrar dene.', 'hata');
              return;
            }
            secenek.toast('İş iptal edildi.', 'bilgi');
            secenek.isDegisti();
            islerYenile(id);
          }).catch(function () {
            b.disabled = false;
            secenek.toast('Bağlantı yok, iptal edilmedi.', 'hata');
          });
        });
      });
    });
  }

  function islerYenile(id) {
    if (acikTarlaId !== id) return;
    TarlaVeri.isler(id).then(function (y) {
      if (acikTarlaId === id) islerCiz(y.isler);
    }).catch(function () { /* liste eski haliyle kalir */ });
  }

  return { ac: ac, kapat: kapat, sezonYili: sezonYili };
})();
