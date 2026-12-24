// Web App giris noktasi (CLAUDE.md bolum 4 ve 7). Yayinlanirken:
// "Execute as: Me", "Who has access: Anyone".

// Eylemler kapilarin kendi tablolarindadir (<kapi>Eylemleri_). Tablo istek
// aninda birlestirilir: dosyalarin yuklenme sirasi onemli degildir. Her kayit:
// { roller, yontem, yazar, isle(params, kimlik), kimliksiz? }.
// Yeni bir kapi eylem tablosu buraya bir satir olarak eklenir.
function eylemTablosu_() {
  var kapilar = [tarlaEylemleri_, isEylemleri_, kullaniciEylemleri_, konumEylemleri_, makineEylemleri_];
  var tablo = {};
  kapilar.forEach(function (kapiTablosuGetir) {
    var kapiTablosu = kapiTablosuGetir();
    Object.keys(kapiTablosu).forEach(function (ad) {
      if (tablo[ad]) throw new Error('cift_eylem: ' + ad);
      tablo[ad] = kapiTablosu[ad];
    });
  });
  return tablo;
}

function doGet(e) {
  return istekIsle_(e, 'GET');
}

function doPost(e) {
  return istekIsle_(e, 'POST');
}

function istekIsle_(e, yontem) {
  try {
    var params;
    if (yontem === 'GET') {
      params = e.parameter;
    } else {
      params = JSON.parse(e.postData.contents);
    }

    var action = params.action;
    var ciftlik = istekCiftligi_(params.cift);
    if (!ciftlik) return jsonYanit_({ ok: false, hata: 'yetkisiz' });
    var yer = ciftlik === CIFTLIK_KODU ? kayitYeri_() : 'vt';
    if (yer === 'vt') return jsonYanit_(gecitIste_(ciftlik, action, yontem, params));
    // Geri donuste sekmeler yarim dolu: okuma, giris ve anahtar denetimi de bekler. 'yetkisiz' telefonun sakladigi isi sildirirdi.
    if (yer === 'gecis' && PropertiesService.getScriptProperties().getProperty('GECIS_YON') === 'geri') return jsonYanit_({ ok: false, hata: 'sunucu_yogun' });

    var tablo = eylemTablosu_();
    var tanim = Object.prototype.hasOwnProperty.call(tablo, action) ? tablo[action] : null;

    if (tanim && tanim.kimliksiz) {
      if (tanim.yontem !== yontem) return jsonYanit_({ ok: false, hata: 'yontem_hatali' });
      return jsonYanit_(tanim.isle(params));
    }

    var kimlik = tokenDogrula_(params.token);
    if (!kimlik) return jsonYanit_({ ok: false, hata: 'yetkisiz' });

    if (!tanim) return jsonYanit_({ ok: false, hata: 'bilinmeyen_eylem' });
    if (tanim.yontem !== yontem) return jsonYanit_({ ok: false, hata: 'yontem_hatali' });
    if (tanim.roller.indexOf(kimlik.rol) === -1) return jsonYanit_({ ok: false, hata: 'yetkisiz' });
    if (yer === 'gecis' && tanim.yazar) return jsonYanit_({ ok: false, hata: 'sunucu_yogun' });
    sekmeGenislikleriniGarantile_(); // yeni sutunlu yayindan sonra dar sekme okumayi bozmasin

    var sonuc = tanim.yazar ? yaziEylemi_(action, params, kimlik) : tanim.isle(params, kimlik);
    return jsonYanit_(sonuc);
  } catch (err) {
    Logger.log('API hatasi: ' + err.message); // token/parametre degerleri loglanmaz
    return jsonYanit_({ ok: false, hata: 'sunucu_hatasi' });
  }
}

function jsonYanit_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
