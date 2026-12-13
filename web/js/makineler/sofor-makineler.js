// Soforun "Makineler" ekrani (docs/features/12-machinery.md 12.7): makine
// karti, saat ve bakim girisi, servisi arama. Liste cihazda saklanir ve
// girisler kuyruga yazilir: tarlada internet olmayabilir.

var SoforMakineler = (function () {
  var ONBELLEK = 'sofor_makineler';
  var veri = null;      // { ok, makineler }
  var gorunum = null;   // acik sayfayi yeniden cizen fonksiyon (formlarda null)

  function el(id) { return document.getElementById(id); }

  function ekle(kap, etiket, sinif, metin) {
    var o = document.createElement(etiket);
    if (sinif) o.className = sinif;
    if (metin) o.textContent = metin;
    kap.appendChild(o);
    return o;
  }

  function dugme(kap, sinif, metin, tiklaninca) {
    var b = ekle(kap, 'button', 'buton ' + sinif, metin);
    b.type = 'button';
    b.addEventListener('click', tiklaninca);
    return b;
  }

  function alan(kap, etiket, tur, deger) {
    var l = ekle(kap, 'label', 'ayar-etiket', etiket);
    var g = ekle(l, tur === 'textarea' ? 'textarea' : 'input', 'ayar-girdi');
    if (tur === 'sayi') { g.type = 'text'; g.inputMode = 'decimal'; }
    else if (tur !== 'textarea') g.type = tur;
    g.autocomplete = 'off';
    g.value = deger || '';
    return g;
  }

  function sayfa(baslik, geri) {
    var ekran = el('sofor-makineler-ekran');
    ekran.innerHTML = '';
    ekran.scrollTop = 0;
    dugme(ekran, 'buton-ikincil ayar-geri', '← Geri', geri);
    ekle(ekran, 'h2', 'sofor-giris-baslik', baslik);
    return ekran;
  }

  function kapat() {
    var ekran = el('sofor-makineler-ekran');
    ekran.classList.add('gizli');
    ekran.innerHTML = '';
    gorunum = null;
  }

  function sakla() { Depo.kaydet(ONBELLEK, veri); }

  function makineBul(id) {
    return veri.makineler.filter(function (m) { return m.makine_id === id; })[0];
  }

  function isMetni(x) {
    var ad = x.tur === 'muayene' ? 'Muayene' : x.tur === 'sigorta' ? 'Sigorta' : x.ad;
    var kalan = MakineYardimci.kalanStr(x);
    return kalan ? ad + ': ' + kalan : ad;
  }

  function acil(m) {
    return m.yapilacaklar.filter(function (x) { return x.durum === 'geldi' || x.durum === 'yaklasiyor'; });
  }

  function acilCiz(kap, m) {
    acil(m).forEach(function (x) {
      ekle(ekle(kap, 'span', 'makine-alt'), 'span', 'durum-etiket ' + (x.durum === 'geldi' ? 'renk-yapilacak' : 'renk-devam'), isMetni(x));
    });
  }

  // ---- Liste ----

  function listeCiz() {
    gorunum = listeCiz;
    var ekran = sayfa('Makineler', kapat);
    if (!veri) { ekle(ekran, 'p', 'ayar-mesaj', 'Yükleniyor…'); return; }
    if (!veri.makineler.length) ekle(ekran, 'p', 'ayar-mesaj', 'Henüz makine yok.');
    MakineYardimci.gruplar(veri.makineler).forEach(function (g) {
      ekle(ekran, 'h3', 'makine-grup', g.baslik);
      g.makineler.forEach(function (m) {
        var satir = ekle(ekran, 'button', 'makine-oge');
        satir.type = 'button';
        satir.addEventListener('click', function () { kartCiz(m.makine_id); });
        if (m.foto) ekle(satir, 'img', 'makine-avatar').src = m.foto;
        else ekle(satir, 'span', 'makine-avatar', String(m.ad).charAt(0).toLocaleUpperCase('tr'));
        var bilgi = ekle(satir, 'span', 'makine-oge-bilgi');
        ekle(bilgi, 'span', 'makine-oge-ad', m.ad);
        if (m.plaka) ekle(bilgi, 'span', 'makine-oge-model', m.plaka);
        if (m.sayac === 'saat') ekle(bilgi, 'span', 'makine-oge-model', MakineYardimci.saatStr(m.son_saat));
        acilCiz(bilgi, m);
      });
    });
  }

  // ---- Kart ----

  function satirYaz(kap, etiket, deger) {
    if (deger === '' || deger === undefined || deger === null) return;
    ekle(kap, 'p', 'makine-bilgi', etiket + ': ' + deger);
  }

  function kartCiz(id) {
    var m = makineBul(id);
    if (!m) { listeCiz(); return; }
    gorunum = function () { kartCiz(id); };
    var ekran = sayfa(m.ad, listeCiz);

    var ust = ekle(ekran, 'section', 'ayar-bolum');
    if (m.sayac === 'saat') ekle(ust, 'p', 'makine-oge-ad', 'Son saat: ' + MakineYardimci.saatStr(m.son_saat));
    if (m.durum !== 'Çalışıyor') satirYaz(ust, 'Durum', m.durum);
    acilCiz(ust, m);
    if (m.sayac === 'saat') dugme(ust, 'buton-birincil', 'Saat gir', function () { saatFormu(id); });
    dugme(ust, 'buton-ikincil', 'Bakım gir', function () { bakimFormu(id); });
    if (m.servis && m.servis.telefon) {
      var ara = ekle(ust, 'a', 'buton buton-ikincil makine-ara', 'Servisi ara: ' + m.servis.ad);
      ara.href = 'tel:' + m.servis.telefon.replace(/[^0-9+]/g, '');
    }

    var bilgi = ekle(ekran, 'section', 'ayar-bolum');
    ekle(bilgi, 'h3', '', 'Bilgiler');
    satirYaz(bilgi, 'Marka / model', [m.marka, m.model].filter(Boolean).join(' ') || m.ekipman_turu);
    satirYaz(bilgi, 'Model yılı', m.model_yili);
    satirYaz(bilgi, 'Plaka', m.plaka);
    satirYaz(bilgi, 'Seri no', m.seri_no);
    if (m.muayene_bitis) satirYaz(bilgi, 'Muayene geçerlilik tarihi', Arayuz.tarihStr(m.muayene_bitis));
    if (m.sigorta_bitis) satirYaz(bilgi, 'Sigorta bitişi', Arayuz.tarihStr(m.sigorta_bitis));
    satirYaz(bilgi, 'Yedek parça', m.parca_kodlari);

    if (m.planlar.length) {
      var planlar = ekle(ekran, 'section', 'ayar-bolum');
      ekle(planlar, 'h3', '', 'Bakım planı');
      m.planlar.forEach(function (p) {
        var kap = ekle(planlar, 'div', 'makine-satir');
        ekle(kap, 'span', '', p.bakim_adi + ' · ' + MakineYardimci.planAraligiStr(p));
        if (p.anlatim) dugme(kap, 'buton-ikincil', 'Nasıl yapılır?', function () { anlatimCiz(id, p.plan_id); });
      });
    }

    var defter = ekle(ekran, 'section', 'ayar-bolum');
    ekle(defter, 'h3', '', 'Yapılan bakımlar');
    if (!m.kayitlar.length) ekle(defter, 'p', 'ayar-not', 'Henüz kayıt yok.');
    m.kayitlar.forEach(function (k) {
      var kap = ekle(defter, 'div', 'makine-satir');
      ekle(kap, 'span', 'makine-oge-ad', [Arayuz.tarihStr(k.tarih), k.saat === '' ? '' : MakineYardimci.saatStr(k.saat), k.yapan].filter(Boolean).join(' · '));
      var yapilan = k.bakimlar.concat(k.yapilanlar ? [k.yapilanlar] : []).join(', ');
      if (yapilan) ekle(kap, 'span', 'makine-bilgi', yapilan);
    });
  }

  // ---- Saat ve bakim girisi ----

  function formSayfasi(baslik, m) {
    gorunum = null; // yenileme formu bozmasin
    var ekran = sayfa(baslik, function () { kartCiz(m.makine_id); });
    ekle(ekran, 'p', 'ayar-not', m.ad);
    return ekle(ekran, 'section', 'ayar-bolum');
  }

  function saatFormu(id) {
    var m = makineBul(id);
    var f = formSayfasi('Saat gir', m);
    var saat = alan(f, 'Traktörün saati', 'sayi', '');
    var uyari = ekle(f, 'p', 'ayar-mesaj');
    var onaylanan = null; // sicrama uyarisi gosterilen sayi
    dugme(f, 'buton-birincil', 'Kaydet', function () {
      var k = MakineSecim.saatKontrol(saat.value, m, Arayuz.bugunIstanbul());
      var emin = k.hata === 'saat_sicrama' && onaylanan === k.deger;
      if (k.hata && !emin) {
        uyari.textContent = MakineYardimci.hataMetni(k.hata) +
          (k.hata === 'saat_sicrama' ? ' Doğruysa tekrar Kaydet\'e bas.' : '');
        onaylanan = k.hata === 'saat_sicrama' ? k.deger : null;
        return;
      }
      Kuyruk.ekle('saat_gir', { makine_id: id, saat: k.deger, emin: emin });
      m.son_saat = Number(k.deger.replace(',', '.'));
      m.son_saat_tarihi = Arayuz.bugunIstanbul();
      sakla();
      Arayuz.toastGoster('Saat kaydedildi.', 'bilgi');
      kartCiz(id);
    });
  }

  function bakimFormu(id) {
    var m = makineBul(id);
    var f = formSayfasi('Bakım gir', m);
    var bugun = Arayuz.bugunIstanbul();
    var tarih = alan(f, 'Tarih', 'date', bugun);
    var saat = m.sayac === 'saat' ? alan(f, 'Motor saati', 'sayi', '') : null;
    var kutular = m.planlar.map(function (p) {
      var l = ekle(f, 'label', 'makine-kutu');
      var k = ekle(l, 'input');
      k.type = 'checkbox';
      ekle(l, 'span', '', p.bakim_adi);
      return { kutu: k, id: p.plan_id, ad: p.bakim_adi };
    });
    var yapilanlar = alan(f, 'Yapılanlar', 'textarea', '');
    var l = ekle(f, 'label', 'ayar-etiket', 'Yapan');
    var yapan = ekle(l, 'select', 'ayar-girdi');
    ['Servis', 'Kendimiz'].forEach(function (x) { ekle(yapan, 'option', '', x).value = x; });
    yapan.value = 'Servis';
    var uyari = ekle(f, 'p', 'ayar-mesaj');
    var onaylanan = null;
    dugme(f, 'buton-birincil', 'Kaydet', function () {
      var secilen = kutular.filter(function (x) { return x.kutu.checked; });
      var hata = function (metin) { uyari.textContent = metin; };
      if (!tarih.value || tarih.value > bugun) return hata(MakineYardimci.hataMetni('tarih_gecersiz'));
      if (!secilen.length && !yapilanlar.value.trim()) return hata(MakineYardimci.hataMetni('icerik_gerekli'));
      var metin = saat ? saat.value.trim() : '';
      var sayi = null, emin = false;
      if (metin) {
        if (!/^\d{1,6}([.,]\d)?$/.test(metin)) return hata(MakineYardimci.hataMetni('saat_gecersiz'));
        sayi = Number(metin.replace(',', '.'));
      }
      // Kayit guncel okuma sayilacaksa sunucu buyuk sicramada onay ister.
      var guncel = sayi !== null && (m.son_saat === null || (sayi > m.son_saat && tarih.value >= m.son_saat_tarihi));
      if (guncel && MakineSecim.saatKontrol(metin, m, tarih.value).hata === 'saat_sicrama') {
        emin = onaylanan === metin;
        if (!emin) {
          onaylanan = metin;
          return hata(MakineYardimci.hataMetni('saat_sicrama') + ' Doğruysa tekrar Kaydet\'e bas.');
        }
      }
      var idler = secilen.map(function (x) { return x.id; });
      Kuyruk.ekle('bakim_kaydi_ekle', {
        makine_id: id, tarih: tarih.value, saat: metin, plan_idler: idler, yapilanlar: yapilanlar.value, yapan: yapan.value, emin: emin
      });
      m.yapilacaklar = m.yapilacaklar.filter(function (x) { return idler.indexOf(x.plan_id) === -1; });
      m.kayitlar.unshift({ tarih: tarih.value, saat: sayi === null ? '' : sayi, bakimlar: secilen.map(function (x) { return x.ad; }), yapilanlar: yapilanlar.value.trim(), yapan: yapan.value, giren: '' });
      if (guncel) { m.son_saat = sayi; m.son_saat_tarihi = tarih.value; }
      sakla();
      Arayuz.toastGoster('Bakım kaydedildi.', 'bilgi');
      kartCiz(id);
    });
  }

  // ---- "Nasil yapilir?" (yalniz internet varken) ----

  function anlatimCiz(id, planId) {
    gorunum = null;
    var ekran = sayfa('Nasıl yapılır?', function () { kartCiz(id); });
    var durum = ekle(ekran, 'p', 'ayar-mesaj', 'Yükleniyor…');
    Api.get('bakim_anlatim', { plan_id: planId }).then(function (y) {
      if (Uygulama.yetkisizse(y)) return;
      if (!y.ok) throw new Error('yanit');
      durum.textContent = y.bakim_adi;
      var madde = function (baslik, satirlar, etiket) {
        if (!satirlar.length) return;
        var b = ekle(ekran, 'section', 'ayar-bolum');
        ekle(b, 'h3', 'makine-grup', baslik);
        var liste = ekle(b, etiket, 'makine-anlatim');
        satirlar.forEach(function (s) { ekle(liste, 'li', '', s); });
      };
      madde('Gerekenler', y.gerekenler, 'ul');
      madde('Adımlar', y.adimlar, 'ol');
      madde('Dikkat', y.dikkat, 'ul');
      y.resimler.forEach(function (baslik, no) { sekilCiz(ekran, planId, no, baslik); });
      if (y.sayfalar) ekle(ekran, 'p', 'ayar-not', 'Kaynak: ' + y.sayfalar);
    }).catch(function () {
      durum.textContent = 'Anlatım yüklenemedi. İnternet bağlantını kontrol et.';
    });
  }

  function sekilCiz(ekran, planId, no, baslik) {
    var kutu = ekle(ekran, 'section', 'ayar-bolum');
    ekle(kutu, 'p', '', baslik);
    var durum = ekle(kutu, 'p', 'ayar-not', 'Resim yükleniyor…');
    Api.get('bakim_resim', { plan_id: planId, no: no }).then(function (y) {
      if (!y.ok) throw new Error('yanit');
      durum.textContent = '';
      var img = ekle(kutu, 'img', 'makine-sekil');
      img.alt = baslik;
      img.src = y.veri;
    }).catch(function () {
      durum.textContent = 'Resim yüklenemedi.';
    });
  }

  function ac() {
    el('sofor-makineler-ekran').classList.remove('gizli');
    var onbellek = Depo.oku(ONBELLEK);
    veri = onbellek && onbellek.veri && onbellek.veri.makineler ? onbellek.veri : null;
    listeCiz();
    Api.get('sofor_makineler').then(function (yanit) {
      if (Uygulama.yetkisizse(yanit)) return;
      if (!yanit.ok) throw new Error('yanit');
      veri = yanit;
      sakla();
      if (gorunum) gorunum();
    }).catch(function () {
      if (!veri && gorunum) {
        gorunum = null;
        ekle(sayfa('Makineler', kapat), 'p', 'ayar-mesaj', 'Makineler yüklenemedi. İnternet bağlantını kontrol et.');
      }
    });
  }

  return { ac: ac, kapat: kapat };
})();
