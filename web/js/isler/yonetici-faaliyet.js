// Yonetici ekrani: tum is emirleri listesi (planlanan, devam eden, tamamlanan,
// iptal) ve ayni suzgecle ciziln harita. Birlikte acilan isler tek satirda
// toplanir; gruba ya da tek ise islem yapilabilir. Telefonda Harita | Liste
// gecisi, genis ekranda (>=900 px) harita solda, liste sagda. Tamamlanan ve
// Iptal listeleri sezona gore suzulur (arsiv-yardimci.js). Yalniz yonetici
// modunda, ilk acilista yuklenir.// Panel parcalari: yonetici-faaliyet-suzgec.js, -harita.js, -liste.js (once
// yuklenir); baglan() basina ortak durum B kurulur.

var YoneticiFaaliyet = (function () {
  var FS = (typeof module !== 'undefined' && module.exports) ? require('./filtre-secici.js') : FiltreSecici;
  var TARIHLER = [
    { anahtar: 'hafta', etiket: 'Bu hafta' }, { anahtar: 'ay', etiket: 'Bu ay' }, { anahtar: 'sec', etiket: 'Tarih seç' }
  ];

  var GRUPLAR = [
    { anahtar: 'hepsi', etiket: 'Hepsi', durumlar: ['Yapılacak', 'Başlandı', 'Yarım kaldı', 'Tamamlandı'] },
    { anahtar: 'plan', etiket: 'Planlanan', durumlar: ['Yapılacak'] },
    { anahtar: 'devam', etiket: 'Devam eden', durumlar: ['Başlandı', 'Yarım kaldı'] },
    { anahtar: 'tamam', etiket: 'Tamamlanan', durumlar: ['Tamamlandı'] },
    { anahtar: 'iptal', etiket: 'İptal', durumlar: ['İptal'] }
  ];

  var GENIS_EKRAN = '(min-width: 900px)';
  var PIN_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' +
    '<path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>';
  var haritaSayac = 0;

  function gunEkle(gun, n) {
    var d = new Date(gun + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  // Secilen tarih suzgecinin ilk ve son gunu; 'tumu' icin null. "Bu hafta"
  // Pazartesi'den Pazar'a.
  function tarihAraligi(anahtar, bugun, secilen, secilenSon) {
    function aralik(bas, son, etiket) { return { baslangic: bas, bitis: son, etiket: etiket }; }
    if (anahtar === 'bugun') return aralik(bugun, bugun, 'Bugün');
    if (anahtar === 'yarin') return aralik(gunEkle(bugun, 1), gunEkle(bugun, 1), 'Yarın');
    if (anahtar === 'hafta') {
      var pzt = gunEkle(bugun, -((new Date(bugun + 'T00:00:00Z').getUTCDay() + 6) % 7));
      return aralik(pzt, gunEkle(pzt, 6), 'Bu hafta');
    }
    if (anahtar === 'ay') {
      var ilk = bugun.slice(0, 8) + '01';
      var d = new Date(ilk + 'T00:00:00Z');
      d.setUTCMonth(d.getUTCMonth() + 1);
      return aralik(ilk, gunEkle(d.toISOString().slice(0, 10), -1), 'Bu ay');
    }
    if (anahtar === 'sec') {
      var bas = secilen || bugun;
      var son = secilenSon || bas;
      if (son < bas) { var t = bas; bas = son; son = t; }
      return aralik(bas, son, bas === son ? tarihYaz(bas) : tarihYaz(bas) + ' – ' + tarihYaz(son));
    }
    return null;
  }

  // Aralikli is, araligin herhangi bir gunu secilince gorunur.
  function tarihteMi(i, aralik) {
    if (!aralik) return true;
    return !!i.planlanan_tarih && i.planlanan_tarih <= aralik.bitis && (i.bitis_tarihi || i.planlanan_tarih) >= aralik.baslangic;
  }

  // Durum grubuna ve secime (FiltreSecici.bos() bicimi; eski kullanim: is turu
  // metni, '' = hepsi) gore suzer; sira korunur.
  function filtrele(isler, grupAnahtar, sec) {
    var grup = GRUPLAR.filter(function (g) { return g.anahtar === grupAnahtar; })[0];
    if (typeof sec !== 'object' || sec === null) { var t = sec; sec = FS.bos(); if (t) sec.tur = [t]; }
    return isler.filter(function (i) {
      return !!grup && grup.durumlar.indexOf(i.durum) > -1 && FS.uyar(i, sec);
    });
  }

  // Haritada dokunulan tarlanin listede acilacak isi: sirali listedeki ilk
  // eslesen. Grup, listede en az iki uyesi varsa tek satirda toplandigi icin
  // ancak o zaman grup olarak acilir.
  function odakBul(liste, tarlaId) {
    var is = liste.filter(function (i) { return i.tarla_id === tarlaId; })[0];
    if (!is) return null;
    var grupId = is.grup_id && liste.filter(function (i) { return i.grup_id === is.grup_id; }).length > 1 ? is.grup_id : null;
    return { isId: is.is_id, grupId: grupId };
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function bugunStr() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
  }

  function tarihYaz(s) {
    var m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + '.' + m[2] + '.' + m[1] : 'tarihsiz';
  }

  function zamanSatiri(etiket, zaman, kim, kaynak) {
    if (!zaman) return '';
    return '<div>' + etiket + ': ' + tarihYaz(zaman) + ' ' + esc(String(zaman).slice(11, 16)) +
      (kim ? ' · ' + esc(kim) : '') + (kaynak === 'yonetici' ? ' · yönetici girdi' : '') + '</div>';
  }

  // Tek gunluk is: tarih; aralikli is: baslangic – bitis.
  function aralikYaz(i) {
    return tarihYaz(i.planlanan_tarih) + (i.bitis_tarihi ? ' – ' + tarihYaz(i.bitis_tarihi) : '');
  }

  function grupTarihi(uyeler) {
    var ilk = uyeler[0];
    if (uyeler.every(function (i) { return aralikYaz(i) === aralikYaz(ilk); })) return aralikYaz(ilk);
    var baslar = uyeler.map(function (i) { return i.planlanan_tarih; }).sort();
    var bitisler = uyeler.map(function (i) { return i.bitis_tarihi || i.planlanan_tarih; }).sort();
    return tarihYaz(baslar[0]) + ' – ' + tarihYaz(bitisler[bitisler.length - 1]) + ' · farklı tarihler';
  }

  function islerTarlaGore(liste) {
    var m = {};
    liste.forEach(function (i) { (m[i.tarla_id] = m[i.tarla_id] || []).push(i); });
    return m;
  }

  function genisMi() {
    return !!(window.matchMedia && window.matchMedia(GENIS_EKRAN).matches);
  }

  // Her baglan() kendi haritasini acar; kimlikler sayfa boyunca benzersiz.
  function haritaNo() {
    return ++haritaSayac;
  }

  // opts: { kap, tarla(id), tarlalar(), konumlar(), gecmisHtml(isId, cb), detayAc(tarla), duzenle(isler, adlar), isaretle(isler, adlar, hedef), toast, degisti() }
  function baglan(opts) {
    // haric: acik grupta isareti kaldirilan isler. odak: haritada vurgulanan
    // tarlalar { tarlaIdler, etiket }. sigdir: bir sonraki cizimde harita
    // listedeki tarlalara sigdirilir (ilk acilis ve suzgec degisince).
    var B = {
      opts: opts,
      durum: {
        isler: null, grup: 'plan', sec: FS.bos(), kategoriler: null, acikIs: null, acikGrup: null, haric: {}, hata: '',
        gorunum: 'harita', sigdir: true, odak: null, sezon: null, tarih: 'tumu', gun: '', gunSon: ''
      },
      dom: null,
      secici: null,
      seciciGirdi: null,
      grupSayilari: null,
      harita: null,
      vurguKatman: null,
      // Harita gizliyken (telefonda Liste) fitBounds yanlis olcer; istenen
      // hareket isaretlenir, harita gorunur olunca o anki duruma gore yapilir.
      bekliyor: { sigdir: false, yaklas: false },
      sonListe: [],
      sonCekim: 0
    };
    Object.assign(B, { GENIS_EKRAN: GENIS_EKRAN, GRUPLAR: GRUPLAR, PIN_SVG: PIN_SVG, TARIHLER: TARIHLER, aralikYaz: aralikYaz, bugunStr: bugunStr, esc: esc, filtrele: filtrele, genisMi: genisMi, grupTarihi: grupTarihi, islerTarlaGore: islerTarlaGore, odakBul: odakBul, tarihAraligi: tarihAraligi, tarihYaz: tarihYaz, tarihteMi: tarihteMi, zamanSatiri: zamanSatiri, haritaNo: haritaNo },
      YoneticiFaaliyetSuzgec.kur(B), YoneticiFaaliyetHarita.kur(B), YoneticiFaaliyetListe.kur(B));

    function konumlariGuncelle(konumlar) {
      if (B.harita) B.harita.konumlariGuncelle(konumlar);
    }

    return { yukle: B.yukle, tazele: B.tazele, boyutGuncelle: B.boyutGuncelle, konumlariGuncelle: konumlariGuncelle };
  }


  return { baglan: baglan, GRUPLAR: GRUPLAR, filtrele: filtrele, odakBul: odakBul, tarihAraligi: tarihAraligi, tarihteMi: tarihteMi };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = YoneticiFaaliyet;
