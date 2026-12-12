// Yoneticinin "Makineler" ekrani: makine kartlari, saat, bakim plani, bakim
// defteri ve servisler (docs/features/12-machinery.md). Gerektiginde yuklenir,
// sofor paketinde yoktur; hicbir sey cihaza yazilmaz.

var YoneticiMakineler = (function () {
  var ekran = null;
  var veri = null; // son makine_listesi yaniti
  var gorunum = 0; // ekran degistiyse gec gelen yanit yok sayilir
  var sekme = ''; // 'bakim' | 'makine' | 'servis'; bos: acil varsa Bakim
  var sonraAcik = false; // "Daha sonra" grubu

  // ---- Kucuk DOM yardimcilari ----

  function yeni(etiket, sinif, metin) {
    var o = document.createElement(etiket);
    if (sinif) o.className = sinif;
    if (metin !== undefined && metin !== null && metin !== '') o.textContent = metin;
    return o;
  }

  function ekle(kap, etiket, sinif, metin) {
    return kap.appendChild(yeni(etiket, sinif, metin));
  }

  function dugme(kap, sinif, metin, tiklaninca) {
    var b = ekle(kap, 'button', 'buton ' + sinif, metin);
    b.type = 'button';
    b.addEventListener('click', tiklaninca);
    return b;
  }

  function alan(kap, etiket, tip, deger) {
    var l = ekle(kap, 'label', 'ayar-etiket', etiket);
    var g = ekle(l, tip === 'textarea' ? 'textarea' : 'input', 'ayar-girdi');
    if (tip !== 'textarea') g.type = tip === 'sayi' ? 'text' : tip;
    if (tip === 'sayi') g.inputMode = 'decimal';
    g.value = deger === undefined || deger === null ? '' : String(deger);
    g.etiketi = l;
    return g;
  }

  // secenekler: [deger] ya da [[deger, gorunen]]
  function secim(kap, etiket, secenekler, deger) {
    var l = ekle(kap, 'label', 'ayar-etiket', etiket);
    var s = ekle(l, 'select', 'ayar-girdi');
    secenekler.forEach(function (x) {
      var cift = Array.isArray(x) ? x : [x, x];
      var o = ekle(s, 'option', '', cift[1]);
      o.value = cift[0];
    });
    s.value = deger;
    return s;
  }

  // Uygulama kabugunda acildiysa (ac(kap)) liste sayfasinin geri dugmesi ve
  // basligi kabuktadir; alt sayfalar kendi "← Geri"sini tutar.
  var kabukta = false;
  var suankiGeri = null;

  function sayfa(baslik, geri) {
    gorunum++;
    suankiGeri = geri;
    ekran.innerHTML = '';
    ekran.classList.remove('gizli');
    ekran.scrollTop = 0;
    if (!(kabukta && geri === kapat)) {
      dugme(ekran, 'buton-ikincil ayar-geri', '← Geri', geri);
      ekle(ekran, 'h2', 'sofor-giris-baslik', baslik);
    }
    return ekle(ekran, 'div', 'makine-govde');
  }

  // Telefonun geri tusu: alt sayfadaysa bir ust sayfaya doner (true);
  // liste sayfasindaysa kabuga birakir (false).
  function geri() {
    if (!suankiGeri || suankiGeri === kapat) return false;
    suankiGeri();
    return true;
  }

  function kapat() {
    gorunum++;
    ekran.classList.add('gizli');
    ekran.innerHTML = '';
  }

  // Okuma yanitlari bellekte tutulur: ekran bir daha acilinca son sonuc
  // hemen gosterilir, yenisi arkada gelir (sunucu ~5 sn yanit veriyor,
  // docs/features/06 "Speed"). Her yazma eylemi onbellegi temizler.
  var onbellek = {};

  function yaz(eylem, params) {
    return Api.post(eylem, params).then(function (yanit) {
      onbellek = {};
      return yanit;
    }, function (hata) {
      onbellek = {};
      throw hata;
    });
  }

  // Veriyi ceker; basarisizsa mesaj ve "Tekrar dene". Onbellekte varsa once
  // onu cizer; arkadan gelen yanit farkliysa yerinde yeniler.
  function yukle(govde, eylem, params, hataMesaji, ciz, formMu) {
    var benim = gorunum;
    var anahtar = eylem + '|' + JSON.stringify(params || {});
    // Form acilirken eski sonuc gosterilmez: yazarken ekran degismesin.
    var eski = formMu ? null : onbellek[anahtar];
    govde.innerHTML = '';
    if (eski) ciz(eski.yanit);
    else ekle(govde, 'p', 'ayar-mesaj', 'Yükleniyor…');
    Api.get(eylem, params).then(function (yanit) {
      if (benim !== gorunum) return;
      if (!yanit.ok) throw new Error('yanit');
      var ham = JSON.stringify(yanit);
      onbellek[anahtar] = { yanit: yanit, ham: ham };
      if (eski && eski.ham === ham) return; // degismedi, ekrana dokunma
      var konum = ekran.scrollTop;
      govde.innerHTML = '';
      ciz(yanit);
      if (eski) ekran.scrollTop = konum;
    }).catch(function () {
      if (benim !== gorunum || eski) return; // eski sonuc ekranda kalir
      govde.innerHTML = '';
      ekle(govde, 'p', 'ayar-mesaj', hataMesaji);
      dugme(govde, 'buton-ikincil', 'Tekrar dene', function () { yukle(govde, eylem, params, hataMesaji, ciz); });
    });
  }

  // Formun Kaydet dugmesi. Ayni form acikken tekrar denemeler ayni islem
  // kimligiyle gider; sunucu ikinci kez yazmaz.
  function kaydetDugmesi(kap, eylem, topla, tamam) {
    var islemId = Kuyruk.uuid();
    var benim = gorunum;
    var buton = dugme(kap, 'buton-birincil', 'Kaydet', function () { gonder({}); });
    var mesaj = ekle(kap, 'p', 'ayar-mesaj');

    function gonder(ek) {
      var params = Object.assign(topla(), { istemci_islem_id: islemId }, ek);
      buton.disabled = true;
      mesaj.textContent = 'Kaydediliyor…';
      yaz(eylem, params).then(function (yanit) {
        if (benim !== gorunum) return;
        buton.disabled = false;
        if (yanit.ok) {
          if (yanit.tekrar) Arayuz.toastGoster('Bu kayıt daha önce alınmış, listeden kontrol et.', 'bilgi');
          tamam(yanit);
          return;
        }
        mesaj.textContent = MakineYardimci.hataMetni(yanit.hata);
        if (yanit.hata === 'saat_sicrama') {
          mesaj.textContent = '';
          Arayuz.onayAc('Son okumadan bu yana çok saat geçmiş görünüyor. Yine de kaydedilsin mi?', function () {
            islemId = Kuyruk.uuid();
            gonder({ emin: true, istemci_islem_id: islemId });
          });
        }
      }).catch(function () {
        if (benim !== gorunum) return;
        buton.disabled = false;
        mesaj.textContent = MakineYardimci.hataMetni('');
      });
    }
  }

  // Listedeki tek dokunusluk islemler (onayla, gecersiz say).
  function tekIslem(buton, eylem, params, tamam) {
    var benim = gorunum;
    buton.disabled = true;
    yaz(eylem, Object.assign({ istemci_islem_id: Kuyruk.uuid() }, params)).then(function (yanit) {
      if (!yanit.ok) throw new Error('yanit');
      if (benim === gorunum) tamam();
    }).catch(function () {
      buton.disabled = false;
      Arayuz.toastGoster('İşlem yapılamadı. İnternet bağlantını kontrol et.', 'hata');
    });
  }

  // ---- Fotograf, ruhsat ve kilavuz ----

  var FOTO_KENAR = 320;
  var FOTO_MAX_UZUNLUK = 40000; // sunucudaki sinirla ayni
  var RUHSAT_KENAR = 2000; // yazilar okunsun
  var PDF_MAX_BAYT = 5000000;
  var KILAVUZ_MAX_BAYT = 20000000;

  // En-boy orani korunur; uzunluk siniri varsa kalite dusurulur.
  function gorselKucult(dosya, enKenar, enUzunluk) {
    return new Promise(function (coz, reddet) {
      var adres = URL.createObjectURL(dosya);
      var gorsel = new Image();
      gorsel.onload = function () {
        var oran = Math.min(1, enKenar / Math.max(gorsel.naturalWidth, gorsel.naturalHeight));
        var tuval = document.createElement('canvas');
        tuval.width = Math.round(gorsel.naturalWidth * oran);
        tuval.height = Math.round(gorsel.naturalHeight * oran);
        var c = tuval.getContext('2d');
        c.fillStyle = '#fff';
        c.fillRect(0, 0, tuval.width, tuval.height);
        c.drawImage(gorsel, 0, 0, tuval.width, tuval.height);
        URL.revokeObjectURL(adres);
        var kalite = 0.85;
        var veriAdresi = tuval.toDataURL('image/jpeg', kalite);
        while (enUzunluk && veriAdresi.length > enUzunluk && kalite > 0.4) {
          kalite -= 0.15;
          veriAdresi = tuval.toDataURL('image/jpeg', kalite);
        }
        coz(veriAdresi);
      };
      gorsel.onerror = function () {
        URL.revokeObjectURL(adres);
        reddet(new Error('dosya_gecersiz'));
      };
      gorsel.src = adres;
    });
  }

  function ruhsatOku(dosya, enBayt, buyukHata) {
    if (dosya.type !== 'application/pdf') return gorselKucult(dosya, RUHSAT_KENAR);
    if (dosya.size > (enBayt || PDF_MAX_BAYT)) return Promise.reject(new Error(buyukHata || 'dosya_buyuk'));
    return new Promise(function (coz, reddet) {
      var okuyucu = new FileReader();
      okuyucu.onload = function () { coz(okuyucu.result); };
      okuyucu.onerror = function () { reddet(new Error('dosya_gecersiz')); };
      okuyucu.readAsDataURL(dosya);
    });
  }

  // Dosya sectiren dugme: secilen dosya hazirlanip hemen yuklenir.
  function yuklemeDugmesi(kap, metin, kabul, eylem, alanAdi, makineId, hazirla, tamam, adAlani) {
    var benim = gorunum;
    var girdi = ekle(kap, 'input', 'gizli');
    girdi.type = 'file';
    girdi.accept = kabul;
    var buton = dugme(kap, 'buton-ikincil', metin, function () { girdi.click(); });
    var mesaj = ekle(kap, 'p', 'ayar-mesaj');
    girdi.addEventListener('change', function () {
      var dosya = girdi.files && girdi.files[0];
      if (!dosya) return;
      girdi.value = '';
      buton.disabled = true;
      mesaj.textContent = 'Yükleniyor…';
      hazirla(dosya).then(function (veriAdresi) {
        var params = { makine_id: makineId, istemci_islem_id: Kuyruk.uuid() };
        params[alanAdi] = veriAdresi;
        if (adAlani) params[adAlani] = dosya.name;
        return yaz(eylem, params);
      }).then(function (yanit) {
        if (!yanit.ok) throw new Error(yanit.hata);
        if (benim === gorunum) tamam();
      }).catch(function (hata) {
        buton.disabled = false;
        mesaj.textContent = MakineYardimci.hataMetni(hata.message);
      });
    });
  }

  function kaldirDugmesi(kap, metin, soru, eylem, params, tazele) {
    var b = dugme(kap, 'buton-tehlike', metin, function () {
      Arayuz.onayAc(soru, function () { tekIslem(b, eylem, params, tazele); });
    });
  }

  function gorselEkle(kap, sinif, src) {
    var g = ekle(kap, 'img', sinif);
    g.src = src;
    g.alt = '';
  }

  function fotoAlani(kart, m, tazele) {
    if (m.foto) gorselEkle(kart, 'makine-foto', m.foto);
    yuklemeDugmesi(kart, m.foto ? 'Fotoğrafı değiştir' : 'Fotoğraf ekle', 'image/*', 'makine_foto', 'foto', m.makine_id,
      function (dosya) { return gorselKucult(dosya, FOTO_KENAR, FOTO_MAX_UZUNLUK); }, tazele);
    if (m.foto) {
      kaldirDugmesi(kart, 'Fotoğrafı kaldır', 'Fotoğraf kaldırılsın mı?', 'makine_foto', { makine_id: m.makine_id, foto: '' }, tazele);
    }
  }

  function baglanti(kap, metin, adres) {
    var a = ekle(kap, 'a', 'sofor-telefon', metin);
    a.href = adres;
    a.target = '_blank';
    a.rel = 'noopener';
  }

  function ruhsatBolumu(govde, m, tazele) {
    if (m.tur === 'Ekipman' && !m.ruhsat_dosya_id) return;
    var b = bolum(govde, 'Ruhsat');
    if (m.ruhsat_dosya_id) baglanti(b, 'Ruhsatı aç', MakineYardimci.kitapcikUrl(m.ruhsat_dosya_id));
    else ekle(b, 'p', 'ayar-not', 'Ruhsatın fotoğrafını ya da PDF’ini ekle.');
    yuklemeDugmesi(b, m.ruhsat_dosya_id ? 'Ruhsatı değiştir' : 'Ruhsat ekle', 'image/*,application/pdf',
      'makine_ruhsat', 'dosya', m.makine_id, function (dosya) { return ruhsatOku(dosya); }, tazele);
    if (m.ruhsat_dosya_id) {
      kaldirDugmesi(b, 'Ruhsatı kaldır', 'Ruhsat bu makineden kaldırılsın mı? Dosya Drive’da kalır.',
        'makine_ruhsat', { makine_id: m.makine_id, dosya: '' }, tazele);
    }
  }

  function kilavuzBolumu(govde, y, tazele) {
    var m = y.makine;
    var liste = y.kilavuzlar || [];
    var b = bolum(govde, 'Kılavuzlar');
    if (m.kitapcik_dosya_id) baglanti(b, 'Kitapçığı aç', MakineYardimci.kitapcikUrl(m.kitapcik_dosya_id));
    else if (!liste.length) ekle(b, 'p', 'ayar-not', 'Kullanım ve bakım kılavuzunu PDF olarak ekle.');
    liste.forEach(function (k) {
      var s = ekle(b, 'div', 'makine-satir');
      baglanti(s, k.ad, MakineYardimci.kitapcikUrl(k.dosya_id));
      kaldirDugmesi(s, 'Kaldır', 'Bu kılavuz makineden kaldırılsın mı? Dosya Drive’da kalır.',
        'makine_kilavuz', { makine_id: m.makine_id, belge_id: k.belge_id }, tazele);
    });
    yuklemeDugmesi(b, 'Kılavuz ekle', 'application/pdf,image/*', 'makine_kilavuz', 'dosya', m.makine_id,
      function (dosya) { return ruhsatOku(dosya, KILAVUZ_MAX_BAYT, 'kilavuz_buyuk'); }, tazele, 'dosya_adi');
  }

  // ---- Liste ----

  function listeAc() {
    var govde = sayfa('Makineler', kapat);
    yukle(govde, 'makine_listesi', undefined, 'Makineler yüklenemedi. İnternet bağlantını kontrol et.', function (yanit) {
      veri = yanit;
      listeCiz(govde);
    });
  }

  function acilSayisi() {
    return (veri.yaklasanlar || []).filter(function (x) { return x.durum === 'geldi' || x.durum === 'yaklasiyor'; }).length;
  }

  // Ust cubuktaki kirmizi sayi.
  function rozet(sayi) {
    var buton = document.getElementById('makineler-buton');
    if (!buton) return;
    if (sayi) buton.setAttribute('data-sayi', sayi);
    else buton.removeAttribute('data-sayi');
  }

  function listeCiz(govde) {
    govde.innerHTML = '';
    var acil = acilSayisi();
    rozet(acil);
    var secili = sekme || (acil ? 'bakim' : 'makine');
    var sekmeler = ekle(govde, 'div', 'buton-grup makine-sekmeler');
    [['bakim', acil ? 'Bakım (' + acil + ')' : 'Bakım'], ['makine', 'Makineler'], ['servis', 'Servisler']].forEach(function (x) {
      dugme(sekmeler, x[0] === secili ? 'buton-birincil' : 'buton-ikincil', x[1], function () {
        sekme = x[0];
        listeCiz(govde);
      });
    });
    if (secili === 'bakim') bakimCiz(govde);
    else if (secili === 'servis') servisCiz(govde);
    else makineCiz(govde);
  }

  function makineCiz(govde) {
    dugme(govde, 'buton-birincil', 'Makine ekle', function () { makineFormu(null); });
    var gruplar = MakineYardimci.gruplar(veri.makineler);
    if (!gruplar.length) ekle(govde, 'p', 'ayar-mesaj', 'Henüz makine yok. “Makine ekle” ile başla.');
    gruplar.forEach(function (g) {
      ekle(govde, 'h3', 'makine-grup', g.baslik);
      g.makineler.forEach(function (m) { listeSatiri(govde, m); });
    });
  }

  // ---- Bakim sekmesi: her satir yapilacak bir is ----

  var ROZET_SINIFI = { geldi: 'renk-yapilacak', yaklasiyor: 'renk-devam', sonra: 'renk-soluk', bilinmiyor: 'renk-soluk' };

  function bakimCiz(govde) {
    var isler = veri.yaklasanlar || [];
    var grup = function (durum) { return isler.filter(function (x) { return x.durum === durum; }); };
    if (!acilSayisi()) ekle(govde, 'p', 'ayar-mesaj', 'Şimdi ya da yakında yapılacak bir şey yok.');
    var ciz = function (baslik, liste) {
      if (!liste.length) return;
      if (baslik) ekle(govde, 'h3', 'makine-grup', baslik);
      liste.forEach(function (x) { isSatiri(govde, x); });
    };
    ciz('Şimdi yapılmalı', grup('geldi'));
    ciz('Yakında', grup('yaklasiyor'));
    var sonra = grup('sonra');
    if (sonra.length) {
      dugme(govde, 'buton-ikincil', 'Daha sonra (' + sonra.length + ') ' + (sonraAcik ? '▾' : '▸'), function () {
        sonraAcik = !sonraAcik;
        listeCiz(govde);
      });
      if (sonraAcik) ciz('', sonra);
    }
    ciz('Bilgi eksik', grup('bilinmiyor'));
    ekle(govde, 'p', 'ayar-not', 'Burada bakım planındaki işler ile muayene, sigorta ve garanti tarihleri görünür.');
  }

  function isBasligi(x) {
    if (x.tur === 'muayene') return 'Muayene yaptırılacak';
    if (x.tur === 'sigorta') return 'Sigorta yenilenecek';
    if (x.tur === 'garanti') return x.durum === 'sonra' ? 'Garanti' : 'Garanti bitiyor';
    return x.ad;
  }

  function isSatiri(govde, x) {
    var m = veri.makineler.filter(function (y) { return y.makine_id === x.makine_id; })[0];
    if (!m) return;
    var kart = ekle(govde, 'section', 'ayar-bolum makine-is');
    var bilgi = satirIskeleti(kart, m);
    ekle(bilgi, 'span', 'makine-oge-ad', isBasligi(x));
    ekle(bilgi, 'span', 'makine-oge-model', m.ad);
    var neden = MakineYardimci.kalanStr(x);
    if (x.bitis) neden += ' (' + Arayuz.tarihStr(x.bitis) + ')';
    if (x.durum === 'bilinmiyor') ekle(bilgi, 'span', 'makine-oge-model', neden);
    else ekle(ekle(bilgi, 'span', 'makine-alt'), 'span', 'durum-etiket ' + ROZET_SINIFI[x.durum], neden);
    var aralik = x.tur === 'bakim' ? MakineYardimci.planAraligiStr(x) : '';
    if (aralik) ekle(bilgi, 'span', 'makine-oge-model', aralik);
    var oncelikli = x.durum === 'geldi' ? 'buton-birincil' : 'buton-ikincil';
    if (x.tur === 'bakim') {
      dugme(kart, oncelikli, x.durum === 'bilinmiyor' ? 'Son bakımı gir' : 'Yapıldı, kaydet', function () { bakimKaydet(x); });
    } else if (x.tur === 'sigorta' || x.tur === 'muayene') {
      dugme(kart, oncelikli, 'Yeni tarihi gir', function () { tarihGir(x.makine_id); });
    }
    if (x.anlatim) dugme(kart, 'buton-ikincil', 'Nasıl yapılır?', function () { anlatimAc(x.plan_id, listeAc); });
  }

  // ---- "Nasil yapilir?" ----

  function anlatimAc(planId, donus) {
    var govde = sayfa('Nasıl yapılır?', donus);
    yukle(govde, 'bakim_anlatim', { plan_id: planId }, 'Anlatım yüklenemedi. İnternet bağlantını kontrol et.', function (y) {
      ekle(govde, 'p', 'makine-oge-ad', y.bakim_adi);
      var madde = function (baslik, satirlar, etiket) {
        if (!satirlar.length) return;
        var b = ekle(govde, 'section', 'ayar-bolum');
        ekle(b, 'h3', 'makine-grup', baslik);
        var liste = ekle(b, etiket, 'makine-anlatim');
        satirlar.forEach(function (s) { ekle(liste, 'li', '', s); });
      };
      madde('Gerekenler', y.gerekenler, 'ul');
      madde('Adımlar', y.adimlar, 'ol');
      madde('Dikkat', y.dikkat, 'ul');
      y.resimler.forEach(function (baslik, no) { sekilEkle(govde, planId, no, baslik); });
      if (y.sayfalar) ekle(govde, 'p', 'ayar-not', 'Kaynak: ' + y.sayfalar);
    });
  }

  // Resimler tek tek gelir; biri yuklenemezse yazilar okunmaya devam eder.
  function sekilEkle(govde, planId, no, baslik) {
    var kutu = ekle(govde, 'section', 'ayar-bolum');
    ekle(kutu, 'p', '', baslik);
    var durum = ekle(kutu, 'p', 'ayar-not', 'Resim yükleniyor…');
    Api.get('bakim_resim', { plan_id: planId, no: no }).then(function (y) {
      if (!y.ok) throw new Error('yanit');
      durum.textContent = '';
      var img = ekle(kutu, 'img', 'makine-sekil');
      img.alt = baslik;
      img.src = y.veri;
    }).catch(function () {
      durum.textContent = 'Resim yüklenemedi.';
    });
  }

  function kartiGetir(makineId, tamam) {
    sekme = 'bakim';
    var govde = sayfa('Makine', listeAc);
    yukle(govde, 'makine_detay', { makine_id: makineId }, 'Makine yüklenemedi. İnternet bağlantını kontrol et.', tamam, true);
  }

  // Bakim formu o madde isaretli acilir; kaydedince listeye donulur.
  function bakimKaydet(x) {
    kartiGetir(x.makine_id, function (y) { bakimFormu(y, x.plan_id, listeAc); });
  }

  function tarihGir(makineId) {
    kartiGetir(makineId, function (y) { makineFormu(y.makine); });
  }

  // Dokunulunca makinenin kartini acan satir; solda fotograf, sagda bilgi alani.
  function satirIskeleti(govde, m) {
    var satirDugmesi = ekle(govde, 'button', 'makine-oge');
    satirDugmesi.type = 'button';
    satirDugmesi.addEventListener('click', function () { detayAc(m.makine_id); });
    if (m.foto) gorselEkle(satirDugmesi, 'makine-avatar', m.foto);
    else ekle(satirDugmesi, 'span', 'makine-avatar', String(m.ad).charAt(0).toLocaleUpperCase('tr'));
    return ekle(satirDugmesi, 'span', 'makine-oge-bilgi');
  }

  function durumRozeti(kap, durum) {
    var e = MakineYardimci.durumEtiketi(durum);
    ekle(kap, 'span', 'durum-etiket ' + e.sinif, e.metin);
  }

  // Rehber gibi sik liste: solda profil fotografi (yoksa bas harf), sagda bilgiler.
  function listeSatiri(govde, m) {
    var bilgi = satirIskeleti(govde, m);
    ekle(bilgi, 'span', 'makine-oge-ad', m.ad);
    var model = [m.marka, m.model].filter(Boolean).join(' ') || m.ekipman_turu;
    if (model) ekle(bilgi, 'span', 'makine-oge-model', model);
    var alt = ekle(bilgi, 'span', 'makine-alt');
    durumRozeti(alt, m.durum);
    if (m.sayac === 'saat') {
      ekle(alt, 'span', '', [MakineYardimci.saatStr(m.son_saat), MakineYardimci.tahminStr(m.tahmini_saat)].filter(Boolean).join(' · '));
    }
  }

  // ---- Makine formu ----

  var SAYAC_SECENEKLERI = [['saat', 'Motor saati'], ['dekar', 'Dekar'], ['yok', 'Takip yok']];
  var VARSAYILAN_SAYAC = { 'Traktör': 'saat', 'Römork': 'yok', 'Ekipman': 'dekar' };

  function makineFormu(m) {
    var geri = m ? function () { detayAc(m.makine_id); } : listeAc;
    var govde = sayfa(m ? 'Makineyi düzenle' : 'Makine ekle', geri);
    var f = ekle(govde, 'section', 'ayar-bolum');
    var v = m || { tur: 'Traktör', sayac: 'saat', durum: 'Çalışıyor' };

    var ad = alan(f, 'Ad', 'text', v.ad);
    var tur = secim(f, 'Tür', ['Traktör', 'Römork', 'Ekipman'], v.tur);
    var ekipmanTuru = alan(f, 'Ekipman türü', 'text', v.ekipman_turu);
    ekipmanTuru.setAttribute('list', 'ekipman-turleri');
    var liste = ekle(f, 'datalist');
    liste.id = 'ekipman-turleri';
    ((veri && veri.ekipman_turleri) || []).forEach(function (x) { ekle(liste, 'option').value = x; });
    var sayac = secim(f, 'Bakım takibi', SAYAC_SECENEKLERI, v.sayac);
    var marka = alan(f, 'Marka', 'text', v.marka);
    var model = alan(f, 'Model', 'text', v.model);
    var modelYili = alan(f, 'Model yılı', 'sayi', v.model_yili);
    var alimYili = alan(f, 'Satın alma yılı', 'sayi', v.satin_alma_yili);
    var ilkSaat = m ? null : alan(f, 'Şu anki saat', 'sayi', '');
    var seriNo = alan(f, 'Seri no', 'text', v.seri_no);
    var plaka = alan(f, 'Plaka', 'text', v.plaka);
    var durum = secim(f, 'Durum', ['Çalışıyor', 'Arızalı', 'Serviste', 'Satıldı'], v.durum);
    var servis = secim(f, 'Servis', [['', 'Yok']].concat(((veri && veri.servisler) || []).map(function (s) {
      return [s.servis_id, s.ad];
    })), v.servis_id || '');
    var parca = alan(f, 'Yedek parça kodları', 'textarea', v.parca_kodlari);
    var muayene = alan(f, 'Muayene geçerlilik tarihi', 'date', v.muayene_bitis);
    var sigorta = alan(f, 'Sigorta bitişi', 'date', v.sigorta_bitis);
    var garanti = alan(f, 'Garanti bitişi', 'date', v.garanti_bitis);
    var kitapcik = alan(f, 'Kitapçık (Drive bağlantısı)', 'text', v.kitapcik_dosya_id);
    var not = alan(f, 'Not', 'textarea', v.ic_not);

    function turuUygula() {
      ekipmanTuru.etiketi.classList[tur.value === 'Ekipman' ? 'remove' : 'add']('gizli');
      muayene.etiketi.classList[tur.value === 'Ekipman' ? 'add' : 'remove']('gizli');
      if (ilkSaat) ilkSaat.etiketi.classList[sayac.value === 'saat' ? 'remove' : 'add']('gizli');
    }
    tur.addEventListener('change', function () {
      sayac.value = VARSAYILAN_SAYAC[tur.value];
      turuUygula();
    });
    sayac.addEventListener('change', turuUygula);
    turuUygula();

    kaydetDugmesi(f, 'makine_kaydet', function () {
      var p = {
        ad: ad.value, tur: tur.value, ekipman_turu: ekipmanTuru.value, sayac: sayac.value,
        marka: marka.value, model: model.value, model_yili: modelYili.value, satin_alma_yili: alimYili.value,
        seri_no: seriNo.value, plaka: plaka.value, durum: durum.value, servis_id: servis.value,
        parca_kodlari: parca.value, muayene_bitis: tur.value === 'Ekipman' ? '' : muayene.value, sigorta_bitis: sigorta.value, garanti_bitis: garanti.value,
        kitapcik: kitapcik.value, ic_not: not.value
      };
      if (m) p.makine_id = m.makine_id;
      else p.ilk_saat = ilkSaat.value;
      return p;
    }, m ? geri : function (yanit) {
      if (yanit.makine_id) detayAc(yanit.makine_id);
      else listeAc();
    });
  }

  // ---- Detay ----

  function detayAc(makineId) {
    var govde = sayfa('Makine', listeAc);
    yukle(govde, 'makine_detay', { makine_id: makineId }, 'Makine yüklenemedi. İnternet bağlantını kontrol et.', function (y) {
      detayCiz(govde, y);
    });
  }

  // Karttaki bir islemden sonra: eski icerik durur, yeni veri gelince yerinde
  // degisir ve kaydirma yeri korunur. Veri alinamazsa sayfa bastan acilir.
  function detayTazele(govde, makineId) {
    var benim = gorunum;
    Api.get('makine_detay', { makine_id: makineId }).then(function (y) {
      if (benim !== gorunum) return;
      if (!y.ok) throw new Error('yanit');
      onbellek['makine_detay|' + JSON.stringify({ makine_id: makineId })] = { yanit: y, ham: JSON.stringify(y) };
      var konum = ekran.scrollTop;
      govde.innerHTML = '';
      detayCiz(govde, y);
      ekran.scrollTop = konum;
    }).catch(function () {
      if (benim === gorunum) detayAc(makineId);
    });
  }

  function satir(kap, etiket, deger) {
    if (deger === '' || deger === undefined || deger === null) return;
    ekle(kap, 'p', 'makine-bilgi', etiket + ': ' + deger);
  }

  function bolum(govde, baslik, dugmeMetni, tiklaninca) {
    var b = ekle(govde, 'section', 'ayar-bolum');
    ekle(b, 'h3', '', baslik);
    if (dugmeMetni) dugme(b, 'buton-ikincil', dugmeMetni, tiklaninca);
    return b;
  }

  function detayCiz(govde, y) {
    var m = y.makine;
    var tazele = function () { detayTazele(govde, m.makine_id); };
    var kart = ekle(govde, 'section', 'ayar-bolum');
    ekle(kart, 'h3', '', m.ad);
    fotoAlani(kart, m, tazele);
    durumRozeti(ekle(kart, 'div', 'makine-alt'), m.durum);
    satir(kart, 'Tür', [m.tur, m.ekipman_turu].filter(Boolean).join(' · '));
    satir(kart, 'Marka / model', [m.marka, m.model].filter(Boolean).join(' '));
    satir(kart, 'Model yılı', m.model_yili);
    satir(kart, 'Satın alma yılı', m.satin_alma_yili);
    satir(kart, 'Seri no', m.seri_no);
    satir(kart, 'Plaka', m.plaka);
    var servis = ((veri && veri.servisler) || []).filter(function (s) { return s.servis_id === m.servis_id; })[0];
    if (servis) {
      satir(kart, 'Servis', servis.ad);
      telefonBaglantisi(kart, servis.telefon);
    }
    satir(kart, 'Yedek parça', m.parca_kodlari);
    if (m.muayene_bitis) satir(kart, 'Muayene geçerlilik tarihi', Arayuz.tarihStr(m.muayene_bitis));
    if (m.sigorta_bitis) satir(kart, 'Sigorta bitişi', Arayuz.tarihStr(m.sigorta_bitis));
    if (m.garanti_bitis) satir(kart, 'Garanti bitişi', Arayuz.tarihStr(m.garanti_bitis));
    satir(kart, 'Not', m.ic_not);
    dugme(kart, 'buton-ikincil', 'Düzenle', function () { makineFormu(m); });

    ruhsatBolumu(govde, m, tazele);
    kilavuzBolumu(govde, y, tazele);
    if (m.sayac === 'saat') saatBolumu(govde, y, tazele);
    planBolumu(govde, y, tazele);
    defterBolumu(govde, y, tazele);
  }

  function gecersizDugmesi(kap, soru, eylem, params, tazele) {
    var b = dugme(kap, 'buton-tehlike', 'Geçersiz say', function () {
      Arayuz.onayAc(soru, function () { tekIslem(b, eylem, params, tazele); });
    });
  }

  function saatBolumu(govde, y, tazele) {
    var b = bolum(govde, 'Saat geçmişi', 'Saat gir', function () { saatFormu(y.makine); });
    if (!y.okumalar.length) ekle(b, 'p', 'ayar-not', 'Henüz saat girilmemiş.');
    if (y.tahmini_saat) ekle(b, 'p', 'ayar-not', 'Yapılan işlere göre şu an ' + MakineYardimci.tahminStr(y.tahmini_saat) + '.');
    y.okumalar.forEach(function (o) {
      var s = ekle(b, 'div', 'makine-satir' + (o.gecersiz ? ' gecersiz' : ''));
      ekle(s, 'span', '', Arayuz.tarihStr(o.zaman.slice(0, 10)) + ' · ' + MakineYardimci.saatStr(o.saat) + ' · ' + o.giren);
      if (o.gecersiz) ekle(s, 'span', 'ayar-not', 'geçersiz');
      else gecersizDugmesi(s, 'Bu okuma hesaplardan çıkarılsın mı?', 'saat_gecersiz', { okuma_id: o.okuma_id }, tazele);
    });
  }

  function planBolumu(govde, y, tazele) {
    var b = bolum(govde, 'Bakım planı', 'Bakım maddesi ekle', function () { planFormu(y.makine, null); });
    if (!y.planlar.length) ekle(b, 'p', 'ayar-not', 'Bakım planı yok. Kitapçıktaki bakım tablosundan madde ekle.');
    y.planlar.forEach(function (p) {
      var s = ekle(b, 'div', 'makine-satir' + (p.aktif ? '' : ' gecersiz'));
      ekle(s, 'strong', '', p.bakim_adi);
      ekle(s, 'span', '', MakineYardimci.planAraligiStr(p));
      ekle(s, 'span', 'ayar-not', 'Kaynak: ' + p.kaynak);
      if (!p.aktif) ekle(s, 'span', 'ayar-not', 'Kullanılmıyor');
      if (!p.onayli) {
        ekle(s, 'span', 'durum-etiket renk-devam', 'Onay bekliyor');
        var onay = dugme(s, 'buton-birincil', 'Onayla', function () {
          tekIslem(onay, 'bakim_plani_kaydet', { plan_id: p.plan_id, onayla: true }, tazele);
        });
      }
      if (p.anlatim) {
        dugme(s, 'buton-ikincil', 'Nasıl yapılır?', function () {
          anlatimAc(p.plan_id, function () { detayAc(y.makine.makine_id); });
        });
      }
      dugme(s, 'buton-ikincil', 'Maddeyi düzenle', function () { planFormu(y.makine, p); });
    });
  }

  function defterBolumu(govde, y, tazele) {
    var b = bolum(govde, 'Bakım defteri', 'Bakım gir', function () { bakimFormu(y); });
    if (!y.kayitlar.length) ekle(b, 'p', 'ayar-not', 'Bakım kaydı yok.');
    var adlar = {};
    y.planlar.forEach(function (p) { adlar[p.plan_id] = p.bakim_adi; });
    y.kayitlar.forEach(function (k) {
      var s = ekle(b, 'div', 'makine-satir' + (k.gecersiz ? ' gecersiz' : ''));
      var ust = [Arayuz.tarihStr(k.tarih)];
      if (k.saat !== '') ust.push(MakineYardimci.saatStr(k.saat));
      ekle(s, 'strong', '', ust.join(' · '));
      var maddeler = k.plan_idler.map(function (id) { return adlar[id] || id; }).join(', ');
      if (maddeler) ekle(s, 'span', '', maddeler);
      if (k.yapilanlar) ekle(s, 'span', '', k.yapilanlar);
      if (k.not) ekle(s, 'span', '', 'Not: ' + k.not);
      ekle(s, 'span', 'ayar-not', k.yapan + ' · giren: ' + k.giren);
      if (k.gecersiz) ekle(s, 'span', 'ayar-not', 'geçersiz');
      else gecersizDugmesi(s, 'Bu bakım kaydı geçersiz sayılsın mı?', 'bakim_kaydi_gecersiz', { kayit_id: k.kayit_id }, tazele);
    });
  }

  // ---- Saat, plan ve bakim formlari ----

  function altForm(baslik, makine, donus) {
    var geri = donus || function () { detayAc(makine.makine_id); };
    var govde = sayfa(baslik, geri);
    ekle(govde, 'p', 'ayar-not', makine.ad);
    return { f: ekle(govde, 'section', 'ayar-bolum'), geri: geri };
  }

  function saatFormu(m) {
    var a = altForm('Saat gir', m);
    var saat = alan(a.f, 'Motor saati', 'sayi', '');
    kaydetDugmesi(a.f, 'saat_ekle', function () { return { makine_id: m.makine_id, saat: saat.value }; }, a.geri);
  }

  function planFormu(m, p) {
    var a = altForm(p ? 'Bakım maddesini düzenle' : 'Bakım maddesi ekle', m);
    var v = p || {};
    var ad = alan(a.f, 'Bakımın adı', 'text', v.bakim_adi);
    var saat = m.sayac === 'saat' ? alan(a.f, 'Kaç saatte bir', 'sayi', v.aralik_saat) : null;
    var ilk = m.sayac === 'saat' ? alan(a.f, 'İlk bakım kaçıncı saatte (varsa)', 'sayi', v.ilk_saat) : null;
    var dekar = m.sayac === 'dekar' ? alan(a.f, 'Kaç dekarda bir', 'sayi', v.aralik_dekar) : null;
    var ay = alan(a.f, 'Kaç ayda bir', 'sayi', v.aralik_ay);
    var kaynak = alan(a.f, 'Kaynak (ör. Kitapçık s. 84)', 'text', p ? v.kaynak : '');
    var aktif = p ? secim(a.f, 'Kullanımda', ['Evet', 'Hayır'], p.aktif ? 'Evet' : 'Hayır') : null;
    kaydetDugmesi(a.f, 'bakim_plani_kaydet', function () {
      var params = {
        makine_id: m.makine_id, bakim_adi: ad.value, aralik_ay: ay.value,
        aralik_saat: saat ? saat.value : '', ilk_saat: ilk ? ilk.value : '',
        aralik_dekar: dekar ? dekar.value : '', kaynak: kaynak.value
      };
      if (p) {
        params.plan_id = p.plan_id;
        params.aktif = aktif.value;
      }
      return params;
    }, a.geri);
  }

  function bugun() {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' });
  }

  function bakimFormu(y, seciliPlan, donus) {
    var m = y.makine;
    var a = altForm('Bakım gir', m, donus);
    var tarih = alan(a.f, 'Tarih', 'date', bugun());
    var saat = m.sayac === 'saat' ? alan(a.f, 'Motor saati', 'sayi', '') : null;
    var kutular = y.planlar.filter(function (p) { return p.onayli && p.aktif; }).map(function (p) {
      var l = ekle(a.f, 'label', 'makine-kutu');
      var k = ekle(l, 'input');
      k.type = 'checkbox';
      k.checked = p.plan_id === seciliPlan;
      ekle(l, 'span', '', p.bakim_adi);
      return { kutu: k, id: p.plan_id };
    });
    var yapilanlar = alan(a.f, 'Yapılanlar', 'textarea', '');
    var yapan = secim(a.f, 'Yapan', ['Servis', 'Kendimiz'], 'Servis');
    var not = alan(a.f, 'Not', 'textarea', '');
    kaydetDugmesi(a.f, 'bakim_kaydi_ekle', function () {
      return {
        makine_id: m.makine_id, tarih: tarih.value, saat: saat ? saat.value : '',
        plan_idler: kutular.filter(function (x) { return x.kutu.checked; }).map(function (x) { return x.id; }),
        yapilanlar: yapilanlar.value, yapan: yapan.value, not: not.value
      };
    }, a.geri);
  }

  // ---- Servisler ----

  function telefonBaglantisi(kap, telefon) {
    if (!telefon) return;
    var tel = ekle(kap, 'a', 'sofor-telefon', telefon);
    tel.href = 'tel:' + telefon.replace(/[^0-9+]/g, '');
  }

  function servisCiz(govde) {
    dugme(govde, 'buton-birincil', 'Servis ekle', function () { servisFormu(null); });
    if (!veri.servisler.length) ekle(govde, 'p', 'ayar-mesaj', 'Henüz servis yok. Bayi servisini ya da ustayı ekle.');
    veri.servisler.forEach(function (s) {
      var kart = ekle(govde, 'section', 'ayar-bolum');
      ekle(kart, 'h3', '', s.ad);
      ekle(kart, 'p', 'ayar-not', s.tur);
      telefonBaglantisi(kart, s.telefon);
      satir(kart, 'Not', s.not);
      ekle(kart, 'p', 'ayar-not', s.sofor_gorebilir === 'Evet' ? 'Şoförler görebilir' : 'Yalnız sen');
      dugme(kart, 'buton-ikincil', 'Düzenle', function () { servisFormu(s); });
    });
  }

  function servislerAc() {
    sekme = 'servis';
    listeAc();
  }

  function servisFormu(s) {
    var govde = sayfa(s ? 'Servisi düzenle' : 'Servis ekle', servislerAc);
    var f = ekle(govde, 'section', 'ayar-bolum');
    var v = s || { tur: 'Bayi servisi' };
    var ad = alan(f, 'Ad', 'text', v.ad);
    var tur = secim(f, 'Tür', ['Bayi servisi', 'Usta', 'Lastikçi', 'Diğer'], v.tur);
    var telefon = alan(f, 'Telefon', 'tel', v.telefon);
    var not = alan(f, 'Not', 'textarea', v.not);
    var l = ekle(f, 'label', 'makine-kutu');
    var gorsun = ekle(l, 'input');
    gorsun.type = 'checkbox';
    gorsun.checked = v.sofor_gorebilir === 'Evet';
    ekle(l, 'span', '', 'Şoförler bu numarayı görebilsin');
    kaydetDugmesi(f, 'servis_kaydet', function () {
      var p = {
        ad: ad.value, tur: tur.value, telefon: telefon.value, not: not.value,
        sofor_gorebilir: gorsun.checked ? 'Evet' : 'Hayır'
      };
      if (s) p.servis_id = s.servis_id;
      return p;
    }, servislerAc);
  }

  function ac(kap) {
    sekme = '';
    sonraAcik = false;
    kabukta = !!kap;
    ekran = kap || document.getElementById('sofor-ayarlar-ekran');
    listeAc();
  }

  return { rozet: rozet, ac: ac, geri: geri };
})();
