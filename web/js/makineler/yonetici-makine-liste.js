// Yonetici Makineler: liste sekmeleri, makine satirlari, makine formu ve
// servisler (docs/features/12-machinery.md). Ortak durum ve yardimcilar B
// uzerinden gelir (yonetici-makineler.js kurar).

var YoneticiMakineListe = {
  kur: function (B) {
    var bosAvatarlar = []; // ekranda bas harfi gorunenler: { id, satir, oge }

    function listeCiz(govde) {
      govde.innerHTML = '';
      bosAvatarlar = [];
      var acil = B.acilSayisi();
      B.rozet(acil);
      var secili = B.sekme || (acil ? 'bakim' : 'makine');
      var sekmeler = B.ekle(govde, 'div', 'buton-grup makine-sekmeler');
      [['bakim', acil ? 'Bakım (' + acil + ')' : 'Bakım'], ['makine', 'Makineler'], ['servis', 'Servisler']].forEach(function (x) {
        B.dugme(sekmeler, x[0] === secili ? 'buton-birincil' : 'buton-ikincil', x[1], function () {
          B.sekme = x[0];
          listeCiz(govde);
        });
      });
      if (secili === 'bakim') B.bakimCiz(govde);
      else if (secili === 'servis') servisCiz(govde);
      else makineCiz(govde);
    }

    function makineCiz(govde) {
      B.dugme(govde, 'buton-birincil', 'Makine ekle', function () { makineFormu(null); });
      var gruplar = MakineYardimci.gruplar(B.veri.makineler);
      if (!gruplar.length) B.ekle(govde, 'p', 'ayar-mesaj', 'Henüz makine yok. “Makine ekle” ile başla.');
      gruplar.forEach(function (g) {
        B.ekle(govde, 'h3', 'makine-grup', g.baslik);
        g.makineler.forEach(function (m) { listeSatiri(govde, m); });
      });
    }

    // Dokunulunca makinenin kartini acan satir; solda fotograf, sagda bilgi alani.
    function satirIskeleti(govde, m) {
      var satirDugmesi = B.ekle(govde, 'button', 'makine-oge');
      satirDugmesi.type = 'button';
      satirDugmesi.addEventListener('click', function () { B.detayAc(m.makine_id); });
      var foto = B.fotolar[m.makine_id];
      if (foto) B.gorselEkle(satirDugmesi, 'makine-avatar', foto);
      else {
        var harf = B.ekle(satirDugmesi, 'span', 'makine-avatar', String(m.ad).charAt(0).toLocaleUpperCase('tr'));
        bosAvatarlar.push({ id: m.makine_id, satir: satirDugmesi, oge: harf });
      }
      return B.ekle(satirDugmesi, 'span', 'makine-oge-bilgi');
    }

    // ---- Kopya yanitinda fotograf yok: ikinci cagriyla gelir (12.2) ----

    // Liste acikken yazilan fotograf, daha once istenmis yanittan yenidir.
    function fotolariSakla(fotolar) {
      B.fotolar = Object.assign({}, fotolar, B.fotoYazilan);
    }

    // Bas harfi gorunen avatarlari yerinde fotografa cevirir; liste yeniden cizilmez.
    function fotolariDoldur(fotolar) {
      bosAvatarlar = bosAvatarlar.filter(function (a) {
        if (!fotolar[a.id]) return true;
        var gorsel = document.createElement('img');
        gorsel.className = 'makine-avatar';
        gorsel.src = fotolar[a.id];
        gorsel.alt = '';
        a.satir.replaceChild(gorsel, a.oge);
        return false;
      });
    }

    // Basarisizsa sessiz kalir: bas harfler durur.
    function fotolariIste() {
      var benim = B.gorunum;
      var yazilan = B.fotoYazilan;
      Api.get('makine_fotolari').then(function (y) {
        if (yazilan !== B.fotoYazilan) return; // liste yeniden acildi, yeni cagri var
        if (!y || !y.ok || !y.fotolar) return;
        fotolariSakla(y.fotolar);
        if (benim === B.gorunum) fotolariDoldur(B.fotolar);
      }).catch(function () { /* bas harfler kalir */ });
    }

    function durumRozeti(kap, durum) {
      var e = MakineYardimci.durumEtiketi(durum);
      B.ekle(kap, 'span', 'durum-etiket ' + e.sinif, e.metin);
    }

    // Rehber gibi sik liste: solda profil fotografi (yoksa bas harf), sagda bilgiler.
    function listeSatiri(govde, m) {
      var bilgi = satirIskeleti(govde, m);
      B.ekle(bilgi, 'span', 'makine-oge-ad', m.ad);
      var model = [m.marka, m.model].filter(Boolean).join(' ') || m.ekipman_turu;
      if (model) B.ekle(bilgi, 'span', 'makine-oge-model', model);
      var alt = B.ekle(bilgi, 'span', 'makine-alt');
      durumRozeti(alt, m.durum);
      if (m.sayac === 'saat') {
        B.ekle(alt, 'span', '', [MakineYardimci.saatStr(m.son_saat), MakineYardimci.tahminStr(m.tahmini_saat)].filter(Boolean).join(' · '));
      }
    }

    // ---- Makine formu ----

    var SAYAC_SECENEKLERI = [['saat', 'Motor saati'], ['dekar', 'Dekar'], ['yok', 'Takip yok']];
    var VARSAYILAN_SAYAC = { 'Traktör': 'saat', 'Römork': 'yok', 'Ekipman': 'dekar' };

    function makineFormu(m) {
      var geri = m ? function () { B.detayAc(m.makine_id); } : B.listeAc;
      var govde = B.sayfa(m ? 'Makineyi düzenle' : 'Makine ekle', geri);
      var f = B.ekle(govde, 'section', 'ayar-bolum');
      var v = m || { tur: 'Traktör', sayac: 'saat', durum: 'Çalışıyor' };

      // Yeni makinede en ustte: foto secilir, makine kaydedilince yuklenir.
      var secilenFoto = '';
      if (!m) {
        var fotoKap = B.ekle(f, 'div');
        var onizleme = B.ekle(fotoKap, 'div');
        var fotoGirdi = B.ekle(fotoKap, 'input', 'gizli');
        fotoGirdi.type = 'file';
        fotoGirdi.accept = 'image/*';
        var fotoDugme = B.dugme(fotoKap, 'buton-ikincil', 'Fotoğraf ekle', function () { fotoGirdi.click(); });
        var fotoMesaj = B.ekle(fotoKap, 'p', 'ayar-mesaj');
        fotoGirdi.addEventListener('change', function () {
          var dosya = fotoGirdi.files && fotoGirdi.files[0];
          if (!dosya) return;
          fotoGirdi.value = '';
          fotoMesaj.textContent = 'Hazırlanıyor…';
          B.fotoHazirla(dosya).then(function (veriAdresi) {
            secilenFoto = veriAdresi;
            onizleme.innerHTML = '';
            B.gorselEkle(onizleme, 'makine-foto', veriAdresi);
            fotoDugme.textContent = 'Fotoğrafı değiştir';
            fotoMesaj.textContent = '';
          }).catch(function (hata) {
            fotoMesaj.textContent = MakineYardimci.hataMetni(hata.message);
          });
        });
      }

      var ad = B.alan(f, 'Ad', 'text', v.ad);
      var tur = B.secim(f, 'Tür', ['Traktör', 'Römork', 'Ekipman'], v.tur);
      var ekipmanTuru = B.alan(f, 'Ekipman türü', 'text', v.ekipman_turu);
      ekipmanTuru.setAttribute('list', 'ekipman-turleri');
      var liste = B.ekle(f, 'datalist');
      liste.id = 'ekipman-turleri';
      ((B.veri && B.veri.ekipman_turleri) || []).forEach(function (x) { B.ekle(liste, 'option').value = x; });
      var sayac = B.secim(f, 'Bakım takibi', SAYAC_SECENEKLERI, v.sayac);
      var marka = B.alan(f, 'Marka', 'text', v.marka);
      var model = B.alan(f, 'Model', 'text', v.model);
      var modelYili = B.alan(f, 'Model yılı', 'sayi', v.model_yili);
      var alimYili = B.alan(f, 'Satın alma yılı', 'sayi', v.satin_alma_yili);
      var ilkSaat = m ? null : B.alan(f, 'Şu anki saat', 'sayi', '');
      var seriNo = B.alan(f, 'Seri no', 'text', v.seri_no);
      var plaka = B.alan(f, 'Plaka', 'text', v.plaka);
      var durum = B.secim(f, 'Durum', ['Çalışıyor', 'Arızalı', 'Serviste', 'Satıldı'], v.durum);
      var servis = B.secim(f, 'Servis', [['', 'Yok']].concat(((B.veri && B.veri.servisler) || []).map(function (s) {
        return [s.servis_id, s.ad];
      })), v.servis_id || '');
      var parca = B.alan(f, 'Yedek parça kodları', 'textarea', v.parca_kodlari);
      var muayene = B.alan(f, 'Muayene geçerlilik tarihi', 'date', v.muayene_bitis);
      var sigorta = B.alan(f, 'Sigorta bitişi', 'date', v.sigorta_bitis);
      var garanti = B.alan(f, 'Garanti bitişi', 'date', v.garanti_bitis);
      var kitapcik = B.alan(f, 'Kitapçık (Drive bağlantısı)', 'text', v.kitapcik_dosya_id);
      var not = B.alan(f, 'Not', 'textarea', v.ic_not);

      function turuUygula() {
        ekipmanTuru.etiketi.classList[tur.value === 'Ekipman' ? 'remove' : 'add']('gizli');
        muayene.etiketi.classList[tur.value === 'Ekipman' ? 'add' : 'remove']('gizli');
        if (ilkSaat) ilkSaat.etiketi.classList[sayac.value === 'saat' ? 'remove' : 'add']('gizli');
      }
      tur.addEventListener('change', function () {
        sayac.value = VARSAYILAN_SAYAC[tur.value];
        turuUygula();
      });
      sayac.addEventListener('change', turuUygula);
      turuUygula();

      B.kaydetDugmesi(f, 'makine_kaydet', function () {
        var p = {
          ad: ad.value, tur: tur.value, ekipman_turu: ekipmanTuru.value, sayac: sayac.value,
          marka: marka.value, model: model.value, model_yili: modelYili.value, satin_alma_yili: alimYili.value,
          seri_no: seriNo.value, plaka: plaka.value, durum: durum.value, servis_id: servis.value,
          parca_kodlari: parca.value, muayene_bitis: tur.value === 'Ekipman' ? '' : muayene.value, sigorta_bitis: sigorta.value, garanti_bitis: garanti.value,
          kitapcik: kitapcik.value, ic_not: not.value
        };
        if (m) p.makine_id = m.makine_id;
        else p.ilk_saat = ilkSaat.value;
        return p;
      }, m ? geri : function (yanit) {
        if (!yanit.makine_id) { B.listeAc(); return; }
        if (!secilenFoto) { B.detayAc(yanit.makine_id); return; }
        B.yaz('makine_foto', { makine_id: yanit.makine_id, foto: secilenFoto, istemci_islem_id: Kuyruk.uuid() }).then(function (y) {
          if (!y.ok) throw new Error('foto');
        }).catch(function () {
          Arayuz.toastGoster('Makine kaydedildi ama fotoğraf yüklenemedi. Karttan tekrar dene.', 'hata');
        }).then(function () { B.detayAc(yanit.makine_id); });
      });
    }

    // ---- Servisler ----

    function telefonBaglantisi(kap, telefon) {
      if (!telefon) return;
      var tel = B.ekle(kap, 'a', 'sofor-telefon', telefon);
      tel.href = 'tel:' + telefon.replace(/[^0-9+]/g, '');
    }

    function servisCiz(govde) {
      B.dugme(govde, 'buton-birincil', 'Servis ekle', function () { servisFormu(null); });
      if (!B.veri.servisler.length) B.ekle(govde, 'p', 'ayar-mesaj', 'Henüz servis yok. Bayi servisini ya da ustayı ekle.');
      B.veri.servisler.forEach(function (s) {
        var kart = B.ekle(govde, 'section', 'ayar-bolum');
        B.ekle(kart, 'h3', '', s.ad);
        B.ekle(kart, 'p', 'ayar-not', s.tur);
        telefonBaglantisi(kart, s.telefon);
        (s.kisiler || []).forEach(function (k) {
          var kisi = B.ekle(kart, 'div', 'servis-kisi');
          B.ekle(kisi, 'strong', '', k.ad);
          if (k.rol) B.ekle(kisi, 'span', 'ayar-not', k.rol);
          telefonBaglantisi(kisi, k.telefon);
        });
        B.satir(kart, 'Not', s.not);
        B.ekle(kart, 'p', 'ayar-not', s.sofor_gorebilir === 'Evet' ? 'Şoförler görebilir' : 'Yalnız sen');
        B.dugme(kart, 'buton-ikincil', 'Düzenle', function () { servisFormu(s); });
      });
    }

    function servislerAc() {
      B.sekme = 'servis';
      B.listeAc();
    }

    function servisFormu(s) {
      var govde = B.sayfa(s ? 'Servisi düzenle' : 'Servis ekle', servislerAc);
      var f = B.ekle(govde, 'section', 'ayar-bolum');
      var v = s || { tur: 'Bayi servisi' };
      var ad = B.alan(f, 'Ad', 'text', v.ad);
      var tur = B.secim(f, 'Tür', ['Bayi servisi', 'Usta', 'Lastikçi', 'Diğer'], v.tur);
      var telefon = B.alan(f, 'Servis telefonu', 'tel', v.telefon);
      var not = B.alan(f, 'Not', 'textarea', v.not);

      // Irtibat kisileri: her biri ad, telefon ve istege bagli rol. Liste her
      // degisimde girilen degerler korunarak yeniden cizilir.
      var kisiler = (v.kisiler || []).map(function (k) { return { ad: k.ad, telefon: k.telefon, rol: k.rol }; });
      var kisiKap = B.ekle(f, 'div');
      var girdiler = [];
      function kisileriTopla() {
        return girdiler.map(function (g) { return { ad: g.ad.value, telefon: g.telefon.value, rol: g.rol.value }; });
      }
      function kisileriCiz() {
        kisiKap.innerHTML = '';
        girdiler = [];
        if (kisiler.length) B.ekle(kisiKap, 'h3', '', 'İrtibat kişileri');
        kisiler.forEach(function (k, i) {
          var kutu = B.ekle(kisiKap, 'div', 'servis-kisi');
          girdiler.push({
            ad: B.alan(kutu, 'Kişi adı', 'text', k.ad),
            telefon: B.alan(kutu, 'Kişi telefonu', 'tel', k.telefon),
            rol: B.alan(kutu, 'Rolü (isteğe bağlı)', 'text', k.rol)
          });
          B.dugme(kutu, 'buton-tehlike', 'Kişiyi kaldır', function () {
            kisiler = kisileriTopla();
            kisiler.splice(i, 1);
            kisileriCiz();
          });
        });
      }
      B.dugme(f, 'buton-ikincil', 'Kişi ekle', function () {
        kisiler = kisileriTopla();
        kisiler.push({ ad: '', telefon: '', rol: '' });
        kisileriCiz();
      });
      kisileriCiz();

      var l = B.ekle(f, 'label', 'makine-kutu');
      var gorsun = B.ekle(l, 'input');
      gorsun.type = 'checkbox';
      gorsun.checked = v.sofor_gorebilir === 'Evet';
      B.ekle(l, 'span', '', 'Şoförler servisin numarasını görebilsin (irtibat kişilerini görmez)');
      B.kaydetDugmesi(f, 'servis_kaydet', function () {
        var p = {
          ad: ad.value, tur: tur.value, telefon: telefon.value, not: not.value, kisiler: kisileriTopla(),
          sofor_gorebilir: gorsun.checked ? 'Evet' : 'Hayır'
        };
        if (s) p.servis_id = s.servis_id;
        return p;
      }, servislerAc);
    }

    return { durumRozeti: durumRozeti, fotolariDoldur: fotolariDoldur, fotolariIste: fotolariIste, fotolariSakla: fotolariSakla, listeCiz: listeCiz, makineFormu: makineFormu, satirIskeleti: satirIskeleti, telefonBaglantisi: telefonBaglantisi };
  }
};
