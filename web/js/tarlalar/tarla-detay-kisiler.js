// Tarla detayi: kisi kartlari, iletisim kisisi ve hissedarlar (03-fields.md).

var TarlaDetayKisiler = {
  kur: function (B) {
    // ---- Kisi karti ----

    function kisiBul(id) {
      return B.ctx.detay.kisiler.filter(function (k) { return k.id === id; })[0] || null;
    }

    function tcMaske(tc) { return '•••••••' + String(tc).slice(-4); }

    // ekDugme: Duzenle'nin yanina gelen dugme HTML'i (kaldir, iptal et...).
    function kisiKartiHtml(k, alt, ekDugme) {
      var tel = k.telefon ? '<a class="td-link" href="tel:' + B.esc(k.telefon.replace(/[^+0-9]/g, '')) + '">' + B.esc(k.telefon) + '</a>' : '';
      return '<div class="td-kisi"><strong>' + B.esc(k.ad) + '</strong>' + (alt ? '<div class="td-alt">' + alt + '</div>' : '') +
        (k.tc_no ? '<div class="td-alt">TC: <button type="button" class="td-tc" data-tc="' + B.esc(k.tc_no) + '">' + tcMaske(k.tc_no) + '</button></div>' : '<div class="td-alt">TC girilmemiş</div>') +
        (tel ? '<div>' + tel + '</div>' : '') + (k.notlar ? '<div class="td-alt">' + B.esc(k.notlar) + '</div>' : '') +
        '<div class="td-kisi-eylem" data-kisi="' + k.id + '"><div class="td-dugmeler"><button type="button" class="td-sil td-kisi-duzenle">Düzenle</button>' +
        (ekDugme || '') + '</div></div></div>';
    }

    function kisiAlanlariHtml(k) {
      k = k || {};
      return '<div class="td-izgara">' +
        '<label>Ad soyad<input class="tc-girdi" data-k="ad" maxlength="80" value="' + B.esc(k.ad || '') + '"></label>' +
        '<label>TC kimlik no<input class="tc-girdi" data-k="tc_no" inputmode="numeric" maxlength="11" autocomplete="off" value="' + B.esc(k.tc_no || '') + '"></label>' +
        '<label>Telefon<input class="tc-girdi" data-k="telefon" type="tel" maxlength="30" value="' + B.esc(k.telefon || '') + '"></label>' +
        '<label>Not<input class="tc-girdi" data-k="notlar" maxlength="200" value="' + B.esc(k.notlar || '') + '"></label></div>';
    }

    // Hatali girisde Error firlatir.
    function kisiOku(kap) {
      var k = {};
      kap.querySelectorAll('[data-k]').forEach(function (g) { k[g.getAttribute('data-k')] = g.value.trim(); });
      if (!k.ad) throw new Error('Kişinin adını yaz.');
      if (k.tc_no && !/^[0-9]{11}$/.test(k.tc_no)) throw new Error('TC kimlik no 11 rakam olmalı.');
      return k;
    }

    // Tapu hissedarlari kalabalik oldugu icin listenin sonunda ayri grupta durur.
    function kisiSecenekleri(seciliId) {
      function secenek(k) {
        return '<option value="' + k.id + '"' + (k.id === seciliId ? ' selected' : '') + '>' + B.esc(k.ad) + '</option>';
      }
      var digerleri = B.ctx.detay.kisiler.filter(function (k) { return k.tur !== 'hissedar'; });
      var hissedarlar = B.ctx.detay.kisiler.filter(function (k) { return k.tur === 'hissedar'; });
      return digerleri.map(secenek).join('') +
        (hissedarlar.length ? '<optgroup label="Tapu hissedarları">' + hissedarlar.map(secenek).join('') + '</optgroup>' : '');
    }

    // Kayitli kisilerden secim ya da yeni kisi. degerAl() -> Promise<kisi id>
    function kisiSecici(kap, tur) {
      kap.innerHTML = '<select class="tc-girdi td-secici"><option value="">Kişi seç…</option>' +
        kisiSecenekleri() +
        '<option value="yeni">+ Yeni kişi</option></select><div class="td-yeni gizli">' + kisiAlanlariHtml() + '</div>';
      var sec = kap.querySelector('.td-secici');
      var yeni = kap.querySelector('.td-yeni');
      var olusanId = null; // baglama basarisiz olursa tekrar denemede ikinci kart acilmasin
      sec.addEventListener('change', function () { yeni.classList.toggle('gizli', sec.value !== 'yeni'); });
      return {
        degerAl: function () {
          if (!sec.value) return Promise.reject(new Error('Kişi seç ya da yeni kişi ekle.'));
          if (sec.value !== 'yeni') return Promise.resolve(Number(sec.value));
          var kisi;
          try { kisi = kisiOku(yeni); } catch (e) { return Promise.reject(e); }
          kisi.id = olusanId;
          return TarlaVeri.kisiKaydet(kisi, tur).then(function (id) { olusanId = id; return id; });
        }
      };
    }

    // degisim null ise yalniz kart bilgisi duzenlenir. Degilse kisi de
    // degistirilir: { tur, pay ve mesaj (kira ise), bagla(kisiId, pay) -> Promise }
    function kisiDuzenleFormu(kap, kisi, degisim) {
      var html = degisim ? '<label class="td-alt">Kişi<select class="tc-girdi td-degistir">' + kisiSecenekleri(kisi.id) +
        '<option value="yeni">+ Yeni kişi</option></select></label>' : '';
      html += '<div class="td-alanlar">' + kisiAlanlariHtml(kisi) + '</div>';
      if (degisim && degisim.tutar !== undefined) {
        html += '<div class="td-izgara td-tek"><label>Kira tutarı TL (isteğe bağlı)<input class="tc-girdi td-tutar" type="number" inputmode="decimal" min="0" step="0.01" value="' +
          B.esc(degisim.tutar == null ? '' : degisim.tutar) + '"></label></div>';
      }
      if (degisim && degisim.pay !== undefined) {
        html += '<div class="td-izgara td-tek"><label>Kira payı (örn. 1/2 ya da 0.5; tüm alan için 1)<input class="tc-girdi td-pay" maxlength="30" value="' + B.esc(degisim.pay) + '"></label></div>';
      }
      kap.innerHTML = html + '<div class="olcum-eylemler"><button type="button" class="td-vazgec">Vazgeç</button><button type="button" class="tc-birincil-satir">Kaydet</button></div>';

      var secici = kap.querySelector('.td-degistir');
      var alanlar = kap.querySelector('.td-alanlar');
      var olusanId = null; // baglama basarisiz olursa tekrar denemede ikinci kart acilmasin
      if (secici) secici.addEventListener('change', function () {
        alanlar.innerHTML = kisiAlanlariHtml(kisiBul(Number(secici.value)));
      });
      kap.querySelector('.td-vazgec').addEventListener('click', function () {
        B.yonetimCiz();
        iletisimCiz();
        B.kadastroCiz();
      });
      kap.querySelector('.tc-birincil-satir').addEventListener('click', function () {
        var yeni;
        try { yeni = kisiOku(alanlar); } catch (e) { B.ctx.secenek.toast(e.message, 'hata'); return; }
        if (!secici) yeni.id = kisi.id;
        else yeni.id = secici.value === 'yeni' ? olusanId : Number(secici.value);
        var payGirdi = kap.querySelector('.td-pay');
        var oran = null;
        if (payGirdi) {
          oran = B.hisseOrani(payGirdi.value);
          if (oran == null) { B.ctx.secenek.toast('Payı 1/2 ya da 0.5 gibi yaz.', 'hata'); return; }
        }
        B.kaydet(this, function () {
          return TarlaVeri.kisiKaydet(yeni, degisim ? degisim.tur : undefined).then(function (id) {
            if (secici && secici.value === 'yeni') olusanId = id;
            return degisim ? degisim.bagla(id, oran) : null;
          });
        }, (degisim && degisim.mesaj) || 'Kaydedildi.');
      });
    }

    // Bir bolumdeki TC gosterme ve kisi duzenleme dugmelerini baglar.
    // degisimAl(kisiKutusu) verilirse duzenlerken kisi de degistirilebilir.
    function kisiKartlariniBagla(el, degisimAl) {
      el.querySelectorAll('.td-tc').forEach(function (b) {
        b.addEventListener('click', function () {
          var tc = b.getAttribute('data-tc');
          b.textContent = b.textContent === tc ? tcMaske(tc) : tc;
        });
      });
      el.querySelectorAll('.td-kisi-duzenle').forEach(function (b) {
        b.addEventListener('click', function () {
          var kap = b.closest('.td-kisi-eylem');
          var id = Number(kap.getAttribute('data-kisi'));
          var kisi = kisiBul(id) || { id: id, ad: '' };
          kisiDuzenleFormu(kap, kisi, degisimAl ? degisimAl(kap) : null);
        });
      });
    }

    function iletisimCiz() {
      var el = B.bolum('iletisim');
      var kisi = B.ctx.detay.iletisimId ? kisiBul(B.ctx.detay.iletisimId) : null;
      el.classList.remove('td-bos');
      B.bolum('ilt-ozet').textContent = kisi ? kisi.ad : 'Eklenmemiş';
      B.iletisimAcKapa();
      var tarla = B.ctx.tarla;
      if (kisi) {
        el.innerHTML = kisiKartiHtml(kisi, '', '<button type="button" id="td-iletisim-kaldir" class="td-sil">Bu tarladan kaldır</button>');
        el.querySelector('#td-iletisim-kaldir').addEventListener('click', function () {
          B.kaydet(this, function () { return TarlaVeri.iletisimAyarla(tarla, null); }, 'İletişim kişisi kaldırıldı.');
        });
        kisiKartlariniBagla(el, function () {
          return { tur: 'diger', bagla: function (id) { return id === kisi.id ? null : TarlaVeri.iletisimAyarla(tarla, id); } };
        });
        return;
      }
      var kiralik = B.ctx.detay.yonetimTuru === 'icar' || B.ctx.detay.yonetimTuru === 'musterek';
      var sahipler = [];
      if (kiralik) B.ctx.detay.kiralar.forEach(function (k) {
        var sahip = kisiBul(k.muhatap_id);
        if (sahip && sahipler.indexOf(sahip) === -1) sahipler.push(sahip);
      });
      el.innerHTML = sahipler.map(function (k) {
        return '<button type="button" class="td-sil td-sil-genis td-notr" data-sahip="' + k.id + '">Mal sahibiyle aynı: ' + B.esc(k.ad) + '</button>';
      }).join('') + '<button type="button" id="td-iletisim-ac" class="td-sil td-sil-genis td-notr">+ Ekle</button>';
      el.querySelectorAll('[data-sahip]').forEach(function (b) {
        b.addEventListener('click', function () {
          B.kaydet(b, function () { return TarlaVeri.iletisimAyarla(tarla, Number(b.getAttribute('data-sahip'))); }, 'İletişim kişisi kaydedildi.');
        });
      });
      el.querySelector('#td-iletisim-ac').addEventListener('click', function () {
        el.innerHTML = '<div id="td-iletisim-secici"></div><div class="olcum-eylemler"><button type="button" id="td-iletisim-vazgec">Vazgeç</button>' +
          '<button type="button" id="td-iletisim-kaydet" class="tc-birincil-satir">İletişim kişisi yap</button></div>';
        var secici = kisiSecici(el.querySelector('#td-iletisim-secici'), 'diger');
        el.querySelector('#td-iletisim-vazgec').addEventListener('click', iletisimCiz);
        el.querySelector('#td-iletisim-kaydet').addEventListener('click', function () {
          B.kaydet(this, function () {
            return secici.degerAl().then(function (id) { return TarlaVeri.iletisimAyarla(tarla, id); });
          }, 'İletişim kişisi kaydedildi.');
        });
      });
    }

    function m2Metni(m2) { return Number(m2).toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' m²'; }

    // "1/4", "0.25" veya "0,25" -> 0.25; anlasilmazsa null.
    function hisseOrani(metin) {
      var m = String(metin).trim().replace(',', '.');
      var oran = null;
      var kesir = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(m);
      if (kesir) oran = Number(kesir[2]) > 0 ? Number(kesir[1]) / Number(kesir[2]) : null;
      else if (/^\d*\.?\d+$/.test(m)) oran = Number(m);
      return oran != null && oran > 0 && oran <= 1 ? oran : null;
    }

    function hissedarCiz(el) {
      var tarla = B.ctx.tarla;
      el.innerHTML = (B.ctx.detay.hissedarlar.length ? B.ctx.detay.hissedarlar.map(function (h) {
        var k = kisiBul(h.muhatap_id);
        if (!k) return '';
        var pay = [h.hisse ? B.esc(h.hisse) : '', h.hisse_m2 != null ? m2Metni(h.hisse_m2) : ''].filter(Boolean).join(' · ');
        return kisiKartiHtml(k, pay ? 'Hisse: ' + pay : '',
          '<button type="button" class="td-sil" data-hissedar="' + h.id + '">Hissedarlıktan çıkar</button>');
      }).join('') : '<p class="td-alt">Henüz hissedar eklenmemiş.</p>') +
        '<h4>Hissedar ekle</h4><div id="td-hissedar-secici"></div>' +
        '<div class="td-izgara"><label>Hisse payı (isteğe bağlı, örn. 1/4)<input id="td-hisse" class="tc-girdi" maxlength="30"></label>' +
        '<label>Hisse alanı m² (isteğe bağlı)<input id="td-hisse-m2" class="tc-girdi" type="number" inputmode="decimal" min="0" step="0.01"></label></div>' +
        '<button type="button" id="td-hissedar-ekle" class="tc-birincil">Hissedarı ekle</button>';
      var secici = kisiSecici(el.querySelector('#td-hissedar-secici'), 'hissedar');
      // Pay yazilinca alan, parsellerin toplam tapu alanindan otomatik dolar; elle yazilan alana dokunulmaz.
      var tapu = TarlaDetayUrun.toplamTapu(B.ctx.detay.parseller);
      var payGirdi = el.querySelector('#td-hisse');
      var m2Girdi = el.querySelector('#td-hisse-m2');
      var m2Elle = false;
      m2Girdi.addEventListener('input', function () { m2Elle = m2Girdi.value !== ''; });
      payGirdi.addEventListener('input', function () {
        var oran = hisseOrani(payGirdi.value);
        if (!tapu || m2Elle) return;
        m2Girdi.value = oran == null ? '' : String(Math.round(tapu * oran * 100) / 100);
      });
      el.querySelector('#td-hissedar-ekle').addEventListener('click', function () {
        var hisse = el.querySelector('#td-hisse').value.trim();
        var ham = el.querySelector('#td-hisse-m2').value;
        var m2 = ham === '' ? null : Number(ham);
        B.kaydet(this, function () {
          return secici.degerAl().then(function (id) { return TarlaVeri.hissedarEkle(tarla, id, hisse, m2); });
        }, 'Hissedar eklendi.');
      });
      el.querySelectorAll('[data-hissedar]').forEach(function (b) {
        b.addEventListener('click', function () {
          Arayuz.onayAc('Bu kişi hissedar listesinden çıkarılsın mı?', function () {
            B.kaydet(b, function () { return TarlaVeri.hissedarSil(Number(b.getAttribute('data-hissedar'))); }, 'Hissedar çıkarıldı.');
          });
        });
      });
      kisiKartlariniBagla(el);
    }

    return { hisseOrani: hisseOrani, hissedarCiz: hissedarCiz, iletisimCiz: iletisimCiz, kisiBul: kisiBul, kisiKartiHtml: kisiKartiHtml, kisiKartlariniBagla: kisiKartlariniBagla, kisiSecici: kisiSecici };
  }
};
