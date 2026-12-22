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

  function istemci() {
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
    return istemci().then(function (db) { return db.auth.getSession(); })
      .then(function (s) { return !!al(s).session; });
  }

  var KISI_ALANLARI = 'id, ad, tur, tc_no, telefon, notlar';

  // Veritabani Sheet'i izler: ad ya da alan degistiyse satir guncellenir; eski
  // alana esit kira alanlari da yeni alana cekilir.
  function esitle(db, satir, tarla) {
    var alan = Number(tarla.alan_da) || 0;
    var eskiAlan = Number(satir.alan_da) || 0;
    if (satir.ad === tarla.ad && eskiAlan === alan) return Promise.resolve(satir);
    var kira = eskiAlan !== alan
      ? db.from('kira_tarlalari').select('id, kira_alani_da, kira_sozlesmeleri(bitis)').eq('tarla_id', satir.id).then(al).then(function (satirlar) {
        // Gecmis sezonlarin sozlesmeleri eski alaniyla kalir.
        var bugun = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10); // Turkiye gunu
        return Promise.all(satirlar.filter(function (k) {
          var bitis = k.kira_sozlesmeleri && k.kira_sozlesmeleri.bitis;
          return Number(k.kira_alani_da) === eskiAlan && (!bitis || bitis >= bugun);
        }).map(function (k) {
          return db.from('kira_tarlalari').update({ kira_alani_da: alan }).eq('id', k.id).then(al);
        }));
      })
      : Promise.resolve();
    return kira.then(function () {
      return db.from('tarlalar').update({ ad: tarla.ad, alan_da: alan }).eq('id', satir.id).then(al);
    }).then(function () { return satir; });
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
      return Promise.all([tarlaSatiri(db, tarla, false), kisilerSozu]).then(function (ilk) {
        var satir = ilk[0], kisiler = ilk[1];
        if (!satir) return { yonetimTuru: '', iletisimId: null, parseller: [], gecmis: [], kiralar: [], hissedarlar: [], kisiler: kisiler };
        return Promise.all([
          db.from('tarla_kadastro').select('*').eq('tarla_id', satir.id).order('id').then(al),
          db.from('tarla_mahsul_gecmisi').select('id, yil, sira, mahsul, cins, notlar, ekim_tarihi').eq('tarla_id', satir.id).order('yil', { ascending: false }).then(al),
          db.from('kira_tarlalari').select('kira_id, kira_alani_da, hisse_orani, kira_sozlesmeleri(tur, anlasilan_tutar, bitis, iptal, muhatap_id)').eq('tarla_id', satir.id).then(al),
          db.from('tarla_hissedarlari').select('id, muhatap_id, hisse, hisse_m2').eq('tarla_id', satir.id).order('hisse_m2', { ascending: false, nullsFirst: false }).order('id').then(al)
        ]).then(function (r) {
          return {
            yonetimTuru: satir.yonetim_turu || '',
            iletisimId: satir.iletisim_muhatap_id || null,
            parseller: r[0],
            gecmis: r[1],
            kiralar: r[2].filter(function (k) { return k.kira_sozlesmeleri && !k.kira_sozlesmeleri.iptal; }),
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

  // Bu sezonun kira sozlesmesi (finans Kira ekraninda da gorunur).
  // alanDa: kira odenen alan (da); verilmezse tarlanin tamami.
  function kiraEkle(tarla, muhatapId, tutar, alanDa, oran) {
    return yazarak(tarla, function (db, id) {
      var bugun = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10); // Turkiye gunu
      return db.rpc('sezon_garanti', { p_tarih: bugun }).then(al).then(function (sezonId) {
        return db.from('sezonlar').select('baslangic, bitis').eq('id', sezonId).single().then(al).then(function (sezon) {
          return db.from('kira_sozlesmeleri').insert({
            sezon_id: sezonId, muhatap_id: muhatapId, tur: 'kira', anlasilan_tutar: tutar,
            baslangic: sezon.baslangic, bitis: sezon.bitis
          }).select('id').single().then(al);
        });
      }).then(function (yeni) {
        return db.from('kira_tarlalari').insert({ kira_id: yeni.id, tarla_id: id, kira_alani_da: alanDa != null ? alanDa : (Number(tarla.alan_da) || 0), hisse_orani: oran || 1 }).then(function (s) {
          if (!s.error) return null;
          return db.from('kira_sozlesmeleri').update({ iptal: true }).eq('id', yeni.id).then(function () { al(s); });
        });
      });
    });
  }

  // Bu tarladaki payi degistirir; kira alani = tarla alani x pay.
  function kiraPayDegistir(tarla, kiraId, oran) {
    return yazarak(tarla, function (db, id) {
      var alan = Math.round((Number(tarla.alan_da) || 0) * oran * 100) / 100;
      return db.from('kira_tarlalari').update({ hisse_orani: oran, kira_alani_da: alan }).eq('kira_id', kiraId).eq('tarla_id', id).then(al);
    });
  }

  // Yalniz tek tarlali ve odemesiz sozlesme buradan degistirilir ya da iptal edilir.
  function kiraDegistir(kiraId, degisiklik) {
    return istemci().then(function (db) {
      return Promise.all([
        db.from('kira_tarlalari').select('id').eq('kira_id', kiraId).then(al),
        db.from('kira_odemeleri').select('id').eq('kira_id', kiraId).eq('iptal', false).then(al)
      ]).then(function (r) {
        if (r[0].length > 1 || r[1].length) throw new Error('Bu sözleşmede başka tarla ya da ödeme var; finans sayfasındaki Kira ekranından düzenle.');
        return db.from('kira_sozlesmeleri').update(degisiklik).eq('id', kiraId).then(al);
      });
    });
  }

  function kiraKaldir(kiraId) {
    return kiraDegistir(kiraId, { iptal: true });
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
      return db.from('cks_ayarlari').select('il, ilce, makam, ciftci_adi, adres').eq('id', 1).then(al);
    }).then(function (r) { return r[0] || null; });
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
    kiraEkle: kiraEkle, kiraPayDegistir: kiraPayDegistir, kiraKaldir: kiraKaldir, kiraDegistir: kiraDegistir, tarlaDuzenle: tarlaDuzenle,
    planGetir: planGetir, yonetimGetir: yonetimGetir, planKaydet: planKaydet, mahsulYenile: mahsulYenile,
    cksHazirla: cksHazirla, cksBeyanKaydet: cksBeyanKaydet, cksAyarGetir: cksAyarGetir, cksAyarKaydet: cksAyarKaydet
  };
})();
