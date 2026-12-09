// Hava dashboard sayfasi: Windy iframe, 7 gunluk kartlar, saatlik grafikler
// (spec: docs/superpowers/specs/2026-12-09-hava-durumu-design.md). Renk/stil
// kurallari dataviz becerisinin referans paletinden (tek-seri grafikler).

var HavaSayfa = (function () {
  var ENLEM = 40.4, BOYLAM = 26.6;

  var RENK = {
    sicaklik: '#f47230',
    ruzgar: '#257de0',
    yagis: '#00b894',
    izgara: '#e7e7e7',
    taban: '#c2c2c2',
    inkIkincil: '#666666'
  };

  var grafikler = {};

  function suankiSaatStr() {
    var d = new Date();
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':00';
  }

  function saatEtiketi(saat) { return saat.slice(11, 16); }

  function gunlukKartlariCiz(gunler) {
    document.getElementById('hava-gunluk-kartlar').innerHTML = gunler.map(function (g) {
      return '<div class="hava-gun-karti"><div>' + g.tarih + '</div><div>' + g.ikon + '</div>' +
        '<div>' + g.maksSicaklik + '° / ' + g.minSicaklik + '°</div><div>' + g.yagisMm + ' mm</div></div>';
    }).join('');
  }

  // Ortak eksen stili: hairline, recessive gridline/axis (dataviz: marks-and-anatomy).
  function eksenler(birimSonek) {
    return {
      x: { grid: { color: RENK.izgara, lineWidth: 1 }, border: { color: RENK.taban }, ticks: { color: RENK.inkIkincil, maxTicksLimit: 8 } },
      y: {
        grid: { color: RENK.izgara, lineWidth: 1 }, border: { color: RENK.taban }, ticks: { color: RENK.inkIkincil },
        beginAtZero: true,
        title: birimSonek ? { display: true, text: birimSonek, color: RENK.inkIkincil } : undefined
      }
    };
  }

  function ciz(canvasId, tip, etiketler, veri, renk, birim, tooltipEk) {
    if (grafikler[canvasId]) grafikler[canvasId].destroy();
    var ctx = document.getElementById(canvasId).getContext('2d');
    var ayarlar = {
      type: tip,
      data: {
        labels: etiketler,
        datasets: [{
          data: veri,
          borderColor: renk,
          backgroundColor: tip === 'line' ? renk + '1a' : renk,
          fill: tip === 'line',
          tension: 0.3,
          borderWidth: tip === 'line' ? 2 : 0,
          pointRadius: 4,
          pointBorderWidth: 2,
          pointBorderColor: '#ffffff',
          pointBackgroundColor: renk,
          borderRadius: tip === 'bar' ? 4 : 0,
          barThickness: tip === 'bar' ? 'flex' : undefined,
          maxBarThickness: 24
        }]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: tooltipEk ? {
              label: function (ctxItem) { return ctxItem.parsed.y + ' ' + birim + ' · ' + tooltipEk[ctxItem.dataIndex]; }
            } : {
              label: function (ctxItem) { return ctxItem.parsed.y + ' ' + birim; }
            }
          }
        },
        scales: eksenler(birim)
      }
    };
    grafikler[canvasId] = new Chart(ctx, ayarlar);
  }

  function saatlikGrafikleriCiz(saatler) {
    var etiketler = saatler.map(function (s) { return saatEtiketi(s.saat); });
    ciz('hava-sicaklik-grafik', 'line', etiketler, saatler.map(function (s) { return s.sicaklik; }), RENK.sicaklik, '°C');
    ciz('hava-ruzgar-grafik', 'bar', etiketler, saatler.map(function (s) { return s.ruzgarHizi; }), RENK.ruzgar, 'km/s',
      saatler.map(function (s) { return s.ruzgarYonu; }));
    ciz('hava-yagis-grafik', 'bar', etiketler, saatler.map(function (s) { return s.yagisMm; }), RENK.yagis, 'mm');
  }

  function veriyiIsle(apiYaniti) {
    gunlukKartlariCiz(HavaYardimci.gunlukListesi(apiYaniti));
    var zamanDizisi = apiYaniti.hourly ? apiYaniti.hourly.time : [];
    var indeks = HavaYardimci.ilkGelecekSaatIndeksi(zamanDizisi, suankiSaatStr());
    saatlikGrafikleriCiz(HavaYardimci.saatlikListesi(apiYaniti, indeks, 24));
  }

  function baslat() {
    document.getElementById('hava-geri').addEventListener('click', function () { history.back(); });
    document.getElementById('hava-windy-iframe').src = HavaYardimci.windyGommeUrl(ENLEM, BOYLAM);

    var onbellek = Depo.oku('hava');
    if (onbellek) veriyiIsle(onbellek.veri);

    fetch(HavaYardimci.openMeteoUrl(ENLEM, BOYLAM))
      .then(function (r) { return r.json(); })
      .then(function (veri) { Depo.kaydet('hava', veri); veriyiIsle(veri); })
      .catch(function () { /* onbellek zaten islendiyse sorun yok */ });
  }

  return { baslat: baslat };
})();

document.addEventListener('DOMContentLoaded', function () { HavaSayfa.baslat(); });
