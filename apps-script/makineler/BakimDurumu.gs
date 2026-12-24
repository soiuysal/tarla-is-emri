// Yaklasan bakimlar (docs/features/12-machinery.md 12.3). Saf hesap: satirlar
// disaridan verilir; tarihler 'yyyy-MM-dd'.

function gunYap_(deger) {
  return tarihStrYap_(deger, Session.getScriptTimeZone()).slice(0, 10);
}

function gunNo_(gun) {
  var p = gun.split('-');
  return Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])) / 86400000;
}

// Ay ekler; ayin sonunu asarsa o ayin son gunune iner (31 Ocak + 1 = 28 Subat).
function ayEkle_(gun, ay) {
  var p = gun.split('-');
  var y = Number(p[0]), m = Number(p[1]) - 1 + ay, g = Number(p[2]);
  var sonGun = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(g, sonGun))).toISOString().slice(0, 10);
}

// Kisa aralikli maddelerde esik araligin dortte birine iner; yoksa surekli
// "yaklasiyor" gorunur.
function saatliDurum_(kalan, esik) {
  return kalan <= 0 ? 'geldi' : kalan <= esik ? 'yaklasiyor' : 'sonra';
}

var DURUM_SIRASI_ = ['geldi', 'yaklasiyor', 'sonra', 'bilinmiyor'];

function planDurumu_(plan, okumalar, kayitlar, bugun, esik, dekar) {
  var saatAraligi = Number(plan.aralik_saat) || 0;
  var ayAraligi = Number(plan.aralik_ay) || 0;
  var son = null; // bu maddeyi kapsayan en yeni bakim kaydi
  kayitlar.forEach(function (k) {
    if (String(k.plan_idler || '').split(',').indexOf(plan.plan_id) === -1) return;
    var tarih = gunYap_(k.tarih);
    if (!son || tarih >= son.tarih) son = { tarih: tarih, saat: k.saat, kayit_id: k.kayit_id };
  });
  var ilk = okumalar[0] || null, simdi = okumalar[okumalar.length - 1] || null;

  var kalanSaat = null;
  if (saatAraligi && simdi) {
    var hedef = null; // bakimin dolacagi motor saati
    if (son) {
      var temel = son.saat === '' || son.saat === undefined ? null : Number(son.saat);
      if (temel === null) {
        okumalar.forEach(function (o) { if (o.gun <= son.tarih) temel = o.saat; });
      }
      if (temel !== null) hedef = temel + saatAraligi;
    } else {
      // Takibe basladiginda ilk bakim saati coktan gecmisse o bakim yapilmis sayilir.
      var ilkBakim = Number(plan.ilk_saat);
      hedef = ilkBakim > ilk.saat ? ilkBakim : ilk.saat + saatAraligi;
    }
    if (hedef !== null) kalanSaat = Math.round((hedef - simdi.saat) * 10) / 10;
  }

  var kalanGun = null;
  var temelGun = son ? son.tarih : ilk ? ilk.gun : '';
  if (ayAraligi && temelGun) kalanGun = gunNo_(ayEkle_(temelGun, ayAraligi)) - gunNo_(bugun);

  var dekarAraligi = Number(plan.aralik_dekar) || 0;
  var kalanDekar = null;
  if (dekarAraligi) {
    var calisilan = 0;
    dekar.forEach(function (x) { if (!son || x.gun > son.tarih) calisilan += x.alan; });
    kalanDekar = Math.round((dekarAraligi - calisilan) * 10) / 10;
  }

  var durumlar = [];
  var oncelik = [];
  if (kalanDekar !== null) {
    var ed = Math.min(esik.dekar || 50, dekarAraligi / 4);
    durumlar.push(saatliDurum_(kalanDekar, ed));
    oncelik.push(kalanDekar / ed);
  }
  if (kalanSaat !== null) {
    var es = Math.min(esik.saat, saatAraligi / 4);
    durumlar.push(saatliDurum_(kalanSaat, es));
    oncelik.push(kalanSaat / es);
  }
  if (kalanGun !== null) {
    var eg = Math.min(esik.gun, ayAraligi * 30 / 4);
    durumlar.push(saatliDurum_(kalanGun, eg));
    oncelik.push(kalanGun / eg);
  }
  durumlar.sort(function (a, b) { return DURUM_SIRASI_.indexOf(a) - DURUM_SIRASI_.indexOf(b); });
  return {
    durum: durumlar[0] || 'bilinmiyor', kalan_saat: kalanSaat, kalan_gun: kalanGun,
    aralik_saat: saatAraligi, aralik_ay: ayAraligi, kalan_dekar: kalanDekar, aralik_dekar: dekarAraligi,
    oncelik: oncelik.length ? Math.min.apply(null, oncelik) : 0,
    dongu: son ? son.kayit_id : 'ilk' // ayni bakim donemi icin tek e-posta
  };
}

// veri: { makineler, okumalar, planlar, kayitlar } (sekme satirlari).
// veri.dekar: dekarKayitlari_ ciktisi. esik: { saat, gun, belge, dekar }.
function bakimDurumlari_(veri, bugun, esik) {
  var sonuc = [];
  var ekle = function (m, tur, planId, ad, r) {
    sonuc.push({
      makine_id: m.makine_id, makine_ad: m.ad, tur: tur, plan_id: planId, ad: ad, durum: r.durum,
      kalan_saat: r.kalan_saat, kalan_gun: r.kalan_gun, oncelik: r.oncelik,
      aralik_saat: r.aralik_saat || '', aralik_ay: r.aralik_ay || '', bitis: r.bitis || '',
      kalan_dekar: r.kalan_dekar === undefined ? null : r.kalan_dekar, aralik_dekar: r.aralik_dekar || '',
      anahtar: [tur, m.makine_id, planId, r.dongu, r.durum].join('|')
    });
  };
  veri.makineler.forEach(function (m) {
    if (!m.makine_id || m.aktif === 'Hayır' || m.durum === 'Satıldı') return;
    var bu = function (r) { return r.makine_id === m.makine_id && r.gecersiz !== 'Evet'; };
    var okumalar = veri.okumalar.filter(bu).map(function (o) { return { gun: gunYap_(o.zaman), zaman: String(zamanStr_(o.zaman, Session.getScriptTimeZone())), saat: Number(o.saat) }; });
    okumalar.sort(function (a, b) { return a.zaman < b.zaman ? -1 : a.zaman > b.zaman ? 1 : 0; });
    var kayitlar = veri.kayitlar.filter(bu);

    veri.planlar.forEach(function (p) {
      if (p.makine_id !== m.makine_id || p.onayli !== 'Evet' || p.aktif === 'Hayır') return;
      if (!Number(p.aralik_saat) && !Number(p.aralik_ay) && !Number(p.aralik_dekar)) return;
      var dekar = (veri.dekar || []).filter(function (x) { return x.makine_id === m.makine_id; });
      ekle(m, 'bakim', p.plan_id, p.bakim_adi, planDurumu_(p, okumalar, kayitlar, bugun, esik, dekar));
    });

    [['muayene', 'Muayene', m.muayene_bitis], ['sigorta', 'Sigorta', m.sigorta_bitis], ['garanti', 'Garanti', m.garanti_bitis]].forEach(function (b) {
      var gun = b[2] ? gunYap_(b[2]) : '';
      if (!gun) return;
      var kalan = gunNo_(gun) - gunNo_(bugun);
      if (b[0] === 'garanti' && kalan < 0) return; // biten garanti icin yapilacak is yok
      ekle(m, b[0], '', b[1], {
        durum: saatliDurum_(kalan, esik.belge), kalan_saat: null, kalan_gun: kalan,
        oncelik: kalan / esik.belge, dongu: gun, bitis: gun
      });
    });
  });
  sonuc.sort(function (a, b) {
    return DURUM_SIRASI_.indexOf(a.durum) - DURUM_SIRASI_.indexOf(b.durum) || a.oncelik - b.oncelik;
  });
  return sonuc;
}

function bakimDurumlariOku_(okunanAyarlar) {
  makineSekmeleriniGarantile_();
  return bakimDurumlariHesapla_(okunanAyarlar);
}

// Sekmeler hazirken (kopya itmesi de bunu cagirir).
function bakimDurumlariHesapla_(okunanAyarlar) {
  var ayarlar = okunanAyarlar || makineAyarlari_();
  return bakimDurumlari_({
    makineler: makineSatirlari_(SEKME.MAKINELER),
    okumalar: makineSatirlari_(SEKME.SAAT_OKUMALARI),
    planlar: makineSatirlari_(SEKME.BAKIM_PLANLARI),
    kayitlar: makineSatirlari_(SEKME.BAKIM_KAYITLARI),
    dekar: dekarKayitlari_()
  }, bugunTurkiye_(), {
    saat: Number(ayarlar.yakin_esik_saat) || 30,
    gun: Number(ayarlar.yakin_esik_gun) || 14,
    belge: Number(ayarlar.belge_hatirlatma_gun) || 30,
    dekar: Number(ayarlar.yakin_esik_dekar) || 50
  });
}

function acilBakimlar_(durumlar) {
  return durumlar.filter(function (x) { return x.durum === 'geldi' || x.durum === 'yaklasiyor'; });
}

// Ust cubuktaki kirmizi sayi.
function eylemBakimOzet_() {
  var ayarlar = makineAyarlari_();
  return {
    ok: true, sayi: acilBakimlar_(bakimDurumlariOku_(ayarlar)).length,
    yonetici_okuma_kaynagi: yoneticiOkumaKaynagi_(ayarlar)
  };
}

function kalanMetni_(x) {
  var parca = [];
  if (x.kalan_saat !== null) parca.push(x.kalan_saat > 0 ? x.kalan_saat + ' saat kaldı' : -x.kalan_saat + ' saat geçti');
  if (x.kalan_dekar !== null) parca.push(x.kalan_dekar > 0 ? x.kalan_dekar + ' dekar kaldı' : -x.kalan_dekar + ' dekar geçti');
  if (x.kalan_gun !== null) parca.push(x.kalan_gun > 0 ? x.kalan_gun + ' gün kaldı' : -x.kalan_gun + ' gün geçti');
  return parca.join(', ');
}

// Gunluk tetikleyici. Yeni yaklasan / zamani gelen maddeler tek e-postada;
// ayni madde ayni durumda ikinci kez yazilmaz.
function bakimUyarisiGonder() {
  var yer = kayitYeri_();
  if (yer === 'gecis') return;
  var vt = yer === 'vt' ? supabaseServisRpc_('bakim_acil', { p_ciftlik_kod: CIFTLIK_KODU }) : null;
  if (yer === 'vt' && (!vt || vt.ok !== true)) throw new Error('bakim_acil alinamadi');
  var ayarlar = vt ? vt.ayarlar : ayarlarOkuMap_(sablonSheetGetir_(SEKME.AYARLAR));
  if (ayarlar.eposta_bildirimi !== 'Evet' || !ayarlar.yonetici_eposta) return;
  var acil = vt ? vt.maddeler : acilBakimlar_(bakimDurumlariOku_());
  var ozellikler = PropertiesService.getScriptProperties();
  var gonderilen = JSON.parse(ozellikler.getProperty('BAKIM_BILDIRILEN') || '[]');
  var yeni = acil.filter(function (x) { return gonderilen.indexOf(x.anahtar) === -1; });
  if (yeni.length) {
    var satirlar = yeni.map(function (x) {
      return (x.durum === 'geldi' ? 'Zamanı geldi: ' : 'Yaklaşıyor: ') + x.makine_ad + ' - ' + x.ad + ' (' + kalanMetni_(x) + ')';
    });
    // Hata firlarsa liste kaydedilmez; ertesi gun yeniden denenir.
    MailApp.sendEmail(ayarlar.yonetici_eposta, 'Bakım hatırlatması: ' + yeni.length + ' madde',
      satirlar.join('\n') + '\n\nAyrıntı: uygulamada Makineler > Bakım.');
  }
  ozellikler.setProperty('BAKIM_BILDIRILEN', JSON.stringify(acil.map(function (x) { return x.anahtar; })));
}

// Menu: her sabah 07:00 (Turkiye). Eski tetikleyiciyi temizleyip kurar.
function bakimUyarisiKur() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'bakimUyarisiGonder') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('bakimUyarisiGonder').timeBased().inTimezone('Europe/Istanbul').atHour(7).everyDays(1).create();
  SpreadsheetApp.getActiveSpreadsheet().toast('Bakım uyarısı her sabah kontrol edilecek.');
}
