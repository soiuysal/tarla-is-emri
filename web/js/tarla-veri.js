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
      if (!y.ok) throw new Error('Faaliyetler alınamadı (' + y.hata + ').');
      return { isler: y.isler || [], kadastro: y.kadastro || null };
    });
  }

  function oturumVarMi() {
    return istemci().then(function (db) { return db.auth.getSession(); })
      .then(function (s) { return !!al(s).session; });
  }

  // Supabase'teki tarla satirinin id'si; yoksa olustur=true iken Sheet verisinden acar.
  function tarlaSatiri(db, tarla, olustur) {
    return db.from('tarlalar').select('id, yonetim_turu').eq('tarla_id', tarla.tarla_id).then(function (s) {
      var satirlar = al(s);
      if (satirlar.length) return satirlar[0];
      if (!olustur) return null;
      return db.from('tarlalar').insert({
        tarla_id: tarla.tarla_id, ad: tarla.ad, koy: tarla.koy || null,
        mahsul: tarla.mahsul || null, alan_da: Number(tarla.alan_da) || 0
      }).select('id, yonetim_turu').single().then(al);
    });
  }

  function detayGetir(tarla) {
    return istemci().then(function (db) {
      return tarlaSatiri(db, tarla, false).then(function (satir) {
        if (!satir) return { yonetimTuru: '', kadastro: null, gecmis: [], kiralar: [] };
        return Promise.all([
          db.from('tarla_kadastro').select('ada, parsel, pafta, tapu_cinsi, belge_baglantisi, notlar').eq('tarla_id', satir.id).then(al),
          db.from('tarla_mahsul_gecmisi').select('id, yil, mahsul, cins, notlar').eq('tarla_id', satir.id).order('yil', { ascending: false }).then(al),
          db.from('kira_tarlalari').select('kira_alani_da, kira_sozlesmeleri(tur, baslangic, bitis, iptal, muhataplar(ad))').eq('tarla_id', satir.id).then(al)
        ]).then(function (r) {
          return {
            yonetimTuru: satir.yonetim_turu || '',
            kadastro: r[0][0] || null,
            gecmis: r[1],
            kiralar: r[2].filter(function (k) { return k.kira_sozlesmeleri && !k.kira_sozlesmeleri.iptal; })
          };
        });
      });
    });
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

  function kadastroKaydet(tarla, alanlar) {
    return yazarak(tarla, function (db, id) {
      return db.from('tarla_kadastro').upsert(Object.assign({ tarla_id: id }, alanlar), { onConflict: 'tarla_id' }).then(al);
    });
  }

  function mahsulKaydet(tarla, kayit) {
    return yazarak(tarla, function (db, id) {
      return db.from('tarla_mahsul_gecmisi').upsert(Object.assign({ tarla_id: id }, kayit), { onConflict: 'tarla_id,yil' }).then(al);
    });
  }

  function mahsulSil(kayitId) {
    return istemci().then(function (db) {
      return db.from('tarla_mahsul_gecmisi').delete().eq('id', kayitId).then(al);
    });
  }

  return {
    isler: isler, oturumVarMi: oturumVarMi, detayGetir: detayGetir, yonetimKaydet: yonetimKaydet,
    kadastroKaydet: kadastroKaydet, mahsulKaydet: mahsulKaydet, mahsulSil: mahsulSil
  };
})();
