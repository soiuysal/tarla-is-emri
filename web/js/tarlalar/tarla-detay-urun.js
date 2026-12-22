// Tarla detayi: mahsul gecmisi ve plani (yil seridi, yil formu), yonetim sekli
// ve kadastro bolumleri (docs/features/03-fields.md). Ortak durum B uzerinden.

var TarlaDetayUrun = {
  kur: function (B) {
    // xFarm'daki gibi yil seridi: son 4 yil, bu sezon, gelecek 2 yil ve kayitli diger yillar.
    function seritYillari(buYil, liste) {
      var yillar = {};
      for (var y = buYil - 4; y <= buYil + 2; y++) yillar[y] = true;
      liste.forEach(function (k) { yillar[k.yil] = true; });
      return Object.keys(yillar).map(Number).sort(function (a, b) { return a - b; });
    }

    function gecmisCiz() {
      var el = B.bolum('gecmis');
      var buYil = Arayuz.sezonYili(Arayuz.bugunIstanbul());
      // kayitlar[yil][sira]: ayni yil art arda ekilen urunler.
      var kayitlar = {};
      B.ctx.detay.gecmis.forEach(function (k) {
        if (!kayitlar[k.yil]) kayitlar[k.yil] = {};
        kayitlar[k.yil][k.sira] = k;
      });

      // Bu sezonun ilk urunu kayitli degilse Sheet'teki mahsul gosterilir.
      function urunler(yil) {
        var yilKaydi = kayitlar[yil] || {};
        return [1, 2, 3].map(function (sira) {
          return yilKaydi[sira] || (sira === 1 && yil === buYil && B.ctx.tarla.mahsul ? { sira: 1, mahsul: B.ctx.tarla.mahsul } : null);
        }).filter(Boolean);
      }

      el.innerHTML = '<div class="td-serit">' + seritYillari(buYil, B.ctx.detay.gecmis).map(function (yil) {
        var liste = urunler(yil);
        var etiket = yil > buYil ? 'Plan' : (yil === buYil ? 'Bu sezon' : 'Geçmiş');
        return '<button type="button" class="td-yil' + (yil === buYil ? ' bu' : (yil > buYil ? ' plan' : '')) + '" data-yil="' + yil + '">' +
          '<span class="td-yil-no">' + yil + '</span><span class="td-yil-etiket">' + etiket + '</span>' +
          (liste.length ? liste.map(function (k) {
            return '<strong>' + (k.sira > 1 ? '→ ' : '') + B.esc(k.mahsul) + '</strong>' + (k.cins ? '<span class="td-yil-cins">' + B.esc(k.cins) + '</span>' : '') +
              (k.ekim_tarihi ? '<span class="td-yil-cins">ekim ' + B.esc(Arayuz.tarihStr(k.ekim_tarihi)) + '</span>' : '');
          }).join('') : '<span class="td-yil-ekle">+ Mahsul</span>') +
          '</button>';
      }).join('') + '</div><div id="td-yil-form"></div>';
      el.classList.remove('td-bos');

      el.querySelectorAll('[data-yil]').forEach(function (b) {
        b.addEventListener('click', function () {
          el.querySelectorAll('.td-yil').forEach(function (x) { x.classList.toggle('secili', x === b); });
          yilFormu(Number(b.getAttribute('data-yil')), 1, kayitlar, buYil);
        });
      });
      var serit = el.querySelector('.td-serit');
      var buKart = serit.querySelector('.td-yil.bu');
      serit.scrollLeft = buKart.offsetLeft - serit.offsetLeft - serit.clientWidth / 2 + buKart.clientWidth / 2;
    }

    function yilFormu(yil, sira, kayitlar, buYil) {
      var el = B.bolum('yil-form');
      var yilKaydi = kayitlar[yil] || {};
      var kayit = yilKaydi[sira];
      var k = kayit || (sira === 1 && yil === buYil && B.ctx.tarla.mahsul ? { mahsul: B.ctx.tarla.mahsul } : {});
      var adi = sira + '. ürün';
      // 3. urun ancak 2. urun varsa teklif edilir.
      var siralar = yilKaydi[2] || yilKaydi[3] ? [1, 2, 3] : [1, 2];
      el.innerHTML = '<div class="td-siralar">' + siralar.map(function (n) {
        return '<button type="button" class="cip' + (n === sira ? ' secili' : '') + '" data-sira="' + n + '">' + n + '. ürün' + (yilKaydi[n] ? ' ✓' : '') + '</button>';
      }).join('') + '</div><div class="td-izgara">' +
        '<label>' + yil + ' · ' + adi + mahsulSeciciHtml('yil', k.mahsul || '') + '</label>' +
        '<label>Çeşit (cins)<input id="td-cins" class="tc-girdi" maxlength="60" value="' + B.esc(k.cins || '') + '"></label>' +
        '</div><div class="td-izgara"><label>Ekim tarihi<input type="date" id="td-ekim" class="tc-girdi" value="' +
        B.esc(kayit ? (kayit.ekim_tarihi || '') : (yil === buYil ? Arayuz.bugunIstanbul() : '')) + '"></label>' +
        '<label>Not<input id="td-mnot" class="tc-girdi" maxlength="200" value="' + B.esc(k.notlar || '') + '"></label></div>' +
        '<button type="button" id="td-mahsul-kaydet" class="tc-birincil">' + yil + ' ' + adi + 'ü kaydet</button>' +
        (kayit ? '<button type="button" id="td-mahsul-sil" class="td-sil td-sil-genis">' + yil + ' ' + adi + 'ü sil</button>' : '');

      el.querySelectorAll('[data-sira]').forEach(function (b) {
        b.addEventListener('click', function () { yilFormu(yil, Number(b.getAttribute('data-sira')), kayitlar, buYil); });
      });
      mahsulSeciciBagla(el, 'yil');
      el.querySelector('#td-mahsul-kaydet').addEventListener('click', function () {
        var yeni = {
          yil: yil,
          sira: sira,
          mahsul: mahsulSeciciDeger(el, 'yil'),
          cins: el.querySelector('#td-cins').value.trim() || null,
          notlar: el.querySelector('#td-mnot').value.trim() || null
        };
        if (!yeni.mahsul) { B.ctx.secenek.toast('Ürün seç.', 'hata'); return; }
        var ekim = Arayuz.ekimTarihiKontrol(yil, el.querySelector('#td-ekim').value, Arayuz.bugunIstanbul());
        if (!ekim.ok) { B.ctx.secenek.toast(ekim.hata, 'hata'); return; }
        yeni.ekim_tarihi = ekim.tarih;
        var tarla = B.ctx.tarla;
        var secenek = B.ctx.secenek;
        B.kaydet(this, function () {
          // Harita yalniz veritabani kaydi basarili olursa tazelenir.
          return TarlaVeri.mahsulKaydet(tarla, yeni).then(function () { secenek.mahsulDegisti([tarla.tarla_id]); });
        }, yil + ' ' + adi + ' kaydedildi.');
      });
      var sil = el.querySelector('#td-mahsul-sil');
      if (sil) sil.addEventListener('click', function () {
        Arayuz.onayAc(yil + ' ' + adi + ' (' + kayit.mahsul + ') silinsin mi?', function () {
          var tarlaId = B.ctx.tarla.tarla_id;
          var secenek = B.ctx.secenek;
          B.kaydet(sil, function () {
            return TarlaVeri.mahsulSil(kayit.id).then(function () { secenek.mahsulDegisti([tarlaId]); });
          }, 'Kayıt silindi.');
        });
      });
    }
    function kiraOrani(k) {
      var da = Number(B.ctx.tarla.alan_da) || 0;
      return k.hisse_orani != null ? Number(k.hisse_orani) : (da ? Number(k.kira_alani_da) / da : 1);
    }
    function yonetimCiz() {
      var el = B.bolum('yonetim');
      var tur = B.ctx.detay.yonetimTuru;
      var html = '<select id="td-tur" class="tc-girdi">' + B.YONETIM.map(function (y) {
        return '<option value="' + y[0] + '"' + (y[0] === tur ? ' selected' : '') + '>' + y[1] + '</option>';
      }).join('') + '</select>';
      var kiralik = tur === 'icar' || tur === 'musterek';
      if (kiralik) {
        var tarlaDa = Number(B.ctx.tarla.alan_da) || 0;
        html += '<h4>Kira ödenen kişiler (bu sezon)</h4>' + (B.ctx.detay.kiralar.length ? B.ctx.detay.kiralar.map(function (k) {
          var sz = k.kira_sozlesmeleri;
          var kisi = B.kisiBul(sz.muhatap_id) || { id: sz.muhatap_id, ad: 'Kira alıcısı' };
          var oran = kiraOrani(k);
          var alt = (sz.tur === 'muvafakatname' ? 'Muvafakatname' : 'Kira') + ' · ' +
            (oran > 0.995 ? 'Tüm alan' : 'Pay ' + B.sayi(Math.round(oran * 10000) / 10000) + ' · ' + B.sayi(k.kira_alani_da) + ' da') +
            (sz.bitis ? ' · bitiş ' + B.esc(sz.bitis) : '');
          return '<div data-sozlesme="' + k.kira_id + '">' + B.kisiKartiHtml(kisi, alt) + '<button type="button" class="td-sil" data-kira="' + k.kira_id + '">Sözleşmeyi iptal et</button></div>';
        }).join('') : '<p class="td-alt">Henüz kira ödenen kişi eklenmemiş.</p>') +
          '<h4>Kira ödenen kişi ekle</h4><div id="td-sahip-secici"></div>' +
          '<div class="td-izgara td-tek"><label>Pay (boş bırakırsan tüm alan; örn. 1/2 ya da 0.5)<input id="td-kira-pay" class="tc-girdi" maxlength="30"></label></div>' +
          '<button type="button" id="td-sahip-ekle" class="tc-birincil">Kişiyi ekle</button>' +
          '<a class="td-link" href="finans.html" target="_blank" rel="noopener">Ödemeler: finans Kira ekranı ↗</a>';
      }
      el.innerHTML = html;
      el.classList.remove('td-bos');
      var turAdi = (B.YONETIM.filter(function (y) { return y[0] === tur; })[0] || [0, 'Seçilmedi'])[1];
      B.bolum('yon-ozet').textContent = turAdi + (kiralik && B.ctx.detay.kiralar.length ? ' · ' + B.ctx.detay.kiralar.length + ' kişi' : '');
      B.yonetimAcKapa();
      el.querySelector('#td-tur').addEventListener('change', function () {
        var secici = this;
        var tarla = B.ctx.tarla;
        B.kaydet(secici, function () {
          return TarlaVeri.yonetimKaydet(tarla, secici.value).catch(function (err) {
            secici.value = tur; // kaydedilmediyse eski deger gorunsun
            throw err;
          });
        }, 'Yönetim şekli kaydedildi.');
      });
      if (!kiralik) return;
      var secici = B.kisiSecici(el.querySelector('#td-sahip-secici'), 'mal_sahibi');
      el.querySelector('#td-sahip-ekle').addEventListener('click', function () {
        var payMetni = el.querySelector('#td-kira-pay').value.trim();
        var oran = payMetni === '' ? 1 : B.hisseOrani(payMetni);
        var tarla = B.ctx.tarla;
        if (oran == null) { B.ctx.secenek.toast('Payı 1/2 ya da 0.5 gibi yaz.', 'hata'); return; }
        var mevcut = B.ctx.detay.kiralar.reduce(function (t, k) {
          return t + kiraOrani(k);
        }, 0);
        if (mevcut + oran > 1.005) { B.ctx.secenek.toast('Kira paylarının toplamı 1\'i geçiyor.', 'hata'); return; }
        var alan = Math.round((Number(tarla.alan_da) || 0) * oran * 100) / 100;
        B.kaydet(this, function () {
          return secici.degerAl().then(function (id) { return TarlaVeri.kiraEkle(tarla, id, null, alan, oran); });
        }, 'Kira ödenen kişi eklendi.');
      });
      el.querySelectorAll('[data-kira]').forEach(function (b) {
        b.addEventListener('click', function () {
          Arayuz.onayAc('Bu kira sözleşmesi iptal edilsin mi?', function () {
            B.kaydet(b, function () { return TarlaVeri.kiraKaldir(Number(b.getAttribute('data-kira'))); }, 'Sözleşme iptal edildi.');
          });
        });
      });
      B.kisiKartlariniBagla(el, function (kutu) {
        var kiraId = Number(kutu.closest('[data-sozlesme]').getAttribute('data-sozlesme'));
        var sz = B.ctx.detay.kiralar.filter(function (k) { return k.kira_id === kiraId; })[0].kira_sozlesmeleri;
        // Tutar bu ekranda gosterilmez; finans Kira ekranindan girilir.
        var kayit = B.ctx.detay.kiralar.filter(function (k) { return k.kira_id === kiraId; })[0];
        var eskiOran = kiraOrani(kayit);
        return {
          tur: 'mal_sahibi', pay: String(Math.round(eskiOran * 10000) / 10000),
          bagla: function (id, oran) {
            var digerleri = B.ctx.detay.kiralar.reduce(function (t, k) { return k.kira_id === kiraId ? t : t + kiraOrani(k); }, 0);
            if (digerleri + oran > 1.005) throw new Error('Kira paylarının toplamı 1\'i geçiyor.');
            var is = Promise.resolve();
            if (id !== sz.muhatap_id) is = is.then(function () { return TarlaVeri.kiraDegistir(kiraId, { muhatap_id: id }); });
            if (Math.abs(oran - eskiOran) > 0.00005) is = is.then(function () { return TarlaVeri.kiraPayDegistir(B.ctx.tarla, kiraId, oran); });
            return is;
          }
        };
      });
    }

    function daKarsiligi(m2) {
      return m2 === '' || isNaN(Number(m2)) ? '' : '= ' + B.sayi(Math.round(Number(m2) / 100) / 10) + ' da';
    }

    function kadastroCiz() {
      var el = B.bolum('kadastro');
      var kayitli = B.ctx.detay.kadastro;
      // Finans kaydi yoksa form Sheet'in ada/parsel'iyle dolar. O gelmeden form
      // (ve Kaydet) cizilmez: bos kadastro yanlislikla kaydedilmesin.
      B.ctx.kadastroBekler = !kayitli && !B.ctx.islerBitti;
      if (B.ctx.kadastroBekler) {
        el.textContent = 'Yükleniyor…';
        B.bolum('kad-ozet').textContent = 'Yükleniyor…';
        return;
      }
      var deger = Object.assign({}, kayitli || B.ctx.sheetKadastro || {});
      if (!deger.koy) deger.koy = B.ctx.tarla.koy || '';
      var hisseli = kayitli && kayitli.hisseli != null ? String(kayitli.hisseli) : '';
      var html = '<div class="td-izgara">' + B.KADASTRO.map(function (a) {
        return '<label>' + a[1] + '<input class="tc-girdi" data-kadastro="' + a[0] + '" maxlength="300" value="' + B.esc(deger[a[0]] || '') + '"></label>';
      }).join('') +
        '<label>Hisseli mi?<select id="td-hisseli" class="tc-girdi">' + [['', 'Seçilmedi'], ['true', 'Evet'], ['false', 'Hayır']].map(function (o) {
          return '<option value="' + o[0] + '"' + (o[0] === hisseli ? ' selected' : '') + '>' + o[1] + '</option>';
        }).join('') + '</select></label>' +
        [['tapu_alani_m2', 'Tapu alanı (m²)'], ['kullanilan_alan_m2', 'Kullanılan alan (m²)']].map(function (a) {
          var v = deger[a[0]] != null ? deger[a[0]] : '';
          return '<label>' + a[1] + '<input class="tc-girdi" type="number" inputmode="decimal" min="0" step="0.01" data-m2="' + a[0] + '" value="' + B.esc(v) + '"><span class="td-alt">' + daKarsiligi(v) + '</span></label>';
        }).join('') +
        '</div><button type="button" id="td-kad-kaydet" class="tc-birincil">Kaydet</button>';
      if (!kayitli && (deger.ada || deger.parsel)) html += '<p class="td-alt">Ada, parsel ve köy Sheet\'ten geldi, henüz veritabanına kaydedilmedi.</p>';
      if (kayitli && /^https:\/\//.test(kayitli.belge_baglantisi || '')) {
        html += '<a class="td-link" href="' + B.esc(kayitli.belge_baglantisi) + '" target="_blank" rel="noopener">Belgeyi aç ↗</a>';
      }
      html += '<button type="button" id="td-hissedar-ac" class="td-sil td-sil-genis td-notr">Hissedarlar (' + B.ctx.detay.hissedarlar.length + ') ' + (B.ctx.hissedarAcik ? '▲' : '▼') + '</button><div id="td-hissedarlar" class="gizli"></div>';
      el.innerHTML = html;
      el.classList.remove('td-bos');
      B.bolum('kad-ozet').textContent = B.kadastroOzeti(deger) + (B.ctx.detay.hissedarlar.length ? ' · ' + B.ctx.detay.hissedarlar.length + ' hissedar' : '');
      B.kadastroAcKapa();

      el.querySelectorAll('[data-m2]').forEach(function (g) {
        g.addEventListener('input', function () { g.nextSibling.textContent = daKarsiligi(g.value); });
      });
      el.querySelector('#td-kad-kaydet').addEventListener('click', function () {
        var alanlar = {};
        el.querySelectorAll('[data-kadastro]').forEach(function (g) {
          alanlar[g.getAttribute('data-kadastro')] = g.value.trim() || null;
        });
        el.querySelectorAll('[data-m2]').forEach(function (g) {
          alanlar[g.getAttribute('data-m2')] = g.value === '' ? null : Number(g.value);
        });
        var h = el.querySelector('#td-hisseli').value;
        alanlar.hisseli = h === '' ? null : h === 'true';
        var tarla = B.ctx.tarla;
        B.kaydet(this, function () { return TarlaVeri.kadastroKaydet(tarla, alanlar); }, 'Kadastro kaydedildi.');
      });

      var kap = el.querySelector('#td-hissedarlar');
      var dugme = el.querySelector('#td-hissedar-ac');
      function goster() {
        kap.classList.toggle('gizli', !B.ctx.hissedarAcik);
        dugme.textContent = 'Hissedarlar (' + B.ctx.detay.hissedarlar.length + ') ' + (B.ctx.hissedarAcik ? '▲' : '▼');
        if (B.ctx.hissedarAcik) B.hissedarCiz(kap);
      }
      dugme.addEventListener('click', function () { B.ctx.hissedarAcik = !B.ctx.hissedarAcik; goster(); });
      goster();
    }

    return { gecmisCiz: gecmisCiz, kadastroCiz: kadastroCiz, yonetimCiz: yonetimCiz };
  }
};
