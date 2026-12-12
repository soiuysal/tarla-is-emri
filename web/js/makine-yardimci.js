// Makineler ekraninin saf yardimcilari (docs/features/12-machinery.md).
// Yonetici ve sofor makine ekranlari kullanir.

var MakineYardimci = (function () {
  var GRUPLAR = [['Traktörler', 'Traktör'], ['Römorklar', 'Römork'], ['Ekipmanlar', 'Ekipman']];

  function gruplar(makineler) {
    var aktif = makineler.filter(function (m) { return m.aktif !== 'Hayır'; });
    var sirala = function (liste) {
      return liste.sort(function (a, b) { return String(a.ad).localeCompare(String(b.ad), 'tr'); });
    };
    var sonuc = GRUPLAR.map(function (g) {
      return { baslik: g[0], makineler: sirala(aktif.filter(function (m) { return m.tur === g[1] && m.durum !== 'Satıldı'; })) };
    });
    sonuc.push({ baslik: 'Satılanlar', makineler: sirala(aktif.filter(function (m) { return m.durum === 'Satıldı'; })) });
    return sonuc.filter(function (g) { return g.makineler.length; });
  }

  var DURUM_SINIFI = { 'Çalışıyor': 'renk-tamam', 'Arızalı': 'renk-yapilacak', 'Serviste': 'renk-devam', 'Satıldı': 'renk-soluk' };

  function durumEtiketi(durum) {
    return { metin: durum, sinif: DURUM_SINIFI[durum] || 'renk-soluk' };
  }

  function sayi(n) {
    return Number(n).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
  }

  function saatStr(saat) {
    return saat === null || saat === undefined || saat === '' ? 'Saat girilmemiş' : sayi(saat) + ' sa';
  }

  // Son okumadan beri yapilan islerden hesaplanan saat (sunucu).
  function tahminStr(saat) {
    return saat ? 'tahmini ~' + sayi(Math.round(saat)) + ' sa' : '';
  }

  function planAraligiStr(plan) {
    var parca = [];
    if (plan.aralik_saat) parca.push('her ' + sayi(plan.aralik_saat) + ' saatte');
    if (plan.aralik_dekar) parca.push('her ' + sayi(plan.aralik_dekar) + ' dekarda');
    if (plan.aralik_ay) parca.push('her ' + sayi(plan.aralik_ay) + ' ayda');
    var metin = parca.join(' veya ');
    metin = metin.charAt(0).toLocaleUpperCase('tr') + metin.slice(1);
    return plan.ilk_saat ? metin + ' (ilk: ' + sayi(plan.ilk_saat) + ' saat)' : metin;
  }

  function kitapcikUrl(id) {
    return id ? 'https://drive.google.com/file/d/' + encodeURIComponent(id) + '/view' : '';
  }

  // Bakim satirinda neden listede oldugu: kalan ya da geciken saat / gun.
  function kalanStr(x) {
    var parca = [];
    if (x.kalan_saat !== null && x.kalan_saat !== undefined) {
      parca.push(x.kalan_saat > 0 ? sayi(x.kalan_saat) + ' saat kaldı' : x.kalan_saat < 0 ? sayi(-x.kalan_saat) + ' saat gecikti' : 'saati doldu');
    }
    if (x.kalan_dekar !== null && x.kalan_dekar !== undefined) {
      parca.push(x.kalan_dekar > 0 ? sayi(x.kalan_dekar) + ' dekar kaldı' : x.kalan_dekar < 0 ? sayi(-x.kalan_dekar) + ' dekar geçti' : 'dekarı doldu');
    }
    if (x.kalan_gun !== null && x.kalan_gun !== undefined) {
      parca.push(x.kalan_gun > 0 ? x.kalan_gun + ' gün kaldı' : x.kalan_gun < 0 ? -x.kalan_gun + ' gün gecikti' : 'bugün');
    }
    return parca.join(' · ') || (x.tur === 'bakim' ? 'Bu bakımı en son ne zaman yaptırdın? Gir.' : '');
  }

  var HATALAR = {
    ad_gerekli: 'Adını yaz.',
    ad_mevcut: 'Bu adla bir kayıt zaten var.',
    tur_gecersiz: 'Türünü seç.',
    yil_gecersiz: 'Yılı dört haneli yaz (ör. 2018).',
    tarih_gecersiz: 'Tarih geçerli değil ya da ileri bir gün.',
    kitapcik_gecersiz: 'Drive bağlantısı tanınmadı. Dosyanın paylaşım bağlantısını yapıştır.',
    telefon_gecersiz: 'Telefon numarasını kontrol et.',
    saat_gecersiz: 'Saati rakamla yaz (ör. 1250 ya da 1250,5).',
    saat_kucuk: 'Bu sayı son okumadan küçük.',
    aralik_gerekli: 'En az bir aralık yaz (saat, dekar ya da ay).',
    aralik_gecersiz: 'Aralığı sıfırdan büyük tam sayı olarak yaz.',
    plan_gecersiz: 'Seçilen bakım maddesi bu makineye ait değil ya da onaylı değil.',
    icerik_gerekli: 'Bir bakım maddesi seç ya da yapılanları yaz.',
    metin_uzun: 'Metin çok uzun, kısalt.',
    foto_gecersiz: 'Bu fotoğraf kaydedilemedi, başka bir tane dene.',
    dosya_gecersiz: 'Dosya okunamadı. Fotoğraf ya da PDF seç.',
    dosya_buyuk: 'Dosya çok büyük (en çok 5 MB).',
    kilavuz_buyuk: 'Dosya çok büyük (en çok 20 MB). Drive’a yükleyip “Düzenle” içinden bağlantısını yapıştır.',
    belge_bulunamadi: 'Bu kılavuz bulunamadı. Sayfayı kapatıp tekrar aç.'
  };

  function hataMetni(kod) {
    return HATALAR[kod] || 'Kaydedilemedi. İnternet bağlantını kontrol edip tekrar dene.';
  }

  return {
    gruplar: gruplar, durumEtiketi: durumEtiketi, saatStr: saatStr, tahminStr: tahminStr,
    planAraligiStr: planAraligiStr, kalanStr: kalanStr, kitapcikUrl: kitapcikUrl, hataMetni: hataMetni
  };
})();

if (typeof module !== 'undefined') module.exports = MakineYardimci;
