// Tarla detayinin veri katmani (yalniz yonetici modunda, dinamik yuklenir).
// Faaliyetler ve ada/parsel Apps Script'ten; kadastro, yonetim sekli, mahsul
// gecmisi ve kira bilgisi Supabase'ten gelir. Ekran bu iki kaynagi dogrudan
// cagirmaz, boylece veri kaynagi ileride tek yerden degisir.

var TarlaVeri = (function () {
  var KUTUPHANE = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  var _istemci = null;

  function kutuphaneYukle() {
    if (window.supabase) return Promise.resolve();
    return new Promise(function (tamam, hata) {
      var s = document.createElement('script');
      s.src = KUTUPHANE;
      s.onload = function () { tamam(); };
      s.onerror = function () { s.remove(); hata(new Error('Veritabanı kütüphanesi yüklenemedi, internetini kontrol et.')); };
      document.head.appendChild(s);
    });
  }

  // Deneme ciftliginde baglanilmaz: tarla kodlari gercek ciftliginkiyle ayni olabilir, kayit yanlis yere gider.
  function denemeMi() { return !!Oturum.cift(); }

  function istemci() {
    if (denemeMi()) return Promise.reject(new Error('Deneme çiftliğinde bu bölüm kapalı.'));
    if (_istemci) return Promise.resolve(_istemci);
    return kutuphaneYukle().then(function () {
      return import(new URL('js/finans/ayar.js', document.baseURI).href);
    }).then(function (ayar) {
      _istemci = window.supabase.createClient(ayar.SUPABASE_URL, ayar.SUPABASE_ANON_KEY,
        { auth: { persistSession: true, detectSessionInUrl: false } });
      return _istemci;
    });
  }

  function al(sonuc) {
    if (sonuc.error) throw new Error(sonuc.error.message || 'Veritabanı hatası.');
    return sonuc.data;
  }

  function isler(tarlaId) {
    return Api.get('tarla_isleri', { tarla_id: tarlaId }).then(function (y) {
      if (!y.ok) throw new Error('İşler alınamadı.');
      return { isler: y.isler || [], kadastro: y.kadastro || null };
    });
  }

  function oturumVarMi() {
    if (denemeMi()) return Promise.resolve(false);
    return istemci().then(function (db) { return db.auth.getSession(); })
      .then(function (s) { return !!al(s).session; });
  }

  var KISI_ALANLARI = 'id, ad, tur, tc_no, telefon, notlar';

  // Veritabani Sheet'i izler: ad ya da alan degistiyse satir guncellenir. Kira alanlari
  // veritabani tetikleyicisiyle paya gore uyar (goc 039).
  function esitle(db, satir, tarla) {
    var alan = Number(tarla.alan_da) || 0;
    if (satir.ad === tarla.ad && (Number(satir.alan_da) || 0) === alan) return Promise.resolve(satir);
    return db.from('tarlalar').update({ ad: tarla.ad, alan_da: alan }).eq('id', satir.id).then(al).then(function () { return satir; });
  }

  // Supabase'teki tarla satiri (tarla koduyla bulunur); yoksa olustur=true iken acilir.
  function tarlaSatiri(db, tarla, olustur) {
    var alanlar = 'id, ad, alan_da, yonetim_turu, iletisim_muhatap_id';
    return db.from('tarlalar').select(alanlar).eq('tarla_id', tarla.tarla_id).then(function (s) {
      var satirlar = al(s);
      if (satirlar.length) return esitle(db, satirlar[0], tarla);
      if (!olustur) return null;
      return db.from('tarlalar').insert({
        tarla_id: tarla.tarla_id, ad: tarla.ad, koy: tarla.koy || null,
        mahsul: tarla.mahsul || null, alan_da: Number(tarla.alan_da) || 0
      }).select(alanlar).single().then(al);
    });
  }

  function detayGetir(tarla) {
    return istemci().then(function (db) {
      var kisilerSozu = db.from('muhataplar').select(KISI_ALANLARI).order('ad').then(al);
      var bugun = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10); // Turkiye gunu
      // Yeni sezonun ilk acilisinda kira sozlesmelerini de acar.
      var sezonSozu = db.rpc('sezon_garanti', { p_tarih: bugun }).then(al);
      return Promise.all([tarlaSatiri(db, tarla, false), kisilerSozu, sezonSozu]).then(function (ilk) {
        var satir = ilk[0], kisiler = ilk[1], sezonId = ilk[2];
        if (!satir) return { yonetimTuru: '', iletisimId: null, parseller: [], gecmis: [], kiralar: [], sezonKiralari: [], hissedarlar: [], kisiler: kisiler };
        return Promise.all([
          db.from('tarla_kadastro').select('*').eq('tarla_id', satir.id).order('id').then(al),
          db.from('tarla_mahsul_gecmisi').select('id, yil, sira, mahsul, cins, notlar, ekim_tarihi').eq('tarla_id', satir.id).order('yil', { ascending: false }).then(al),
          db.from('kira_tarlalari').select('kira_alani_da, hisse_orani, ozel_alan, kira_sozlesmeleri(iptal, muhatap_id, sezon_id, kira_odemeleri(iptal))').eq('tarla_id', satir.id).then(al),
          db.from('tarla_hissedarlari').select('id, muhatap_id, hisse, hisse_m2').eq('tarla_id', satir.id).order('hisse_m2', { ascending: false, nullsFirst: false }).order('id').then(al),
          db.from('tarla_kira_alicilari').select('muhatap_id, tur, hisse_orani, ozel_alan_da').eq('tarla_id', satir.id).eq('aktif', true).order('id').then(al)
        ]).then(function (r) {
          var kira = kiraBilgisi(r[4], r[2], sezonId, tarla.alan_da);
          return {
            yonetimTuru: satir.yonetim_turu || '',
            iletisimId: satir.iletisim_muhatap_id || null,
            parseller: r[0],
            gecmis: r[1],
            kiralar: kira.kiralar,
            sezonKiralari: kira.sezonKiralari,
            hissedarlar: r[3],
            kisiler: kisiler
          };
        });
      });
    });
  }

  // kisi: { id?, ad, tc_no, telefon, notlar }; yeni kisi icin tur verilir. Kisinin id'sini doner.
  function kisiKaydet(kisi, tur) {
    return istemci().then(function (db) {
      var alanlar = { ad: kisi.ad, tc_no: kisi.tc_no || null, telefon: kisi.telefon || null, notlar: kisi.notlar || null };
      if (kisi.id) return db.from('muhataplar').update(alanlar).eq('id', kisi.id).then(al).then(function () { return kisi.id; });
      alanlar.tur = tur;
      return db.from('muhataplar').insert(alanlar).select('id').single().then(al).then(function (y) { return y.id; });
    });
  }

  // m2: sayi ya da null.
  function hissedarEkle(tarla, muhatapId, hisse, m2) {
    return yazarak(tarla, function (db, id) {
      return db.from('tarla_hissedarlari').upsert({ tarla_id: id, muhatap_id: muhatapId, hisse: hisse || null, hisse_m2: m2 }, { onConflict: 'tarla_id,muhatap_id' }).then(al);
    });
  }

  function hissedarSil(kayitId) {
    return istemci().then(function (db) { return db.from('tarla_hissedarlari').delete().eq('id', kayitId).then(al); });
  }

  function iletisimAyarla(tarla, muhatapId) {
    return yazarak(tarla, function (db, id) {
      return db.from('tarlalar').update({ iletisim_muhatap_id: muhatapId }).eq('id', id).then(al);
    });
  }

  // Kira odenen kisiler: tarlanin sezonsuz kaydi. Sonuc 'simdi' ya da 'yeni_sezon'
  // (bu sezon odeme yapildigi icin degisiklik yeni sezonda gecerli).
  function aliciIslemi(ad, tarla, alanlar) {
    return yazarak(tarla, function (db, id) { return db.rpc(ad, Object.assign({ p_tarla_id: id }, alanlar)).then(al); });
  }
  function aliciEkle(tarla, muhatapId, oran) {
    return aliciIslemi('tarla_alici_ekle', tarla, { p_muhatap_id: muhatapId, p_hisse: oran });
  }
  function aliciDegistir(tarla, eskiId, yeniId, oran) {
    return aliciIslemi('tarla_alici_degistir', tarla, { p_eski: eskiId, p_yeni: yeniId, p_hisse: oran });
  }
  function aliciCikar(tarla, muhatapId) {
    return aliciIslemi('tarla_alici_cikar', tarla, { p_muhatap_id: muhatapId });
  }

  // alicilar: tarla kaydi; satirlar: bugunku sezonun sozlesme satirlari.
  // kiralar = kayit; sezonKiralari = kayitta ayni kisi ve payla bulunmayan sezon satirlari.
  function kiraBilgisi(alicilar, satirlar, sezonId, alanDa) {
    var sezon = satirlar.filter(function (k) { var s = k.kira_sozlesmeleri; return s && !s.iptal && s.sezon_id === sezonId; }).map(function (k) {
      return { muhatap_id: k.kira_sozlesmeleri.muhatap_id, oran: Number(k.hisse_orani), alan_da: Number(k.kira_alani_da), ozel: !!k.ozel_alan,
        odendi: (k.kira_sozlesmeleri.kira_odemeleri || []).some(function (o) { return !o.iptal; }) };
    });
    function ayni(a, b) { return a.muhatap_id === b.muhatap_id && Math.abs(a.oran - b.oran) < 0.00005; }
    var kiralar = alicilar.map(function (a) {
      var oran = Number(a.hisse_orani);
      var k = { muhatap_id: a.muhatap_id, tur: a.tur, oran: oran, ozel: a.ozel_alan_da != null,
        alan_da: a.ozel_alan_da != null ? Number(a.ozel_alan_da) : Math.round((Number(alanDa) || 0) * oran * 100) / 100 };
      k.bu_sezon = sezon.some(function (s) { return ayni(s, k); });
      return k;
    });
    return { kiralar: kiralar, sezonKiralari: sezon.filter(function (s) { return !kiralar.some(function (k) { return ayni(s, k); }); }) };
  }

  // Bir yilin urun plani: { tarla_id (T001): { 1: ilk urun, 2: ikinci urun } }
  function planGetir(yil) {
    return istemci().then(function (db) {
      return db.from('tarla_mahsul_gecmisi').select('sira, mahsul, tarlalar(tarla_id)').eq('yil', yil).then(al);
    }).then(function (satirlar) {
      var plan = {};
      satirlar.forEach(function (s) {
        if (!s.tarlalar) return;
        var kod = s.tarlalar.tarla_id;
        if (!plan[kod]) plan[kod] = {};
        plan[kod][s.sira] = s.mahsul;
      });
      return plan;
    });
  }

  // { tarla_id (T001): yonetim_turu }; bos olanlar yer almaz.
  function yonetimGetir() {
    return istemci().then(function (db) {
      return db.from('tarlalar').select('tarla_id, yonetim_turu').then(al);
    }).then(function (satirlar) {
      var sonuc = {};
      satirlar.forEach(function (s) { if (s.tarla_id && s.yonetim_turu) sonuc[s.tarla_id] = s.yonetim_turu; });
      return sonuc;
    });
  }

  // Secilen tarlalarin yil planini topluca yazar (varsa urun guncellenir).
  function planKaydet(tarlalar, yil, sira, mahsul, ekimTarihi) {
    return istemci().then(function (db) {
      var kodlar = tarlalar.map(function (t) { return t.tarla_id; });
      return db.from('tarlalar').select('id, tarla_id').in('tarla_id', kodlar).then(al).then(function (mevcut) {
        var idler = {};
        mevcut.forEach(function (s) { idler[s.tarla_id] = s.id; });
        var eksik = tarlalar.filter(function (t) { return !idler[t.tarla_id]; }).map(function (t) {
          return { tarla_id: t.tarla_id, ad: t.ad, koy: t.koy || null, mahsul: t.mahsul || null, alan_da: Number(t.alan_da) || 0 };
        });
        if (!eksik.length) return idler;
        return db.from('tarlalar').insert(eksik).select('id, tarla_id').then(al).then(function (yeniler) {
          yeniler.forEach(function (s) { idler[s.tarla_id] = s.id; });
          return idler;
        });
      }).then(function (idler) {
        // Urun degisince eski urunun cesidi kalmasin diye cins bosaltilir.
        return db.from('tarla_mahsul_gecmisi').upsert(kodlar.map(function (k) {
          return { tarla_id: idler[k], yil: yil, sira: sira, mahsul: mahsul, cins: null, ekim_tarihi: ekimTarihi };
        }), { onConflict: 'tarla_id,yil,sira' }).then(al);
      });
    });
  }

  // Guncel urunu veritabanindan Sheet'e (harita ve dozlar) tasir.
  function mahsulYenile(tarlaIdleri) {
    return Api.post('mahsul_yenile', { tarla_ids: tarlaIdleri, istemci_islem_id: 'mahsul-' + Date.now() + '-' + Math.random() })
      .then(function (y) { if (!y.ok) throw new Error(y.hata); });
  }

  // Isim ve/veya sinir degisikligi Sheet'e yazilir. degisiklik: { ad? , geometri? }
  function tarlaDuzenle(tarlaId, degisiklik) {
    var islemId = window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : 'x' + Date.now() + Math.random();
    return Api.post('tarla_duzenle', Object.assign({ tarla_id: tarlaId, istemci_islem_id: islemId }, degisiklik));
  }

  function yazarak(tarla, fn) {
    return istemci().then(function (db) {
      return tarlaSatiri(db, tarla, true).then(function (satir) { return fn(db, satir.id); });
    });
  }

  function yonetimKaydet(tarla, tur) {
    return yazarak(tarla, function (db, id) {
      return db.from('tarlalar').update({ yonetim_turu: tur || null }).eq('id', id).then(al);
    });
  }

  // Tarlanin parselleri (tapu satirlari): id'si olanlar sirayla guncellenir, yeniler
  // tek istekte eklenir (ya hepsi ya hicbiri). Yarida kalan kayit tekrar Kaydet'te
  // ayni parseli iki kez yazmaz: guncelleme tekrar edilebilir, ekleme tek parca.
  function parselleriYaz(db, tarlaId, parseller) {
    var yeniler = [];
    return parseller.reduce(function (is, p) {
      var alanlar = Object.assign({}, p);
      delete alanlar.id;
      if (!p.id) { yeniler.push(Object.assign({ tarla_id: tarlaId }, alanlar)); return is; }
      return is.then(function () { return db.from('tarla_kadastro').update(alanlar).eq('id', p.id).then(al); });
    }, Promise.resolve()).then(function () {
      if (yeniler.length) return db.from('tarla_kadastro').insert(yeniler).then(al);
    });
  }

  function parselleriKaydet(tarla, parseller) {
    return yazarak(tarla, function (db, id) { return parselleriYaz(db, id, parseller); });
  }

  function parselSil(parselId) {
    return istemci().then(function (db) {
      return db.from('tarla_kadastro').delete().eq('id', parselId).then(al);
    });
  }

  function mahsulKaydet(tarla, kayit) {
    return yazarak(tarla, function (db, id) {
      return db.from('tarla_mahsul_gecmisi').upsert(Object.assign({ tarla_id: id }, kayit), { onConflict: 'tarla_id,yil,sira' }).then(al);
    });
  }

  function mahsulSil(kayitId) {
    return istemci().then(function (db) {
      return db.from('tarla_mahsul_gecmisi').delete().eq('id', kayitId).then(al);
    });
  }

  // CKS beyani (docs/features/14-cks.md): hesap veritabanindaki cks_hazirla islevinde.
  function cksHazirla(yil) {
    return istemci().then(function (db) { return db.rpc('cks_hazirla', { p_yil: yil }).then(al); });
  }

  function cksBeyanKaydet(yil) {
    return istemci().then(function (db) { return db.rpc('cks_beyan_kaydet', { p_yil: yil }).then(al); });
  }

  function cksAyarGetir() {
    return istemci().then(function (db) {
      return db.from('cks_ayarlari').select('il, ilce, makam, ciftci_adi, adres, ciftci_muhatap_id, ciftci:muhataplar(ad, tc_no)').eq('id', 1).then(al);
    }).then(function (r) {
      var a = r[0] || null;
      if (a) a.ciftci = a.ciftci ? { ad: a.ciftci.ad, tc: a.ciftci.tc_no } : null; // TC yalniz bellekte, taahhutname icin
      return a;
    });
  }

  // Taahhutname listesi: kisilerin adi ve TC'si yalniz yonetici ekranina gelir, saklanmaz.
  function cksTaahhutSatirlari(yil) {
    return istemci().then(function (db) { return db.rpc('cks_taahhut_satirlari', { p_yil: yil }).then(al); });
  }

  function cksBelgeYenile(ids, tur, baslangic, bitis) {
    return istemci().then(function (db) {
      return db.rpc('cks_belge_yenile', { p_ids: ids, p_tur: tur, p_baslangic: baslangic, p_bitis: bitis }).then(al);
    });
  }

  function cksKisiler() {
    return istemci().then(function (db) { return db.from('muhataplar').select('id, ad').order('ad').then(al); });
  }

  function cksAyarKaydet(ayar) {
    return istemci().then(function (db) {
      return db.from('cks_ayarlari').upsert(Object.assign({ id: 1 }, ayar), { onConflict: 'id' }).then(al);
    });
  }

  return {
    isler: isler, oturumVarMi: oturumVarMi, detayGetir: detayGetir, yonetimKaydet: yonetimKaydet,
    parselleriKaydet: parselleriKaydet, parselSil: parselSil, _parselleriYaz: parselleriYaz, mahsulKaydet: mahsulKaydet, mahsulSil: mahsulSil,
    kisiKaydet: kisiKaydet, hissedarEkle: hissedarEkle, hissedarSil: hissedarSil, iletisimAyarla: iletisimAyarla,
    aliciEkle: aliciEkle, aliciDegistir: aliciDegistir, aliciCikar: aliciCikar, kiraBilgisi: kiraBilgisi, tarlaDuzenle: tarlaDuzenle,
    planGetir: planGetir, yonetimGetir: yonetimGetir, planKaydet: planKaydet, mahsulYenile: mahsulYenile,
    cksHazirla: cksHazirla, cksBeyanKaydet: cksBeyanKaydet, cksAyarGetir: cksAyarGetir, cksAyarKaydet: cksAyarKaydet,
    cksTaahhutSatirlari: cksTaahhutSatirlari, cksBelgeYenile: cksBelgeYenile, cksKisiler: cksKisiler
  };
})();
