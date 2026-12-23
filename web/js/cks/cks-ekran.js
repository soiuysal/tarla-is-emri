// CKS hazirla ekrani (docs/features/14-cks.md): sezonun beyan listesi, onceki kayitli
// beyana gore cikarma/ekleme dilekceleri, Excel ve yazdirma. Yalniz yonetici; hesap
// veritabaninda (TarlaVeri.cksHazirla), bu dosya yalniz gosterir ve toplar.
var CksEkran = (function () {
  var C = CksCikti;
  var d = { yil: null, satirlar: null, ayar: null, kisiler: [], hata: '', secim: { cikar: {}, ekle: {} }, aciklama: { cikar: '', ekle: '' } };
  var kap = null, istek = 0;

  function esc(s) { return C.esc(s); }
  function $(ad) { return kap.querySelector('[data-cks="' + ad + '"]'); }
  function buSezon() { return Arayuz.sezonYili(Arayuz.bugunIstanbul()); }
  function anahtar(s) { return [s.koy, s.mahalle, s.ada, s.parsel].join('|'); }
  function da(m2) { return Arayuz.sayiStr((Number(m2) || 0) / 1000) + ' da'; }

  // Satirlari bolumlere ayirir; beyan listesi = beyan + ekle.
  function bolumler(satirlar) {
    var b = { beyan: [], ekle: [], cikar: [], girmez: [], uyarilar: [], oncekiYil: null };
    satirlar.forEach(function (s) {
      if (s.durum === 'beyan' || s.durum === 'ekle') b.beyan.push(s);
      if (s.durum === 'ekle') b.ekle.push(s);
      if (s.durum === 'cikar') b.cikar.push(s);
      if (s.durum === 'girmez') b.girmez.push(s);
      else if (s.uyari) b.uyarilar.push(s);
      if (b.oncekiYil === null && s.onceki_yil) b.oncekiYil = s.onceki_yil;
    });
    return b;
  }

  function secililer(tur, liste) {
    return liste.filter(function (s) { return d.secim[tur][anahtar(s)] !== false; });
  }

  // ---- Veri ----

  function yukle() {
    var no = ++istek;
    d.satirlar = null;
    d.hata = '';
    ciz();
    TarlaVeri.oturumVarMi().then(function (varMi) {
      if (!varMi) throw new Error('giris');
      return Promise.all([TarlaVeri.cksHazirla(d.yil), TarlaVeri.cksAyarGetir(), TarlaVeri.cksKisiler()]);
    }).then(function (r) {
      if (no !== istek) return;
      d.satirlar = r[0] || [];
      d.ayar = r[1] || {};
      d.kisiler = r[2] || [];
      d.secim = { cikar: {}, ekle: {} };
      ciz();
    }).catch(function (e) {
      if (no !== istek) return;
      d.hata = e.message === 'giris'
        ? 'Bu ekran için veritabanı girişi gerekli. Tarlalarım ekranındaki "Giriş yap" bağlantısını kullan.'
        : 'Beyan hazırlanamadı. İnternetini kontrol edip tekrar dene.';
      ciz();
    });
  }

  // ---- Cizim ----

  function satirYazisi(s) {
    return esc(C.gruplar([s])[0].baslik) + ' · ' + esc(s.ada) + '/' + esc(s.parsel) +
      (s.kullanilan_m2 != null ? ' · ' + Arayuz.sayiStr(Number(s.kullanilan_m2)) + ' m²' : '') +
      (s.tarla_ad ? ' · ' + esc(s.tarla_ad) : '');
  }

  function farkHtml(tur, baslik, liste) {
    if (!liste.length) return '<p class="cks-alt">' + baslik + ': yok.</p>';
    return '<details class="cks-bolum" open><summary>' + baslik + ' (' + liste.length + ')</summary>' +
      liste.map(function (s) {
        var k = anahtar(s);
        return '<label class="cks-satir"><input type="checkbox" data-sec="' + tur + '" value="' + esc(k) + '"' +
          (d.secim[tur][k] !== false ? ' checked' : '') + '><span>' + satirYazisi(s) + '</span></label>';
      }).join('') +
      '<label class="cks-etiket">Ek açıklama (isteğe bağlı)<textarea class="tc-girdi" rows="3" data-aciklama="' + tur + '">' +
      esc(d.aciklama[tur]) + '</textarea></label>' +
      '<button type="button" class="buton buton-ikincil" data-cks-is="dilekce-' + tur + '">Dilekçeyi yazdır</button></details>';
  }

  function listeHtml(baslik, liste, neden) {
    if (!liste.length) return '';
    return '<details class="cks-bolum"><summary>' + baslik + ' (' + liste.length + ')</summary><ul class="cks-liste">' +
      liste.map(function (s) {
        return '<li>' + (s.ada ? satirYazisi(s) : esc(s.tarla_ad || '')) + '<div class="cks-alt">' + esc(neden(s)) + '</div></li>';
      }).join('') + '</ul></details>';
  }

  function ayarHtml() {
    var a = d.ayar || {};
    var alan = function (ad, etiket) {
      return '<label class="cks-etiket">' + etiket + '<input class="tc-girdi" data-ayar="' + ad + '" value="' + esc(a[ad] || '') + '"></label>';
    };
    return '<details class="cks-bolum"><summary>Dilekçe ve form bilgileri</summary>' +
      alan('il', 'İl') + alan('ilce', 'İlçe') + alan('makam', 'Dilekçenin gideceği yer (ör. GELİBOLU ZİRAAT ODASI BAŞKANLIĞINA)') +
      alan('ciftci_adi', 'Çiftçinin adı soyadı') + alan('adres', 'Adres') +
      '<label class="cks-etiket">Taahhüt eden çiftçi (adı ve TC\'si kişi kartından)<select class="tc-girdi" data-ayar="ciftci_muhatap_id">' +
      '<option value="">Seçilmedi</option>' + d.kisiler.map(function (k) {
        return '<option value="' + esc(k.id) + '"' + (String(k.id) === String(a.ciftci_muhatap_id) ? ' selected' : '') + '>' + esc(k.ad) + '</option>';
      }).join('') + '</select></label>' +
      '<p class="cks-alt">Beyanda ve dilekçede TC basılmaz, elle yazılır. Taahhütnamede kişilerin adı ve TC\'si basılır.</p>' +
      '<button type="button" class="buton buton-ikincil" data-cks-is="ayar">Bilgileri kaydet</button></details>';
  }

  function ciz() {
    if (!kap) return;
    var ic = $('icerik');
    if (d.hata) { ic.innerHTML = '<p class="cks-mesaj">' + esc(d.hata) + '</p>'; return; }
    if (!d.satirlar) { ic.innerHTML = '<p class="cks-mesaj">Beyan hazırlanıyor…</p>'; return; }
    var b = bolumler(d.satirlar);
    var toplam = b.beyan.reduce(function (t, s) { return t + (Number(s.kullanilan_m2) || 0); }, 0);
    var html = '<section class="cks-ozet"><h2>' + d.yil + ' beyanı</h2>' +
      '<p>' + b.beyan.length + ' parsel · ' + da(toplam) + ' · ' + C.gruplar(b.beyan).length + ' köy/mahalle</p>' +
      (b.beyan.length ? '<div class="cks-dugmeler"><button type="button" class="buton buton-birincil" data-cks-is="excel">Excel indir</button>' +
        '<button type="button" class="buton buton-ikincil" data-cks-is="beyan-yazdir">Yazdır / PDF</button></div>'
        : '<p class="cks-alt">Bu sezon için ürünü girilmiş tarla yok. Ürün planını Tarlalarım ekranından gir.</p>') + '</section>';
    if (b.oncekiYil === null) {
      html += '<p class="cks-mesaj">Karşılaştırılacak kayıtlı beyan yok, bu yüzden dilekçe çıkmaz. Beyanı verdikten sonra aşağıdaki ' +
        '"Beyanı kaydet" düğmesine bas; gelecek sezon bununla karşılaştırılır.</p>';
    } else {
      html += '<p class="cks-alt">' + b.oncekiYil + ' kayıtlı beyanıyla karşılaştırıldı. Yanlış görünen satırın işaretini kaldır.</p>' +
        farkHtml('cikar', 'Beyandan çıkarılacaklar', b.cikar) + farkHtml('ekle', 'Beyana eklenecekler', b.ekle);
    }
    html += listeHtml('Beyana girmeyenler', b.girmez, function (s) { return s.uyari || ''; }) +
      listeHtml('Kontrol et', b.uyarilar, function (s) { return s.uyari; }) + '<div data-cks="taahhut"></div>' + ayarHtml() +
      (b.beyan.length ? '<div class="cks-kaydet"><button type="button" class="buton buton-ikincil" data-cks-is="kaydet">Beyanı kaydet</button>' +
        '<p class="cks-alt">Beyanı verdikten sonra kaydet; gelecek sezonun dilekçeleri bu listeye göre çıkar.</p></div>' : '');
    ic.innerHTML = html;
    CksTaahhutEkran.ac($('taahhut'), d.yil, d.ayar, yazdir, yukle);
  }

  // ---- Ciktilar ----

  function yazdir(html, yatay) {
    var kutu = document.getElementById('cks-yazdir');
    if (!kutu) { kutu = document.createElement('div'); kutu.id = 'cks-yazdir'; document.body.appendChild(kutu); }
    var stil = document.getElementById('cks-sayfa-stili');
    if (!stil) { stil = document.createElement('style'); stil.id = 'cks-sayfa-stili'; document.head.appendChild(stil); }
    stil.textContent = '@page { size: A4 ' + (yatay ? 'landscape' : 'portrait') + '; margin: 10mm; }';
    kutu.innerHTML = html;
    document.body.classList.add('cks-yazdir-acik');
    var temizle = function () {
      document.body.classList.remove('cks-yazdir-acik');
      kutu.innerHTML = '';
      window.removeEventListener('afterprint', temizle);
    };
    window.addEventListener('afterprint', temizle);
    window.print();
  }

  function bugunStr() {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(Arayuz.bugunIstanbul());
    return m ? m[3] + '.' + m[2] + '.' + m[1] : '';
  }

  function excelIndir(b) {
    var sayfalar = C.beyanSayfalari(b.beyan, d.ayar, d.yil);
    var cikar = secililer('cikar', b.cikar), ekle = secililer('ekle', b.ekle);
    if (cikar.length) sayfalar.push(C.dilekceSayfasi('cikar', cikar));
    if (ekle.length) sayfalar.push(C.dilekceSayfasi('ekle', ekle));
    var blob = new Blob([CksXlsx.olustur(sayfalar)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'CKS-' + d.yil + '-beyan.xlsx';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function ayarKaydet(dugme) {
    var ayar = {};
    kap.querySelectorAll('[data-ayar]').forEach(function (i) { ayar[i.getAttribute('data-ayar')] = i.value.trim() || null; });
    dugme.disabled = true;
    TarlaVeri.cksAyarKaydet(ayar).then(function () {
      return TarlaVeri.cksAyarGetir();
    }).then(function (yeni) {
      d.ayar = yeni || ayar;
      Arayuz.toastGoster('Bilgiler kaydedildi.');
      ciz();
    }).catch(function () {
      Arayuz.toastGoster('Kaydedilemedi, internetini kontrol et.', 'hata');
    }).then(function () { dugme.disabled = false; });
  }

  function beyanKaydet(dugme) {
    Arayuz.onayAc(d.yil + ' beyanı kaydedilsin mi? Gelecek sezonun dilekçeleri bu listeyle karşılaştırılır.', function () {
      dugme.disabled = true;
      TarlaVeri.cksBeyanKaydet(d.yil).then(function (n) {
        Arayuz.toastGoster(d.yil + ' beyanı kaydedildi (' + n + ' parsel).');
      }).catch(function () {
        Arayuz.toastGoster('Beyan kaydedilemedi, internetini kontrol et.', 'hata');
      }).then(function () { dugme.disabled = false; });
    });
  }

  function tikla(e) {
    var h = e.target.closest('[data-cks-is]');
    if (!h || !d.satirlar) return;
    var is = h.getAttribute('data-cks-is');
    var b = bolumler(d.satirlar);
    if (is === 'excel') excelIndir(b);
    else if (is === 'beyan-yazdir') yazdir(C.beyanHtml(b.beyan, d.ayar, d.yil), true);
    else if (is === 'dilekce-cikar' || is === 'dilekce-ekle') {
      var tur = is.slice(8);
      var liste = secililer(tur, tur === 'cikar' ? b.cikar : b.ekle);
      if (!liste.length) { Arayuz.toastGoster('Dilekçeye girecek satır seçili değil.'); return; }
      yazdir(C.dilekceHtml(tur, liste, d.ayar, d.yil, b.oncekiYil, d.aciklama[tur], bugunStr()), false);
    } else if (is === 'ayar') ayarKaydet(h);
    else if (is === 'kaydet') beyanKaydet(h);
  }

  function degisti(e) {
    var el = e.target;
    if (el.hasAttribute('data-sec')) d.secim[el.getAttribute('data-sec')][el.value] = el.checked;
    else if (el.getAttribute('data-cks') === 'yil') { d.yil = Number(el.value); yukle(); }
  }

  function ac(yeniKap) {
    if (d.yil === null) d.yil = buSezon();
    kap = yeniKap;
    var bu = buSezon();
    kap.innerHTML = '<div class="cks"><div class="cks-ust"><label class="cks-etiket">Sezon<select class="tc-girdi" data-cks="yil">' +
      [bu - 1, bu, bu + 1].map(function (y) {
        return '<option value="' + y + '"' + (y === d.yil ? ' selected' : '') + '>' + y + ' beyanı</option>';
      }).join('') + '</select></label></div><div data-cks="icerik"></div></div>';
    var kok = kap.querySelector('.cks');
    kok.addEventListener('click', tikla);
    kok.addEventListener('change', degisti);
    kok.addEventListener('input', function (e) {
      var tur = e.target.getAttribute('data-aciklama');
      if (tur) d.aciklama[tur] = e.target.value;
    });
    yukle();
  }

  return { ac: ac, bolumler: bolumler, yazdir: yazdir };
})();
