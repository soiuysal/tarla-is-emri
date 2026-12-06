// Tarla cokgeni dogrulama ve hesaplari (tarla_ekle icin). Apps Script
// servislerine dokunmaz; Node testlerinden yuklenebilir (test/geometri.test.js).
// Istemci olcum modulu (web/js/olcum.js) ile ayni izdusum formulu kullanilir;
// alan icin SUNUCU degeri esastir.

var GEOMETRI_EN_AZ_KOSE = 3;
var GEOMETRI_EN_COK_KOSE = 200;

// Halka: [[boylam, enlem], ...] (kapatma noktasi yok).
function geometriYerelXY_(halka) {
  var enlem0 = halka[0][1], boylam0 = halka[0][0];
  var kx = 111320 * Math.cos(enlem0 * Math.PI / 180);
  var ky = 110574;
  return halka.map(function (p) {
    return { x: (p[0] - boylam0) * kx, y: (p[1] - enlem0) * ky };
  });
}

function geometriAlanM2_(halka) {
  if (halka.length < 3) return 0;
  var xy = geometriYerelXY_(halka);
  var toplam = 0;
  for (var i = 0; i < xy.length; i++) {
    var s = xy[(i + 1) % xy.length];
    toplam += xy[i].x * s.y - s.x * xy[i].y;
  }
  return Math.abs(toplam) / 2;
}

// Alan agirlikli agirlik merkezi (yerel duzlemde hesaplanip enlem/boylama doner).
function geometriMerkez_(halka) {
  var xy = geometriYerelXY_(halka);
  var a2 = 0, cx = 0, cy = 0;
  for (var i = 0; i < xy.length; i++) {
    var s = xy[(i + 1) % xy.length];
    var c = xy[i].x * s.y - s.x * xy[i].y;
    a2 += c;
    cx += (xy[i].x + s.x) * c;
    cy += (xy[i].y + s.y) * c;
  }
  var enlem0 = halka[0][1], boylam0 = halka[0][0];
  var kx = 111320 * Math.cos(enlem0 * Math.PI / 180);
  var ky = 110574;
  if (Math.abs(a2) < 1e-9) return { enlem: enlem0, boylam: boylam0 };
  return { enlem: enlem0 + (cy / (3 * a2)) / ky, boylam: boylam0 + (cx / (3 * a2)) / kx };
}

function geometriYonu_(a, b, c) {
  var d = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  return d > 1e-9 ? 1 : (d < -1e-9 ? -1 : 0);
}

function geometriNoktaSegmentte_(a, b, p) {
  return Math.min(a.x, b.x) - 1e-9 <= p.x && p.x <= Math.max(a.x, b.x) + 1e-9 &&
    Math.min(a.y, b.y) - 1e-9 <= p.y && p.y <= Math.max(a.y, b.y) + 1e-9;
}

function geometriSegmentKesisir_(a, b, c, d) {
  var o1 = geometriYonu_(a, b, c), o2 = geometriYonu_(a, b, d);
  var o3 = geometriYonu_(c, d, a), o4 = geometriYonu_(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && geometriNoktaSegmentte_(a, b, c)) return true;
  if (o2 === 0 && geometriNoktaSegmentte_(a, b, d)) return true;
  if (o3 === 0 && geometriNoktaSegmentte_(c, d, a)) return true;
  if (o4 === 0 && geometriNoktaSegmentte_(c, d, b)) return true;
  return false;
}

// Komsu olmayan kenarlar kesisiyor mu? (komsu kenarlar ortak koseyi paylasir)
function geometriKendiniKesiyor_(halka) {
  var xy = geometriYerelXY_(halka);
  var n = xy.length;
  for (var i = 0; i < n; i++) {
    for (var j = i + 1; j < n; j++) {
      var komsu = (j === i + 1) || (i === 0 && j === n - 1);
      if (komsu) continue;
      if (geometriSegmentKesisir_(xy[i], xy[(i + 1) % n], xy[j], xy[(j + 1) % n])) return true;
    }
  }
  return false;
}

// -> { ok: true, halka } | { ok: false, hata }
// hata: geometri_hatali | koordinat_gecersiz | koseler_yetersiz | kose_fazla | kendini_kesiyor
function geometriDogrula_(geo) {
  if (!geo || geo.type !== 'Polygon' || !Array.isArray(geo.coordinates) || geo.coordinates.length !== 1 ||
      !Array.isArray(geo.coordinates[0])) {
    return { ok: false, hata: 'geometri_hatali' };
  }
  var ham = geo.coordinates[0];
  var halka = [];
  for (var i = 0; i < ham.length; i++) {
    var p = ham[i];
    if (!Array.isArray(p) || p.length < 2 || typeof p[0] !== 'number' || typeof p[1] !== 'number' ||
        !isFinite(p[0]) || !isFinite(p[1]) || Math.abs(p[1]) > 90 || Math.abs(p[0]) > 180) {
      return { ok: false, hata: 'koordinat_gecersiz' };
    }
    halka.push([p[0], p[1]]);
  }
  // Kapatma noktasini at (ilk = son).
  if (halka.length > 1 && halka[0][0] === halka[halka.length - 1][0] && halka[0][1] === halka[halka.length - 1][1]) {
    halka.pop();
  }
  // Ard arda tekrar eden noktalari tek say.
  var tekil = halka.filter(function (p, k) {
    return k === 0 || p[0] !== halka[k - 1][0] || p[1] !== halka[k - 1][1];
  });
  if (tekil.length < GEOMETRI_EN_AZ_KOSE) return { ok: false, hata: 'koseler_yetersiz' };
  if (tekil.length > GEOMETRI_EN_COK_KOSE) return { ok: false, hata: 'kose_fazla' };
  if (geometriKendiniKesiyor_(tekil)) return { ok: false, hata: 'kendini_kesiyor' };
  return { ok: true, halka: tekil };
}

// Kapali, tek halkali GeoJSON Polygon (koordinatlar 7 ondalik).
function geometriGeoJson_(halka) {
  var yuvarla = function (v) { return Math.round(v * 1e7) / 1e7; };
  var kapali = halka.concat([halka[0]]).map(function (p) { return [yuvarla(p[0]), yuvarla(p[1])]; });
  return { type: 'Polygon', coordinates: [kapali] };
}
