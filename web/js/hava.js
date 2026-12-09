// Hava dashboard sayfasi: Windy iframe, 7 gunluk kartlar, saatlik grafikler
// (spec: docs/superpowers/specs/2026-12-09-hava-durumu-design.md). Renk/stil
// kurallari dataviz becerisinin referans paletinden.

var HavaSayfa = (function () {
  var ENLEM = 40.66528, BOYLAM = 26.88028; // Evrese
  var BAYATLIK_ESIGI_MS = 60 * 60 * 1000;

  var RENK = {
    sicaklik: '#f47230',
    ruzgar: '#257de0',
    ruzgarHamle: '#ec4647',
    yagis: '#00b894',
    izgara: '#e7e7e7',
    taban: '#c2c2c2',
    inkIkincil: '#666666'
  };

  var grafikler = {};
  var sonVeri = null;
  var seciliTarih = null;

  function saatEtiketi(saat) { return saat.slice(11, 16); }

  function gunlukKartlariCiz(gunler) {
    var kutu = document.getElementById('hava-gunluk-kartlar');
    kutu.innerHTML = gunler.map(function (g, i) {
      var etiket = i === 0 ? 'Bugün' : HavaYardimci.gunAdiKisa(g.tarih);
      var seciliSinif = g.tarih === seciliTarih ? ' hava-gun-karti-secili' : '';
      return '<button type="button" class="hava-gun-karti' + seciliSinif + '" data-tarih="' + g.tarih + '">' +
        '<div>' + etiket + '</div><div class="hava-gun-ay">' + HavaYardimci.gunAy(g.tarih) + '</div>' +
        '<div>' + g.ikon + '</div><div>' + g.maksSicaklik + '° / ' + g.minSicaklik + '°</div>' +
        '<div>' + g.yagisMm + ' mm</div></button>';
    }).join('');
    Array.prototype.forEach.call(kutu.querySelectorAll('button'), function (b) {
      b.addEventListener('click', function () {
        seciliTarih = b.getAttribute('data-tarih');
        guncelGorunumuCiz();
      });
    });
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

  // Ruzgar hizi (bar) + ani ruzgarlar (ustte farkli renkte cizgi). Iki seri oldugu
  // icin legend acik (dataviz: >=2 seri -> legend hep gorunur).
  function cizRuzgarGrafigi(etiketler, hizlar, hamleler, yonler) {
    var canvasId = 'hava-ruzgar-grafik';
    if (grafikler[canvasId]) grafikler[canvasId].destroy();
    var ctx = document.getElementById(canvasId).getContext('2d');
    grafikler[canvasId] = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: etiketler,
        datasets: [
          {
            label: 'Rüzgar hızı',
            data: hizlar,
            backgroundColor: RENK.ruzgar,
            borderRadius: 4,
            maxBarThickness: 24
          },
          {
            type: 'line',
            label: 'Ani rüzgarlar',
            data: hamleler,
            borderColor: RENK.ruzgarHamle,
            backgroundColor: RENK.ruzgarHamle,
            borderWidth: 2,
            tension: 0.3,
            fill: false,
            pointRadius: 4,
            pointBorderWidth: 2,
            pointBorderColor: '#ffffff',
            pointBackgroundColor: RENK.ruzgarHamle
          }
        ]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { display: true, labels: { color: RENK.inkIkincil, boxWidth: 12, usePointStyle: true } },
          tooltip: {
            callbacks: {
              label: function (ctxItem) {
                if (ctxItem.datasetIndex === 0) return ctxItem.parsed.y + ' km/s · ' + yonler[ctxItem.dataIndex];
                return 'Ani: ' + ctxItem.parsed.y + ' km/s';
              }
            }
          }
        },
        scales: eksenler('km/s')
      }
    });
  }

  function saatlikGrafikleriCiz(saatler) {
    var etiketler = saatler.map(function (s) { return saatEtiketi(s.saat); });
    ciz('hava-sicaklik-grafik', 'line', etiketler, saatler.map(function (s) { return s.sicaklik; }), RENK.sicaklik, '°C');
    cizRuzgarGrafigi(etiketler,
      saatler.map(function (s) { return s.ruzgarHizi; }),
      saatler.map(function (s) { return s.ruzgarHamlesi; }),
      saatler.map(function (s) { return s.ruzgarYonu; }));
    ciz('hava-yagis-grafik', 'bar', etiketler, saatler.map(function (s) { return s.yagisMm; }), RENK.yagis, 'mm');
  }

  function guncellemeNotuCiz(zaman) {
    var not = document.getElementById('hava-guncelleme-notu');
    if (zaman && Date.now() - zaman > BAYATLIK_ESIGI_MS) {
      not.textContent = 'Veriler güncel değil · son güncelleme ' + HavaYardimci.saatDakika(zaman);
      not.classList.remove('gizli');
    } else {
      not.classList.add('gizli');
    }
  }

  function bosDurumGoster(mesaj) {
    var el = document.getElementById('hava-bos-mesaj');
    el.textContent = mesaj;
    el.classList.remove('gizli');
    document.getElementById('hava-grafikler-kutu').classList.add('gizli');
  }

  function guncelGorunumuCiz() {
    if (!sonVeri) return;
    var apiYaniti = sonVeri.veri;
    gunlukKartlariCiz(HavaYardimci.gunlukListesi(apiYaniti));
    if (typeof Chart === 'undefined') { bosDurumGoster('Grafikler yüklenemedi.'); return; }
    document.getElementById('hava-bos-mesaj').classList.add('gizli');
    document.getElementById('hava-grafikler-kutu').classList.remove('gizli');
    var zamanDizisi = apiYaniti.hourly ? apiYaniti.hourly.time : [];
    var indeks = HavaYardimci.ilkGelecekSaatIndeksi(zamanDizisi, seciliTarih + 'T00:00');
    saatlikGrafikleriCiz(HavaYardimci.saatlikListesi(apiYaniti, indeks, 24));
  }

  function veriyiIsle(apiYaniti, zaman) {
    sonVeri = { veri: apiYaniti, zaman: zaman };
    if (!seciliTarih) seciliTarih = HavaYardimci.bugununTarihiIstanbul(new Date());
    guncelGorunumuCiz();
    guncellemeNotuCiz(zaman);
  }

  function veriYokGoster() {
    bosDurumGoster('Hava verisi alınamadı.');
  }

  function baslat() {
    document.getElementById('hava-geri').addEventListener('click', function () {
      if (history.length > 1) history.back();
      else window.location.href = 'index.html';
    });
    document.getElementById('hava-windy-iframe').src = HavaYardimci.windyGommeUrl(ENLEM, BOYLAM);

    var onbellek = Depo.oku('hava');
    if (onbellek && HavaYardimci.guncelOzet(onbellek.veri)) veriyiIsle(onbellek.veri, onbellek.zaman);
    else veriYokGoster();

    fetch(HavaYardimci.openMeteoUrl(ENLEM, BOYLAM))
      .then(function (r) { if (!r.ok) throw new Error('hava: http ' + r.status); return r.json(); })
      .then(function (veri) {
        if (!HavaYardimci.guncelOzet(veri)) throw new Error('hava: gecersiz yanit');
        Depo.kaydet('hava', veri);
        veriyiIsle(veri, Date.now());
      })
      .catch(function () {
        if (!sonVeri) veriYokGoster();
        else guncellemeNotuCiz(sonVeri.zaman);
      });
  }

  return { baslat: baslat };
})();

document.addEventListener('DOMContentLoaded', function () { HavaSayfa.baslat(); });
