// Hava dashboard sayfasi: Windy iframe, 7 gunluk kartlar, saatlik grafikler
// (spec: docs/superpowers/specs/2026-12-09-hava-durumu-design.md). Renk/stil
// kurallari dataviz becerisinin referans paletinden.

var HavaSayfa = (function () {
  var RENK = {
    sicaklik: '#f47230',
    ruzgar: '#257de0',
    ruzgarHamle: '#ec4647',
    yagis: '#00b894',
    izgara: '#e7e7e7',
    taban: '#c2c2c2',
    inkIkincil: '#666666'
  };

  // Yagis ekseninin tavani bunun altina inmez: 0,1 mm'lik gun saganak gibi
  // gorunmesin. Daha yuksek bir saat olursa Chart.js ekseni kendisi buyutur.
  // 5 mm veriye dayanir: Evrese'nin Open-Meteo gecmisinde (2006-2025) yagisli
  // saatlerin %99'u 4,6 mm'nin altinda; 5 mm yilda yalniz 6-8 saat asiliyor.
  var YAGIS_EN_AZ_TAVAN_MM = 5;

  var grafikler = {};
  var sonVeri = null;
  var seciliTarih = null;

  function saatEtiketi(saat) { return saat.slice(11, 16); }

  function kartSecimGuncelle(kutu) {
    Array.prototype.forEach.call(kutu.querySelectorAll('button'), function (b) {
      b.classList.toggle('hava-gun-karti-secili', b.getAttribute('data-tarih') === seciliTarih);
    });
  }

  function gunlukKartlariCiz(gunler) {
    var kutu = document.getElementById('hava-gunluk-kartlar');
    kutu.innerHTML = gunler.map(function (g, i) {
      var etiket = i === 0 ? 'Bugün' : HavaYardimci.gunAdiKisa(g.tarih);
      var seciliSinif = g.tarih === seciliTarih ? ' hava-gun-karti-secili' : '';
      return '<button type="button" class="hava-gun-karti' + seciliSinif + '" data-tarih="' + g.tarih + '">' +
        '<div>' + etiket + '</div><div class="hava-gun-ay">' + HavaYardimci.gunAy(g.tarih) + '</div>' +
        '<div>' + g.ikon + '</div><div>' + g.maksSicaklik + '° / ' + g.minSicaklik + '°</div>' +
        '<div>' + HavaYardimci.mmStr(g.yagisMm) + ' mm</div></button>';
    }).join('');
    Array.prototype.forEach.call(kutu.querySelectorAll('button'), function (b) {
      b.addEventListener('click', function () {
        seciliTarih = b.getAttribute('data-tarih');
        kartSecimGuncelle(kutu);
        saatlikGrafikleriGuncelle();
      });
    });
  }

  // Ortak eksen stili: hairline, recessive gridline/axis (dataviz: marks-and-anatomy).
  function eksenler(birimSonek, enAzTavan) {
    return {
      x: { grid: { color: RENK.izgara, lineWidth: 1 }, border: { color: RENK.taban }, ticks: { color: RENK.inkIkincil, maxTicksLimit: 8 } },
      y: {
        grid: { color: RENK.izgara, lineWidth: 1 }, border: { color: RENK.taban }, ticks: { color: RENK.inkIkincil },
        beginAtZero: true,
        suggestedMax: enAzTavan,
        title: birimSonek ? { display: true, text: birimSonek, color: RENK.inkIkincil } : undefined
      }
    };
  }

  // Tek-seri (cizgi ya da bar) veri seti; etiketFn tooltip metnini uretir.
  function tekSeriDataset(etiket, veri, renk, tip, birim, tooltipEk) {
    return {
      label: etiket,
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
      maxBarThickness: 24,
      etiketFn: function (ctxItem) {
        return ctxItem.parsed.y + ' ' + birim + (tooltipEk ? ' · ' + tooltipEk[ctxItem.dataIndex] : '');
      }
    };
  }

  // Ayni canvas icin ikinci cagrida (gun secimi degisince) yeniden olusturmak
  // yerine var olan Chart.js nesnesinin verisini gunceller (efficiency).
  function ciz(canvasId, tip, etiketler, datasetler, birim, legendGoster, enAzTavan) {
    var mevcut = grafikler[canvasId];
    if (mevcut) {
      mevcut.data.labels = etiketler;
      datasetler.forEach(function (ds, i) { Object.assign(mevcut.data.datasets[i], ds); });
      mevcut.update();
      return;
    }
    var ctx = document.getElementById(canvasId).getContext('2d');
    grafikler[canvasId] = new Chart(ctx, {
      type: tip,
      data: { labels: etiketler, datasets: datasetler },
      options: {
        responsive: true,
        plugins: {
          legend: { display: !!legendGoster, labels: { color: RENK.inkIkincil, boxWidth: 12, usePointStyle: true } },
          tooltip: {
            callbacks: {
              label: function (ctxItem) { return datasetler[ctxItem.datasetIndex].etiketFn(ctxItem); }
            }
          }
        },
        scales: eksenler(birim, enAzTavan)
      }
    });
  }

  function saatlikGrafikleriCiz(saatler) {
    var etiketler = saatler.map(function (s) { return saatEtiketi(s.saat); });
    ciz('hava-sicaklik-grafik', 'line', etiketler,
      [tekSeriDataset('Sıcaklık', saatler.map(function (s) { return s.sicaklik; }), RENK.sicaklik, 'line', '°C')], '°C');

    // Ruzgar hizi (bar) + ani ruzgarlar (ustte farkli renkte cizgi). Iki seri
    // oldugu icin legend acik (dataviz: >=2 seri -> legend hep gorunur).
    ciz('hava-ruzgar-grafik', 'bar', etiketler, [
      tekSeriDataset('Rüzgar hızı', saatler.map(function (s) { return s.ruzgarHizi; }), RENK.ruzgar, 'bar', 'km/s',
        saatler.map(function (s) { return s.ruzgarYonu; })),
      {
        type: 'line', label: 'Ani rüzgarlar',
        data: saatler.map(function (s) { return s.ruzgarHamlesi; }),
        borderColor: RENK.ruzgarHamle, backgroundColor: RENK.ruzgarHamle,
        borderWidth: 2, tension: 0.3, fill: false,
        pointRadius: 4, pointBorderWidth: 2, pointBorderColor: '#ffffff', pointBackgroundColor: RENK.ruzgarHamle,
        etiketFn: function (ctxItem) { return 'Ani: ' + ctxItem.parsed.y + ' km/s'; }
      }
    ], 'km/s', true);

    ciz('hava-yagis-grafik', 'bar', etiketler,
      [tekSeriDataset('Yağış', saatler.map(function (s) { return s.yagisMm; }), RENK.yagis, 'bar', 'mm')], 'mm', false, YAGIS_EN_AZ_TAVAN_MM);
  }

  function guncellemeNotuCiz(zaman) {
    var not = document.getElementById('hava-guncelleme-notu');
    if (zaman && Date.now() - zaman > HavaYardimci.BAYATLIK_ESIGI_MS) {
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

  function saatlikGrafikleriGuncelle() {
    if (!sonVeri) return;
    if (typeof Chart === 'undefined') { bosDurumGoster('Grafikler yüklenemedi.'); return; }
    document.getElementById('hava-bos-mesaj').classList.add('gizli');
    document.getElementById('hava-grafikler-kutu').classList.remove('gizli');
    var apiYaniti = sonVeri.veri;
    var toplam = document.getElementById('hava-yagis-toplam');
    toplam.textContent = HavaYardimci.yagisToplamMetni(apiYaniti, seciliTarih);
    toplam.classList.toggle('gizli', !toplam.textContent);
    var zamanDizisi = apiYaniti.hourly ? apiYaniti.hourly.time : [];
    var indeks = HavaYardimci.ilkGelecekSaatIndeksi(zamanDizisi, seciliTarih + 'T00:00');
    saatlikGrafikleriCiz(HavaYardimci.saatlikListesi(apiYaniti, indeks, 24));
  }

  function guncelGorunumuCiz() {
    if (!sonVeri) return;
    gunlukKartlariCiz(HavaYardimci.gunlukListesi(sonVeri.veri));
    saatlikGrafikleriGuncelle();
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
    document.getElementById('hava-windy-iframe').src = HavaYardimci.windyGommeUrl(HavaYardimci.KONUM.enlem, HavaYardimci.KONUM.boylam);

    var onbellek = Depo.oku('hava');
    if (onbellek && HavaYardimci.guncelOzet(onbellek.veri)) veriyiIsle(onbellek.veri, onbellek.zaman);
    else veriYokGoster();

    HavaGetir.getir(HavaYardimci.KONUM.enlem, HavaYardimci.KONUM.boylam)
      .then(function (veri) {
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
