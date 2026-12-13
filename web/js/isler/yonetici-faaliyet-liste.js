// Yonetici Isler paneli: liste satirlari ve gruplar, isaretleme, geri alma,
// iptal ve olay baglama (06 / 04-work-orders.md).

var YoneticiFaaliyetListe = {
  kur: function (B) {
    // ---- Liste ----

    // Ayni grubun listede en az iki isi varsa tek satirda toplanir.
    function kayitlarHtml(liste) {
      var uyeler = {};
      liste.forEach(function (i) { if (i.grup_id) (uyeler[i.grup_id] = uyeler[i.grup_id] || []).push(i); });
      var yazilan = {};
      return liste.map(function (i) {
        var g = uyeler[i.grup_id];
        if (!g || g.length < 2) return satirHtml(i, false);
        if (yazilan[i.grup_id]) return '';
        yazilan[i.grup_id] = true;
        return grupHtml(i.grup_id, g);
      }).join('');
    }

    function secililer(uyeler) {
      return uyeler.filter(function (i) { return !B.durum.haric[i.is_id]; });
    }

    function gecikmisMi(i) {
      var sonGun = i.bitis_tarihi || i.planlanan_tarih;
      return i.durum === 'Yapılacak' && !!sonGun && sonGun < B.bugunStr();
    }

    function grupHtml(grupId, uyeler) {
      var acik = B.durum.acikGrup === grupId;
      var ilk = uyeler[0];
      var altTur = uyeler.every(function (i) { return i.alt_tur === ilk.alt_tur; }) ? ilk.alt_tur : '';
      var alan = uyeler.reduce(function (s, i) { return s + (Number(i.alan_da) || 0); }, 0);

      var tumu = B.durum.isler.filter(function (i) { return i.grup_id === grupId; });
      var dagilim = tumu.length === uyeler.length ? '' : B.GRUPLAR.filter(function (g) { return g.anahtar !== 'hepsi'; }).map(function (g) {
        var n = tumu.filter(function (i) { return g.durumlar.indexOf(i.durum) > -1; }).length;
        return n ? n + ' ' + g.etiket.toLocaleLowerCase('tr') : '';
      }).filter(Boolean).join(', ');

      var html = '<li class="yf-grup' + (acik ? ' acik' : '') + '" data-grup-id="' + B.esc(grupId) + '"><div class="yf-bas">' +
        '<button type="button" class="yf-ozet yf-grup-ozet">' +
        '<span class="yf-baslik"><strong>' + B.esc(ilk.is_turu) + (altTur ? ' · ' + B.esc(altTur) : '') + '</strong>' +
        '<span>' + uyeler.length + ' tarla · ' + Arayuz.sayiStr(Math.round(alan * 10) / 10) + ' da ' + (acik ? '▲' : '▼') + '</span></span>' +
        '<span class="yf-alt">' + B.grupTarihi(uyeler) + (uyeler.some(gecikmisMi) ? ' <b class="yf-gec">gecikti</b>' : '') + '</span>' +
        (B.durum.grup === 'tamam' ? '<span class="yf-alt">' + ArsivYardimci.soforDagilimi(uyeler).map(function (s) {
          return B.esc(s.sofor) + ' ' + s.adet + ' tarla · ' + Arayuz.sayiStr(s.alan) + ' da';
        }).join(', ') + '</span>' : '') +
        (dagilim ? '<span class="yf-alt">Grubun tamamı: ' + dagilim + '</span>' : '') + '</button>' +
        (B.haritadaVar(uyeler.map(function (i) { return i.tarla_id; })) ? B.pinHtml() : '') + '</div>';
      if (!acik) return html + '</li>';

      var isaret = B.isaretVar();
      var secimli = B.durum.grup === 'plan' || (B.durum.grup === 'devam' && isaret);
      if (secimli) {
        var n = secililer(uyeler).length;
        var kapali = n ? '' : ' disabled';
        if (isaret) {
          html += '<div class="olcum-eylemler yf-grup-eylem">' +
            (B.durum.grup === 'plan' ? '<button type="button" data-g="isaret-basla"' + kapali + '>Başladı işaretle (' + n + ')</button>' : '') +
            '<button type="button" data-g="isaret-tamam"' + kapali + '>Tamamlandı işaretle (' + n + ')</button></div>';
        }
        if (B.durum.grup === 'plan') {
          html += '<div class="olcum-eylemler yf-grup-eylem"><button type="button" data-g="duzenle"' + kapali + '>Düzenle (' + n + ')</button>' +
            '<button type="button" data-g="iptal" class="yf-iptal"' + kapali + '>İptal et (' + n + ')</button></div>';
        }
      }
      return html + '<ul class="yf-liste">' + uyeler.map(function (i) { return satirHtml(i, secimli); }).join('') + '</ul></li>';
    }

    function satirHtml(i, secimli) {
      var gecikti = gecikmisMi(i);
      var kim = i.durum === 'Tamamlandı' ? i.tamamlayan : i.baslayanlar;
      var html = '<li class="yf-satir' + (secimli ? ' secimli' : '') + '" data-is="' + B.esc(i.is_id) + '">' +
        (secimli ? '<input type="checkbox" class="yf-sec" aria-label="Seç"' + (B.durum.haric[i.is_id] ? '' : ' checked') + '>' : '') +
        '<button type="button" class="yf-ozet">' +
        '<span class="yf-baslik"><strong>' + B.esc(B.adi(i)) + '</strong><span>' + Arayuz.sayiStr(i.alan_da) + ' da</span></span>' +
        '<span class="yf-alt">' + B.esc(i.is_turu) + (i.alt_tur ? ' · ' + B.esc(i.alt_tur) : '') + '</span>' +
        '<span class="yf-alt">' + B.aralikYaz(i) + (gecikti ? ' <b class="yf-gec">gecikti</b>' : '') +
        (i.durum === 'Yarım kaldı' && i.ilerleme_yuzde ? ' · %' + B.esc(i.ilerleme_yuzde) : '') +
        (kim ? ' · ' + B.esc(kim) : '') +
        (i.durum === 'Tamamlandı' ? ' · tamamlandı ' + B.tarihYaz(i.tamamlanma_zamani) : '') + '</span></button>' +
        (B.haritadaVar([i.tarla_id]) ? B.pinHtml() : '');
      if (B.durum.acikIs !== i.is_id) return html + '</li>';

      html += '<div class="yf-detay">' + (i.girdiler || []).map(function (g) {
        return '<div>' + B.esc(g.ad) + (g.doz !== '' ? ' ' + Arayuz.dozStr(g.doz) + ' ' + B.esc(g.birim) + '/da → toplam ' + Arayuz.sayiStr(g.toplam) + ' ' + B.esc(g.birim) : ' (doz yok)') + '</div>';
      }).join('') +
        (i.su_lt_da !== '' && i.su_lt_da != null ? '<div>Su: ' + B.esc(Arayuz.dozStr(i.su_lt_da)) + ' lt/da</div>' : '') +
        makineHtml(i) +
        (i.plan_notu ? '<div>Not: ' + B.esc(i.plan_notu) + '</div>' : '') +
        (i.sofor_notu ? '<div>Şoför notu: ' + B.esc(i.sofor_notu) + '</div>' : '') +
        B.zamanSatiri('Başlama', i.baslama_zamani, i.baslayanlar, i.baslama_kaynagi) +
        B.zamanSatiri('Bitiş', i.tamamlanma_zamani, i.tamamlayan, i.tamamlama_kaynagi) +
        isaretHtml(i) +
        (i.durum === 'Tamamlandı' && i.hava ? '<div>Tamamlanırken hava: ' + B.esc(Arayuz.havaStr(i.hava)) + '</div>' : '') +
        '<div class="olcum-eylemler">' +
        (i.durum === 'Yapılacak' ? '<button type="button" data-eylem="duzenle">Düzenle</button>' : '') +
        '<button type="button" data-eylem="gecmis">Geçmiş</button>' +
        (B.opts.tarla(i.tarla_id) ? '<button type="button" data-eylem="tarla">Tarlayı aç</button>' : '') +
        (i.durum === 'Yapılacak' ? '<button type="button" data-eylem="iptal" class="yf-iptal">İptal et</button>' : '') +
        '</div><div class="yf-gecmis"></div></div></li>';
      return html;
    }

    // Kim hangi makineyle calisti; henuz secim yoksa planlananlar.
    function makineHtml(i) {
      if ((i.makine_kullanimi || []).length) {
        return i.makine_kullanimi.map(function (k) {
          return '<div>Makine: ' + B.esc(MakineSecim.etiket(k, B.durum.makineler)) + ' · ' + B.esc(k.sofor) + '</div>';
        }).join('');
      }
      var planli = (i.planli_makineler || []).length ? MakineSecim.adlar(i.planli_makineler, B.durum.makineler) : '';
      return planli ? '<div>Planlanan makine: ' + B.esc(planli) + '</div>' : '';
    }

    // Acik iste isaretleme; yoneticinin girdigi son adimda geri alma.
    function isaretHtml(i) {
      if (!B.isaretVar() || i.durum === 'İptal') return '';
      var dugmeler = '';
      if (i.durum === 'Yapılacak') dugmeler += '<button type="button" data-eylem="isaret-basla">Başladı işaretle</button>';
      if (i.durum !== 'Tamamlandı') dugmeler += '<button type="button" data-eylem="isaret-tamam">Tamamlandı işaretle</button>';
      if ((i.durum === 'Tamamlandı' && i.tamamlama_kaynagi === 'yonetici') || (i.durum === 'Başlandı' && i.baslama_kaynagi === 'yonetici')) {
        dugmeler += '<button type="button" data-eylem="gerial" class="yf-iptal">İşareti geri al</button>';
      }
      return dugmeler ? '<div class="olcum-eylemler">' + dugmeler + '</div>' : '';
    }

    function geriAl(is) {
      Arayuz.onayAc(B.adi(is) + ' · ' + is.is_turu + ': "' + is.durum + '" işareti geri alınsın mı?', function () {
        Api.post('geri_al', { is_id: is.is_id, istemci_islem_id: 'gerial-' + Date.now() + '-' + Math.random().toString(36).slice(2) }).then(function (y) {
          if (!y.ok) B.opts.toast('Geri alınamadı, listeyi yenileyip tekrar dene.', 'hata');
          else { B.opts.toast('İşaret geri alındı.', 'bilgi'); B.opts.degisti(); }
          return B.yukle();
        }).catch(function () { B.opts.toast('Bağlantı yok, geri alınmadı.', 'hata'); });
      });
    }

    function suzgecDegisti() {
      B.durum.acikIs = null;
      B.durum.acikGrup = null;
      B.durum.haric = {};
      B.durum.odak = null;
      B.durum.sigdir = true;
      B.ciz();
    }

    function bagla() {
      B.dom.ust.querySelectorAll('[data-grup]').forEach(function (b) {
        b.addEventListener('click', function () { B.durum.grup = b.getAttribute('data-grup'); suzgecDegisti(); });
      });
      B.dom.ust.querySelector('.yf-tur').addEventListener('change', function (e) { B.durum.tur = e.target.value; suzgecDegisti(); });
      var sezonSec = B.dom.ust.querySelector('.yf-sezon');
      if (sezonSec) sezonSec.addEventListener('change', function () { B.durum.sezon = Number(sezonSec.value); suzgecDegisti(); });
      var indirButon = B.dom.ust.querySelector('.yf-indir');
      if (indirButon) indirButon.addEventListener('click', B.indir);
      B.dom.ust.querySelectorAll('.yf-gecis [data-gorunum]').forEach(function (b) {
        b.addEventListener('click', function () { B.gorunumAyarla(b.getAttribute('data-gorunum')); });
      });
      B.dom.liste.querySelectorAll('.yf-grup').forEach(function (li) {
        var grupId = li.getAttribute('data-grup-id');
        li.querySelector('.yf-grup-ozet').addEventListener('click', function () {
          B.durum.acikGrup = B.durum.acikGrup === grupId ? null : grupId;
          B.durum.acikIs = null;
          B.durum.haric = {};
          B.durum.odak = B.durum.acikGrup ? B.grupOdagi(grupId) : null;
          B.yenidenCiz();
          if (B.durum.odak) B.vurguCiz(true);
        });
        var pin = li.querySelector('.yf-bas > .yf-pin');
        if (pin) pin.addEventListener('click', function () { B.odakla(B.grupOdagi(grupId), true); });
        li.querySelectorAll('[data-g]').forEach(function (b) {
          b.addEventListener('click', function () {
            var secili = secililer(B.grupUyeleri(grupId));
            var eylem = b.getAttribute('data-g');
            if (eylem === 'duzenle') B.opts.duzenle(secili, secili.map(B.adi));
            if (eylem === 'iptal') iptalEt(b, secili);
            if (eylem === 'isaret-basla') B.opts.isaretle(secili, secili.map(B.adi), 'Başlandı');
            if (eylem === 'isaret-tamam') B.opts.isaretle(secili, secili.map(B.adi), 'Tamamlandı');
          });
        });
      });
      B.dom.liste.querySelectorAll('.yf-satir').forEach(function (li) {
        var isId = li.getAttribute('data-is');
        var is = B.durum.isler.filter(function (i) { return i.is_id === isId; })[0];
        li.querySelector('.yf-ozet').addEventListener('click', function () {
          B.durum.acikIs = B.durum.acikIs === isId ? null : isId;
          B.durum.odak = B.durum.acikIs ? { tarlaIdler: [is.tarla_id], etiket: B.tekEtiket(is) } : null;
          B.yenidenCiz();
          if (B.durum.odak) B.vurguCiz(true);
        });
        var pin = li.querySelector(':scope > .yf-pin');
        if (pin) pin.addEventListener('click', function () {
          B.odakla({ tarlaIdler: [is.tarla_id], etiket: B.tekEtiket(is) }, true);
        });
        var kutu = li.querySelector('.yf-sec');
        if (kutu) kutu.addEventListener('change', function () {
          if (kutu.checked) delete B.durum.haric[isId];
          else B.durum.haric[isId] = true;
          B.yenidenCiz();
        });
        li.querySelectorAll('[data-eylem]').forEach(function (b) {
          b.addEventListener('click', function () {
            var eylem = b.getAttribute('data-eylem');
            if (eylem === 'tarla') B.opts.detayAc(B.opts.tarla(is.tarla_id));
            if (eylem === 'duzenle') B.opts.duzenle([is], [B.adi(is)]);
            if (eylem === 'gecmis') {
              var liste = li.querySelector('.yf-gecmis');
              liste.textContent = 'Yükleniyor…';
              B.opts.gecmisHtml(isId, function (html) { liste.innerHTML = html; });
            }
            if (eylem === 'iptal') iptalEt(b, [is]);
            if (eylem === 'isaret-basla') B.opts.isaretle([is], [B.adi(is)], 'Başlandı');
            if (eylem === 'isaret-tamam') B.opts.isaretle([is], [B.adi(is)], 'Tamamlandı');
            if (eylem === 'gerial') geriAl(is);
          });
        });
      });
    }

    function iptalEt(buton, isler) {
      var is = isler[0];
      var soru = isler.length > 1 ? isler.length + ' iş iptal edilsin mi?'
        : B.adi(is) + ' · ' + is.is_turu + ' (' + B.aralikYaz(is) + ') iptal edilsin mi?';
      Arayuz.onayAc(soru, function () { iptalGonder(buton, isler); });
    }

    function iptalGonder(buton, isler) {
      buton.disabled = true;
      Api.post('is_iptal', {
        is_idler: isler.map(function (i) { return i.is_id; }),
        istemci_islem_id: 'iptal-' + Date.now() + '-' + Math.random().toString(36).slice(2)
      }).then(function (y) {
        if (!y.ok) {
          B.opts.toast(y.hata === 'is_baslamis' ? 'Bu iş başlamış, iptal edilemez.' : 'İptal edilemedi (' + y.hata + ').', 'hata');
        } else {
          B.opts.toast((isler.length > 1 ? y.adet + ' iş iptal edildi' : 'İş iptal edildi') +
            (y.atlanan ? ' · ' + y.atlanan + ' başlamış iş kaldı' : '') + '.', 'bilgi');
          B.opts.degisti();
        }
        return B.yukle();
      }).catch(function () {
        buton.disabled = false;
        B.opts.toast('Bağlantı yok, iptal edilmedi.', 'hata');
      });
    }

    return { bagla: bagla, kayitlarHtml: kayitlarHtml, suzgecDegisti: suzgecDegisti };
  }
};
