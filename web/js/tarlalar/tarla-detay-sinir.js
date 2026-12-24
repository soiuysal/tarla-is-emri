// Tarla detayi: kucuk harita, sinir duzenleme ve ad formu (03-fields.md).

var TarlaDetaySinir = {
  kur: function (B) {
    // ---- Harita, sinir ve ad duzenleme ----

    function halkaNoktalari(geometri) {
      if (!geometri || geometri.type !== 'Polygon') return [];
      var halka = geometri.coordinates[0].slice();
      var ilk = halka[0], son = halka[halka.length - 1];
      if (halka.length > 1 && ilk[0] === son[0] && ilk[1] === son[1]) halka.pop();
      return halka.map(function (c) { return { enlem: c[1], boylam: c[0] }; });
    }

    function haritaKur() {
      var noktalar = halkaNoktalari(B.ctx.tarla.geometri);
      var map = L.map(B.bolum('harita'), { maxZoom: 20, scrollWheelZoom: false });
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 20, maxNativeZoom: 18, attribution: 'Esri, Maxar, Earthstar Geographics'
      }).addTo(map);
      B.harita = { map: map, katman: L.layerGroup().addTo(map), noktalar: noktalar, duzenleme: false };
      haritayiOrtala();
      haritaCiz();
      haritaEylemleri();
    }

    function haritayiOrtala() {
      var n = B.harita.noktalar;
      if (n.length) B.harita.map.fitBounds(n.map(function (p) { return [p.enlem, p.boylam]; }), { padding: [30, 30], animate: false });
      else B.harita.map.setView([40.4, 26.6], 13);
    }

    // Sinir duzenlenirken harita tum ekrani kaplar.
    function haritaBuyut(acik) {
      B.bolum('harita').parentNode.classList.toggle('td-harita-tam', acik);
      B.harita.map.scrollWheelZoom[acik ? 'enable' : 'disable']();
      B.harita.map.invalidateSize();
      haritayiOrtala();
    }

    function koseIsareti(n, sinif) {
      return L.marker([n.enlem, n.boylam], {
        draggable: sinif === 'olcum-nokta',
        icon: L.divIcon({ className: 'olcum-nokta-isaret', html: '<div class="' + sinif + '"></div>', iconSize: [22, 22] })
      }).addTo(B.harita.katman);
    }

    function haritaCiz() {
      B.harita.katman.clearLayers();
      var n = B.harita.noktalar;
      if (!n.length) return;
      var cokgen = L.polygon(n.map(function (p) { return [p.enlem, p.boylam]; }),
        { color: B.harita.duzenleme ? temaRengi('--marka', '#0b4f66') : '#ffeb3b', weight: 3, fillOpacity: 0.15, interactive: false }).addTo(B.harita.katman);
      if (!B.harita.duzenleme) return;
      n.forEach(function (p, i) {
        var m = koseIsareti(p, 'olcum-nokta');
        m.on('drag', function (e) {
          var y = e.target.getLatLng();
          n[i] = { enlem: y.lat, boylam: y.lng };
          cokgen.setLatLngs(n.map(function (q) { return [q.enlem, q.boylam]; }));
          alanYaz();
        });
        m.on('dragend', haritaCiz);
        m.on('click', function () {
          if (n.length <= 3) { B.ctx.secenek.toast('En az 3 köşe kalmalı.', 'bilgi'); return; }
          n.splice(i, 1);
          haritaCiz();
        });
        var s = n[(i + 1) % n.length];
        var orta = { enlem: (p.enlem + s.enlem) / 2, boylam: (p.boylam + s.boylam) / 2 };
        koseIsareti(orta, 'td-orta').on('click', function () { n.splice(i + 1, 0, orta); haritaCiz(); });
      });
      alanYaz();
    }

    function alanYaz() {
      var el = B.bolum('sinir-alan');
      if (el) el.textContent = 'Yeni alan: ' + Olcum.metin.alan(Olcum.alanMetrekare(B.harita.noktalar)) + ' · şu an: ' + B.sayi(B.ctx.tarla.alan_da) + ' da';
    }

    function haritaEylemleri() {
      var el = B.bolum('harita-eylem');
      if (!B.harita.duzenleme) {
        el.innerHTML = B.harita.noktalar.length ? '<button type="button" id="td-sinir" class="tc-birincil">Sınırı düzenle</button>' : '<p class="td-alt">Bu tarlanın sınırı yok.</p>';
        var b = el.querySelector('#td-sinir');
        if (b) b.addEventListener('click', function () { B.harita.duzenleme = true; haritaEylemleri(); haritaBuyut(true); haritaCiz(); });
        return;
      }
      el.innerHTML = '<p class="td-alt">Köşeyi sürükle. Küçük noktaya dokunursan köşe eklenir, büyük noktaya dokunursan silinir.</p>' +
        '<div id="td-sinir-alan" class="olcum-sonuc"></div><div class="olcum-eylemler">' +
        '<button type="button" id="td-sinir-vazgec">Vazgeç</button><button type="button" id="td-sinir-kaydet" class="tc-birincil-satir">Sınırı kaydet</button></div>';
      el.querySelector('#td-sinir-vazgec').addEventListener('click', function () {
        B.harita.noktalar = halkaNoktalari(B.ctx.tarla.geometri);
        B.harita.duzenleme = false;
        haritaCiz();
        haritaEylemleri();
        haritaBuyut(false);
      });
      el.querySelector('#td-sinir-kaydet').addEventListener('click', function () {
        var yeniAlan = Olcum.metin.alan(Olcum.alanMetrekare(B.harita.noktalar));
        var buton = this;
        var halka = B.harita.noktalar.map(function (p) { return [p.boylam, p.enlem]; });
        halka.push(halka[0]);
        Arayuz.onayAc('Alan ' + B.sayi(B.ctx.tarla.alan_da) + ' da → ' + yeniAlan + ' olacak. Açık iş emirlerinin alanı ve miktarları da güncellenir. Kaydedilsin mi?', function () {
          duzenlemeGonder(buton, { geometri: { type: 'Polygon', coordinates: [halka] } });
        });
      });
    }

    function duzenlemeGonder(buton, degisiklik) {
      var id = B.ctx.tarla.tarla_id;
      var secenek = B.ctx.secenek;
      buton.disabled = true;
      TarlaVeri.tarlaDuzenle(id, degisiklik).then(function (y) {
        if (!y.ok) {
          buton.disabled = false;
          secenek.toast(B.HATALAR[y.hata] || 'Kaydedilemedi. İnternetini kontrol edip tekrar dene.', 'hata');
          return;
        }
        secenek.toast('Tarla güncellendi' + (y.guncellenen_is ? ' · ' + y.guncellenen_is + ' iş emri yenilendi' : '') + '.', 'bilgi');
        if (B.acikTarlaId === id) secenek.tarlaDegisti(id);
      }).catch(function () {
        buton.disabled = false;
        secenek.toast('Bağlantı yok, değişiklik kaydedilmedi.', 'hata');
      });
    }

    function adFormu() {
      var el = B.bolum('baslik');
      document.getElementById('td-ad-duzenle').classList.add('gizli');
      el.innerHTML = '<input id="td-yeni-ad" class="tc-girdi" maxlength="80" value="' + B.esc(B.ctx.tarla.ad) + '">' +
        '<div class="olcum-eylemler"><button type="button" id="td-ad-vazgec">Vazgeç</button><button type="button" id="td-ad-kaydet" class="tc-birincil-satir">Adı kaydet</button></div>';
      el.querySelector('#td-ad-vazgec').addEventListener('click', function () { B.ac(B.ctx.tarla, B.ctx.secenek); });
      el.querySelector('#td-ad-kaydet').addEventListener('click', function () {
        var ad = el.querySelector('#td-yeni-ad').value.trim();
        if (!ad) { B.ctx.secenek.toast('Tarla adını yaz.', 'hata'); return; }
        if (ad === B.ctx.tarla.ad) { B.ac(B.ctx.tarla, B.ctx.secenek); return; }
        duzenlemeGonder(this, { ad: ad });
      });
    }

    return { adFormu: adFormu, haritaKur: haritaKur };
  }
};
