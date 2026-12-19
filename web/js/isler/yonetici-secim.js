// Yonetici haritasinda tarla secme, toplamlar, gelecek yil mahsul plani ve
// secilen tarlalara toplu is emri (formlar: toplu-formlar.js). Yalniz yonetici modunda, ilk acilista
// yuklenir; veri katmani TarlaVeri (plan) ve Apps Script (is emri).

var YoneticiSecim = (function () {
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function sayi(n) { return (Math.round((Number(n) || 0) * 10) / 10).toLocaleString('tr-TR'); }
  function bugunStr() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
  }
  // Hasat yili: Eylul'den itibaren gelecek yilin sezonu.
  function buSezon() {
    var p = bugunStr().split('-');
    return Number(p[1]) >= 9 ? Number(p[0]) + 1 : Number(p[0]);
  }

  // opts: { tarlalar(), normalCiz(), toast(metin, tur), isOlusturuldu() }
  function baglan(opts) {
    var panel = document.getElementById('secim-panel');
    var alan = document.getElementById('yonetici-harita-alan');
    var durum = { acik: false, secili: {}, yil: buSezon(), planlar: {}, kucuk: false, mesaj: '' };

    function seciliTarlalar() {
      return opts.tarlalar().filter(function (t) { return durum.secili[t.tarla_id]; });
    }

    // Gosterilen yilin urunu ('' = bilinmiyor / planlanmamis). Bu sezonun ilk
    // urunu Sheet'ten, sonraki urunler ve gelecek yillar plandan gelir.
    function mahsulu(t, sira) {
      if (!sira) sira = 1;
      if (sira === 1 && durum.yil === buSezon()) return t.mahsul || '';
      var plan = durum.planlar[durum.yil];
      return (plan && plan[t.tarla_id] && plan[t.tarla_id][sira]) || '';
    }

    // idler: onceden secili gelecek tarlalar (Tarlalarim "Haritada gor").
    function ac(idler) {
      durum.acik = true;
      (idler || []).forEach(function (id) { durum.secili[id] = true; });
      alan.classList.add('secim-acik');
      panel.classList.remove('gizli');
      ciz();
      // Bu sezonun ikinci urunleri: giris yapilmadiysa sessizce atlanir.
      planYukle(buSezon()).then(ciz).catch(function () {});
    }

    function kapat() {
      durum.acik = false;
      durum.secili = {};
      durum.yil = buSezon();
      alan.classList.remove('secim-acik');
      panel.classList.add('gizli');
      opts.normalCiz();
    }

    function degistir(tarlaId) {
      if (durum.secili[tarlaId]) delete durum.secili[tarlaId];
      else durum.secili[tarlaId] = true;
      ciz();
    }

    function ciz() {
      if (!durum.acik) return;
      var tarlalar = opts.tarlalar().map(function (t) { return Object.assign({}, t, { mahsul: mahsulu(t, 1) }); });
      HaritaYonetici.ciz(tarlalar, {}, degistir, durum.secili);
      panelCiz();
    }

    function panelCiz() {
      var bu = buSezon();
      var secili = seciliTarlalar();
      var liste = secili.length ? secili : opts.tarlalar();
      var toplam = 0;
      var gruplar = {};
      var sonraki = { 2: {}, 3: {} };
      liste.forEach(function (t) {
        var da = Number(t.alan_da) || 0;
        var m = mahsulu(t, 1) || (durum.yil === bu ? 'Mahsulsüz' : 'Planlanmamış');
        toplam += da;
        gruplar[m] = (gruplar[m] || 0) + da;
        [2, 3].forEach(function (n) {
          var s = mahsulu(t, n);
          if (s) sonraki[n][s] = (sonraki[n][s] || 0) + da;
        });
      });

      function dagilim(g) {
        return '<ul class="secim-dagilim">' + Object.keys(g).sort(function (a, b) { return g[b] - g[a]; }).map(function (m) {
          return '<li>' + HaritaYonetici.mahsulRozetHtml(m, 14) + '<span>' + esc(m) + '</span><b>' + sayi(g[m]) + ' da</b></li>';
        }).join('') + '</ul>';
      }

      var html = '<div class="secim-baslik"><strong>' + (secili.length ? secili.length + ' tarla' : 'Tümü · ' + liste.length) +
        ' · ' + sayi(toplam) + ' da</strong><button type="button" data-s="kucult">' + (durum.kucuk ? '▼' : '▲') + '</button></div>';
      if (!durum.kucuk) {
        html += '<select class="tc-girdi" data-s="yil">' + [bu, bu + 1, bu + 2].map(function (y) {
          return '<option value="' + y + '"' + (y === durum.yil ? ' selected' : '') + '>' + y + (y === bu ? ' · bu sezon' : ' · plan') + '</option>';
        }).join('') + '</select>' + dagilim(gruplar) + [2, 3].map(function (n) {
          return Object.keys(sonraki[n]).length ? '<div class="secim-ikinci">' + n + '. ürün</div>' + dagilim(sonraki[n]) : '';
        }).join('');
      }
      if (durum.mesaj) html += '<div class="secim-mesaj">' + durum.mesaj + '</div>';
      if (!secili.length) html += '<div class="secim-ipucu">Seçmek için tarlaya dokun.</div>';
      html += '<button type="button" data-s="plan" class="secim-ana"' + (secili.length ? '' : ' disabled') + '>Ürün planla</button>' +
        '<button type="button" data-s="faaliyet" class="secim-ana"' + (secili.length ? '' : ' disabled') + '>İş oluştur</button>' +
        '<div class="secim-alt"><button type="button" data-s="temizle">Temizle</button><button type="button" data-s="kapat">Kapat</button></div>';
      panel.innerHTML = html;

      panel.querySelectorAll('button[data-s]').forEach(function (b) {
        var s = b.getAttribute('data-s');
        b.addEventListener('click', function () {
          if (s === 'kucult') { durum.kucuk = !durum.kucuk; panelCiz(); }
          if (s === 'temizle') { durum.secili = {}; ciz(); }
          if (s === 'kapat') kapat();
          if (s === 'plan') TopluFormlar.planAc(formSecenekleri());
          if (s === 'faaliyet') TopluFormlar.isAc(formSecenekleri());
        });
      });
      var yil = panel.querySelector('[data-s="yil"]');
      if (yil) yil.addEventListener('change', function () { yilSec(Number(yil.value)); });
    }

    function planYukle(yil) {
      return TarlaVeri.oturumVarMi().then(function (var_) {
        if (!var_) {
          var hata = new Error('giris');
          hata.giris = true;
          throw hata;
        }
        return TarlaVeri.planGetir(yil);
      }).then(function (plan) {
        durum.planlar[yil] = plan;
        return plan;
      });
    }

    function planHatasi(err) {
      return err.giris
        ? 'Plan için veritabanı girişi gerekli. <a href="finans.html" target="_blank" rel="noopener">Giriş yap ↗</a>, sonra yılı yeniden seç.'
        : esc(err.message || 'Plan alınamadı.');
    }

    function yilSec(yil) {
      durum.yil = yil;
      durum.mesaj = '';
      if (yil === buSezon()) { ciz(); return; }
      durum.mesaj = 'Plan yükleniyor…';
      ciz();
      planYukle(yil).then(function () {
        durum.mesaj = '';
        ciz();
      }).catch(function (err) {
        durum.yil = buSezon();
        durum.mesaj = planHatasi(err);
        ciz();
      });
    }

    function formSecenekleri() {
      return {
        secili: seciliTarlalar(), geriYazisi: 'Harita', sezon: durum.yil, planYukle: planYukle,
        toast: opts.toast, mahsulDegisti: opts.mahsulDegisti, isOlusturuldu: opts.isOlusturuldu,
        bitti: function (sonuc) {
          if (sonuc.sezon) { durum.yil = sonuc.sezon; durum.mesaj = ''; }
          durum.secili = {};
          ciz();
        }
      };
    }

    return { ac: ac, kapat: kapat, ciz: ciz, acikMi: function () { return durum.acik; } };
  }

  return { baglan: baglan };
})();
