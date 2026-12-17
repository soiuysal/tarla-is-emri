// Yonetici Makineler: makine karti (detay), fotograf, ruhsat ve kilavuz
// yuklemeleri, saat gecmisi, bakim plani ve defteri bolumleri (12.x).

var YoneticiMakineDetay = {
  kur: function (B) {
    // ---- Fotograf, ruhsat ve kilavuz ----

    var FOTO_KENAR = 320;
    var FOTO_MAX_UZUNLUK = 40000; // sunucudaki sinirla ayni
    var RUHSAT_KENAR = 2000; // yazilar okunsun
    var PDF_MAX_BAYT = 5000000;
    var KILAVUZ_MAX_BAYT = 20000000;

    // En-boy orani korunur; uzunluk siniri varsa kalite dusurulur.
    function gorselKucult(dosya, enKenar, enUzunluk) {
      return new Promise(function (coz, reddet) {
        var adres = URL.createObjectURL(dosya);
        var gorsel = new Image();
        gorsel.onload = function () {
          var oran = Math.min(1, enKenar / Math.max(gorsel.naturalWidth, gorsel.naturalHeight));
          var tuval = document.createElement('canvas');
          tuval.width = Math.round(gorsel.naturalWidth * oran);
          tuval.height = Math.round(gorsel.naturalHeight * oran);
          var c = tuval.getContext('2d');
          c.fillStyle = '#fff';
          c.fillRect(0, 0, tuval.width, tuval.height);
          c.drawImage(gorsel, 0, 0, tuval.width, tuval.height);
          URL.revokeObjectURL(adres);
          var kalite = 0.85;
          var veriAdresi = tuval.toDataURL('image/jpeg', kalite);
          while (enUzunluk && veriAdresi.length > enUzunluk && kalite > 0.4) {
            kalite -= 0.15;
            veriAdresi = tuval.toDataURL('image/jpeg', kalite);
          }
          coz(veriAdresi);
        };
        gorsel.onerror = function () {
          URL.revokeObjectURL(adres);
          reddet(new Error('dosya_gecersiz'));
        };
        gorsel.src = adres;
      });
    }

    function ruhsatOku(dosya, enBayt, buyukHata) {
      if (dosya.type !== 'application/pdf') return gorselKucult(dosya, RUHSAT_KENAR);
      if (dosya.size > (enBayt || PDF_MAX_BAYT)) return Promise.reject(new Error(buyukHata || 'dosya_buyuk'));
      return new Promise(function (coz, reddet) {
        var okuyucu = new FileReader();
        okuyucu.onload = function () { coz(okuyucu.result); };
        okuyucu.onerror = function () { reddet(new Error('dosya_gecersiz')); };
        okuyucu.readAsDataURL(dosya);
      });
    }

    // Dosya sectiren dugme: secilen dosya hazirlanip hemen yuklenir.
    function yuklemeDugmesi(kap, metin, kabul, eylem, alanAdi, makineId, hazirla, tamam, adAlani) {
      var benim = B.gorunum;
      var girdi = B.ekle(kap, 'input', 'gizli');
      girdi.type = 'file';
      girdi.accept = kabul;
      var buton = B.dugme(kap, 'buton-ikincil', metin, function () { girdi.click(); });
      var mesaj = B.ekle(kap, 'p', 'ayar-mesaj');
      girdi.addEventListener('change', function () {
        var dosya = girdi.files && girdi.files[0];
        if (!dosya) return;
        girdi.value = '';
        buton.disabled = true;
        mesaj.textContent = 'Yükleniyor…';
        hazirla(dosya).then(function (veriAdresi) {
          var params = { makine_id: makineId, istemci_islem_id: Kuyruk.uuid() };
          params[alanAdi] = veriAdresi;
          if (adAlani) params[adAlani] = dosya.name;
          return B.yaz(eylem, params);
        }).then(function (yanit) {
          if (!yanit.ok) throw new Error(yanit.hata);
          if (benim === B.gorunum) tamam();
        }).catch(function (hata) {
          buton.disabled = false;
          mesaj.textContent = MakineYardimci.hataMetni(hata.message);
        });
      });
    }

    function kaldirDugmesi(kap, metin, soru, eylem, params, tazele) {
      var b = B.dugme(kap, 'buton-tehlike', metin, function () {
        Arayuz.onayAc(soru, function () { B.tekIslem(b, eylem, params, tazele); });
      });
    }

    function gorselEkle(kap, sinif, src) {
      var g = B.ekle(kap, 'img', sinif);
      g.src = src;
      g.alt = '';
    }

    function fotoAlani(kart, m, tazele) {
      if (m.foto) gorselEkle(kart, 'makine-foto', m.foto);
      yuklemeDugmesi(kart, m.foto ? 'Fotoğrafı değiştir' : 'Fotoğraf ekle', 'image/*', 'makine_foto', 'foto', m.makine_id,
        function (dosya) { return gorselKucult(dosya, FOTO_KENAR, FOTO_MAX_UZUNLUK); }, tazele);
      if (m.foto) {
        kaldirDugmesi(kart, 'Fotoğrafı kaldır', 'Fotoğraf kaldırılsın mı?', 'makine_foto', { makine_id: m.makine_id, foto: '' }, tazele);
      }
    }

    function baglanti(kap, metin, adres) {
      var a = B.ekle(kap, 'a', 'sofor-telefon', metin);
      a.href = adres;
      a.target = '_blank';
      a.rel = 'noopener';
    }

    function ruhsatBolumu(govde, m, tazele) {
      if (m.tur === 'Ekipman' && !m.ruhsat_dosya_id) return;
      var b = bolum(govde, 'Ruhsat');
      if (m.ruhsat_dosya_id) baglanti(b, 'Ruhsatı aç', MakineYardimci.kitapcikUrl(m.ruhsat_dosya_id));
      else B.ekle(b, 'p', 'ayar-not', 'Ruhsatın fotoğrafını ya da PDF’ini ekle.');
      yuklemeDugmesi(b, m.ruhsat_dosya_id ? 'Ruhsatı değiştir' : 'Ruhsat ekle', 'image/*,application/pdf',
        'makine_ruhsat', 'dosya', m.makine_id, function (dosya) { return ruhsatOku(dosya); }, tazele);
      if (m.ruhsat_dosya_id) {
        kaldirDugmesi(b, 'Ruhsatı kaldır', 'Ruhsat bu makineden kaldırılsın mı? Dosya Drive’da kalır.',
          'makine_ruhsat', { makine_id: m.makine_id, dosya: '' }, tazele);
      }
    }

    function kilavuzBolumu(govde, y, tazele) {
      var m = y.makine;
      var liste = y.kilavuzlar || [];
      var b = bolum(govde, 'Kılavuzlar');
      if (m.kitapcik_dosya_id) baglanti(b, 'Kitapçığı aç', MakineYardimci.kitapcikUrl(m.kitapcik_dosya_id));
      else if (!liste.length) B.ekle(b, 'p', 'ayar-not', 'Kullanım ve bakım kılavuzunu PDF olarak ekle.');
      liste.forEach(function (k) {
        var s = B.ekle(b, 'div', 'makine-satir');
        baglanti(s, k.ad, MakineYardimci.kitapcikUrl(k.dosya_id));
        kaldirDugmesi(s, 'Kaldır', 'Bu kılavuz makineden kaldırılsın mı? Dosya Drive’da kalır.',
          'makine_kilavuz', { makine_id: m.makine_id, belge_id: k.belge_id }, tazele);
      });
      yuklemeDugmesi(b, 'Kılavuz ekle', 'application/pdf,image/*', 'makine_kilavuz', 'dosya', m.makine_id,
        function (dosya) { return ruhsatOku(dosya, KILAVUZ_MAX_BAYT, 'kilavuz_buyuk'); }, tazele, 'dosya_adi');
    }

    // ---- Detay ----

    function detayAc(makineId) {
      var govde = B.sayfa('Makine', B.listeAc);
      B.yukle(govde, 'makine_detay', { makine_id: makineId }, 'Makine yüklenemedi. İnternet bağlantını kontrol et.', function (y) {
        detayCiz(govde, y);
      });
    }

    // Karttaki bir islemden sonra: eski icerik durur, yeni veri gelince yerinde
    // degisir ve kaydirma yeri korunur. Veri alinamazsa sayfa bastan acilir.
    function detayTazele(govde, makineId) {
      var benim = B.gorunum;
      Api.get('makine_detay', { makine_id: makineId }).then(function (y) {
        if (benim !== B.gorunum) return;
        if (!y.ok) throw new Error('yanit');
        B.onbellek['makine_detay|' + JSON.stringify({ makine_id: makineId })] = { yanit: y, ham: JSON.stringify(y) };
        var konum = B.ekran.scrollTop;
        govde.innerHTML = '';
        detayCiz(govde, y);
        B.ekran.scrollTop = konum;
      }).catch(function () {
        if (benim === B.gorunum) detayAc(makineId);
      });
    }

    function satir(kap, etiket, deger) {
      if (deger === '' || deger === undefined || deger === null) return;
      B.ekle(kap, 'p', 'makine-bilgi', etiket + ': ' + deger);
    }

    function bolum(govde, baslik, dugmeMetni, tiklaninca) {
      var b = B.ekle(govde, 'section', 'ayar-bolum');
      B.ekle(b, 'h3', '', baslik);
      if (dugmeMetni) B.dugme(b, 'buton-ikincil', dugmeMetni, tiklaninca);
      return b;
    }

    function detayCiz(govde, y) {
      var m = y.makine;
      var tazele = function () { detayTazele(govde, m.makine_id); };
      var kart = B.ekle(govde, 'section', 'ayar-bolum');
      B.ekle(kart, 'h3', '', m.ad);
      fotoAlani(kart, m, tazele);
      B.durumRozeti(B.ekle(kart, 'div', 'makine-alt'), m.durum);
      satir(kart, 'Tür', [m.tur, m.ekipman_turu].filter(Boolean).join(' · '));
      satir(kart, 'Marka / model', [m.marka, m.model].filter(Boolean).join(' '));
      satir(kart, 'Model yılı', m.model_yili);
      satir(kart, 'Satın alma yılı', m.satin_alma_yili);
      satir(kart, 'Seri no', m.seri_no);
      satir(kart, 'Plaka', m.plaka);
      var servis = ((B.veri && B.veri.servisler) || []).filter(function (s) { return s.servis_id === m.servis_id; })[0];
      if (servis) {
        satir(kart, 'Servis', servis.ad);
        B.telefonBaglantisi(kart, servis.telefon);
      }
      satir(kart, 'Yedek parça', m.parca_kodlari);
      if (m.muayene_bitis) satir(kart, 'Muayene geçerlilik tarihi', Arayuz.tarihStr(m.muayene_bitis));
      if (m.sigorta_bitis) satir(kart, 'Sigorta bitişi', Arayuz.tarihStr(m.sigorta_bitis));
      if (m.garanti_bitis) satir(kart, 'Garanti bitişi', Arayuz.tarihStr(m.garanti_bitis));
      satir(kart, 'Not', m.ic_not);
      B.dugme(kart, 'buton-ikincil', 'Düzenle', function () { B.makineFormu(m); });

      ruhsatBolumu(govde, m, tazele);
      kilavuzBolumu(govde, y, tazele);
      if (m.sayac === 'saat') saatBolumu(govde, y, tazele);
      planBolumu(govde, y, tazele);
      defterBolumu(govde, y, tazele);
    }

    function gecersizDugmesi(kap, soru, eylem, params, tazele) {
      var b = B.dugme(kap, 'buton-tehlike', 'Geçersiz say', function () {
        Arayuz.onayAc(soru, function () { B.tekIslem(b, eylem, params, tazele); });
      });
    }

    function saatBolumu(govde, y, tazele) {
      var b = bolum(govde, 'Saat geçmişi', 'Saat gir', function () { B.saatFormu(y.makine); });
      if (!y.okumalar.length) B.ekle(b, 'p', 'ayar-not', 'Henüz saat girilmemiş.');
      if (y.tahmini_saat) B.ekle(b, 'p', 'ayar-not', 'Yapılan işlere göre şu an ' + MakineYardimci.tahminStr(y.tahmini_saat) + '.');
      y.okumalar.forEach(function (o) {
        var s = B.ekle(b, 'div', 'makine-satir' + (o.gecersiz ? ' gecersiz' : ''));
        B.ekle(s, 'span', '', Arayuz.tarihStr(o.zaman.slice(0, 10)) + ' · ' + MakineYardimci.saatStr(o.saat) + ' · ' + o.giren);
        if (o.gecersiz) B.ekle(s, 'span', 'ayar-not', 'geçersiz');
        else gecersizDugmesi(s, 'Bu okuma hesaplardan çıkarılsın mı?', 'saat_gecersiz', { okuma_id: o.okuma_id }, tazele);
      });
    }

    function planBolumu(govde, y, tazele) {
      var b = bolum(govde, 'Bakım planı', 'Bakım maddesi ekle', function () { B.planFormu(y.makine, null); });
      if (!y.planlar.length) B.ekle(b, 'p', 'ayar-not', 'Bakım planı yok. Kitapçıktaki bakım tablosundan madde ekle.');
      y.planlar.forEach(function (p) {
        var s = B.ekle(b, 'div', 'makine-satir' + (p.aktif ? '' : ' gecersiz'));
        B.ekle(s, 'strong', '', p.bakim_adi);
        B.ekle(s, 'span', '', MakineYardimci.planAraligiStr(p));
        B.ekle(s, 'span', 'ayar-not', 'Kaynak: ' + p.kaynak);
        if (!p.aktif) B.ekle(s, 'span', 'ayar-not', 'Kullanılmıyor');
        if (!p.onayli) {
          B.ekle(s, 'span', 'durum-etiket renk-devam', 'Onay bekliyor');
          var onay = B.dugme(s, 'buton-birincil', 'Onayla', function () {
            B.tekIslem(onay, 'bakim_plani_kaydet', { plan_id: p.plan_id, onayla: true }, tazele);
          });
        }
        if (p.anlatim) {
          B.dugme(s, 'buton-ikincil', 'Nasıl yapılır?', function () {
            B.anlatimAc(p.plan_id, function () { detayAc(y.makine.makine_id); });
          });
        }
        B.dugme(s, 'buton-ikincil', 'Maddeyi düzenle', function () { B.planFormu(y.makine, p); });
      });
    }

    function defterBolumu(govde, y, tazele) {
      var b = bolum(govde, 'Bakım defteri', 'Bakım gir', function () { B.bakimFormu(y); });
      if (!y.kayitlar.length) B.ekle(b, 'p', 'ayar-not', 'Bakım kaydı yok.');
      var adlar = {};
      y.planlar.forEach(function (p) { adlar[p.plan_id] = p.bakim_adi; });
      y.kayitlar.forEach(function (k) {
        var s = B.ekle(b, 'div', 'makine-satir' + (k.gecersiz ? ' gecersiz' : ''));
        var ust = [Arayuz.tarihStr(k.tarih)];
        if (k.saat !== '') ust.push(MakineYardimci.saatStr(k.saat));
        B.ekle(s, 'strong', '', ust.join(' · '));
        var maddeler = k.plan_idler.map(function (id) { return adlar[id] || id; }).join(', ');
        if (maddeler) B.ekle(s, 'span', '', maddeler);
        if (k.yapilanlar) B.ekle(s, 'span', '', k.yapilanlar);
        if (k.not) B.ekle(s, 'span', '', 'Not: ' + k.not);
        B.ekle(s, 'span', 'ayar-not', k.yapan + ' · giren: ' + k.giren);
        if (k.gecersiz) B.ekle(s, 'span', 'ayar-not', 'geçersiz');
        else gecersizDugmesi(s, 'Bu bakım kaydı geçersiz sayılsın mı?', 'bakim_kaydi_gecersiz', { kayit_id: k.kayit_id }, tazele);
      });
    }

    function fotoHazirla(dosya) { return gorselKucult(dosya, FOTO_KENAR, FOTO_MAX_UZUNLUK); }

    return { detayAc: detayAc, fotoHazirla: fotoHazirla, gorselEkle: gorselEkle, satir: satir };
  }
};
