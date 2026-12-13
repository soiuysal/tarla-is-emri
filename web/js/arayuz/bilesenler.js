// Ortak bilesenler: onay penceresi, toast, hosgeldin, cevrimdisi seridi,
// kuyruk sayaci ve sonuc bildirimi, tarla kartini kapatma.

var Arayuz = (typeof Arayuz !== 'undefined' && Arayuz) || (typeof globalThis !== 'undefined' && globalThis.Arayuz) || {};
if (typeof globalThis !== 'undefined') globalThis.Arayuz = Arayuz;

(function (A) {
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

  function kartGizle() {
    document.getElementById('tarla-karti').classList.add('gizli');
    document.getElementById('tarla-karti-arkaplan').classList.add('gizli');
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

  Object.assign(A, {
    kartGizle: kartGizle,
    onayAc: onayAc,
    onayModalKapat: onayModalKapat,
    toastGoster: toastGoster,
    hosgeldinGoster: hosgeldinGoster,
    cevrimdisiBannerAyarla: cevrimdisiBannerAyarla,
    kuyrukSayaciGuncelle: kuyrukSayaciGuncelle,
    kuyrukSonucBildir: kuyrukSonucBildir
  });
})(Arayuz);

// Node testleri icin (tarayicida module tanimsizdir).
if (typeof module !== 'undefined') module.exports = Arayuz;
