// Konum arayuzu (docs/features/07-location.md): ust cubuktaki anahtar,
// "En yakin acik tarla" dugmesi ve ilk acilistaki aciklama penceresi.

var Arayuz = (typeof Arayuz !== 'undefined' && Arayuz) || (typeof globalThis !== 'undefined' && globalThis.Arayuz) || {};
if (typeof globalThis !== 'undefined') globalThis.Arayuz = Arayuz;

(function (A) {
  var esc = A.esc, ikonHtml = A.ikonHtml;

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

  Object.assign(A, {
    konumButonuGuncelle: konumButonuGuncelle,
    enYakinButonuGuncelle: enYakinButonuGuncelle,
    konumAciklamaAc: konumAciklamaAc,
    konumModalKapat: konumModalKapat
  });
})(Arayuz);

// Node testleri icin (tarayicida module tanimsizdir).
if (typeof module !== 'undefined') module.exports = Arayuz;
