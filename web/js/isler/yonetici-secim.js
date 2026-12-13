// Yonetici haritasinda tarla secme, toplamlar, gelecek yil mahsul plani ve
// secilen tarlalara toplu is emri. Yalniz yonetici modunda, ilk acilista
// yuklenir; veri katmani TarlaVeri (plan) ve Apps Script (is emri).

var YoneticiSecim = (function () {
  var HATALAR = {
    tarih_gecersiz: 'Tarihi kontrol et.', bitis_gecersiz: 'Bitiş tarihi başlangıçtan önce olamaz.', is_turu_gecersiz: 'İş türü seç.', metin_uzun: 'Alt tür ya da not çok uzun.',
    girdi_gecersiz: 'Girdi listede yok, sayfayı yenile.', doz_gecersiz: 'Doz sayı olmalı.', makine_gecersiz: 'Makine listede yok, sayfayı yenile.', su_gecersiz: 'Su miktarı sayı olmalı.', tarla_gerekli: 'Tarla seç.',
    tarla_fazla: 'Tek seferde en çok 200 tarla.', tarla_bulunamadi: 'Seçilen tarlalardan biri bulunamadı, sayfayı yenile.',
    sunucu_yogun: 'Sunucu meşgul, tekrar dene.'
  };
  var SU_IS_TURU = 'İlaçlama'; // sunucudaki SU_IS_TURU ile ayni
  var DOZ_KOLONU = { 'Buğday': 'doz_bugday', 'Ayçiçeği': 'doz_aycicegi', 'Kanola': 'doz_kanola' };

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
  function islemId() {
    return window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : 'x' + Date.now() + Math.random();
  }

  // opts: { tarlalar(), normalCiz(), toast(metin, tur), isOlusturuldu() }
  function baglan(opts) {
    var panel = document.getElementById('secim-panel');
    var alan = document.getElementById('yonetici-harita-alan');
    var form = document.getElementById('yonetici-form');
    var durum = { acik: false, secili: {}, yil: buSezon(), planlar: {}, kucuk: false, mesaj: '', secenekler: null };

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

    function ac() {
      durum.acik = true;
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
          if (s === 'plan') planFormu();
          if (s === 'faaliyet') faaliyetFormu();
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

    // ---- Tam ekran formlar ----

    function formAc(baslik, govde) {
      var secili = seciliTarlalar();
      var toplam = secili.reduce(function (s, t) { return s + (Number(t.alan_da) || 0); }, 0);
      form.innerHTML = '<div class="td-ust"><button type="button" class="td-geri" data-f="geri">← Harita</button>' +
        '<div class="td-baslik"><h2>' + baslik + '</h2><div class="td-alt">' + secili.length + ' tarla · ' + sayi(toplam) + ' da</div></div></div>' +
        '<div class="td-govde"><section class="td-kart">' + govde + '</section>' +
        '<section class="td-kart"><h3>Seçilen tarlalar</h3><div class="td-alt">' + secili.map(function (t) {
          return esc(t.ad) + ' (' + sayi(t.alan_da) + ' da)';
        }).join(' · ') + '</div></section></div>';
      form.classList.remove('gizli');
      form.scrollTop = 0;
      form.querySelector('[data-f="geri"]').addEventListener('click', formKapat);
      return secili;
    }

    function formKapat() {
      form.classList.add('gizli');
      form.innerHTML = '';
    }

    function planFormu() {
      var bu = buSezon();
      var secilenYil = durum.yil > bu ? durum.yil : bu + 1;
      var secili = formAc('Ürün planla',
        '<div class="td-izgara"><label>Yıl<select class="tc-girdi" data-f="yil">' + [bu, bu + 1, bu + 2, bu + 3].map(function (y) {
          return '<option value="' + y + '"' + (y === secilenYil ? ' selected' : '') + '>' + y + (y === bu ? ' · bu sezon' : '') + '</option>';
        }).join('') + '</select></label>' +
        '<label>Sıra<select class="tc-girdi" data-f="sira"><option value="1">1. ürün</option><option value="2">2. ürün (art arda)</option><option value="3">3. ürün</option></select></label></div>' +
        '<div class="td-izgara"><label>Ürün' + mahsulSeciciHtml('plan', '') + '</label>' +
        '<label>Ekim tarihi<input type="date" class="tc-girdi" data-f="ekim"></label></div>' +
        '<div class="td-alt" data-f="bilgi"></div>' +
        '<button type="button" class="tc-birincil" data-f="kaydet">Planı kaydet</button>');
      mahsulSeciciBagla(form, 'plan');
      var yilSecici = form.querySelector('[data-f="yil"]');
      var siraSecici = form.querySelector('[data-f="sira"]');
      var ekimGirdi = form.querySelector('[data-f="ekim"]');
      function tarihiAyarla() {
        var buYil = Number(yilSecici.value) === bu;
        ekimGirdi.value = buYil ? bugunStr() : '';
        form.querySelector('[data-f="bilgi"]').textContent = buYil
          ? 'Harita ekim tarihinde bu ürüne geçer.' : 'Tarih boşsa plan olarak kalır.';
      }
      yilSecici.addEventListener('change', tarihiAyarla);
      tarihiAyarla();

      var buton = form.querySelector('[data-f="kaydet"]');
      buton.addEventListener('click', function () {
        var yil = Number(yilSecici.value);
        var sira = Number(siraSecici.value);
        var mahsul = mahsulSeciciDeger(form, 'plan');
        if (!mahsul) { opts.toast('Ürün seç.', 'hata'); return; }
        var ekim = Arayuz.ekimTarihiKontrol(yil, ekimGirdi.value, bugunStr());
        if (!ekim.ok) { opts.toast(ekim.hata, 'hata'); return; }
        buton.disabled = true;
        planYukle(yil).then(function (plan) {
          function mevcut(t) { return (plan[t.tarla_id] || {})[sira] || ''; }
          var yazilacak = secili.filter(function (t) { return mevcut(t) !== mahsul; });
          var dolu = yazilacak.filter(mevcut).length;
          var onay = !dolu ? Promise.resolve(true) : new Promise(function (coz) {
            Arayuz.onayAc(dolu + ' tarlada ' + yil + ' ' + sira + '. ürün olarak başka bir plan var. Üzerine yazılsın mı?',
              function () { coz(true); }, function () { coz(false); });
          });
          return onay.then(function (devam) {
            if (!devam) { buton.disabled = false; return null; }
            var yaz = yazilacak.length ? TarlaVeri.planKaydet(yazilacak, yil, sira, mahsul, ekim.tarih) : Promise.resolve();
            return yaz.then(function () {
              if (yazilacak.length) opts.mahsulDegisti(yazilacak.map(function (t) { return t.tarla_id; }));
              yazilacak.forEach(function (t) {
                if (!plan[t.tarla_id]) plan[t.tarla_id] = {};
                plan[t.tarla_id][sira] = mahsul;
              });
              durum.yil = yil;
              durum.mesaj = '';
              durum.secili = {};
              formKapat();
              ciz();
              opts.toast(secili.length + ' tarla için ' + yil + ' ' + sira + '. ürün: ' + mahsul, 'bilgi');
            });
          });
        }).catch(function (err) {
          buton.disabled = false;
          opts.toast(err.giris ? 'Önce veritabanı girişi yap (finans sayfası).' : 'Kaydedilemedi: ' + err.message, 'hata');
        });
      });
    }

    function secenekleriGetir() {
      if (durum.secenekler) return Promise.resolve(durum.secenekler);
      return Api.get('is_secenekleri').then(function (y) {
        if (!y.ok) throw new Error(y.hata);
        durum.secenekler = y;
        return y;
      });
    }

    function faaliyetFormu() {
      formAc('İş oluştur', '<div data-f="govde" class="td-bos">Listeler yükleniyor…</div>');
      secenekleriGetir().then(faaliyetAlanlari).catch(function () {
        var g = form.querySelector('[data-f="govde"]');
        if (g) g.textContent = 'Listeler alınamadı, internetini kontrol et.';
      });
    }

    function faaliyetAlanlari(secenekler) {
      var govde = form.querySelector('[data-f="govde"]');
      if (!govde) return;
      var secili = seciliTarlalar();
      var id = islemId(); // ayni form tekrar gonderilirse ikinci kez is acilmaz
      var girdiSecenek = '<option value="">Yok</option>' + secenekler.girdiler.map(function (g) {
        return '<option value="' + esc(g.ad) + '">' + esc(g.ad) + ' (' + esc(g.birim) + ')</option>';
      }).join('');

      govde.classList.remove('td-bos');
      govde.innerHTML = '<div class="td-izgara">' +
        '<label>Başlangıç<input type="date" class="tc-girdi" data-f="tarih" value="' + bugunStr() + '"></label>' +
        '<label>Bitiş (isteğe bağlı)<input type="date" class="tc-girdi" data-f="bitis" min="' + bugunStr() + '"></label></div>' +
        '<div class="td-izgara td-tek"><label>İş türü<select class="tc-girdi" data-f="tur"><option value="">Seç…</option>' + secenekler.is_turleri.map(function (t) {
          return '<option>' + esc(t.is_turu) + '</option>';
        }).join('') + '</select></label></div>' +
        '<div class="td-izgara td-tek"><label>Alt tür (isteğe bağlı)<input class="tc-girdi" data-f="alt" maxlength="60" placeholder="örn. 2. ilaçlama, pulluk"></label></div>' +
        '<div data-f="girdiler">' + [1, 2, 3].map(function (n) {
          return '<div class="td-izgara secim-girdi"><label>Girdi ' + n + '<select class="tc-girdi" data-girdi="' + n + '">' + girdiSecenek + '</select></label>' +
            '<label>Doz / da<input type="number" inputmode="decimal" min="0" step="any" class="tc-girdi" data-doz="' + n + '" placeholder="hazır doz"></label></div>';
        }).join('') + '</div>' +
        '<div class="td-izgara td-tek gizli" data-f="su-kutu"><label>Su (lt/da)<input type="text" inputmode="decimal" class="tc-girdi" data-f="su" placeholder="örn. 20"></label></div>' +
        '<div class="td-izgara td-tek"><label>Not (şoför görür)<input class="tc-girdi" data-f="not" maxlength="500"></label></div>' +
        MakineSecim.planKutulari(secenekler.makineler, []) +
        '<div class="secim-onizleme" data-f="onizleme"></div>' +
        '<button type="button" class="tc-birincil" data-f="olustur">' + secili.length + ' iş emri oluştur</button>';

      function girdiler() {
        if (govde.querySelector('[data-f="girdiler"]').classList.contains('gizli')) return [];
        var sonuc = [];
        [1, 2, 3].forEach(function (n) {
          var ad = govde.querySelector('[data-girdi="' + n + '"]').value;
          if (ad) sonuc.push({ ad: ad, doz: govde.querySelector('[data-doz="' + n + '"]').value });
        });
        return sonuc;
      }

      // Girdi basina toplam miktar; hazir dozu olmayan tarlalar ayrica sayilir.
      function onizle() {
        var satirlar = girdiler().map(function (g) {
          var bilgi = secenekler.girdiler.filter(function (x) { return x.ad === g.ad; })[0];
          var toplam = 0;
          var dozsuz = 0;
          secili.forEach(function (t) {
            var doz = g.doz !== '' ? g.doz : (DOZ_KOLONU[t.mahsul] ? bilgi[DOZ_KOLONU[t.mahsul]] : '');
            if (doz === '' || doz === null || doz === undefined) dozsuz++;
            else toplam += Number(doz) * (Number(t.alan_da) || 0);
          });
          return '<div><strong>' + esc(g.ad) + ':</strong> toplam ' + sayi(toplam) + ' ' + esc(bilgi.birim) +
            (dozsuz ? ' · ' + dozsuz + ' tarlada hazır doz yok' : '') + '</div>';
        });
        var tarih = govde.querySelector('[data-f="tarih"]').value;
        if (tarih > bugunStr()) satirlar.push('<div class="td-alt">Şoförler bu işleri başlangıç gününden itibaren görecek.</div>');
        govde.querySelector('[data-f="onizleme"]').innerHTML = satirlar.join('');
      }

      govde.querySelector('[data-f="tarih"]').addEventListener('change', function (e) {
        govde.querySelector('[data-f="bitis"]').min = e.target.value;
      });
      govde.addEventListener('input', onizle);
      govde.addEventListener('change', onizle);
      govde.querySelector('[data-f="tur"]').addEventListener('change', function (e) {
        var tur = secenekler.is_turleri.filter(function (t) { return t.is_turu === e.target.value; })[0];
        govde.querySelector('[data-f="girdiler"]').classList.toggle('gizli', !!tur && !tur.girdi_gerekir);
        // Dekara su yalniz ilaclamada sorulur.
        govde.querySelector('[data-f="su-kutu"]').classList.toggle('gizli', e.target.value !== SU_IS_TURU);
        onizle();
      });
      onizle();

      var buton = govde.querySelector('[data-f="olustur"]');
      buton.addEventListener('click', function () {
        var istek = {
          tarla_idler: secili.map(function (t) { return t.tarla_id; }),
          planlanan_tarih: govde.querySelector('[data-f="tarih"]').value,
          bitis_tarihi: govde.querySelector('[data-f="bitis"]').value,
          is_turu: govde.querySelector('[data-f="tur"]').value,
          alt_tur: govde.querySelector('[data-f="alt"]').value.trim(),
          girdiler: girdiler(),
          plan_notu: govde.querySelector('[data-f="not"]').value.trim(),
          planli_makineler: MakineSecim.planliOku(govde),
          istemci_islem_id: id
        };
        var su = govde.querySelector('[data-f="su"]').value.trim();
        if (istek.is_turu === SU_IS_TURU && su) {
          if (!/^\d+([.,]\d+)?$/.test(su)) { opts.toast(HATALAR.su_gecersiz, 'hata'); return; }
          istek.su_lt_da = su;
        }
        if (!istek.is_turu) { opts.toast('İş türü seç.', 'hata'); return; }
        if (!istek.planlanan_tarih) { opts.toast('Başlangıç tarihi seç.', 'hata'); return; }
        if (istek.bitis_tarihi && istek.bitis_tarihi < istek.planlanan_tarih) { opts.toast(HATALAR.bitis_gecersiz, 'hata'); return; }
        Arayuz.onayAc(secili.length + ' tarlaya "' + istek.is_turu + '" iş emri açılsın mı?', function () {
          buton.disabled = true;
          Api.post('is_olustur', istek).then(function (y) {
            if (!y.ok) {
              buton.disabled = false;
              opts.toast(HATALAR[y.hata] || 'Oluşturulamadı. İnternetini kontrol edip tekrar dene.', 'hata');
              return;
            }
            formKapat();
            durum.secili = {};
            ciz();
            opts.toast(secili.length + ' iş emri oluşturuldu.', 'bilgi');
            opts.isOlusturuldu();
          }).catch(function () {
            buton.disabled = false;
            opts.toast('Bağlantı yok. Tekrar basabilirsin, iş iki kez açılmaz.', 'hata');
          });
        });
      });
    }

    return { ac: ac, kapat: kapat, ciz: ciz, acikMi: function () { return durum.acik; } };
  }

  return { baglan: baglan };
})();
