// Soforun tarla karti (docs/features/05-driver-app.md): isler, girdiler, makine,
// eylem dugmeleri; yarim-kaldi penceresi ve karttaki mesafe.

var Arayuz = (typeof Arayuz !== 'undefined' && Arayuz) || (typeof globalThis !== 'undefined' && globalThis.Arayuz) || {};
if (typeof globalThis !== 'undefined') globalThis.Arayuz = Arayuz;

(function (A) {
  var esc = A.esc, sayiStr = A.sayiStr, dozStr = A.dozStr, tarihStr = A.tarihStr, renkSinifi = A.renkSinifi, saatStr = A.saatStr;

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

  function kartMesafeGuncelle(metin) {
    var el = document.getElementById('tarla-karti-mesafe');
    if (el) el.textContent = metin ? ' · ' + metin : '';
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

  Object.assign(A, {
    makineSatiri: makineSatiri,
    kartGoster: kartGoster,
    kartMesafeGuncelle: kartMesafeGuncelle,
    yarimModalAc: yarimModalAc,
    yarimModalKapat: yarimModalKapat
  });
})(Arayuz);

// Node testleri icin (tarayicida module tanimsizdir).
if (typeof module !== 'undefined') module.exports = Arayuz;
