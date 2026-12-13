// Sofor ekraninin is listesi parcalari (docs/features/05-driver-app.md): ust
// ozet, is turu cipleri, faaliyet ozeti ve liste gorunumu.

var Arayuz = (typeof Arayuz !== 'undefined' && Arayuz) || (typeof globalThis !== 'undefined' && globalThis.Arayuz) || {};
if (typeof globalThis !== 'undefined') globalThis.Arayuz = Arayuz;

(function (A) {
  var esc = A.esc, sayiStr = A.sayiStr, renkSinifi = A.renkSinifi;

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

  Object.assign(A, {
    ozetGuncelle: ozetGuncelle,
    cipleriGuncelle: cipleriGuncelle,
    altCipleriGuncelle: altCipleriGuncelle,
    listeyiGuncelle: listeyiGuncelle,
    faaliyetOzetGuncelle: faaliyetOzetGuncelle,
    faaliyetOzetDetayAc: faaliyetOzetDetayAc,
    faaliyetOzetDetayKapat: faaliyetOzetDetayKapat,
    faaliyetMetrikleri: _faaliyetMetrikleriHesapla
  });
})(Arayuz);

// Node testleri icin (tarayicida module tanimsizdir).
if (typeof module !== 'undefined') module.exports = Arayuz;
