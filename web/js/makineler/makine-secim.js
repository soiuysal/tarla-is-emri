// Islerde makine secimi (docs/features/12-machinery.md 12.4): saf yardimcilar
// ve soforun secim penceresi. Sofor ekraninda da yuklenir; yalniz makine
// kimligi, adi, turu (yoneticide durumu) kullanilir.

var MakineSecim = (function () {
  var GRUPLAR = [
    { alan: 'traktor_id', soru: 'Hangi traktör?', baslik: 'Traktörler', tekil: 'Traktör', uygun: function (m) { return m.tur === 'Traktör'; } },
    { alan: 'ekipman_id', soru: 'Hangi ekipman?', baslik: 'Ekipmanlar', tekil: 'Ekipman', uygun: function (m) { return m.tur !== 'Traktör'; } }
  ];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // Bir grubun tum makineleri ve plandakiler.
  function grup(g, planli, makineler) {
    var tumu = (makineler || []).filter(g.uygun);
    return { alan: g.alan, soru: g.soru, tumu: tumu,
      secenekler: tumu.filter(function (m) { return (planli || []).indexOf(m.makine_id) !== -1; }) };
  }

  // Ise baslarken sorulacaklar: yalniz birden fazla planli makinesi olan grup.
  function sorulacak(planli, makineler) {
    return GRUPLAR.map(function (g) { return grup(g, planli, makineler); })
      .filter(function (g) { return g.secenekler.length > 1; })
      .map(function (g) { g.zorunlu = true; return g; });
  }

  // "Degistir": iki grup da; planli yoksa hepsi secenek olur.
  function degistirme(planli, makineler) {
    return GRUPLAR.map(function (g) {
      var s = grup(g, planli, makineler);
      s.zorunlu = s.secenekler.length > 0;
      if (!s.secenekler.length) s.secenekler = s.tumu;
      return s;
    }).filter(function (g) { return g.tumu.length; });
  }

  function kendiliginden(planli, makineler) {
    var secim = {};
    GRUPLAR.forEach(function (g) {
      var s = grup(g, planli, makineler);
      if (s.secenekler.length === 1) secim[g.alan] = s.secenekler[0].makine_id;
    });
    return secim;
  }

  // Zorunlu gruplar secili ve en az bir secim var.
  function devamOlur(gruplar, secim) {
    return gruplar.some(function (g) { return secim[g.alan]; }) &&
      gruplar.every(function (g) { return !g.zorunlu || secim[g.alan]; });
  }

  // Sofor ise basliyor: kayitli secimi varsa bir sey sorulmaz.
  function baslarken(is, makineler) {
    if (!is || is.makinem) return { gruplar: [], secim: {} };
    return { gruplar: sorulacak(is.planli_makineler, makineler), secim: kendiliginden(is.planli_makineler, makineler) };
  }

  function adlar(idler, makineler, ayirac) {
    return (idler || []).map(function (id) {
      var m = (makineler || []).filter(function (x) { return x.makine_id === id; })[0];
      return m ? m.ad : '';
    }).filter(Boolean).join(ayirac || ', ');
  }

  function etiket(secim, makineler) {
    return secim ? adlar([secim.traktor_id, secim.ekipman_id], makineler, ' + ') : '';
  }

  // Yonetici plan formu: gruplu onay kutulari.
  function planKutulari(makineler, secili) {
    var govde = GRUPLAR.map(function (g) {
      var liste = (makineler || []).filter(g.uygun);
      if (!liste.length) return '';
      return '<div class="secim-makine-grup"><div class="td-alt">' + g.baslik + '</div>' + liste.map(function (m) {
        var sorunlu = m.durum && m.durum !== 'Çalışıyor';
        return '<label class="secim-makine' + (sorunlu ? ' secim-soluk' : '') + '"><input type="checkbox" data-planli value="' + esc(m.makine_id) + '"' +
          ((secili || []).indexOf(m.makine_id) !== -1 ? ' checked' : '') + '><span>' + esc(m.ad) + (sorunlu ? ' · ' + esc(m.durum) : '') + '</span></label>';
      }).join('') + '</div>';
    }).join('');
    return govde ? '<div class="secim-makineler"><strong>Makineler (isteğe bağlı)</strong>' + govde + '</div>' : '';
  }

  function planliOku(kapsayici) {
    return Array.prototype.filter.call(kapsayici.querySelectorAll('input[data-planli]'), function (k) { return k.checked; })
      .map(function (k) { return k.value; });
  }

  // Yonetici "isaretle" formu: istege bagli traktor ve ekipman listeleri.
  function secimKutulari(makineler, planli) {
    var secili = kendiliginden(planli, makineler);
    var kutular = GRUPLAR.map(function (g) {
      var liste = (makineler || []).filter(g.uygun);
      if (!liste.length) return '';
      return '<label>' + g.tekil + ' (isteğe bağlı)<select class="tc-girdi" data-makine="' + g.alan + '"><option value="">Yok</option>' +
        liste.map(function (m) {
          return '<option value="' + esc(m.makine_id) + '"' + (secili[g.alan] === m.makine_id ? ' selected' : '') + '>' + esc(m.ad) + '</option>';
        }).join('') + '</select></label>';
    }).join('');
    return kutular ? '<div class="td-izgara">' + kutular + '</div>' : '';
  }

  // ---- Sofor secim penceresi ----

  function kapat() {
    document.getElementById('makine-modal').classList.add('gizli');
    document.getElementById('makine-modal-arkaplan').classList.add('gizli');
  }

  // gruplar: sorulacak() / degistirme() ciktisi. secili: { alan: id }.
  // tamam({ alan: id }) her grupta bir secim yapilinca "Devam" ile cagrilir.
  function sor(gruplar, secili, tamam) {
    var secim = {};
    var hepsi = {};
    gruplar.forEach(function (g) { if (secili && secili[g.alan]) secim[g.alan] = secili[g.alan]; });
    var kutu = document.getElementById('makine-modal-icerik');
    var devam = document.getElementById('makine-onayla');

    function ciz() {
      kutu.innerHTML = gruplar.map(function (g) {
        // "Listede yok" o grubun butun makinelerini acar.
        var secilenDisarida = secim[g.alan] && !g.secenekler.some(function (m) { return m.makine_id === secim[g.alan]; });
        var acik = hepsi[g.alan] || secilenDisarida;
        return '<h3>' + g.soru + '</h3><div class="makine-secenekler">' + (acik ? g.tumu : g.secenekler).map(function (m) {
          return '<button type="button" data-alan="' + g.alan + '" data-id="' + esc(m.makine_id) + '"' +
            (secim[g.alan] === m.makine_id ? ' class="secili" aria-pressed="true"' : '') + '>' + esc(m.ad) + '</button>';
        }).join('') + (!acik && g.tumu.length > g.secenekler.length
          ? '<button type="button" class="makine-diger" data-alan="' + g.alan + '">Listede yok</button>' : '') + '</div>';
      }).join('');
      devam.disabled = !devamOlur(gruplar, secim);
      kutu.querySelectorAll('button').forEach(function (b) {
        b.onclick = function () {
          var alan = b.getAttribute('data-alan');
          if (b.getAttribute('data-id')) secim[alan] = b.getAttribute('data-id');
          else hepsi[alan] = true;
          ciz();
        };
      });
    }

    devam.onclick = function () { kapat(); tamam(secim); };
    document.getElementById('makine-vazgec').onclick = kapat;
    document.getElementById('makine-modal-arkaplan').onclick = kapat;
    ciz();
    document.getElementById('makine-modal').classList.remove('gizli');
    document.getElementById('makine-modal-arkaplan').classList.remove('gizli');
  }

  // ---- Saat sorusu (12.5) ----

  var SORULDU_ANAHTARI = 'tarla_saat_soruldu'; // { makine_id: gun }, bu telefonda

  // Isteki traktorun saati sorulacak mi? Karari sunucu verir (saat_sor);
  // telefon yalniz ayni gun ikinci kez sormaz.
  function saatSorusu(is, makineler, sorulanlar, bugun) {
    var id = is && is.makinem && is.makinem.traktor_id;
    var m = (makineler || []).filter(function (x) { return x.makine_id === id; })[0];
    return m && m.saat_sor && sorulanlar[id] !== bugun ? m : null;
  }

  // -> { deger } | { hata } | { deger, hata: 'saat_sicrama' } (onaylanabilir)
  function saatKontrol(metin, m, bugun) {
    var deger = String(metin || '').trim();
    if (!/^\d{1,6}([.,]\d)?$/.test(deger)) return { hata: 'saat_gecersiz' };
    var sayi = Number(deger.replace(',', '.'));
    if (m.son_saat === null || m.son_saat === undefined) return { deger: deger };
    if (sayi < m.son_saat) return { hata: 'saat_kucuk' };
    var gun = Math.max(1, (Date.parse(bugun) - Date.parse(m.son_saat_tarihi)) / 86400000);
    return sayi - m.son_saat > 24 * gun ? { deger: deger, hata: 'saat_sicrama' } : { deger: deger };
  }

  var SAAT_HATALARI = {
    saat_gecersiz: 'Saati rakamla yaz (ör. 1250 ya da 1250,5).',
    saat_kucuk: 'Bu sayı son okumadan küçük. Göstergeye tekrar bak.',
    saat_sicrama: 'Son okumadan çok büyük. Doğruysa tekrar Kaydet\'e bas.'
  };

  function sorulanlariOku() {
    try { return JSON.parse(localStorage.getItem(SORULDU_ANAHTARI)) || {}; } catch (err) { return {}; }
  }

  function saatKapat() {
    document.getElementById('saat-modal').classList.add('gizli');
    document.getElementById('saat-modal-arkaplan').classList.add('gizli');
  }

  // Is tamamlandiktan sonra cagrilir; isi hicbir zaman engellemez.
  // gonder({ makine_id, saat, emin }) cevap verilirse cagrilir.
  function saatIste(is, makineler, bugun, gonder) {
    var sorulanlar = sorulanlariOku();
    var m = saatSorusu(is, makineler, sorulanlar, bugun);
    if (!m) return;
    // Yalniz cevaplaninca: pencere cevapsiz kaybolursa sonraki iste yine sorulur.
    function cevaplandi() {
      sorulanlar[m.makine_id] = bugun;
      try { localStorage.setItem(SORULDU_ANAHTARI, JSON.stringify(sorulanlar)); } catch (err) { /* yoksay */ }
      saatKapat();
    }

    var girdi = document.getElementById('saat-girdi');
    var uyari = document.getElementById('saat-uyari');
    var onaylanan = null; // sicrama uyarisi gosterilen sayi
    document.getElementById('saat-baslik').textContent = m.ad + ': traktörün saati kaç?';
    document.getElementById('saat-bilgi').textContent = [
      m.son_saat === null || m.son_saat === undefined ? '' : 'Son okuma: ' + String(m.son_saat).replace('.', ',') + ' saat',
      m.bakima_kalan_saat === undefined ? '' : m.bakima_kalan_saat > 0
        ? 'Bakıma yaklaşık ' + String(m.bakima_kalan_saat).replace('.', ',') + ' saat kaldı' : 'Bakım zamanı geçti'
    ].filter(Boolean).join(' · ');
    girdi.value = '';
    uyari.textContent = '';
    girdi.oninput = function () { uyari.textContent = ''; onaylanan = null; };
    document.getElementById('saat-kaydet').onclick = function () {
      var k = saatKontrol(girdi.value, m, bugun);
      var emin = k.hata === 'saat_sicrama' && onaylanan === k.deger;
      if (k.hata && !emin) {
        uyari.textContent = SAAT_HATALARI[k.hata];
        onaylanan = k.hata === 'saat_sicrama' ? k.deger : null;
        return;
      }
      cevaplandi();
      gonder({ makine_id: m.makine_id, saat: k.deger, emin: emin });
    };
    document.getElementById('saat-sonra').onclick = cevaplandi;
    document.getElementById('saat-modal').classList.remove('gizli');
    document.getElementById('saat-modal-arkaplan').classList.remove('gizli');
  }

  return {
    saatSorusu: saatSorusu, saatKontrol: saatKontrol, saatIste: saatIste,
    sorulacak: sorulacak, degistirme: degistirme, kendiliginden: kendiliginden, baslarken: baslarken, devamOlur: devamOlur, adlar: adlar, etiket: etiket,
    planKutulari: planKutulari, planliOku: planliOku, secimKutulari: secimKutulari, sor: sor
  };
})();

if (typeof module !== 'undefined') module.exports = MakineSecim;
