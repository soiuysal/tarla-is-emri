// Gun sonu raporunun harita resmi (Apps Script Maps) ve gunluk hava ozeti (Open-Meteo).

var GUN_SONU_RENK_ = { biten: '0x2e9e4f', suren: '0xf2a900', bekleyen: '0xd93025' };
var GUN_SONU_NOKTA_SINIRI_ = 600; // harita adresi cok uzamasin

// isaretli: [{tarla_id, hal}]. Ayni tarlada suren > biten > bekleyen. Donus [{hal, merkez, halkalar:[[enlem,boylam]]}].
function gunSonuHaritaNoktalari_(isaretli, tarlalar) {
  var oncelik = { bekleyen: 1, biten: 2, suren: 3 };
  var haller = {};
  isaretli.forEach(function (i) {
    if (!haller[i.tarla_id] || oncelik[i.hal] > oncelik[haller[i.tarla_id]]) haller[i.tarla_id] = i.hal;
  });
  var secili = tarlalar.filter(function (t) { return haller[t.tarla_id]; });
  var tarlaBasina = Math.max(5, Math.min(24, Math.floor(GUN_SONU_NOKTA_SINIRI_ / (secili.length || 1))));
  var kalanNokta = GUN_SONU_NOKTA_SINIRI_;

  return secili.map(function (t) {
    var halkalar = [];
    try {
      var g = JSON.parse(t.geometri);
      var cokgenler = g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates];
      cokgenler.forEach(function (c) {
        var halka = c[0];
        var adim = Math.max(1, Math.ceil(halka.length / tarlaBasina));
        var seyrek = halka.filter(function (_, n) { return n % adim === 0; })
          .map(function (p) { return [p[1], p[0]]; });
        if (seyrek.length < 3 || seyrek.length + 1 > kalanNokta) return;
        seyrek.push(seyrek[0]);
        kalanNokta -= seyrek.length;
        halkalar.push(seyrek);
      });
    } catch (err) { /* siniri olmayan tarla yalniz isaretle gosterilir */ }
    var merkez = t.merkez_enlem && t.merkez_boylam ? [Number(t.merkez_enlem), Number(t.merkez_boylam)] : null;
    return { hal: haller[t.tarla_id], merkez: merkez, halkalar: halkalar };
  }).filter(function (n) { return n.merkez || n.halkalar.length; });
}

function gunSonuHarita_(noktalar) {
  if (!noktalar.length) return null;
  var harita = Maps.newStaticMap().setSize(600, 380).setLanguage('tr').setMapType(Maps.StaticMap.Type.HYBRID);
  Object.keys(GUN_SONU_RENK_).forEach(function (hal) {
    var grup = noktalar.filter(function (n) { return n.hal === hal; });
    if (!grup.length) return;
    harita.setPathStyle(2, GUN_SONU_RENK_[hal] + 'ff', GUN_SONU_RENK_[hal] + '88');
    grup.forEach(function (n) {
      n.halkalar.forEach(function (halka) {
        harita.beginPath();
        halka.forEach(function (p) { harita.addPoint(p[0], p[1]); });
        harita.endPath();
      });
    });
    // Uzaktan kucuk tarlalar secilsin diye merkeze nokta.
    harita.setMarkerStyle(Maps.StaticMap.MarkerSize.TINY, GUN_SONU_RENK_[hal], '');
    grup.forEach(function (n) { if (n.merkez) harita.addMarker(n.merkez[0], n.merkez[1]); });
  });
  return harita.getBlob().setName('harita.png');
}

// Bugun ve yarin, tek bolge noktasi (HAVA_KONUM_).
function gunSonuHava_(gun) {
  var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + HAVA_KONUM_.enlem + '&longitude=' + HAVA_KONUM_.boylam +
    '&timezone=Europe%2FIstanbul&forecast_days=2&daily=weather_code,temperature_2m_max,temperature_2m_min,' +
    'precipitation_sum,wind_speed_10m_max,wind_direction_10m_dominant';
  var yanit = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (yanit.getResponseCode() !== 200) throw new Error('open-meteo http ' + yanit.getResponseCode());
  var d = JSON.parse(yanit.getContentText()).daily;
  return d.time.map(function (t, i) {
    return {
      ad: t === gun ? 'Bugün' : 'Yarın',
      durum: havaKodMetni_(d.weather_code[i]),
      enAz: Math.round(d.temperature_2m_min[i]), enCok: Math.round(d.temperature_2m_max[i]),
      ruzgar: Math.round(d.wind_speed_10m_max[i]), yon: havaYonHarfi_(d.wind_direction_10m_dominant[i]),
      yagis: yuvarla1_(d.precipitation_sum[i])
    };
  });
}
