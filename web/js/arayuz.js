// Ekran parcalari: ozet satiri, filtre cipleri, liste, tarla karti,
// yarim-kaldi modali, toast bildirimleri (CLAUDE.md bolum 8).

var Arayuz = (function () {
  var DURUM_RENK = {
    'Yapılacak': 'yapilacak',
    'Başlandı': 'devam',
    'Yarım kaldı': 'devam',
    'Tamamlandı': 'tamam'
  };

  var HATA_METNI = {
    makine_gecersiz: 'Makine listede yok, sayfayı yenile.',
    makine_bulunamadi: 'Makine listede yok, sayfayı yenile.',
    saat_gecersiz: 'Traktör saati kaydedilmedi: sayı geçersiz.',
    saat_kucuk: 'Traktör saati kaydedilmedi: son okumadan küçük.',
    saat_sicrama: 'Traktör saati kaydedilmedi: son okumadan çok büyük.',
    sayac_yok: 'Bu makinede saat sayacı yok.',
    yetkisiz: 'Bu işlem için yetkin yok ya da bağlantının süresi doldu.',
    is_bulunamadi: 'Bu iş artık bulunamıyor. Liste güncellendi mi kontrol et.',
    gecersiz_yuzde: 'Yüzde değeri geçersiz.',
    sunucu_yogun: 'Sunucu şu an yoğun, birazdan tekrar denenecek.',
    kayit_bulunamadi: 'Geri alınacak bir işlem bulunamadı.',
    sure_gecti: 'Geri alma süresi (30 dakika) geçti.',
    sunucu_hatasi: 'Sunucuda bir hata oldu, tekrar deneniyor.',
    gonderilemedi: 'Bir kayıt gönderilemedi. İnternet varken tekrar gir.',
    bilinmeyen_eylem: 'Beklenmeyen bir hata oldu.'
  };

  function sayiStr(n) {
    if (n === '' || n === null || n === undefined) return '';
    var x = Number(n);
    if (isNaN(x)) return String(n);
    return (Math.round(x * 10) / 10).toString().replace('.', ',');
  }

  // Doz yuvarlanmaz: 0,28 L/da ilac 0,3 gorunmemeli (3 ondaliga kadar).
  function dozStr(n) {
    if (n === '' || n === null || n === undefined) return '';
    var x = Number(n);
    if (isNaN(x)) return String(n);
    return (Math.round(x * 1000) / 1000).toString().replace('.', ',');
  }

  var AY_KISA = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

  // "2026-12-09" -> "9 Ara" (baska yildaysa yil da yazilir).
  function tarihStr(iso, buYil) {
    var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(iso || '');
    var yil = Number(m[1]);
    var metin = Number(m[3]) + ' ' + AY_KISA[Number(m[2]) - 1];
    return yil === (buYil || new Date().getFullYear()) ? metin : metin + ' ' + yil;
  }

  function gecenSureStr(dakika) {
    if (dakika < 1) return 'az önce';
    if (dakika < 60) return dakika + ' dk önce';
    if (dakika < 24 * 60) return Math.floor(dakika / 60) + ' sa önce';
    return Math.floor(dakika / (24 * 60)) + ' gün önce';
  }

  // Ciftlik saati (Turkiye yil boyu +03:00). Sunucu zamanlari dilim eki
  // olmadan bu saatle gelir; cihazin saat dilimi hic kullanilmaz.
  function istanbulDamgasi(ms) {
    return new Date(ms + 3 * 3600000).toISOString().slice(0, 19);
  }

  function istanbulMs(damga) {
    return damga ? Date.parse(damga + '+03:00') : NaN;
  }

  function bugunIstanbul(simdi) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(simdi || new Date());
  }

  // gun: 'yyyy-MM-dd'. Eylul'den itibaren ertesi yilin sezonu.
  function sezonYili(gun) {
    return Number(gun.slice(0, 4)) + (Number(gun.slice(5, 7)) >= 9 ? 1 : 0);
  }

  // Ekim tarihi bu sezonda zorunlu (harita ona gore degisir); ileride bos = plan.
  function ekimTarihiKontrol(yil, tarih, bugun) {
    if (tarih) return { ok: true, tarih: tarih };
    if (yil === sezonYili(bugun)) return { ok: false, hata: 'Ekim tarihi gir.' };
    return { ok: true, tarih: null };
  }

  function ikonHtml(ad) {
    return '<svg class="ik" aria-hidden="true"><use href="icons/ikonlar.svg#' + ad + '"/></svg>';
  }

  function renkSinifi(durum) { return 'renk-' + (DURUM_RENK[durum] || 'yapilacak'); }

  // Tamamlanma havasi (yonetici yanitindaki i.hava, 04 bolum 4.9) tek satir:
  // "Parçalı bulutlu · 18,4 °C · rüzgar 13 km/sa kuzeybatıdan, ani esinti 25 km/sa · yağış yok · nem %62".
  var YONDEN = { K: 'kuzeyden', KD: 'kuzeydoğudan', D: 'doğudan', GD: 'güneydoğudan', G: 'güneyden', GB: 'güneybatıdan', B: 'batıdan', KB: 'kuzeybatıdan' };
  function havaStr(h) {
    if (!h || !h.durum) return '';
    var dolu = function (v) { return v !== '' && v !== null && v !== undefined; };
    var parca = [String(h.durum)];
    if (dolu(h.sicaklik_c)) parca.push(sayiStr(h.sicaklik_c) + ' °C');
    if (dolu(h.ruzgar_kmh)) {
      parca.push('rüzgar ' + sayiStr(h.ruzgar_kmh) + ' km/sa' + (YONDEN[h.ruzgar_yonu] ? ' ' + YONDEN[h.ruzgar_yonu] : '') +
        (dolu(h.hamle_kmh) ? ', ani esinti ' + sayiStr(h.hamle_kmh) + ' km/sa' : ''));
    }
    if (dolu(h.yagis_mm)) parca.push(Number(h.yagis_mm) > 0 ? 'yağış ' + sayiStr(h.yagis_mm) + ' mm' : 'yağış yok');
    if (dolu(h.nem_yuzde)) parca.push('nem %' + sayiStr(h.nem_yuzde));
    return parca.join(' · ');
  }

  // ---- Ozet satiri ----
  function ozetGuncelle(isEmirleri) {
    var acik = 0, devam = 0, biten = 0;
    isEmirleri.forEach(function (i) {
      if (i.durum === 'Tamamlandı') { biten++; return; }
      acik++;
      if (i.durum === 'Başlandı' || i.durum === 'Yarım kaldı') devam++;
    });
    document.getElementById('ozet-satir').textContent =
      'Açık ' + acik + ' · Devam ' + devam + ' · Bugün biten ' + biten;
  }

  // ---- Filtre cipleri ----
  function cipleriGuncelle(isEmirleri, aktifFiltre, tiklandiginda) {
    var turler = [];
    isEmirleri.forEach(function (i) {
      if (i.is_turu && turler.indexOf(i.is_turu) === -1) turler.push(i.is_turu);
    });
    var konteyner = document.getElementById('filtre-cipler');
    konteyner.innerHTML = '';

    var tumuCip = document.createElement('button');
    tumuCip.className = 'cip' + (aktifFiltre === 'tumu' ? ' secili' : '');
    tumuCip.textContent = 'Tümü';
    tumuCip.addEventListener('click', function () { tiklandiginda('tumu'); });
    konteyner.appendChild(tumuCip);

    turler.forEach(function (tur) {
      var cip = document.createElement('button');
      cip.className = 'cip' + (aktifFiltre === tur ? ' secili' : '');
      cip.textContent = tur;
      cip.addEventListener('click', function () { tiklandiginda(tur); });
      konteyner.appendChild(cip);
    });
  }

  // ---- Ikinci kademe filtre: is turu secilince alt_tur cipleri ----
  function altCipleriGuncelle(isEmirleri, aktifTur, aktifAltFiltre, tiklandiginda) {
    var konteyner = document.getElementById('alt-filtre-cipler');
    if (!konteyner) return;

    var altTurler = [];
    if (aktifTur !== 'tumu') {
      isEmirleri.forEach(function (i) {
        if (i.is_turu === aktifTur && i.alt_tur && altTurler.indexOf(i.alt_tur) === -1) altTurler.push(i.alt_tur);
      });
    }

    if (!altTurler.length) {
      konteyner.innerHTML = '';
      konteyner.classList.add('gizli');
      return;
    }
    konteyner.classList.remove('gizli');
    konteyner.innerHTML = '';

    var tumuCip = document.createElement('button');
    tumuCip.className = 'cip cip-ikincil' + (aktifAltFiltre === 'tumu' ? ' secili' : '');
    tumuCip.textContent = 'Tümü';
    tumuCip.addEventListener('click', function () { tiklandiginda('tumu'); });
    konteyner.appendChild(tumuCip);

    altTurler.forEach(function (tur) {
      var cip = document.createElement('button');
      cip.className = 'cip cip-ikincil' + (aktifAltFiltre === tur ? ' secili' : '');
      cip.textContent = tur;
      cip.addEventListener('click', function () { tiklandiginda(tur); });
      konteyner.appendChild(cip);
    });
  }

  // ---- Mahsul lejanti (harita uzerindeki renk/ikon aciklamasi + tarlalarda
  // ne kadar alanda ne ekili oldugunun ozeti) ----
  function lejantGuncelle(tarlalar, konteynerId) {
    var konteyner = document.getElementById(konteynerId || 'mahsul-lejant');
    if (!konteyner) return;

    var alanlar = {};
    tarlalar.forEach(function (t) {
      var alan = Number(t.alan_da) || 0;
      if (t.mahsul && Harita.MAHSUL_SIRA.indexOf(t.mahsul) > -1) {
        alanlar[t.mahsul] = (alanlar[t.mahsul] || 0) + alan;
      }
    });

    // Varsayilan olarak kompakt (sadece rozet + ad); tiklaninca dekar
    // degerleri de gorunur (CSS .genisletilmis). Ekranda az yer kaplasin
    // diye mahsulu girilmemis tarlalar bu lejantta hic gosterilmez.
    var satirlar = Harita.MAHSUL_SIRA.filter(function (ad) { return alanlar[ad]; }).map(function (ad) {
      return '<div class="lejant-satir">' + Harita.mahsulRozetHtml(ad, 20) +
        '<span>' + esc(ad) + '<span class="lejant-deger"> · ' + sayiStr(alanlar[ad]) + ' da</span></span></div>';
    });

    konteyner.innerHTML = satirlar.join('');
    if (!konteyner.dataset.tiklamaBagli) {
      konteyner.dataset.tiklamaBagli = '1';
      konteyner.addEventListener('click', function () {
        konteyner.classList.toggle('genisletilmis');
      });
    }
  }

  // ---- Faaliyet ozeti: gorunur (filtrelenmis) islerin toplam/tamamlanan/
  // kalan alani ve tamamlanma yuzdesi. Ust bardaki genel ozetten farkli
  // olarak aktif filtreye gore degisir (CLAUDE.md bolum 8.2). ----
  function _faaliyetMetrikleriHesapla(isler) {
    var toplamAlan = 0, tamamAlan = 0, kalanAlan = 0;
    var sayac = { yapilacak: 0, devam: 0, tamam: 0 };
    isler.forEach(function (i) {
      var alan = Number(i.alan_da) || 0;
      toplamAlan += alan;
      if (i.durum === 'Tamamlandı') {
        tamamAlan += alan;
        sayac.tamam++;
      } else {
        kalanAlan += alan;
        if (i.durum === 'Başlandı' || i.durum === 'Yarım kaldı') sayac.devam++;
        else sayac.yapilacak++;
      }
    });
    var yuzde = toplamAlan ? Math.round((tamamAlan / toplamAlan) * 100) : 0;
    return { toplamAlan: toplamAlan, tamamAlan: tamamAlan, kalanAlan: kalanAlan, yuzde: yuzde, sayac: sayac };
  }

  function faaliyetOzetGuncelle(gorunurIsler, filtreEtiketi) {
    var satir = document.getElementById('faaliyet-ozet-satir');
    if (!satir) return;
    var m = _faaliyetMetrikleriHesapla(gorunurIsler);

    if (!gorunurIsler.length) {
      satir.textContent = 'Görünen iş yok.';
    } else {
      satir.textContent = sayiStr(m.toplamAlan) + ' da ' +
        (filtreEtiketi && filtreEtiketi !== 'tumu' ? filtreEtiketi.toLocaleLowerCase('tr') : 'iş') +
        ' · tamamlanan %' + m.yuzde;
    }
    satir.onclick = function () { faaliyetOzetDetayAc(gorunurIsler, filtreEtiketi); };
  }

  function faaliyetOzetDetayAc(gorunurIsler, filtreEtiketi) {
    var m = _faaliyetMetrikleriHesapla(gorunurIsler);
    var baslik = filtreEtiketi && filtreEtiketi !== 'tumu' ? esc(filtreEtiketi) : 'Tüm işler';

    var html = '<h3>' + baslik + ' özeti</h3>';
    html += '<div class="ozet-detay-satir"><span>Toplam alan</span><span>' + sayiStr(m.toplamAlan) + ' da</span></div>';
    html += '<div class="ozet-detay-satir"><span>Tamamlanan</span><span>' + sayiStr(m.tamamAlan) + ' da (%' + m.yuzde + ')</span></div>';
    html += '<div class="ozet-detay-satir"><span>Kalan</span><span>' + sayiStr(m.kalanAlan) + ' da</span></div>';
    html += '<div class="ozet-detay-satir"><span>İş sayısı</span><span>Yapılacak ' + m.sayac.yapilacak +
      ' · Devam ' + m.sayac.devam + ' · Tamamlandı ' + m.sayac.tamam + '</span></div>';

    document.getElementById('faaliyet-ozet-detay-icerik').innerHTML = html;
    document.getElementById('faaliyet-ozet-detay').classList.remove('gizli');
    document.getElementById('faaliyet-ozet-detay-arkaplan').classList.remove('gizli');
  }

  function faaliyetOzetDetayKapat() {
    document.getElementById('faaliyet-ozet-detay').classList.add('gizli');
    document.getElementById('faaliyet-ozet-detay-arkaplan').classList.add('gizli');
  }

  // ---- Yonetici ekrani: tarih filtresi cipleri ----

  // ---- Yonetici ekrani: filtrelenmis donemin ozeti (toplam/tamamlanan/
  // kalan donum, is sayilari, sofor basina bugun tamamlanan) ----
  function _yoneticiMetrikleriHesapla(isler) {
    var m = _faaliyetMetrikleriHesapla(isler);
    var soforBasina = {};
    isler.forEach(function (i) {
      if (i.durum === 'Tamamlandı' && i.tamamlayan) {
        soforBasina[i.tamamlayan] = (soforBasina[i.tamamlayan] || 0) + 1;
      }
    });
    m.soforBasina = soforBasina;
    return m;
  }

  function yoneticiOzetGuncelle(satir, isler, donemEtiketi) {
    var m = _yoneticiMetrikleriHesapla(isler);

    if (!isler.length) {
      satir.textContent = donemEtiketi + ' için iş yok.';
    } else {
      satir.textContent = donemEtiketi + ': ' + sayiStr(m.toplamAlan) + ' da · tamamlanan %' + m.yuzde;
    }
    satir.onclick = function () { yoneticiOzetDetayAc(isler, donemEtiketi); };
  }

  function yoneticiOzetDetayAc(isler, donemEtiketi) {
    var m = _yoneticiMetrikleriHesapla(isler);

    var html = '<h3>' + esc(donemEtiketi) + ' özeti</h3>';
    html += '<div class="ozet-detay-satir"><span>Toplam iş</span><span>' + isler.length + '</span></div>';
    html += '<div class="ozet-detay-satir"><span>Yapılacak / Devam / Tamamlandı</span><span>' +
      m.sayac.yapilacak + ' / ' + m.sayac.devam + ' / ' + m.sayac.tamam + '</span></div>';
    html += '<div class="ozet-detay-satir"><span>Toplam alan</span><span>' + sayiStr(m.toplamAlan) + ' da</span></div>';
    html += '<div class="ozet-detay-satir"><span>Tamamlanan</span><span>' + sayiStr(m.tamamAlan) + ' da (%' + m.yuzde + ')</span></div>';
    html += '<div class="ozet-detay-satir"><span>Kalan</span><span>' + sayiStr(m.kalanAlan) + ' da</span></div>';

    var soforSatirlari = Object.keys(m.soforBasina);
    if (soforSatirlari.length) {
      html += '<div class="ozet-detay-satir"><span>Şoför başına tamamlanan</span><span>' +
        soforSatirlari.map(function (ad) { return esc(ad) + ' (' + m.soforBasina[ad] + ')'; }).join(', ') +
        '</span></div>';
    }

    document.getElementById('faaliyet-ozet-detay-icerik').innerHTML = html;
    document.getElementById('faaliyet-ozet-detay').classList.remove('gizli');
    document.getElementById('faaliyet-ozet-detay-arkaplan').classList.remove('gizli');
  }

  function sheetLinkAyarla(url) {
    var a = document.getElementById('yonetici-sheet-link');
    if (!a) return;
    if (url) {
      a.href = url;
      a.classList.remove('gizli');
    } else {
      a.classList.add('gizli');
    }
  }

  // ---- Liste gorunumu ----
  var DURUM_ONCELIK = { 'Yapılacak': 0, 'Başlandı': 1, 'Yarım kaldı': 1, 'Tamamlandı': 2 };

  // mesafeFn(tarla) -> metre ya da null (konum bilinmiyorsa her zaman null);
  // varsa ayni durum grubunda yakin olan uste gelir ve satirda gosterilir.
  function listeyiGuncelle(isEmirleri, tarlalarMap, tiklandiginda, mesafeFn) {
    var ul = document.getElementById('liste-icerik');
    ul.innerHTML = '';

    if (!isEmirleri.length) {
      var bos = document.createElement('li');
      bos.className = 'liste-bos';
      bos.textContent = 'Görünen iş yok.';
      ul.appendChild(bos);
      return;
    }

    var siraliListe = isEmirleri.slice().sort(function (a, b) {
      var oa = DURUM_ONCELIK[a.durum] != null ? DURUM_ONCELIK[a.durum] : 0;
      var ob = DURUM_ONCELIK[b.durum] != null ? DURUM_ONCELIK[b.durum] : 0;
      if (oa !== ob) return oa - ob;
      if (mesafeFn) {
        var ma = mesafeFn(tarlalarMap[a.tarla_id]), mb = mesafeFn(tarlalarMap[b.tarla_id]);
        if (ma != null && mb != null && ma !== mb) return ma - mb;
      }
      var ta = (tarlalarMap[a.tarla_id] || {}).ad || '';
      var tb = (tarlalarMap[b.tarla_id] || {}).ad || '';
      return ta.localeCompare(tb, 'tr');
    });

    siraliListe.forEach(function (i) {
      var tarla = tarlalarMap[i.tarla_id] || { ad: '(tarla bulunamadı)', koy: '' };
      var li = document.createElement('li');
      li.className = 'liste-oge ' + renkSinifi(i.durum);

      var mesafeStr = '';
      if (mesafeFn) {
        var m = mesafeFn(tarlalarMap[i.tarla_id]);
        if (m != null) mesafeStr = Konum.mesafeMetni(m);
      }

      var durumMetni = i.durum;
      if (i.durum === 'Yarım kaldı' && i.ilerleme_yuzde) durumMetni += ' (%' + i.ilerleme_yuzde + ')';

      li.innerHTML =
        '<div class="liste-oge-ust"><span>' + (i.kisaltma ? i.kisaltma + ' · ' : '') + esc(tarla.ad) + '</span>' +
        '<span>' + esc(durumMetni) + '</span></div>' +
        '<div class="liste-oge-alt">' + esc(tarla.koy || '') + (i.alt_tur ? ' · ' + esc(i.alt_tur) : '') +
        (mesafeStr ? ' · ' + esc(mesafeStr) : '') + '</div>';
      li.addEventListener('click', function () { tiklandiginda(i.tarla_id); });
      ul.appendChild(li);
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Soforun sectigi makine ("Degistir" ile) ya da henuz secmediyse planlananlar.
  function makineSatiri(is, makineler) {
    var secim = MakineSecim.etiket(is.makinem, makineler);
    if (secim) return '<div class="is-makine"><span>' + esc(secim) + '</span><button type="button" data-eylem="makine">Değiştir</button></div>';
    var planli = (is.planli_makineler || []).length ? MakineSecim.adlar(is.planli_makineler, makineler) : '';
    return planli ? '<div class="is-makine"><span>Makine: ' + esc(planli) + '</span></div>' : '';
  }

  // ---- Tarla karti ----
  function kartGoster(ctx) {
    var tarla = ctx.tarla, isler = ctx.isler, eylemler = ctx.eylemler;
    var el = document.getElementById('tarla-karti-icerik');

    var html = '<h2>' + esc(tarla.ad) + '</h2>';
    html += '<div class="tarla-karti-alt-bilgi">' + esc(tarla.koy || '') +
      (tarla.mahsul ? ' · ' + esc(tarla.mahsul) : '') +
      (tarla.alan_da ? ' · ' + sayiStr(tarla.alan_da) + ' da' : '') +
      '<span id="tarla-karti-mesafe">' + (ctx.mesafeMetni ? ' · ' + esc(ctx.mesafeMetni) : '') + '</span></div>';

    if (!isler.length) {
      html += '<p class="plan-notu">Bu tarlada şu an açık bir iş yok.</p>';
    } else {
      isler.forEach(function (i) {
        html += '<div class="is-blok" data-is-id="' + esc(i.is_id) + '">';
        html += '<div class="is-blok-baslik"><span>' + esc(i.is_turu) + (i.alt_tur ? ' · ' + esc(i.alt_tur) : '') + '</span>' +
          '<span class="durum-etiket ' + renkSinifi(i.durum) + '">' + esc(i.durum) +
          (i.durum === 'Yarım kaldı' && i.ilerleme_yuzde ? ' %' + i.ilerleme_yuzde : '') + '</span></div>';
        html += '<div style="font-size:13px;color:var(--metin-ikincil);margin-top:2px;">' + esc(tarihStr(i.planlanan_tarih)) + (i.bitis_tarihi ? ' – ' + esc(tarihStr(i.bitis_tarihi)) : '') + '</div>';

        (i.girdiler || []).forEach(function (g) {
          html += '<div class="girdi-satiri">' + esc(g.ad) + ' ' + dozStr(g.doz) + ' ' + esc(g.birim) + '/da' +
            (g.toplam !== '' ? ' → toplam ' + sayiStr(g.toplam) + ' ' + esc(g.birim) : '') + '</div>';
        });

        html += makineSatiri(i, ctx.makineler);
        if (i.plan_notu) html += '<div class="plan-notu">Not: ' + esc(i.plan_notu) + '</div>';

        var durumBilgisi = '';
        if (i.baslayanlar) durumBilgisi += esc(i.baslayanlar) + ' başladı' + (i.baslama_zamani ? ' (' + saatStr(i.baslama_zamani) + ')' : '') + '. ';
        if (i.durum === 'Yarım kaldı' && i.sofor_notu) durumBilgisi += 'Not: ' + esc(i.sofor_notu) + '. ';
        if (i.durum === 'Tamamlandı') durumBilgisi += esc(i.tamamlayan) + ' tamamladı' + (i.tamamlanma_zamani ? ' (' + saatStr(i.tamamlanma_zamani) + ')' : '') + '. ';
        if (durumBilgisi) html += '<div class="durum-bilgisi">' + durumBilgisi + '</div>';

        html += '<div class="buton-grup">';
        if (i.durum !== 'Tamamlandı') {
          if (i.durum === 'Yapılacak') html += '<button class="buton buton-ikincil" data-eylem="basla">Başladım</button>';
          html += '<button class="buton buton-ikincil" data-eylem="yarim">Yarım kaldı</button>';
          html += '<button class="buton buton-birincil" data-eylem="tamamla">Tamamlandı</button>';
        } else if (ctx.geriAlMumkunMu(i)) {
          html += '<button class="buton buton-tehlike" data-eylem="geri_al">Geri al</button>';
        }
        html += '</div></div>';
      });
    }

    if (tarla.yol_tarifi_url) {
      html += '<a class="yol-tarifi-buton" href="' + esc(tarla.yol_tarifi_url) + '" target="_blank" rel="noopener">Yol tarifi</a>';
    }

    el.innerHTML = html;

    el.querySelectorAll('[data-eylem]').forEach(function (buton) {
      buton.addEventListener('click', function () {
        var isId = buton.closest('.is-blok').getAttribute('data-is-id');
        var eylem = buton.getAttribute('data-eylem');
        if (eylem === 'basla') eylemler.basla(isId);
        else if (eylem === 'yarim') eylemler.yarimAc(isId);
        else if (eylem === 'tamamla') eylemler.tamamla(isId);
        else if (eylem === 'geri_al') eylemler.geriAl(isId);
        else if (eylem === 'makine') eylemler.makineDegistir(isId);
      });
    });

    document.getElementById('tarla-karti').classList.remove('gizli');
    document.getElementById('tarla-karti-arkaplan').classList.remove('gizli');
  }

  function saatStr(isoStr) {
    var m = String(isoStr).match(/T(\d{2}):(\d{2})/);
    return m ? m[1] + ':' + m[2] : '';
  }

  // ---- Yonetici ekrani: tarla karti (sadece goruntuleme + geri al + tam
  // gecmis; CLAUDE.md bolum 9) ----
  var GECMIS_EYLEM_METNI = {
    basla: 'başlattı', yarim: 'yarım bildirdi', tamamla: 'tamamladı',
    geri_al: 'geri aldı', not_ekle: 'not ekledi', is_makine: 'makine değiştirdi', is_olustur: 'işi oluşturdu', is_iptal: 'iptal etti', is_guncelle: 'işi güncelledi',
    yonetici_basla: 'başlattı (yönetici girdi)', yonetici_tamamla: 'tamamladı (yönetici girdi)'
  };

  function yoneticiKartGoster(ctx) {
    var tarla = ctx.tarla, isler = ctx.isler, eylemler = ctx.eylemler;
    var el = document.getElementById('tarla-karti-icerik');

    var html = '<h2>' + esc(tarla.ad) + '</h2>';
    html += '<div class="tarla-karti-alt-bilgi">' + esc(tarla.koy || '') +
      (tarla.mahsul ? ' · ' + esc(tarla.mahsul) : '') +
      (tarla.alan_da ? ' · ' + sayiStr(tarla.alan_da) + ' da' : '') + '</div>';
    html += '<button type="button" id="tarla-detay-ac" class="buton buton-birincil td-ac">Tarla detayı →</button>';

    if (!isler.length) {
      html += '<p class="plan-notu">Bu tarlada bugün iş yok.</p>';
    } else {
      isler.forEach(function (i) {
        html += '<div class="is-blok" data-is-id="' + esc(i.is_id) + '">';
        html += '<div class="is-blok-baslik"><span>' + esc(i.is_turu) + (i.alt_tur ? ' · ' + esc(i.alt_tur) : '') + '</span>' +
          '<span class="durum-etiket ' + renkSinifi(i.durum) + '">' + esc(i.durum) +
          (i.durum === 'Yarım kaldı' && i.ilerleme_yuzde ? ' %' + i.ilerleme_yuzde : '') + '</span></div>';
        html += '<div style="font-size:13px;color:var(--metin-ikincil);margin-top:2px;">' + esc(tarihStr(i.planlanan_tarih)) + (i.bitis_tarihi ? ' – ' + esc(tarihStr(i.bitis_tarihi)) : '') + '</div>';

        (i.girdiler || []).forEach(function (g) {
          html += '<div class="girdi-satiri">' + esc(g.ad) + ' ' + dozStr(g.doz) + ' ' + esc(g.birim) + '/da' +
            (g.toplam !== '' ? ' → toplam ' + sayiStr(g.toplam) + ' ' + esc(g.birim) : '') + '</div>';
        });

        (i.makine_kullanimi || []).forEach(function (k) {
          html += '<div class="is-makine"><span>' + esc(k.sofor) + ': ' + esc(MakineSecim.etiket(k, ctx.makineler)) + '</span></div>';
        });
        if (!(i.makine_kullanimi || []).length) html += makineSatiri(i, ctx.makineler);
        if (i.plan_notu) html += '<div class="plan-notu">Not: ' + esc(i.plan_notu) + '</div>';

        var durumBilgisi = '';
        if (i.baslayanlar) durumBilgisi += esc(i.baslayanlar) + ' başladı' + (i.baslama_zamani ? ' (' + saatStr(i.baslama_zamani) + ')' : '') + '. ';
        if (i.durum === 'Yarım kaldı' && i.sofor_notu) durumBilgisi += 'Not: ' + esc(i.sofor_notu) + '. ';
        if (i.durum === 'Tamamlandı') durumBilgisi += esc(i.tamamlayan) + ' tamamladı' + (i.tamamlanma_zamani ? ' (' + saatStr(i.tamamlanma_zamani) + ')' : '') + '. ';
        if (durumBilgisi) html += '<div class="durum-bilgisi">' + durumBilgisi + '</div>';

        html += '<div class="buton-grup">';
        if (i.durum !== 'Yapılacak') html += '<button class="buton buton-tehlike" data-eylem="geri_al">Geri al</button>';
        html += '<button class="buton buton-ikincil" data-eylem="gecmis">Geçmiş</button>';
        html += '</div>';
        html += '<div class="gecmis-liste gizli"></div>';
        html += '</div>';
      });
    }

    if (tarla.yol_tarifi_url) {
      html += '<a class="yol-tarifi-buton" href="' + esc(tarla.yol_tarifi_url) + '" target="_blank" rel="noopener">Yol tarifi</a>';
    }

    el.innerHTML = html;
    el.querySelector('#tarla-detay-ac').addEventListener('click', function () { eylemler.detayAc(); });

    el.querySelectorAll('[data-eylem]').forEach(function (buton) {
      buton.addEventListener('click', function () {
        var blok = buton.closest('.is-blok');
        var isId = blok.getAttribute('data-is-id');
        var eylem = buton.getAttribute('data-eylem');
        if (eylem === 'geri_al') {
          eylemler.geriAl(isId);
        } else if (eylem === 'gecmis') {
          var liste = blok.querySelector('.gecmis-liste');
          if (!liste.classList.contains('gizli')) { liste.classList.add('gizli'); return; }
          liste.classList.remove('gizli');
          liste.textContent = 'Yükleniyor…';
          eylemler.gecmisGetir(isId, function (kayitlar) {
            liste.innerHTML = gecmisListesiHtml(kayitlar);
          });
        }
      });
    });

    document.getElementById('tarla-karti').classList.remove('gizli');
    document.getElementById('tarla-karti-arkaplan').classList.remove('gizli');
  }

  function gecmisListesiHtml(kayitlar) {
    if (!kayitlar || !kayitlar.length) return '<div class="gecmis-satir">Henüz bir kayıt yok.</div>';
    return kayitlar.map(function (k) {
      var metin = esc(k.sofor || '') + ' ' + (GECMIS_EYLEM_METNI[k.eylem] || esc(k.eylem));
      if (k.onceki_durum && k.yeni_durum) metin += ' (' + esc(k.onceki_durum) + ' → ' + esc(k.yeni_durum) + ')';
      else if ((k.eylem === 'not_ekle' || k.eylem === 'is_guncelle') && k.deger) metin += ': ' + esc(k.deger);
      return '<div class="gecmis-satir">' + saatVeTarihStr(k.zaman) + ' — ' + metin + '</div>';
    }).join('');
  }

  function saatVeTarihStr(isoStr) {
    var m = String(isoStr).match(/(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
    return m ? m[1] + ' ' + m[2] + ':' + m[3] : '';
  }

  function kartGizle() {
    document.getElementById('tarla-karti').classList.add('gizli');
    document.getElementById('tarla-karti-arkaplan').classList.add('gizli');
  }

  // ---- Yarim-kaldi modali ----
  var seciliYuzde = null;

  function yarimModalAc(onKaydet) {
    seciliYuzde = null;
    var not = document.getElementById('yarim-not');
    not.value = '';
    document.querySelectorAll('.yuzde-secim button').forEach(function (b) {
      b.classList.remove('secili');
      b.onclick = function () {
        seciliYuzde = Number(b.getAttribute('data-yuzde'));
        document.querySelectorAll('.yuzde-secim button').forEach(function (x) { x.classList.remove('secili'); });
        b.classList.add('secili');
        document.getElementById('yarim-onayla').disabled = false;
      };
    });
    document.getElementById('yarim-onayla').disabled = true;
    document.getElementById('yarim-onayla').onclick = function () {
      if (!seciliYuzde) return;
      yarimModalKapat();
      onKaydet(seciliYuzde, not.value.trim());
    };
    document.getElementById('yarim-vazgec').onclick = yarimModalKapat;

    document.getElementById('yarim-modal').classList.remove('gizli');
    document.getElementById('yarim-modal-arkaplan').classList.remove('gizli');
  }

  function yarimModalKapat() {
    document.getElementById('yarim-modal').classList.add('gizli');
    document.getElementById('yarim-modal-arkaplan').classList.add('gizli');
  }

  // ---- Genel onay modali (native confirm() yerine; bazi PWA ortamlarinda
  // confirm() guvenilir calismiyor) ----

  var bekleyenIptal = null;

  // iptalCallback: Vazgec ya da arka plana dokununca bir kez cagrilir.
  function onayAc(mesaj, onayCallback, iptalCallback) {
    bekleyenIptal = iptalCallback || null;
    document.getElementById('onay-mesaj').textContent = mesaj;
    document.getElementById('onay-onayla').onclick = function () {
      bekleyenIptal = null;
      onayModalKapat();
      onayCallback();
    };
    document.getElementById('onay-vazgec').onclick = onayModalKapat;
    document.getElementById('onay-modal').classList.remove('gizli');
    document.getElementById('onay-modal-arkaplan').classList.remove('gizli');
  }

  function onayModalKapat() {
    document.getElementById('onay-modal').classList.add('gizli');
    document.getElementById('onay-modal-arkaplan').classList.add('gizli');
    var iptal = bekleyenIptal;
    bekleyenIptal = null;
    if (iptal) iptal();
  }

  // ---- Konum arayuzu (CLAUDE.md bolum 10) ----

  function kartMesafeGuncelle(metin) {
    var el = document.getElementById('tarla-karti-mesafe');
    if (el) el.textContent = metin ? ' · ' + metin : '';
  }

  // Ust cubuktaki "Konum" anahtari: acik / kapali / izin reddedildi.
  function konumButonuGuncelle(acik, reddedildi) {
    var b = document.getElementById('konum-buton');
    if (!b) return;
    b.classList.toggle('acik', !!acik);
    b.classList.toggle('reddedildi', !!reddedildi && !acik);
    b.setAttribute('aria-pressed', acik ? 'true' : 'false');
    // Gorunen yazi kisa (ust cubuk tek satir); tam anlam ekran okuyucuda.
    b.setAttribute('aria-label', acik ? 'Konum açık' : (reddedildi ? 'Konum izni yok' : 'Konum kapalı'));
    b.innerHTML = ikonHtml('konum') + (acik ? 'Açık' : (reddedildi ? 'İzin yok' : 'Kapalı'));
  }

  // "En yakin acik tarla" butonu: yakin tarla yoksa ya da konum bilinmiyorsa gizli.
  function enYakinButonuGuncelle(tarla, metre) {
    var b = document.getElementById('en-yakin-buton');
    if (!b) return;
    if (!tarla) { b.classList.add('gizli'); return; }
    b.innerHTML = ikonHtml('hedef') + 'En yakın açık tarla · ' + esc(Konum.mesafeMetni(metre));
    b.title = tarla.ad;
    b.classList.remove('gizli');
  }

  function konumAciklamaAc(paylasCallback, simdiDegilCallback) {
    document.getElementById('konum-modal-paylas').onclick = function () {
      konumModalKapat();
      paylasCallback();
    };
    document.getElementById('konum-modal-vazgec').onclick = function () {
      konumModalKapat();
      if (simdiDegilCallback) simdiDegilCallback();
    };
    document.getElementById('konum-modal').classList.remove('gizli');
    document.getElementById('konum-modal-arkaplan').classList.remove('gizli');
  }

  function konumModalKapat() {
    document.getElementById('konum-modal').classList.add('gizli');
    document.getElementById('konum-modal-arkaplan').classList.add('gizli');
  }

  // ---- Toast ----
  var toastZamanlayici = null;

  function toastGoster(metin, tur) {
    var el = document.getElementById('bildirim-toast');
    el.textContent = metin;
    el.className = 'toast' + (tur === 'hata' ? ' toast-hata' : ' toast-bilgi');
    el.classList.remove('gizli');
    if (toastZamanlayici) clearTimeout(toastZamanlayici);
    toastZamanlayici = setTimeout(function () { el.classList.add('gizli'); }, 4500);
  }

  function hosgeldinGoster(ad) {
    var el = document.getElementById('hosgeldin-toast');
    el.textContent = 'Merhaba ' + ad;
    el.classList.remove('gizli');
    setTimeout(function () { el.classList.add('gizli'); }, 3000);
  }

  // ---- Cevrimdisi banner ----
  function cevrimdisiBannerAyarla(gizliMi, metin) {
    var el = document.getElementById('cevrimdisi-banner');
    if (gizliMi) { el.classList.add('gizli'); return; }
    el.textContent = metin;
    el.classList.remove('gizli');
  }

  // ---- Kuyruk sayaci ----
  function kuyrukSayaciGuncelle(n) {
    var el = document.getElementById('kuyruk-sayac');
    if (n > 0) {
      el.textContent = 'Gönderilmeyi bekliyor: ' + n;
      el.classList.remove('gizli');
    } else {
      el.classList.add('gizli');
    }
  }

  function kuyrukSonucBildir(kayit, yanit) {
    if (!yanit || yanit.ok) {
      if (yanit && yanit.zatenTamam) {
        toastGoster('Bu iş zaten ' + (yanit.tamamlayan || '') + ' tarafından tamamlanmıştı.', 'bilgi');
      }
      return;
    }
    toastGoster(HATA_METNI[yanit.hata] || 'Bir hata oldu, tekrar denendi.', 'hata');
  }

  return {
    ozetGuncelle: ozetGuncelle,
    lejantGuncelle: lejantGuncelle,
    cipleriGuncelle: cipleriGuncelle,
    altCipleriGuncelle: altCipleriGuncelle,
    faaliyetOzetGuncelle: faaliyetOzetGuncelle,
    faaliyetOzetDetayKapat: faaliyetOzetDetayKapat,
    yoneticiOzetGuncelle: yoneticiOzetGuncelle,
    sheetLinkAyarla: sheetLinkAyarla,
    yoneticiKartGoster: yoneticiKartGoster,
    listeyiGuncelle: listeyiGuncelle,
    kartGoster: kartGoster,
    kartGizle: kartGizle,
    gecmisListesiHtml: gecmisListesiHtml,
    yarimModalAc: yarimModalAc,
    yarimModalKapat: yarimModalKapat,
    onayAc: onayAc,
    onayModalKapat: onayModalKapat,
    toastGoster: toastGoster,
    hosgeldinGoster: hosgeldinGoster,
    cevrimdisiBannerAyarla: cevrimdisiBannerAyarla,
    kuyrukSayaciGuncelle: kuyrukSayaciGuncelle,
    kuyrukSonucBildir: kuyrukSonucBildir,
    kartMesafeGuncelle: kartMesafeGuncelle,
    konumButonuGuncelle: konumButonuGuncelle,
    enYakinButonuGuncelle: enYakinButonuGuncelle,
    konumAciklamaAc: konumAciklamaAc,
    konumModalKapat: konumModalKapat,
    renkSinifi: renkSinifi,
    havaStr: havaStr,
    sayiStr: sayiStr,
    dozStr: dozStr,
    ikonHtml: ikonHtml,
    bugunIstanbul: bugunIstanbul,
    sezonYili: sezonYili,
    ekimTarihiKontrol: ekimTarihiKontrol,
    tarihStr: tarihStr,
    gecenSureStr: gecenSureStr,
    istanbulDamgasi: istanbulDamgasi,
    istanbulMs: istanbulMs
  };
})();

// Node testleri icin (tarayicida module tanimsizdir).
if (typeof module !== 'undefined') module.exports = Arayuz;
