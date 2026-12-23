// Kopya itmesi sirasinda ortak okuma bellegi (docs/features/13-copy.md 13.2): hesaplanan sekmeler ayni makine
// sekmelerini bir kez okur. Kapaliyken (butun API istekleri) hicbir sey saklanmaz.
// Acikken donen dizi ve nesneler paylasilir: cagiran onlari degistirmemeli.
var AYNA_BELLEK_ = null; // { derinlik, acilisMs, degerler }

// Ic ice acilabilir: ic acilis ayni bellegi kullanir. Her acilisin kapanisi finally icinde olmali.
function aynaBellekAc_() {
  if (!AYNA_BELLEK_) AYNA_BELLEK_ = { derinlik: 0, acilisMs: Date.now(), degerler: {} };
  AYNA_BELLEK_.derinlik++;
}

function aynaBellekKapat_() {
  if (AYNA_BELLEK_ && --AYNA_BELLEK_.derinlik < 1) AYNA_BELLEK_ = null;
}

// Simdi okunan verinin guvenli zamani: bellek acikken acilisi (satirlar o andan beri herhangi bir anda okunmus olabilir).
function aynaBellekMs_() {
  return AYNA_BELLEK_ ? AYNA_BELLEK_.acilisMs : Date.now();
}

// ad: okumayi ayirt eden her seyi icermeli (or. sekme adi).
function aynaBellek_(ad, uret) {
  if (!AYNA_BELLEK_) return uret();
  var degerler = AYNA_BELLEK_.degerler;
  if (!Object.prototype.hasOwnProperty.call(degerler, ad)) degerler[ad] = uret();
  return degerler[ad];
}
