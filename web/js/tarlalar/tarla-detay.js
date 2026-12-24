// Yonetici tarla detay sayfasi (yalniz yonetici modunda, dinamik yuklenir):
// genel bilgi, mahsul gecmisi ve plani, yonetim sekli, kadastro, faaliyetler.
// Veri TarlaVeri uzerinden gelir. Veritabani girisi yoksa yalniz Sheet'ten
// gelen bolumler (genel bilgi, faaliyetler) gosterilir.
// Bolumler: tarla-detay-urun.js, -yonetim.js, -sinir.js, -kisiler.js, -isler.js (once yuklenir);
// ortak durum ve dosyalar arasi cagrilar B nesnesinden gecer.

var TarlaDetay = (function () {
  var B = {
    acikTarlaId: null,
    ctx: null, // { tarla, secenek, sheetKadastro, islerBitti, kadastroBekler, detay, hissedarAcik }
    harita: null // { map, katman, noktalar, duzenleme }
  };

  var YONETIM = [['', 'Seçilmedi'], ['kendi_yeri', 'Kendi yeri'], ['icar', 'İcar'], ['musterek', 'Müşterek']];
  var KADASTRO = [['ilce', 'İlçe'], ['koy', 'Köy'], ['mahalle', 'Mahalle'], ['ada', 'Ada'], ['parsel', 'Parsel'],
    ['tapu_cinsi', 'Tapu cinsi'], ['notlar', 'Not']];
  var HATALAR = {
    ad_gerekli: 'Tarla adını yaz.', ad_mevcut: 'Bu adda bir tarla zaten var.', ad_gecersiz: 'Tarla adı en fazla 80 karakter olabilir.',
    koseler_yetersiz: 'En az 3 köşe gerekir.', kose_fazla: 'Çok fazla köşe var (en fazla 200).',
    kendini_kesiyor: 'Sınır kendini kesiyor, köşeleri düzelt.', sunucu_yogun: 'Sunucu meşgul, tekrar dene.',
    tarla_bulunamadi: 'Tarla bulunamadı.'
  };


  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function sayi(n) { return n === '' || n == null ? '' : String(n).replace('.', ','); }
  function kap() { return document.getElementById('tarla-detay'); }
  function bolum(id) { return kap().querySelector('#td-' + id); }

  function haritayiKaldir() {
    if (B.harita) { B.harita.map.remove(); B.harita = null; }
  }

  function kapat() {
    haritayiKaldir();
    B.acikTarlaId = null;
    B.ctx = null;
    kap().classList.add('gizli');
    kap().innerHTML = '';
  }

  // secenek: { gecmisHtml(isId, cb), isDuzenle(isler, adlar, bitti), isDegisti(), mahsulDegisti(tarlaIdleri),
  //            tarlaDegisti(tarlaId), toast(metin, tur) }
  function ac(tarla, secenek) {
    haritayiKaldir();
    B.acikTarlaId = tarla.tarla_id;
    B.ctx = { tarla: tarla, secenek: secenek, sheetKadastro: null, islerBitti: false, kadastroBekler: false, detay: null, hissedarAcik: false, kadastroAcik: false, yonetimAcik: false, iletisimAcik: false };
    var el = kap();
    el.classList.remove('gizli');
    el.innerHTML =
      '<div class="td-ust"><button type="button" id="td-kapat" class="td-geri" aria-label="Geri"><svg class="ik" aria-hidden="true"><use href="#ik-geri"/></svg></button>' +
      '<div class="td-baslik" id="td-baslik"><h2>' + esc(tarla.ad) + '</h2>' +
      '<div class="td-alt">' + esc([tarla.tarla_id, tarla.koy, tarla.alan_da ? sayi(tarla.alan_da) + ' da' : ''].filter(Boolean).join(' · ')) + '</div></div>' +
      '<button type="button" id="td-ad-duzenle" class="uc-dugme" aria-label="Tarla adını değiştir">✎ Ad</button></div>' +
      '<div class="td-govde">' +
      '<section class="td-kart"><div id="td-harita"></div><div id="td-harita-eylem"></div>' +
      (tarla.yol_tarifi_url ? '<a class="td-link td-yol" href="' + esc(tarla.yol_tarifi_url) + '" target="_blank" rel="noopener">Yol tarifi ↗</a>' : '') + '</section>' +
      '<section class="td-kart"><h3>Mahsul geçmişi ve planı</h3><div id="td-gecmis" class="td-bos">Yükleniyor…</div></section>' +
      '<section class="td-kart"><button type="button" id="td-yon-ac" class="td-acilir" aria-expanded="false"><h3>Yönetim şekli</h3><span>▼</span></button>' +
      '<div id="td-yon-ozet" class="td-alt">Yükleniyor…</div><div id="td-yonetim" class="td-bos gizli">Yükleniyor…</div></section>' +
      '<section class="td-kart"><button type="button" id="td-ilt-ac" class="td-acilir" aria-expanded="false"><h3>İletişim kişisi</h3><span>▼</span></button>' +
      '<div id="td-ilt-ozet" class="td-alt">Yükleniyor…</div><div id="td-iletisim" class="td-bos gizli">Yükleniyor…</div></section>' +
      '<section class="td-kart"><button type="button" id="td-kad-ac" class="td-acilir" aria-expanded="false"><h3>Kadastro kaydı</h3><span>▼</span></button>' +
      '<div id="td-kad-ozet" class="td-alt">Yükleniyor…</div><div id="td-kadastro" class="td-bos gizli">Yükleniyor…</div></section>' +
      '<section class="td-kart gizli" id="td-not"></section>' +
      '<section class="td-kart"><h3>İşler</h3><div id="td-isler" class="td-bos">Yükleniyor…</div></section>' +
      '</div>';
    el.querySelector('#td-kapat').addEventListener('click', kapat);
    el.querySelector('#td-ad-duzenle').addEventListener('click', B.adFormu);
    el.querySelector('#td-kad-ac').addEventListener('click', function () {
      B.ctx.kadastroAcik = !B.ctx.kadastroAcik;
      kadastroAcKapa();
    });
    el.querySelector('#td-yon-ac').addEventListener('click', function () {
      B.ctx.yonetimAcik = !B.ctx.yonetimAcik;
      yonetimAcKapa();
    });
    el.querySelector('#td-ilt-ac').addEventListener('click', function () {
      B.ctx.iletisimAcik = !B.ctx.iletisimAcik;
      iletisimAcKapa();
    });
    el.scrollTop = 0;
    B.haritaKur();
    B.notCiz();

    var ctx = B.ctx; // ayni tarla yeniden acilirsa da eski yanit yok sayilir
    TarlaVeri.isler(tarla.tarla_id).then(function (y) {
      if (B.ctx !== ctx) return;
      ctx.sheetKadastro = y.kadastro;
      B.islerCiz(y.isler);
    }).catch(function (err) {
      if (B.ctx === ctx) bolum('isler').textContent = err.message || 'İşler alınamadı.';
    }).then(function () {
      if (B.ctx !== ctx) return;
      ctx.islerBitti = true;
      if (ctx.kadastroBekler) B.kadastroCiz();
    });
    detayYukle(); // islerle birlikte; yalniz kadastro formu Sheet degerini bekler (kadastroCiz)
  }

  function detayBolumleriMesaj(html) {
    ['gecmis', 'yonetim', 'iletisim', 'kadastro'].forEach(function (b) { bolum(b).innerHTML = html; });
    // Giris yokken de bu sezonun mahsulu (Sheet'ten) gorunsun.
    if (B.ctx.tarla.mahsul) bolum('gecmis').insertAdjacentHTML('afterbegin', '<div>Bu sezon: <strong>' + esc(B.ctx.tarla.mahsul) + '</strong></div>');
    bolum('kad-ozet').textContent = 'Ayrıntı için dokun.';
    bolum('ilt-ozet').textContent = 'Ayrıntı için dokun.';
  }

  // Acilir kart: acikken ozet satiri gizlenir, govde gorunur.
  function acilirKart(onEk, govde, acik) {
    var buton = bolum(onEk + '-ac');
    buton.setAttribute('aria-expanded', String(acik));
    buton.querySelector('span').textContent = acik ? '▲' : '▼';
    bolum(govde).classList.toggle('gizli', !acik);
    bolum(onEk + '-ozet').classList.toggle('gizli', acik);
  }
  function yonetimAcKapa() { acilirKart('yon', 'yonetim', B.ctx.yonetimAcik); }
  function iletisimAcKapa() { acilirKart('ilt', 'iletisim', B.ctx.iletisimAcik); }

  function kadastroAcKapa() {
    var buton = bolum('kad-ac');
    buton.setAttribute('aria-expanded', String(B.ctx.kadastroAcik));
    buton.querySelector('span').textContent = B.ctx.kadastroAcik ? '▲' : '▼';
    bolum('kadastro').classList.toggle('gizli', !B.ctx.kadastroAcik);
  }

  function detayYukle() {
    var ctx = B.ctx;
    ctx.kadastroBekler = false; // formu bu okumanin sonucu cizer
    TarlaVeri.oturumVarMi().then(function (var_) {
      if (B.ctx !== ctx) return;
      if (!var_) {
        detayBolumleriMesaj('Bu bölüm için veritabanı girişi gerekli. <a class="td-link" href="finans.html" target="_blank" rel="noopener">Giriş yap ↗</a> ve bu sayfaya dönüp <button type="button" class="td-yeniden">yeniden dene</button>.');
        kap().querySelectorAll('.td-yeniden').forEach(function (b) { b.addEventListener('click', detayYukle); });
        return;
      }
      return TarlaVeri.detayGetir(ctx.tarla).then(function (detay) {
        if (B.ctx !== ctx) return;
        ctx.detay = detay;
        B.gecmisCiz();
        B.yonetimCiz();
        B.iletisimCiz();
        B.kadastroCiz();
      });
    }).catch(function (err) {
      if (B.ctx === ctx) detayBolumleriMesaj(esc(err.message || 'Veritabanına ulaşılamadı.'));
    });
  }

  // basariMetni: metin ya da sonuctan metin ureten fonksiyon.
  // Kaydet dugmesi: istek surerken kilitler, sonucu bildirir, bolumleri tazeler.
  function kaydet(buton, sozUret, basariMetni) {
    buton.disabled = true;
    var id = B.ctx.tarla.tarla_id;
    sozUret().then(function (sonuc) {
      B.ctx.secenek.toast(typeof basariMetni === 'function' ? basariMetni(sonuc) : basariMetni, 'bilgi');
      if (B.acikTarlaId === id) detayYukle();
    }).catch(function (err) {
      buton.disabled = false;
      B.ctx.secenek.toast('Kaydedilemedi: ' + (err.message || 'bağlantı yok'), 'hata');
    });
  }

  Object.assign(B, { HATALAR: HATALAR, KADASTRO: KADASTRO, YONETIM: YONETIM, ac: ac, kapat: kapat, bolum: bolum, esc: esc, iletisimAcKapa: iletisimAcKapa, kadastroAcKapa: kadastroAcKapa, yonetimAcKapa: yonetimAcKapa, kaydet: kaydet, sayi: sayi },
    TarlaDetayUrun.kur(B), TarlaDetayYonetim.kur(B), TarlaDetaySinir.kur(B), TarlaDetayKisiler.kur(B), TarlaDetayIsler.kur(B), TarlaDetayNot.kur(B));

  return { ac: ac, kapat: kapat };
})();
