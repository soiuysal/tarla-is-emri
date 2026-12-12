// Sofor Makineler ekrani (docs/features/12-machinery.md 12.7). Yanit alan alan
// kurulur: ic_not, ruhsat, kitapcik, alim yili, kayit notu ve sofor_gorebilir
// olmayan servisler sofore gitmez.

var SOFOR_KAYIT_SAYISI = 10;

function eylemSoforMakineler_() {
  makineSekmeleriniGarantile_();
  var tz = Session.getScriptTimeZone();
  var gun = function (deger) { return deger ? tarihStrYap_(deger, tz) : ''; };
  var okumalar = makineSatirlari_(SEKME.SAAT_OKUMALARI);
  var anlatimli = anlatimliPlanlar_();
  var planSatirlari = makineSatirlari_(SEKME.BAKIM_PLANLARI);
  var kayitSatirlari = makineSatirlari_(SEKME.BAKIM_KAYITLARI).filter(function (k) { return k.gecersiz !== 'Evet'; });
  var durumlar = bakimDurumlariOku_();
  var servisler = {};
  makineSatirlari_(SEKME.SERVISLER).forEach(function (s) {
    if (s.servis_id && s.sofor_gorebilir === 'Evet') {
      servisler[s.servis_id] = { ad: s.ad, tur: s.tur, telefon: String(s.telefon).replace(/^'/, '') };
    }
  });
  var planAdlari = {};
  planSatirlari.forEach(function (p) { planAdlari[p.plan_id] = p.bakim_adi; });

  var makineler = secilebilirMakineler_().map(function (m) {
    var son = sonOkuma_(okumalar, m.makine_id);
    var buMakine = function (r) { return r.makine_id === m.makine_id; };
    var kayitlar = kayitSatirlari.filter(buMakine).map(function (k) {
      return {
        tarih: gun(k.tarih), saat: k.saat,
        bakimlar: String(k.plan_idler || '').split(',').map(function (id) { return planAdlari[id]; }).filter(Boolean),
        yapilanlar: k.yapilanlar, yapan: k.yapan, giren: k.giren
      };
    });
    kayitlar.sort(function (a, b) { return a.tarih < b.tarih ? 1 : a.tarih > b.tarih ? -1 : 0; });
    return {
      makine_id: m.makine_id, ad: m.ad, tur: m.tur, ekipman_turu: m.ekipman_turu, marka: m.marka, model: m.model,
      model_yili: m.model_yili, seri_no: m.seri_no, plaka: m.plaka, durum: m.durum, sayac: m.sayac,
      son_saat: son ? son.saat : null,
      son_saat_tarihi: son ? gun(son.zaman) : '',
      muayene_bitis: gun(m.muayene_bitis), sigorta_bitis: gun(m.sigorta_bitis),
      parca_kodlari: m.parca_kodlari, foto: m.foto,
      servis: servisler[m.servis_id] || null,
      yapilacaklar: durumlar.filter(buMakine).filter(function (x) { return x.tur !== 'garanti'; }).map(function (x) {
        return {
          tur: x.tur, plan_id: x.plan_id, ad: x.ad, durum: x.durum,
          kalan_saat: x.kalan_saat, kalan_gun: x.kalan_gun, kalan_dekar: x.kalan_dekar, bitis: x.bitis
        };
      }),
      planlar: planSatirlari.filter(buMakine).filter(function (p) { return p.onayli === 'Evet' && p.aktif !== 'Hayır'; }).map(function (p) {
        return {
          plan_id: p.plan_id, bakim_adi: p.bakim_adi, aralik_saat: p.aralik_saat, aralik_dekar: p.aralik_dekar,
          aralik_ay: p.aralik_ay, ilk_saat: p.ilk_saat, anlatim: !!anlatimli[p.plan_id]
        };
      }),
      kayitlar: kayitlar.slice(0, SOFOR_KAYIT_SAYISI)
    };
  });
  return { ok: true, makineler: makineler };
}
