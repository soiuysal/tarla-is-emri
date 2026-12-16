// Yonetici ekran parcalari (docs/features/06-manager-app.md): donem ozeti, tarla
// karti (geri al + gecmis) ve gecmis listesi. Yalniz yoneticide, yonetici-ana.js
// ile birlikte tembel yuklenir; index.html ve sw.js listesinde yoktur.

var Arayuz = (typeof Arayuz !== 'undefined' && Arayuz) || (typeof globalThis !== 'undefined' && globalThis.Arayuz) || {};
if (typeof globalThis !== 'undefined') globalThis.Arayuz = Arayuz;

(function (A) {
  var esc = A.esc, sayiStr = A.sayiStr, dozStr = A.dozStr, tarihStr = A.tarihStr, renkSinifi = A.renkSinifi, saatStr = A.saatStr, saatVeTarihStr = A.saatVeTarihStr, makineSatiri = A.makineSatiri;

  // ---- Yonetici ekrani: filtrelenmis donemin ozeti (toplam/tamamlanan/
  // kalan donum, is sayilari, sofor basina bugun tamamlanan) ----
  function _yoneticiMetrikleriHesapla(isler) {
    var m = A.faaliyetMetrikleri(isler);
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
      // Sahip karari 2026-12-13: buyuk dugme yerine sag altta kucuk simge.
      html += '<div class="yol-tarifi-satir"><a class="yol-tarifi-simge" href="' + esc(tarla.yol_tarifi_url) +
        '" target="_blank" rel="noopener" aria-label="Yol tarifi" title="Yol tarifi">' +
        '<svg class="ik" aria-hidden="true"><use href="#ik-yol-tarifi"/></svg></a></div>';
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

  Object.assign(A, {
    yoneticiOzetGuncelle: yoneticiOzetGuncelle,
    yoneticiKartGoster: yoneticiKartGoster,
    gecmisListesiHtml: gecmisListesiHtml
  });
})(Arayuz);

// Node testleri icin (tarayicida module tanimsizdir).
if (typeof module !== 'undefined') module.exports = Arayuz;
