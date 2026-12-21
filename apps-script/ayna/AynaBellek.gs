// Kopya itmesi sirasinda ortak okuma bellegi (docs/features/13-copy.md 13.2): hesaplanan sekmeler ayni makine
// sekmelerini bir kez okur. Kapaliyken (butun API istekleri) hicbir sey saklanmaz.
// Acikken donen dizi ve nesneler paylasilir: cagiran onlari degistirmemeli.
var AYNA_BELLEK_ = null;

function aynaBellekAc_() {
  AYNA_BELLEK_ = {};
}

function aynaBellekKapat_() {
  AYNA_BELLEK_ = null;
}

// ad: okumayi ayirt eden her seyi icermeli (or. sekme adi).
function aynaBellek_(ad, uret) {
  if (!AYNA_BELLEK_) return uret();
  if (!Object.prototype.hasOwnProperty.call(AYNA_BELLEK_, ad)) AYNA_BELLEK_[ad] = uret();
  return AYNA_BELLEK_[ad];
}
