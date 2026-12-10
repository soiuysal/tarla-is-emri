// Yoneticinin "Makineler" ekrani: makine kartlari, saat, bakim plani, bakim
// defteri ve servisler (docs/features/12-machinery.md). Gerektiginde yuklenir,
// sofor paketinde yoktur; hicbir sey cihaza yazilmaz.

var YoneticiMakineler = (function () {
  var ekran = null;
  var veri = null; // son makine_listesi yaniti
  var gorunum = 0; // ekran degistiyse gec gelen yanit yok sayilir

  // ---- Kucuk DOM yardimcilari ----

  function yeni(etiket, sinif, metin) {
    var o = document.createElement(etiket);
    if (sinif) o.className = sinif;
    if (metin !== undefined && metin !== null && metin !== '') o.textContent = metin;
    return o;
  }

  function ekle(kap, etiket, sinif, metin) {
    return kap.appendChild(yeni(etiket, sinif, metin));
  }

  function dugme(kap, sinif, metin, tiklaninca) {
    var b = ekle(kap, 'button', 'buton ' + sinif, metin);
    b.type = 'button';
    b.addEventListener('click', tiklaninca);
    return b;
  }

  function alan(kap, etiket, tip, deger) {
    var l = ekle(kap, 'label', 'ayar-etiket', etiket);
    var g = ekle(l, tip === 'textarea' ? 'textarea' : 'input', 'ayar-girdi');
    if (tip !== 'textarea') g.type = tip === 'sayi' ? 'text' : tip;
    if (tip === 'sayi') g.inputMode = 'decimal';
    g.value = deger === undefined || deger === null ? '' : String(deger);
    g.etiketi = l;
    return g;
  }

  // secenekler: [deger] ya da [[deger, gorunen]]
  function secim(kap, etiket, secenekler, deger) {
    var l = ekle(kap, 'label', 'ayar-etiket', etiket);
    var s = ekle(l, 'select', 'ayar-girdi');
    secenekler.forEach(function (x) {
      var cift = Array.isArray(x) ? x : [x, x];
      var o = ekle(s, 'option', '', cift[1]);
      o.value = cift[0];
    });
    s.value = deger;
    return s;
  }

  function sayfa(baslik, geri) {
    gorunum++;
    ekran.innerHTML = '';
    ekran.classList.remove('gizli');
    ekran.scrollTop = 0;
    dugme(ekran, 'buton-ikincil ayar-geri', '← Geri', geri);
    ekle(ekran, 'h2', 'sofor-giris-baslik', baslik);
    return ekle(ekran, 'div', 'makine-govde');
  }

  function kapat() {
    gorunum++;
    ekran.classList.add('gizli');
    ekran.innerHTML = '';
  }

  // Veriyi ceker; basarisizsa mesaj ve "Tekrar dene".
  function yukle(govde, eylem, params, hataMesaji, ciz) {
    var benim = gorunum;
    govde.innerHTML = '';
    ekle(govde, 'p', 'ayar-mesaj', 'Yükleniyor…');
    Api.get(eylem, params).then(function (yanit) {
      if (benim !== gorunum) return;
      if (!yanit.ok) throw new Error('yanit');
      govde.innerHTML = '';
      ciz(yanit);
    }).catch(function () {
      if (benim !== gorunum) return;
      govde.innerHTML = '';
      ekle(govde, 'p', 'ayar-mesaj', hataMesaji);
      dugme(govde, 'buton-ikincil', 'Tekrar dene', function () { yukle(govde, eylem, params, hataMesaji, ciz); });
    });
  }

  // Formun Kaydet dugmesi. Ayni form acikken tekrar denemeler ayni islem
  // kimligiyle gider; sunucu ikinci kez yazmaz.
  function kaydetDugmesi(kap, eylem, topla, tamam) {
    var islemId = Kuyruk.uuid();
    var benim = gorunum;
    var buton = dugme(kap, 'buton-birincil', 'Kaydet', function () { gonder({}); });
    var mesaj = ekle(kap, 'p', 'ayar-mesaj');

    function gonder(ek) {
      var params = Object.assign(topla(), { istemci_islem_id: islemId }, ek);
      buton.disabled = true;
      mesaj.textContent = 'Kaydediliyor…';
      Api.post(eylem, params).then(function (yanit) {
        if (benim !== gorunum) return;
        buton.disabled = false;
        if (yanit.ok) {
          if (yanit.tekrar) Arayuz.toastGoster('Bu kayıt daha önce alınmış, listeden kontrol et.', 'bilgi');
          tamam(yanit);
          return;
        }
        mesaj.textContent = MakineYardimci.hataMetni(yanit.hata);
        if (yanit.hata === 'saat_sicrama') {
          mesaj.textContent = '';
          Arayuz.onayAc('Son okumadan bu yana çok saat geçmiş görünüyor. Yine de kaydedilsin mi?', function () {
            islemId = Kuyruk.uuid();
            gonder({ emin: true, istemci_islem_id: islemId });
          });
        }
      }).catch(function () {
        if (benim !== gorunum) return;
        buton.disabled = false;
        mesaj.textContent = MakineYardimci.hataMetni('');
      });
    }
  }

  // Listedeki tek dokunusluk islemler (onayla, gecersiz say).
  function tekIslem(buton, eylem, params, tamam) {
    var benim = gorunum;
    buton.disabled = true;
    Api.post(eylem, Object.assign({ istemci_islem_id: Kuyruk.uuid() }, params)).then(function (yanit) {
      if (!yanit.ok) throw new Error('yanit');
      if (benim === gorunum) tamam();
    }).catch(function () {
      buton.disabled = false;
      Arayuz.toastGoster('İşlem yapılamadı. İnternet bağlantını kontrol et.', 'hata');
    });
  }

  // ---- Liste ----

  function listeAc() {
    var govde = sayfa('Makineler', kapat);
    yukle(govde, 'makine_listesi', undefined, 'Makineler yüklenemedi. İnternet bağlantını kontrol et.', function (yanit) {
      veri = yanit;
      var ust = ekle(govde, 'div', 'buton-grup');
      dugme(ust, 'buton-birincil', 'Makine ekle', function () { makineFormu(null); });
      dugme(ust, 'buton-ikincil', 'Servisler', servislerAc);
      var gruplar = MakineYardimci.gruplar(yanit.makineler);
      if (!gruplar.length) ekle(govde, 'p', 'ayar-mesaj', 'Henüz makine yok. “Makine ekle” ile başla.');
      gruplar.forEach(function (g) {
        ekle(govde, 'h3', 'makine-grup', g.baslik);
        g.makineler.forEach(function (m) { listeSatiri(govde, m); });
      });
    });
  }

  function durumRozeti(kap, durum) {
    var e = MakineYardimci.durumEtiketi(durum);
    ekle(kap, 'span', 'durum-etiket ' + e.sinif, e.metin);
  }

  function listeSatiri(govde, m) {
    var kart = ekle(govde, 'section', 'ayar-bolum');
    dugme(kart, 'buton-ikincil makine-ad', m.ad, function () { detayAc(m.makine_id); });
    var alt = ekle(kart, 'div', 'makine-alt');
    var model = [m.marka, m.model].filter(Boolean).join(' ') || m.ekipman_turu;
    if (model) ekle(alt, 'span', '', model);
    durumRozeti(alt, m.durum);
    if (m.sayac === 'saat') ekle(alt, 'span', '', MakineYardimci.saatStr(m.son_saat));
  }

  // ---- Makine formu ----

  var SAYAC_SECENEKLERI = [['saat', 'Motor saati'], ['dekar', 'Dekar'], ['yok', 'Takip yok']];
  var VARSAYILAN_SAYAC = { 'Traktör': 'saat', 'Römork': 'yok', 'Ekipman': 'dekar' };

  function makineFormu(m) {
    var geri = m ? function () { detayAc(m.makine_id); } : listeAc;
    var govde = sayfa(m ? 'Makineyi düzenle' : 'Makine ekle', geri);
    var f = ekle(govde, 'section', 'ayar-bolum');
    var v = m || { tur: 'Traktör', sayac: 'saat', durum: 'Çalışıyor' };

    var ad = alan(f, 'Ad', 'text', v.ad);
    var tur = secim(f, 'Tür', ['Traktör', 'Römork', 'Ekipman'], v.tur);
    var ekipmanTuru = alan(f, 'Ekipman türü', 'text', v.ekipman_turu);
    ekipmanTuru.setAttribute('list', 'ekipman-turleri');
    var liste = ekle(f, 'datalist');
    liste.id = 'ekipman-turleri';
    ((veri && veri.ekipman_turleri) || []).forEach(function (x) { ekle(liste, 'option').value = x; });
    var sayac = secim(f, 'Bakım takibi', SAYAC_SECENEKLERI, v.sayac);
    var marka = alan(f, 'Marka', 'text', v.marka);
    var model = alan(f, 'Model', 'text', v.model);
    var modelYili = alan(f, 'Model yılı', 'sayi', v.model_yili);
    var alimYili = alan(f, 'Satın alma yılı', 'sayi', v.satin_alma_yili);
    var ilkSaat = m ? null : alan(f, 'Şu anki saat', 'sayi', '');
    var seriNo = alan(f, 'Seri no', 'text', v.seri_no);
    var plaka = alan(f, 'Plaka', 'text', v.plaka);
    var durum = secim(f, 'Durum', ['Çalışıyor', 'Arızalı', 'Serviste', 'Satıldı'], v.durum);
    var servis = secim(f, 'Servis', [['', 'Yok']].concat(((veri && veri.servisler) || []).map(function (s) {
      return [s.servis_id, s.ad];
    })), v.servis_id || '');
    var parca = alan(f, 'Yedek parça kodları', 'textarea', v.parca_kodlari);
    var sigorta = alan(f, 'Sigorta bitişi', 'date', v.sigorta_bitis);
    var garanti = alan(f, 'Garanti bitişi', 'date', v.garanti_bitis);
    var kitapcik = alan(f, 'Kitapçık (Drive bağlantısı)', 'text', v.kitapcik_dosya_id);
    var not = alan(f, 'Not', 'textarea', v.ic_not);

    function turuUygula() {
      ekipmanTuru.etiketi.classList[tur.value === 'Ekipman' ? 'remove' : 'add']('gizli');
      if (ilkSaat) ilkSaat.etiketi.classList[sayac.value === 'saat' ? 'remove' : 'add']('gizli');
    }
    tur.addEventListener('change', function () {
      sayac.value = VARSAYILAN_SAYAC[tur.value];
      turuUygula();
    });
    sayac.addEventListener('change', turuUygula);
    turuUygula();

    kaydetDugmesi(f, 'makine_kaydet', function () {
      var p = {
        ad: ad.value, tur: tur.value, ekipman_turu: ekipmanTuru.value, sayac: sayac.value,
        marka: marka.value, model: model.value, model_yili: modelYili.value, satin_alma_yili: alimYili.value,
        seri_no: seriNo.value, plaka: plaka.value, durum: durum.value, servis_id: servis.value,
        parca_kodlari: parca.value, sigorta_bitis: sigorta.value, garanti_bitis: garanti.value,
        kitapcik: kitapcik.value, ic_not: not.value
      };
      if (m) p.makine_id = m.makine_id;
      else p.ilk_saat = ilkSaat.value;
      return p;
    }, geri);
  }

  // ---- Detay ----

  function detayAc(makineId) {
    var govde = sayfa('Makine', listeAc);
    yukle(govde, 'makine_detay', { makine_id: makineId }, 'Makine yüklenemedi. İnternet bağlantını kontrol et.', function (y) {
      detayCiz(govde, y);
    });
  }

  function satir(kap, etiket, deger) {
    if (deger === '' || deger === undefined || deger === null) return;
    ekle(kap, 'p', 'makine-bilgi', etiket + ': ' + deger);
  }

  function bolum(govde, baslik, dugmeMetni, tiklaninca) {
    var b = ekle(govde, 'section', 'ayar-bolum');
    ekle(b, 'h3', '', baslik);
    if (dugmeMetni) dugme(b, 'buton-ikincil', dugmeMetni, tiklaninca);
    return b;
  }

  function detayCiz(govde, y) {
    var m = y.makine;
    var tazele = function () { detayAc(m.makine_id); };
    var kart = ekle(govde, 'section', 'ayar-bolum');
    ekle(kart, 'h3', '', m.ad);
    durumRozeti(ekle(kart, 'div', 'makine-alt'), m.durum);
    satir(kart, 'Tür', [m.tur, m.ekipman_turu].filter(Boolean).join(' · '));
    satir(kart, 'Marka / model', [m.marka, m.model].filter(Boolean).join(' '));
    satir(kart, 'Model yılı', m.model_yili);
    satir(kart, 'Satın alma yılı', m.satin_alma_yili);
    satir(kart, 'Seri no', m.seri_no);
    satir(kart, 'Plaka', m.plaka);
    var servis = ((veri && veri.servisler) || []).filter(function (s) { return s.servis_id === m.servis_id; })[0];
    if (servis) {
      satir(kart, 'Servis', servis.ad);
      telefonBaglantisi(kart, servis.telefon);
    }
    satir(kart, 'Yedek parça', m.parca_kodlari);
    if (m.sigorta_bitis) satir(kart, 'Sigorta bitişi', Arayuz.tarihStr(m.sigorta_bitis));
    if (m.garanti_bitis) satir(kart, 'Garanti bitişi', Arayuz.tarihStr(m.garanti_bitis));
    satir(kart, 'Not', m.ic_not);
    if (m.kitapcik_dosya_id) {
      var a = ekle(kart, 'a', 'sofor-telefon', 'Kitapçığı aç');
      a.href = MakineYardimci.kitapcikUrl(m.kitapcik_dosya_id);
      a.target = '_blank';
      a.rel = 'noopener';
    }
    dugme(kart, 'buton-ikincil', 'Düzenle', function () { makineFormu(m); });

    if (m.sayac === 'saat') saatBolumu(govde, y, tazele);
    planBolumu(govde, y, tazele);
    defterBolumu(govde, y, tazele);
  }

  function gecersizDugmesi(kap, soru, eylem, params, tazele) {
    var b = dugme(kap, 'buton-tehlike', 'Geçersiz say', function () {
      Arayuz.onayAc(soru, function () { tekIslem(b, eylem, params, tazele); });
    });
  }

  function saatBolumu(govde, y, tazele) {
    var b = bolum(govde, 'Saat geçmişi', 'Saat gir', function () { saatFormu(y.makine); });
    if (!y.okumalar.length) ekle(b, 'p', 'ayar-not', 'Henüz saat girilmemiş.');
    y.okumalar.forEach(function (o) {
      var s = ekle(b, 'div', 'makine-satir' + (o.gecersiz ? ' gecersiz' : ''));
      ekle(s, 'span', '', Arayuz.tarihStr(o.zaman.slice(0, 10)) + ' · ' + MakineYardimci.saatStr(o.saat) + ' · ' + o.giren);
      if (o.gecersiz) ekle(s, 'span', 'ayar-not', 'geçersiz');
      else gecersizDugmesi(s, 'Bu okuma hesaplardan çıkarılsın mı?', 'saat_gecersiz', { okuma_id: o.okuma_id }, tazele);
    });
  }

  function planBolumu(govde, y, tazele) {
    var b = bolum(govde, 'Bakım planı', 'Bakım maddesi ekle', function () { planFormu(y.makine, null); });
    if (!y.planlar.length) ekle(b, 'p', 'ayar-not', 'Bakım planı yok. Kitapçıktaki bakım tablosundan madde ekle.');
    y.planlar.forEach(function (p) {
      var s = ekle(b, 'div', 'makine-satir' + (p.aktif ? '' : ' gecersiz'));
      ekle(s, 'strong', '', p.bakim_adi);
      ekle(s, 'span', '', MakineYardimci.planAraligiStr(p));
      ekle(s, 'span', 'ayar-not', 'Kaynak: ' + p.kaynak);
      if (!p.aktif) ekle(s, 'span', 'ayar-not', 'Kullanılmıyor');
      if (!p.onayli) {
        ekle(s, 'span', 'durum-etiket renk-devam', 'Onay bekliyor');
        var onay = dugme(s, 'buton-birincil', 'Onayla', function () {
          tekIslem(onay, 'bakim_plani_kaydet', { plan_id: p.plan_id, onayla: true }, tazele);
        });
      }
      dugme(s, 'buton-ikincil', 'Maddeyi düzenle', function () { planFormu(y.makine, p); });
    });
  }

  function defterBolumu(govde, y, tazele) {
    var b = bolum(govde, 'Bakım defteri', 'Bakım gir', function () { bakimFormu(y); });
    if (!y.kayitlar.length) ekle(b, 'p', 'ayar-not', 'Bakım kaydı yok.');
    var adlar = {};
    y.planlar.forEach(function (p) { adlar[p.plan_id] = p.bakim_adi; });
    y.kayitlar.forEach(function (k) {
      var s = ekle(b, 'div', 'makine-satir' + (k.gecersiz ? ' gecersiz' : ''));
      var ust = [Arayuz.tarihStr(k.tarih)];
      if (k.saat !== '') ust.push(MakineYardimci.saatStr(k.saat));
      ekle(s, 'strong', '', ust.join(' · '));
      var maddeler = k.plan_idler.map(function (id) { return adlar[id] || id; }).join(', ');
      if (maddeler) ekle(s, 'span', '', maddeler);
      if (k.yapilanlar) ekle(s, 'span', '', k.yapilanlar);
      if (k.not) ekle(s, 'span', '', 'Not: ' + k.not);
      ekle(s, 'span', 'ayar-not', k.yapan + ' · giren: ' + k.giren);
      if (k.gecersiz) ekle(s, 'span', 'ayar-not', 'geçersiz');
      else gecersizDugmesi(s, 'Bu bakım kaydı geçersiz sayılsın mı?', 'bakim_kaydi_gecersiz', { kayit_id: k.kayit_id }, tazele);
    });
  }

  // ---- Saat, plan ve bakim formlari ----

  function altForm(baslik, makine) {
    var geri = function () { detayAc(makine.makine_id); };
    var govde = sayfa(baslik, geri);
    ekle(govde, 'p', 'ayar-not', makine.ad);
    return { f: ekle(govde, 'section', 'ayar-bolum'), geri: geri };
  }

  function saatFormu(m) {
    var a = altForm('Saat gir', m);
    var saat = alan(a.f, 'Motor saati', 'sayi', '');
    kaydetDugmesi(a.f, 'saat_ekle', function () { return { makine_id: m.makine_id, saat: saat.value }; }, a.geri);
  }

  function planFormu(m, p) {
    var a = altForm(p ? 'Bakım maddesini düzenle' : 'Bakım maddesi ekle', m);
    var v = p || {};
    var ad = alan(a.f, 'Bakımın adı', 'text', v.bakim_adi);
    var saat = m.sayac === 'saat' ? alan(a.f, 'Kaç saatte bir', 'sayi', v.aralik_saat) : null;
    var ilk = m.sayac === 'saat' ? alan(a.f, 'İlk bakım kaçıncı saatte (varsa)', 'sayi', v.ilk_saat) : null;
    var dekar = m.sayac === 'dekar' ? alan(a.f, 'Kaç dekarda bir', 'sayi', v.aralik_dekar) : null;
    var ay = alan(a.f, 'Kaç ayda bir', 'sayi', v.aralik_ay);
    var kaynak = alan(a.f, 'Kaynak (ör. Kitapçık s. 84)', 'text', p ? v.kaynak : '');
    var aktif = p ? secim(a.f, 'Kullanımda', ['Evet', 'Hayır'], p.aktif ? 'Evet' : 'Hayır') : null;
    kaydetDugmesi(a.f, 'bakim_plani_kaydet', function () {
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

  function bakimFormu(y) {
    var m = y.makine;
    var a = altForm('Bakım gir', m);
    var tarih = alan(a.f, 'Tarih', 'date', bugun());
    var saat = m.sayac === 'saat' ? alan(a.f, 'Motor saati', 'sayi', '') : null;
    var kutular = y.planlar.filter(function (p) { return p.onayli && p.aktif; }).map(function (p) {
      var l = ekle(a.f, 'label', 'makine-kutu');
      var k = ekle(l, 'input');
      k.type = 'checkbox';
      ekle(l, 'span', '', p.bakim_adi);
      return { kutu: k, id: p.plan_id };
    });
    var yapilanlar = alan(a.f, 'Yapılanlar', 'textarea', '');
    var yapan = secim(a.f, 'Yapan', ['Servis', 'Kendimiz'], 'Servis');
    var not = alan(a.f, 'Not', 'textarea', '');
    kaydetDugmesi(a.f, 'bakim_kaydi_ekle', function () {
      return {
        makine_id: m.makine_id, tarih: tarih.value, saat: saat ? saat.value : '',
        plan_idler: kutular.filter(function (x) { return x.kutu.checked; }).map(function (x) { return x.id; }),
        yapilanlar: yapilanlar.value, yapan: yapan.value, not: not.value
      };
    }, a.geri);
  }

  // ---- Servisler ----

  function telefonBaglantisi(kap, telefon) {
    if (!telefon) return;
    var tel = ekle(kap, 'a', 'sofor-telefon', telefon);
    tel.href = 'tel:' + telefon.replace(/[^0-9+]/g, '');
  }

  function servislerAc() {
    var govde = sayfa('Servisler', listeAc);
    yukle(govde, 'makine_listesi', undefined, 'Servisler yüklenemedi. İnternet bağlantını kontrol et.', function (yanit) {
      veri = yanit;
      dugme(govde, 'buton-birincil', 'Servis ekle', function () { servisFormu(null); });
      if (!yanit.servisler.length) ekle(govde, 'p', 'ayar-mesaj', 'Henüz servis yok. Bayi servisini ya da ustayı ekle.');
      yanit.servisler.forEach(function (s) {
        var kart = ekle(govde, 'section', 'ayar-bolum');
        ekle(kart, 'h3', '', s.ad);
        ekle(kart, 'p', 'ayar-not', s.tur);
        telefonBaglantisi(kart, s.telefon);
        satir(kart, 'Not', s.not);
        ekle(kart, 'p', 'ayar-not', s.sofor_gorebilir === 'Evet' ? 'Şoförler görebilir' : 'Yalnız sen');
        dugme(kart, 'buton-ikincil', 'Düzenle', function () { servisFormu(s); });
      });
    });
  }

  function servisFormu(s) {
    var govde = sayfa(s ? 'Servisi düzenle' : 'Servis ekle', servislerAc);
    var f = ekle(govde, 'section', 'ayar-bolum');
    var v = s || { tur: 'Bayi servisi' };
    var ad = alan(f, 'Ad', 'text', v.ad);
    var tur = secim(f, 'Tür', ['Bayi servisi', 'Usta', 'Lastikçi', 'Diğer'], v.tur);
    var telefon = alan(f, 'Telefon', 'tel', v.telefon);
    var not = alan(f, 'Not', 'textarea', v.not);
    var l = ekle(f, 'label', 'makine-kutu');
    var gorsun = ekle(l, 'input');
    gorsun.type = 'checkbox';
    gorsun.checked = v.sofor_gorebilir === 'Evet';
    ekle(l, 'span', '', 'Şoförler bu numarayı görebilsin');
    kaydetDugmesi(f, 'servis_kaydet', function () {
      var p = {
        ad: ad.value, tur: tur.value, telefon: telefon.value, not: not.value,
        sofor_gorebilir: gorsun.checked ? 'Evet' : 'Hayır'
      };
      if (s) p.servis_id = s.servis_id;
      return p;
    }, servislerAc);
  }

  function ac() {
    ekran = document.getElementById('sofor-ayarlar-ekran');
    listeAc();
  }

  return { ac: ac };
})();
