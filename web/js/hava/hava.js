// Hava dashboard sayfasi: Windy iframe, 7 gunluk kartlar, saatlik grafikler
// (spec: docs/superpowers/specs/2026-12-09-hava-durumu-design.md). Renk/stil
// kurallari dataviz becerisinin referans paletinden.

var HavaSayfa = (function () {
  var RENK = {
    ruzgar: '#257de0',
    ruzgarHamle: '#ec4647',
    yagis: '#00b894',
    nem: '#7e57c2',
    izgara: '#e7e7e7',
    taban: '#c2c2c2',
    inkIkincil: '#666666'
  };

  // Yagis ekseninin tavani bunun altina inmez: 0,1 mm'lik gun saganak gibi
  // gorunmesin. Daha yuksek bir saat olursa Chart.js ekseni kendisi buyutur.
  // 5 mm veriye dayanir: Evrese'nin Open-Meteo gecmisinde (2006-2025) yagisli
  // saatlerin %99'u 4,6 mm'nin altinda; 5 mm yilda yalniz 6-8 saat asiliyor.
  var YAGIS_EN_AZ_TAVAN_MM = 5;

  // Ayni mantik sicaklik ve ruzgarda: gunler birbiriyle gozle karsilastirilsin.
  // Evrese 2022-2026: sicaklik -5,3..40 derece (-10..40 hep yeter ve 0 donma
  // cizgisi gorunur); ani ruzgar 50 km/s'i gunlerin yalniz %11'inde geciyor.
  // Asilirsa eksen buyur.
  var SICAKLIK_EKSENI = { enAz: -10, enCok: 40 };
  var RUZGAR_EN_AZ_TAVAN_KMS = 50;

  // Nem yuzdedir: eksen hep 0-100, gunler ve saatler gozle karsilastirilsin.
  var NEM_EKSENI = { enAz: 0, enCok: 100 };

  // Ruzgar yonu oklari grafikle ayni saat eksenine otursun diye butun grafiklerin
  // y ekseni ayni genislikte (hava.css #hava-ruzgar-oklar margin-left ile ayni sayi).
  var Y_EKSEN_GENISLIK = 56;
  var SERIT_SIMGESI = { uygun: '✓', dikkat: '!', uygun_degil: '✕', bilinmiyor: '–' };

  var grafikler = {};
  var sonVeri = null;
  var seciliTarih = null;
  var YONTEMLER = ['pulverizator', 'drone'];
  var seritSonuclari = {}; // yontem -> HavaIlaclama.uygunluk sonucu (24 saat)

  function saatEtiketi(saat) { return saat.slice(11, 16); }

  function kartSecimGuncelle(kutu) {
    Array.prototype.forEach.call(kutu.querySelectorAll('button'), function (b) {
      b.classList.toggle('hava-gun-karti-secili', b.getAttribute('data-tarih') === seciliTarih);
    });
  }

  // Gunluk nem ortalamasi; eski onbellekte nem yoksa satir hic cikmaz.
  function nemSatiri(tarih) {
    var nem = HavaYardimci.gunlukNemOrtalamasi(sonVeri.veri, tarih);
    return nem === null ? '' : '<div>nem %' + nem + '</div>';
  }

  function gunlukKartlariCiz(gunler) {
    var kutu = document.getElementById('hava-gunluk-kartlar');
    kutu.innerHTML = gunler.map(function (g, i) {
      var etiket = i === 0 ? 'Bugün' : HavaYardimci.gunAdiKisa(g.tarih);
      var seciliSinif = g.tarih === seciliTarih ? ' hava-gun-karti-secili' : '';
      return '<button type="button" class="hava-gun-karti' + seciliSinif + '" data-tarih="' + g.tarih + '">' +
        '<div>' + etiket + '</div><div class="hava-gun-ay">' + HavaYardimci.gunAy(g.tarih) + '</div>' +
        '<div>' + g.ikon + '</div><div class="hava-gun-metin">' + g.metin + '</div><div>' + g.maksSicaklik + '° / ' + g.minSicaklik + '°</div>' +
        '<div>' + HavaYardimci.mmStr(g.yagisMm) + ' mm</div>' + nemSatiri(g.tarih) + '</button>';
    }).join('');
    Array.prototype.forEach.call(kutu.querySelectorAll('button'), function (b) {
      b.addEventListener('click', function () {
        seciliTarih = b.getAttribute('data-tarih');
        kartSecimGuncelle(kutu);
        secimiCiz();
      });
    });
  }

  // Ortak eksen stili: hairline, recessive gridline/axis (dataviz: marks-and-anatomy).
  function eksenler(birimSonek, olcek) {
    return {
      x: { offset: true, grid: { color: RENK.izgara, lineWidth: 1 }, border: { color: RENK.taban }, ticks: { color: RENK.inkIkincil, maxTicksLimit: 8 } },
      y: {
        afterFit: function (eksen) { eksen.width = Y_EKSEN_GENISLIK; },
        grid: { color: RENK.izgara, lineWidth: 1 }, border: { color: RENK.taban }, ticks: { color: RENK.inkIkincil },
        beginAtZero: true,
        suggestedMin: olcek && olcek.enAz,
        suggestedMax: olcek && olcek.enCok,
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

  // Soldan saga renk gecisi: her saatin altindaki alan o saatin renginde.
  function yatayGecis(chart, renkler) {
    var alan = chart.chartArea;
    if (!alan) return renkler[0]; // ilk yerlesimden once olcu yok
    var gecis = chart.ctx.createLinearGradient(alan.left, 0, alan.right, 0);
    renkler.forEach(function (renk, i) {
      var konum = (chart.scales.x.getPixelForValue(i) - alan.left) / alan.width;
      gecis.addColorStop(Math.min(1, Math.max(0, konum)), renk);
    });
    return gecis;
  }

  function sicaklikDataset(dereceler) {
    var cizgi = dereceler.map(function (d) { return HavaYardimci.sicaklikRengi(d); });
    var dolgu = dereceler.map(function (d) { return HavaYardimci.sicaklikRengi(d, 0.45); });
    var ds = tekSeriDataset('Sıcaklık', dereceler, cizgi[0], 'line', '°C');
    ds.borderColor = function (c) { return yatayGecis(c.chart, cizgi); };
    ds.backgroundColor = function (c) { return yatayGecis(c.chart, dolgu); };
    ds.pointBackgroundColor = cizgi;
    return ds;
  }

  // Ayni canvas icin ikinci cagrida (gun secimi degisince) yeniden olusturmak
  // yerine var olan Chart.js nesnesinin verisini gunceller (efficiency).
  function ciz(canvasId, tip, etiketler, datasetler, birim, legendGoster, olcek) {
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
        aspectRatio: 2.4,
        // Cizgi iceren grafikler noktalarin yaricapi (4) + beyaz kenari (2) kadar sagdan
        // bosluk birakir; yalniz-bar grafikte ayni bosluk elle verilir ki saat eksenleri hizali kalsin.
        layout: { padding: { right: datasetler.every(function (ds) { return tip === 'bar' && !ds.type; }) ? 6 : 0 } },
        plugins: {
          legend: { display: !!legendGoster, labels: { color: RENK.inkIkincil, boxWidth: 12, usePointStyle: true } },
          tooltip: {
            callbacks: {
              label: function (ctxItem) { return datasetler[ctxItem.datasetIndex].etiketFn(ctxItem); }
            }
          }
        },
        scales: eksenler(birim, olcek)
      }
    });
  }

  function saatlikGrafikleriCiz(saatler) {
    var etiketler = saatler.map(function (s) { return saatEtiketi(s.saat); });
    ciz('hava-sicaklik-grafik', 'line', etiketler,
      [sicaklikDataset(saatler.map(function (s) { return s.sicaklik; }))], '°C', false, SICAKLIK_EKSENI);

    ciz('hava-nem-grafik', 'line', etiketler,
      [tekSeriDataset('Nem', saatler.map(function (s) { return s.nem; }), RENK.nem, 'line', '%')], '%', false, NEM_EKSENI);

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
    ], 'km/s', true, { enCok: RUZGAR_EN_AZ_TAVAN_KMS });

    ciz('hava-yagis-grafik', 'bar', etiketler,
      [tekSeriDataset('Yağış', saatler.map(function (s) { return s.yagisMm; }), RENK.yagis, 'bar', 'mm')], 'mm', false, { enCok: YAGIS_EN_AZ_TAVAN_MM });
  }

  // Her saatin rüzgar yönü oku; ok rüzgarın gittiği yönü gösterir (HavaYardimci.ruzgarOkAcisi).
  var OK_SVG = '<svg viewBox="0 0 10 12" aria-hidden="true"><path d="M5 0 L10 5.5 H6.2 V12 H3.8 V5.5 H0 Z"/></svg>';

  function ruzgarOklariCiz(saatler) {
    document.getElementById('hava-ruzgar-oklar').innerHTML = saatler.map(function (s) {
      var aci = HavaYardimci.ruzgarOkAcisi(s.ruzgarYonuDerece);
      if (aci === null) return '<span class="hava-ok-hucre"></span>';
      return '<span class="hava-ok-hucre" aria-label="' + saatEtiketi(s.saat) + ' · ' + s.ruzgarYonu + ' yönünden esiyor" ' +
        'style="transform: rotate(' + aci + 'deg)">' + OK_SVG + '</span>';
    }).join('');
  }

  // Iki saatte bir (cift saatler) hava simgesi, sicaklik grafigiyle ayni 24 hucre.
  function saatSimgeleriCiz(saatler) {
    document.getElementById('hava-simgeler').innerHTML = saatler.map(function (s) {
      var saatNo = Number(s.saat.slice(11, 13));
      if (!s.ikon || saatNo % 2 !== 0) return '<span class="hava-simge-hucre"></span>';
      return '<span class="hava-simge-hucre" role="img" aria-label="' + saatEtiketi(s.saat) + ' · ' +
        HavaYardimci.metin(s.havaKodu) + '">' + s.ikon + '</span>';
    }).join('');
  }

  // Saat cetveli: seritler ve oklarla ayni 24 hucre, 3 saatte bir etiket.
  function saatCetveliCiz(saatler) {
    document.getElementById('hava-saat-cetveli').innerHTML = saatler.map(function (s, i) {
      return '<span class="hava-cetvel-hucre">' + (i % 3 === 0 ? saatEtiketi(s.saat).slice(0, 2) : '') + '</span>';
    }).join('');
  }

  // Iki yontem icin 24 saatlik seritler + "En uygun" satirlari; kapali cubukta tek satirlik ozet.
  function ilaclamaCiz(liste) {
    var simdi = HavaYardimci.suankiSaatIstanbul(new Date());
    var araliklar = {};
    YONTEMLER.forEach(function (yontem) {
      var sonuclar = HavaIlaclama.uygunluk(liste, yontem).slice(0, 24);
      seritSonuclari[yontem] = sonuclar;
      araliklar[yontem] = HavaIlaclama.enUygunAralik(sonuclar, simdi);
      var blok = document.querySelector('.hava-ilac-yontem[data-yontem="' + yontem + '"]');
      blok.querySelector('.hava-en-uygun').textContent = HavaIlaclama.enUygunMetni(araliklar[yontem]);
      blok.querySelector('.hava-ilac-neden').textContent = 'Nedenini görmek için bir saate dokunun.';
      blok.querySelector('.hava-serit').innerHTML = sonuclar.map(function (r, i) {
        return '<button type="button" class="hava-serit-hucre hava-serit-' + r.durum + '" data-i="' + i + '" aria-label="' +
          HavaIlaclama.nedenMetni(r) + '">' + SERIT_SIMGESI[r.durum] + '</button>';
      }).join('');
    });
    document.getElementById('hava-ilac-ozet').textContent = HavaIlaclama.ozet(araliklar.pulverizator, araliklar.drone);
  }

  function seritDokunuldu(e) {
    var dugme = e.target.closest('.hava-serit-hucre');
    if (!dugme) return;
    var blok = dugme.closest('.hava-ilac-yontem');
    Array.prototype.forEach.call(blok.querySelectorAll('.hava-serit-hucre'), function (h) {
      h.classList.toggle('hava-serit-secili', h === dugme);
    });
    blok.querySelector('.hava-ilac-neden').textContent =
      HavaIlaclama.nedenMetni(seritSonuclari[blok.getAttribute('data-yontem')][Number(dugme.getAttribute('data-i'))]);
  }

  function ilacPaneliniAcKapat() {
    var bar = document.getElementById('hava-ilac-bar');
    var acik = bar.getAttribute('aria-expanded') !== 'true';
    bar.setAttribute('aria-expanded', acik ? 'true' : 'false');
    document.getElementById('hava-ilac-panel').hidden = !acik;
  }

  function listeDoldur(id, maddeler, bosMetin) {
    document.getElementById(id).innerHTML = maddeler.length
      ? maddeler.map(function (m) { return '<li>' + m + '</li>'; }).join('')
      : '<li class="hava-ozet-yok">' + bosMetin + '</li>';
  }

  // 7 gunluk tahminin altindaki ozet: "Bu hafta" (sicaklik, yagis, ruzgar) ve
  // "Dikkat edilmesi gerekenler" (don, yogun yagis, dolu, kuvvetli ruzgar, sicak...). Emoji yok.
  function tarimOzetiCiz() {
    var api = sonVeri.veri;
    var bugun = HavaYardimci.bugununTarihiIstanbul(new Date());
    var hafta = HavaYardimci.haftaOzeti(api, bugun);
    listeDoldur('hava-hafta-liste', hafta, 'Hafta özeti için veri yok.');
    listeDoldur('hava-ozet-liste', HavaYardimci.tarimOzeti(api, bugun).map(function (m) { return m.metin; }),
      'Önümüzdeki 7 günde tarım için dikkat gerektiren bir hava olayı görünmüyor.');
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

  // Her yontemin altina: bu hafta teknik olarak uygun gunler (tum saatlik veri, gecmis saatler sayilmaz).
  function haftalikUygunGunleriCiz() {
    var tumu = HavaYardimci.saatlikListesi(sonVeri.veri, 0, 24 * 8);
    var simdi = HavaYardimci.suankiSaatIstanbul(new Date());
    var bugun = HavaYardimci.bugununTarihiIstanbul(new Date());
    YONTEMLER.forEach(function (yontem) {
      var gunler = HavaIlaclama.uygunGunler(HavaIlaclama.uygunluk(tumu, yontem), simdi);
      document.querySelector('.hava-ilac-yontem[data-yontem="' + yontem + '"] .hava-hafta-uygun').textContent =
        HavaYardimci.uygunGunMetni(gunler, bugun);
    });
  }

  // Secili gunun 24 saati + yagmur icin 6 saat daha ileri (gunun son saatleri icin).
  function secilenGunListesi() {
    var apiYaniti = sonVeri.veri;
    var zamanDizisi = apiYaniti.hourly ? apiYaniti.hourly.time : [];
    var indeks = HavaYardimci.ilkGelecekSaatIndeksi(zamanDizisi, seciliTarih + 'T00:00');
    return HavaYardimci.saatlikListesi(apiYaniti, indeks, 30);
  }

  function saatlikGrafikleriGuncelle(liste) {
    if (typeof Chart === 'undefined') { bosDurumGoster('Grafikler yüklenemedi.'); return; }
    document.getElementById('hava-bos-mesaj').classList.add('gizli');
    document.getElementById('hava-grafikler-kutu').classList.remove('gizli');
    var toplam = document.getElementById('hava-yagis-toplam');
    toplam.textContent = HavaYardimci.yagisToplamMetni(sonVeri.veri, seciliTarih);
    toplam.classList.toggle('gizli', !toplam.textContent);
    var gunSaatleri = liste.slice(0, 24);
    saatlikGrafikleriCiz(gunSaatleri);
    ruzgarOklariCiz(gunSaatleri);
    saatSimgeleriCiz(gunSaatleri);
  }

  // Secili gun ya da veri degisince: ilaclama paneli ve grafikler.
  function secimiCiz() {
    if (!sonVeri) return;
    var liste = secilenGunListesi();
    saatCetveliCiz(liste.slice(0, 24));
    ilaclamaCiz(liste);
    document.getElementById('hava-ilac-bolumu').classList.remove('gizli');
    saatlikGrafikleriGuncelle(liste);
  }

  function guncelGorunumuCiz() {
    if (!sonVeri) return;
    gunlukKartlariCiz(HavaYardimci.gunlukListesi(sonVeri.veri));
    tarimOzetiCiz();
    haftalikUygunGunleriCiz();
    secimiCiz();
  }

  function veriyiIsle(apiYaniti, zaman) {
    sonVeri = { veri: apiYaniti, zaman: zaman };
    if (!seciliTarih) seciliTarih = HavaYardimci.bugununTarihiIstanbul(new Date());
    guncelGorunumuCiz();
    guncellemeNotuCiz(zaman);
  }

  function veriYokGoster() {
    bosDurumGoster('Hava verisi alınamadı.');
    document.getElementById('hava-ilac-bolumu').classList.add('gizli'); // grafik yuklenemese de ilaclama paneli calisir, veri yoksa gizli
  }

  function baslat() {
    document.getElementById('hava-geri').addEventListener('click', function () {
      if (history.length > 1) history.back();
      else window.location.href = 'index.html';
    });
    document.getElementById('hava-ilac-panel').addEventListener('click', seritDokunuldu);
    document.getElementById('hava-ilac-bar').addEventListener('click', ilacPaneliniAcKapat);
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
