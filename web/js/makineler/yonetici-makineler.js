// Yoneticinin "Makineler" ekrani: makine kartlari, saat, bakim plani, bakim
// defteri ve servisler (docs/features/12-machinery.md). Gerektiginde yuklenir,
// sofor paketinde yoktur; hicbir sey cihaza yazilmaz.

// Ekran parcalari: yonetici-makine-liste.js, -detay.js, -bakim.js (once yuklenir).
// Ortak durum ve dosyalar arasi cagrilar B nesnesinden gecer.

var YoneticiMakineler = (function () {
  var B = {
    ekran: null,
    veri: null, // son makine_listesi yaniti
    gorunum: 0, // ekran degistiyse gec gelen yanit yok sayilir
    sekme: '', // 'bakim' | 'makine' | 'servis'; bos: acil varsa Bakim
    sonraAcik: false, // "Daha sonra" grubu
    kabukta: false, // uygulama kabugunda acildi (ac(kap))
    suankiGeri: null,
    onbellek: {}, // okuma yanitlari; her yazma temizler
    fotolar: {}, // {makine_id: foto}; liste avatarlari buradan cizilir
    fotoYazilan: {} // liste acildigindan beri yazilan fotograflar
  };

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

  function sayfa(baslik, geri) {
    B.gorunum++;
    B.suankiGeri = geri;
    B.ekran.innerHTML = '';
    B.ekran.classList.remove('gizli');
    B.ekran.scrollTop = 0;
    if (!(B.kabukta && geri === kapat)) {
      dugme(B.ekran, 'buton-ikincil ayar-geri', '← Geri', geri);
      ekle(B.ekran, 'h2', 'sofor-giris-baslik', baslik);
    }
    return ekle(B.ekran, 'div', 'makine-govde');
  }

  // Telefonun geri tusu: alt sayfadaysa bir ust sayfaya doner (true);
  // liste sayfasindaysa kabuga birakir (false).
  function geri() {
    if (!B.suankiGeri || B.suankiGeri === kapat) return false;
    B.suankiGeri();
    return true;
  }

  function kapat() {
    B.gorunum++;
    B.ekran.classList.add('gizli');
    B.ekran.innerHTML = '';
  }

  // Okuma yanitlari bellekte tutulur: ekran bir daha acilinca son sonuc
  // hemen gosterilir, yenisi arkada gelir (sunucu ~5 sn yanit veriyor,
  // docs/features/06 "Speed"). Her yazma eylemi onbellegi temizler.

  function yaz(eylem, params) {
    return Api.post(eylem, params).then(function (yanit) {
      B.onbellek = {};
      if (eylem === 'makine_foto' && yanit.ok) B.fotolar[params.makine_id] = B.fotoYazilan[params.makine_id] = params.foto;
      return yanit;
    }, function (hata) {
      B.onbellek = {};
      throw hata;
    });
  }

  // Veriyi ceker; basarisizsa mesaj ve "Tekrar dene". Onbellekte varsa once
  // onu cizer; arkadan gelen yanit farkliysa yerinde yeniler.
  function yukle(govde, eylem, params, hataMesaji, ciz, formMu) {
    var benim = B.gorunum;
    var anahtar = eylem + '|' + JSON.stringify(params || {});
    // Form acilirken eski sonuc gosterilmez: yazarken ekran degismesin.
    var bellek = B.onbellek; // arada bir sey yazilirsa degisir, eski yanit yenisine girmez
    var eski = formMu ? null : bellek[anahtar];
    govde.innerHTML = '';
    if (eski) ciz(eski.yanit);
    else ekle(govde, 'p', 'ayar-mesaj', 'Yükleniyor…');
    Api.get(eylem, params).then(function (yanit) {
      if (benim !== B.gorunum) return;
      if (!yanit.ok) throw new Error('yanit');
      var ham = JSON.stringify(yanit);
      bellek[anahtar] = { yanit: yanit, ham: ham };
      if (eski && eski.ham === ham) return; // degismedi, ekrana dokunma
      var konum = B.ekran.scrollTop;
      govde.innerHTML = '';
      ciz(yanit);
      if (eski) B.ekran.scrollTop = konum;
    }).catch(function () {
      if (benim !== B.gorunum || eski) return; // eski sonuc ekranda kalir
      govde.innerHTML = '';
      ekle(govde, 'p', 'ayar-mesaj', hataMesaji);
      dugme(govde, 'buton-ikincil', 'Tekrar dene', function () { yukle(govde, eylem, params, hataMesaji, ciz); });
    });
  }

  // Formun Kaydet dugmesi. Ayni form acikken tekrar denemeler ayni islem
  // kimligiyle gider; sunucu ikinci kez yazmaz.
  function kaydetDugmesi(kap, eylem, topla, tamam) {
    var islemId = Kuyruk.uuid();
    var benim = B.gorunum;
    var buton = dugme(kap, 'buton-birincil', 'Kaydet', function () { gonder({}); });
    var mesaj = ekle(kap, 'p', 'ayar-mesaj');

    function gonder(ek) {
      var params = Object.assign(topla(), { istemci_islem_id: islemId }, ek);
      buton.disabled = true;
      mesaj.textContent = 'Kaydediliyor…';
      yaz(eylem, params).then(function (yanit) {
        if (benim !== B.gorunum) return;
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
        if (benim !== B.gorunum) return;
        buton.disabled = false;
        mesaj.textContent = MakineYardimci.hataMetni('');
      });
    }
  }

  // Listedeki tek dokunusluk islemler (onayla, gecersiz say).
  function tekIslem(buton, eylem, params, tamam) {
    var benim = B.gorunum;
    buton.disabled = true;
    yaz(eylem, Object.assign({ istemci_islem_id: Kuyruk.uuid() }, params)).then(function (yanit) {
      if (!yanit.ok) throw new Error('yanit');
      if (benim === B.gorunum) tamam();
    }).catch(function () {
      buton.disabled = false;
      Arayuz.toastGoster('İşlem yapılamadı. İnternet bağlantını kontrol et.', 'hata');
    });
  }

  // ---- Liste ----

  function listeAc() {
    var govde = sayfa('Makineler', kapat);
    var istendi = false; // onbellek + taze yanit icin tek fotograf cagrisi
    B.fotoYazilan = {};
    yukle(govde, 'makine_listesi', undefined, 'Makineler yüklenemedi. İnternet bağlantını kontrol et.', function (yanit) {
      B.veri = yanit;
      // Kopya yanitinda foto anahtari yoktur; Apps Script'te hep vardir (bos olsa da).
      var fotosuz = !yanit.makineler.some(function (m) { return 'foto' in m; });
      if (!fotosuz) B.fotolariSakla(yanit.makineler.reduce(function (f, m) { f[m.makine_id] = m.foto; return f; }, {}));
      B.listeCiz(govde);
      if (fotosuz && yanit.makineler.length && !istendi) {
        istendi = true;
        B.fotolariIste();
      }
    });
  }

  function acilSayisi() {
    return (B.veri.yaklasanlar || []).filter(function (x) { return x.durum === 'geldi' || x.durum === 'yaklasiyor'; }).length;
  }

  // Yan menudeki Makineler satirinin kirmizi sayisi.
  function rozet(sayi) {
    if (typeof Kabuk !== 'undefined' && Kabuk.rozetAyarla) Kabuk.rozetAyarla('makineler', sayi || 0);
  }


  function ac(kap) {
    B.sekme = '';
    B.sonraAcik = false;
    B.kabukta = !!kap;
    B.ekran = kap || document.getElementById('sofor-ayarlar-ekran');
    listeAc();
  }

  Object.assign(B, { acilSayisi: acilSayisi, alan: alan, dugme: dugme, ekle: ekle, kaydetDugmesi: kaydetDugmesi, listeAc: listeAc, rozet: rozet, sayfa: sayfa, secim: secim, tekIslem: tekIslem, yaz: yaz, yukle: yukle },
    YoneticiMakineListe.kur(B), YoneticiMakineDetay.kur(B), YoneticiMakineBakim.kur(B));

  return { rozet: rozet, ac: ac, geri: geri };
})();
