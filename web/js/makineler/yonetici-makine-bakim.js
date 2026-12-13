// Yonetici Makineler: Bakim sekmesi (yapilacak isler), "Nasil yapilir?"
// anlatimi ve saat / plan / bakim formlari (12.x).

var YoneticiMakineBakim = {
  kur: function (B) {
    // ---- Bakim sekmesi: her satir yapilacak bir is ----

    var ROZET_SINIFI = { geldi: 'renk-yapilacak', yaklasiyor: 'renk-devam', sonra: 'renk-soluk', bilinmiyor: 'renk-soluk' };

    function bakimCiz(govde) {
      var isler = B.veri.yaklasanlar || [];
      var grup = function (durum) { return isler.filter(function (x) { return x.durum === durum; }); };
      if (!B.acilSayisi()) B.ekle(govde, 'p', 'ayar-mesaj', 'Şimdi ya da yakında yapılacak bir şey yok.');
      var ciz = function (baslik, liste) {
        if (!liste.length) return;
        if (baslik) B.ekle(govde, 'h3', 'makine-grup', baslik);
        liste.forEach(function (x) { isSatiri(govde, x); });
      };
      ciz('Şimdi yapılmalı', grup('geldi'));
      ciz('Yakında', grup('yaklasiyor'));
      var sonra = grup('sonra');
      if (sonra.length) {
        B.dugme(govde, 'buton-ikincil', 'Daha sonra (' + sonra.length + ') ' + (B.sonraAcik ? '▾' : '▸'), function () {
          B.sonraAcik = !B.sonraAcik;
          B.listeCiz(govde);
        });
        if (B.sonraAcik) ciz('', sonra);
      }
      ciz('Bilgi eksik', grup('bilinmiyor'));
      B.ekle(govde, 'p', 'ayar-not', 'Burada bakım planındaki işler ile muayene, sigorta ve garanti tarihleri görünür.');
    }

    function isBasligi(x) {
      if (x.tur === 'muayene') return 'Muayene yaptırılacak';
      if (x.tur === 'sigorta') return 'Sigorta yenilenecek';
      if (x.tur === 'garanti') return x.durum === 'sonra' ? 'Garanti' : 'Garanti bitiyor';
      return x.ad;
    }

    function isSatiri(govde, x) {
      var m = B.veri.makineler.filter(function (y) { return y.makine_id === x.makine_id; })[0];
      if (!m) return;
      var kart = B.ekle(govde, 'section', 'ayar-bolum makine-is');
      var bilgi = B.satirIskeleti(kart, m);
      B.ekle(bilgi, 'span', 'makine-oge-ad', isBasligi(x));
      B.ekle(bilgi, 'span', 'makine-oge-model', m.ad);
      var neden = MakineYardimci.kalanStr(x);
      if (x.bitis) neden += ' (' + Arayuz.tarihStr(x.bitis) + ')';
      if (x.durum === 'bilinmiyor') B.ekle(bilgi, 'span', 'makine-oge-model', neden);
      else B.ekle(B.ekle(bilgi, 'span', 'makine-alt'), 'span', 'durum-etiket ' + ROZET_SINIFI[x.durum], neden);
      var aralik = x.tur === 'bakim' ? MakineYardimci.planAraligiStr(x) : '';
      if (aralik) B.ekle(bilgi, 'span', 'makine-oge-model', aralik);
      var oncelikli = x.durum === 'geldi' ? 'buton-birincil' : 'buton-ikincil';
      if (x.tur === 'bakim') {
        B.dugme(kart, oncelikli, x.durum === 'bilinmiyor' ? 'Son bakımı gir' : 'Yapıldı, kaydet', function () { bakimKaydet(x); });
      } else if (x.tur === 'sigorta' || x.tur === 'muayene') {
        B.dugme(kart, oncelikli, 'Yeni tarihi gir', function () { tarihGir(x.makine_id); });
      }
      if (x.anlatim) B.dugme(kart, 'buton-ikincil', 'Nasıl yapılır?', function () { anlatimAc(x.plan_id, B.listeAc); });
    }

    // ---- "Nasil yapilir?" ----

    function anlatimAc(planId, donus) {
      var govde = B.sayfa('Nasıl yapılır?', donus);
      B.yukle(govde, 'bakim_anlatim', { plan_id: planId }, 'Anlatım yüklenemedi. İnternet bağlantını kontrol et.', function (y) {
        B.ekle(govde, 'p', 'makine-oge-ad', y.bakim_adi);
        var madde = function (baslik, satirlar, etiket) {
          if (!satirlar.length) return;
          var b = B.ekle(govde, 'section', 'ayar-bolum');
          B.ekle(b, 'h3', 'makine-grup', baslik);
          var liste = B.ekle(b, etiket, 'makine-anlatim');
          satirlar.forEach(function (s) { B.ekle(liste, 'li', '', s); });
        };
        madde('Gerekenler', y.gerekenler, 'ul');
        madde('Adımlar', y.adimlar, 'ol');
        madde('Dikkat', y.dikkat, 'ul');
        y.resimler.forEach(function (baslik, no) { sekilEkle(govde, planId, no, baslik); });
        if (y.sayfalar) B.ekle(govde, 'p', 'ayar-not', 'Kaynak: ' + y.sayfalar);
      });
    }

    // Resimler tek tek gelir; biri yuklenemezse yazilar okunmaya devam eder.
    function sekilEkle(govde, planId, no, baslik) {
      var kutu = B.ekle(govde, 'section', 'ayar-bolum');
      B.ekle(kutu, 'p', '', baslik);
      var durum = B.ekle(kutu, 'p', 'ayar-not', 'Resim yükleniyor…');
      Api.get('bakim_resim', { plan_id: planId, no: no }).then(function (y) {
        if (!y.ok) throw new Error('yanit');
        durum.textContent = '';
        var img = B.ekle(kutu, 'img', 'makine-sekil');
        img.alt = baslik;
        img.src = y.veri;
      }).catch(function () {
        durum.textContent = 'Resim yüklenemedi.';
      });
    }

    function kartiGetir(makineId, tamam) {
      B.sekme = 'bakim';
      var govde = B.sayfa('Makine', B.listeAc);
      B.yukle(govde, 'makine_detay', { makine_id: makineId }, 'Makine yüklenemedi. İnternet bağlantını kontrol et.', tamam, true);
    }

    // Bakim formu o madde isaretli acilir; kaydedince listeye donulur.
    function bakimKaydet(x) {
      kartiGetir(x.makine_id, function (y) { bakimFormu(y, x.plan_id, B.listeAc); });
    }

    function tarihGir(makineId) {
      kartiGetir(makineId, function (y) { B.makineFormu(y.makine); });
    }

    // ---- Saat, plan ve bakim formlari ----

    function altForm(baslik, makine, donus) {
      var geri = donus || function () { B.detayAc(makine.makine_id); };
      var govde = B.sayfa(baslik, geri);
      B.ekle(govde, 'p', 'ayar-not', makine.ad);
      return { f: B.ekle(govde, 'section', 'ayar-bolum'), geri: geri };
    }

    function saatFormu(m) {
      var a = altForm('Saat gir', m);
      var saat = B.alan(a.f, 'Motor saati', 'sayi', '');
      B.kaydetDugmesi(a.f, 'saat_ekle', function () { return { makine_id: m.makine_id, saat: saat.value }; }, a.geri);
    }

    function planFormu(m, p) {
      var a = altForm(p ? 'Bakım maddesini düzenle' : 'Bakım maddesi ekle', m);
      var v = p || {};
      var ad = B.alan(a.f, 'Bakımın adı', 'text', v.bakim_adi);
      var saat = m.sayac === 'saat' ? B.alan(a.f, 'Kaç saatte bir', 'sayi', v.aralik_saat) : null;
      var ilk = m.sayac === 'saat' ? B.alan(a.f, 'İlk bakım kaçıncı saatte (varsa)', 'sayi', v.ilk_saat) : null;
      var dekar = m.sayac === 'dekar' ? B.alan(a.f, 'Kaç dekarda bir', 'sayi', v.aralik_dekar) : null;
      var ay = B.alan(a.f, 'Kaç ayda bir', 'sayi', v.aralik_ay);
      var kaynak = B.alan(a.f, 'Kaynak (ör. Kitapçık s. 84)', 'text', p ? v.kaynak : '');
      var aktif = p ? B.secim(a.f, 'Kullanımda', ['Evet', 'Hayır'], p.aktif ? 'Evet' : 'Hayır') : null;
      B.kaydetDugmesi(a.f, 'bakim_plani_kaydet', function () {
        var params = {
          makine_id: m.makine_id, bakim_adi: ad.value, aralik_ay: ay.value,
          aralik_saat: saat ? saat.value : '', ilk_saat: ilk ? ilk.value : '',
          aralik_dekar: dekar ? dekar.value : '', kaynak: kaynak.value
        };
        if (p) {
          params.plan_id = p.plan_id;
          params.aktif = aktif.value;
        }
        return params;
      }, a.geri);
    }

    function bugun() {
      return new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' });
    }

    function bakimFormu(y, seciliPlan, donus) {
      var m = y.makine;
      var a = altForm('Bakım gir', m, donus);
      var tarih = B.alan(a.f, 'Tarih', 'date', bugun());
      var saat = m.sayac === 'saat' ? B.alan(a.f, 'Motor saati', 'sayi', '') : null;
      var kutular = y.planlar.filter(function (p) { return p.onayli && p.aktif; }).map(function (p) {
        var l = B.ekle(a.f, 'label', 'makine-kutu');
        var k = B.ekle(l, 'input');
        k.type = 'checkbox';
        k.checked = p.plan_id === seciliPlan;
        B.ekle(l, 'span', '', p.bakim_adi);
        return { kutu: k, id: p.plan_id };
      });
      var yapilanlar = B.alan(a.f, 'Yapılanlar', 'textarea', '');
      var yapan = B.secim(a.f, 'Yapan', ['Servis', 'Kendimiz'], 'Servis');
      var not = B.alan(a.f, 'Not', 'textarea', '');
      B.kaydetDugmesi(a.f, 'bakim_kaydi_ekle', function () {
        return {
          makine_id: m.makine_id, tarih: tarih.value, saat: saat ? saat.value : '',
          plan_idler: kutular.filter(function (x) { return x.kutu.checked; }).map(function (x) { return x.id; }),
          yapilanlar: yapilanlar.value, yapan: yapan.value, not: not.value
        };
      }, a.geri);
    }

    return { anlatimAc: anlatimAc, bakimCiz: bakimCiz, bakimFormu: bakimFormu, planFormu: planFormu, saatFormu: saatFormu };
  }
};
