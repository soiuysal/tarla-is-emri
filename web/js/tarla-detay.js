// Yonetici tarla detay sayfasi (yalniz yonetici modunda, dinamik yuklenir):
// genel bilgi, mahsul gecmisi ve plani, yonetim sekli, kadastro, faaliyetler.
// Veri TarlaVeri uzerinden gelir. Veritabani girisi yoksa yalniz Sheet'ten
// gelen bolumler (genel bilgi, faaliyetler) gosterilir.

var TarlaDetay = (function () {
  var MAHSULLER = ['Buğday', 'Ayçiçeği', 'Kanola'];
  var YONETIM = [['', 'Seçilmedi'], ['kendi_yeri', 'Kendi yerim'], ['icar', 'İcar (kiralık)'], ['musterek', 'Müşterek']];
  var KADASTRO = [['ada', 'Ada'], ['parsel', 'Parsel'], ['pafta', 'Pafta'], ['tapu_cinsi', 'Tapu cinsi'],
    ['belge_baglantisi', 'Belge bağlantısı'], ['notlar', 'Not']];

  var acikTarlaId = null;
  var ctx = null; // { tarla, secenek, sheetKadastro, detay }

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

  function kapat() {
    acikTarlaId = null;
    ctx = null;
    kap().classList.add('gizli');
    kap().innerHTML = '';
  }

  // secenek: { gecmisHtml(isId, cb), mahsulDegisti(tarlaId, mahsul), toast(metin, tur) }
  function ac(tarla, secenek) {
    acikTarlaId = tarla.tarla_id;
    ctx = { tarla: tarla, secenek: secenek, sheetKadastro: null, detay: null };
    var el = kap();
    el.classList.remove('gizli');
    el.innerHTML =
      '<div class="td-ust"><button type="button" id="td-kapat" class="td-geri">← Harita</button>' +
      '<div><h2>' + esc(tarla.ad) + '</h2><div class="td-alt">' + esc([tarla.koy, tarla.alan_da ? sayi(tarla.alan_da) + ' da' : ''].filter(Boolean).join(' · ')) + '</div></div></div>' +
      '<div class="td-govde">' +
      '<section class="td-kart"><h3>Bu sezon (' + sezonYili(new Date()) + ')</h3><div id="td-sezon">' + esc(tarla.mahsul || 'Mahsul girilmemiş') + '</div>' +
      (tarla.yol_tarifi_url ? '<a class="td-link" href="' + esc(tarla.yol_tarifi_url) + '" target="_blank" rel="noopener">Yol tarifi ↗</a>' : '') + '</section>' +
      '<section class="td-kart"><h3>Mahsul geçmişi ve planı</h3><div id="td-gecmis" class="td-bos">Yükleniyor…</div></section>' +
      '<section class="td-kart"><h3>Yönetim şekli</h3><div id="td-yonetim" class="td-bos">Yükleniyor…</div></section>' +
      '<section class="td-kart"><h3>Kadastro kaydı</h3><div id="td-kadastro" class="td-bos">Yükleniyor…</div></section>' +
      '<section class="td-kart"><h3>Faaliyetler</h3><div id="td-isler" class="td-bos">Yükleniyor…</div></section>' +
      '</div>';
    el.querySelector('#td-kapat').addEventListener('click', kapat);
    el.scrollTop = 0;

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
    ['gecmis', 'yonetim', 'kadastro'].forEach(function (b) { bolum(b).innerHTML = html; });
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

  function yonetimCiz() {
    var el = bolum('yonetim');
    var tur = ctx.detay.yonetimTuru;
    var html = '<select id="td-tur" class="tc-girdi">' + YONETIM.map(function (y) {
      return '<option value="' + y[0] + '"' + (y[0] === tur ? ' selected' : '') + '>' + y[1] + '</option>';
    }).join('') + '</select><button type="button" id="td-tur-kaydet" class="tc-birincil">Kaydet</button>';
    if (tur === 'icar' || tur === 'musterek') {
      html += ctx.detay.kiralar.length ? '<ul class="td-liste">' + ctx.detay.kiralar.map(function (k) {
        var s = k.kira_sozlesmeleri;
        return '<li><div><strong>' + esc(s.muhataplar ? s.muhataplar.ad : 'Mal sahibi girilmemiş') + '</strong>' +
          '<div class="td-alt">' + (s.tur === 'muvafakatname' ? 'Muvafakatname' : 'Kira') + ' · ' + sayi(k.kira_alani_da) + ' da' +
          (s.bitis ? ' · bitiş ' + esc(s.bitis) : '') + '</div></div></li>';
      }).join('') + '</ul>' : '<p class="td-alt">Bu tarla için kira sözleşmesi yok.</p>';
      html += '<a class="td-link" href="finans.html" target="_blank" rel="noopener">Mal sahibi ve sözleşmeyi Kira ekranında ekle ↗</a>';
    }
    el.innerHTML = html;
    el.classList.remove('td-bos');
    el.querySelector('#td-tur-kaydet').addEventListener('click', function () {
      var secilen = el.querySelector('#td-tur').value;
      var tarla = ctx.tarla;
      kaydet(this, function () { return TarlaVeri.yonetimKaydet(tarla, secilen); }, 'Yönetim şekli kaydedildi.');
    });
  }

  function kadastroCiz() {
    var el = bolum('kadastro');
    var kayitli = ctx.detay.kadastro;
    var deger = kayitli || ctx.sheetKadastro || {};
    var html = '<div class="td-izgara">' + KADASTRO.map(function (a) {
      return '<label>' + a[1] + '<input class="tc-girdi" data-kadastro="' + a[0] + '" maxlength="300" value="' + esc(deger[a[0]] || '') + '"></label>';
    }).join('') + '</div><button type="button" id="td-kad-kaydet" class="tc-birincil">Kaydet</button>';
    if (!kayitli && (deger.ada || deger.parsel)) html += '<p class="td-alt">Ada ve parsel Sheet\'ten geldi, henüz veritabanına kaydedilmedi.</p>';
    if (kayitli && /^https:\/\//.test(kayitli.belge_baglantisi || '')) {
      html += '<a class="td-link" href="' + esc(kayitli.belge_baglantisi) + '" target="_blank" rel="noopener">Belgeyi aç ↗</a>';
    }
    el.innerHTML = html;
    el.classList.remove('td-bos');
    el.querySelector('#td-kad-kaydet').addEventListener('click', function () {
      var alanlar = {};
      el.querySelectorAll('[data-kadastro]').forEach(function (g) {
        alanlar[g.getAttribute('data-kadastro')] = g.value.trim() || null;
      });
      var tarla = ctx.tarla;
      kaydet(this, function () { return TarlaVeri.kadastroKaydet(tarla, alanlar); }, 'Kadastro kaydedildi.');
    });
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
