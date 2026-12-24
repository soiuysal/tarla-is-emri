// CKS ekraninin "Taahhutname ve kira sozlesmeleri" bolumu (docs/features/14-cks.md 14.5):
// durum listesi, secilenleri yenileme ve EK-5 yazdirma. Yalniz yonetici; hesaplar CksTaahhut'ta.
var CksTaahhutEkran = (function () {
  var T = CksTaahhut;
  var DURUM = { gecerli: 'Geçerli', yenilenmeli: 'Yenilenmeli', yok: 'Belgesi yok' };
  var d = { yil: null, satirlar: null, hata: '', secim: {}, form: null, ayar: null, yazdir: null, yenilendi: null };
  var kap = null, istek = 0;

  function esc(s) { return CksCikti.esc(s); }
  function $(ad) { return kap.querySelector('[data-th="' + ad + '"]'); }
  function tarih(t) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t || ''); return m ? m[3] + '.' + m[2] + '.' + m[1] : '—'; }

  // Yenilenmeli ya da belgesi olmayan parseller baslangicta isaretli gelir.
  function secimVarsayilan(satirlar, yil) {
    return satirlar.filter(function (s) { return T.durum(s, yil) !== 'gecerli'; }).map(function (s) { return s.kadastro_id; });
  }

  function secililer() { return (d.satirlar || []).filter(function (s) { return d.secim[s.kadastro_id]; }); }

  function yukle() {
    var no = ++istek;
    d.satirlar = null;
    d.hata = '';
    ciz();
    TarlaVeri.cksTaahhutSatirlari(d.yil).then(function (r) {
      if (no !== istek) return;
      d.satirlar = r || [];
      var acik = {};
      secimVarsayilan(d.satirlar, d.yil).forEach(function (id) { acik[id] = true; });
      d.satirlar.forEach(function (s) { if (d.secim[s.kadastro_id] === undefined) d.secim[s.kadastro_id] = !!acik[s.kadastro_id]; });
      ciz();
    }).catch(function () {
      if (no !== istek) return;
      d.hata = 'Taahhütname listesi alınamadı. İnternetini kontrol edip tekrar dene.';
      ciz();
    });
  }

  function kisiYazisi(s) {
    var adlar = (s.alicilar || []).length ? s.alicilar : (s.hissedarlar || []).map(function (h) { return h.ad; });
    if (!adlar.length) return '';
    return adlar.length > 2 ? adlar[0] + ' ve ' + (adlar.length - 1) + ' kişi' : adlar.join(', ');
  }

  function satirHtml(s) {
    var durum = T.durum(s, d.yil);
    var parca = [s.mahalle || s.koy, s.ada + '/' + s.parsel, s.tarla_ad, kisiYazisi(s), T.evetMi(s) ? 'Evet' : 'Hayır',
      s.tasarruf_sekli, (s.sozlesme_bitis ? tarih(s.sozlesme_baslangic) + '–' + tarih(s.sozlesme_bitis) : 'tarih yok')].filter(Boolean);
    return '<label class="cks-satir"><input type="checkbox" data-th-sec value="' + esc(s.kadastro_id) + '"' +
      (d.secim[s.kadastro_id] ? ' checked' : '') + '><span>' + parca.map(esc).join(' · ') +
      ' · <b class="cks-th-' + durum + '">' + DURUM[durum] + '</b></span></label>';
  }

  function formHtml() {
    var f = d.form;
    var enCok = f.tur === 'Taahhütname' ? 5 : 10;
    return '<div class="cks-th-form"><p class="cks-alt">' + f.ids.length + ' parsel yenilenecek.' + (f.not ? ' ' + esc(f.not) : '') + '</p>' +
      '<label class="cks-etiket">Belge türü<select class="tc-girdi" data-th="tur">' +
      ['Taahhütname', 'Kira'].map(function (t) {
        return '<option value="' + t + '"' + (t === f.tur ? ' selected' : '') + '>' + (t === 'Kira' ? 'Kira sözleşmesi' : t) + '</option>';
      }).join('') + '</select></label>' +
      '<label class="cks-etiket">Başlangıç<input type="date" class="tc-girdi" data-th="bas" value="' + esc(f.bas) + '"></label>' +
      '<label class="cks-etiket">Kaç yıl (en çok ' + enCok + ')<input type="number" class="tc-girdi" data-th="yilsay" min="1" max="' + enCok +
      '" value="' + f.yilSay + '"></label>' +
      '<p class="cks-alt" data-th="bitis">Bitiş: ' + (f.bas ? tarih(T.bitisHesapla(f.bas, f.yilSay)) : '—') + '</p>' +
      '<div class="cks-dugmeler"><button type="button" class="buton buton-birincil" data-th-is="yenile">Yenile</button>' +
      '<button type="button" class="buton buton-ikincil" data-th-is="vazgec">Vazgeç</button></div></div>';
  }

  function kontrolHtml() {
    var li = [];
    if (!d.ayar || !d.ayar.ciftci_muhatap_id) li.push('<li>Taahhüt eden çiftçi seçilmemiş: "Dilekçe ve form bilgileri" bölümünden seç.</li>');
    d.satirlar.forEach(function (s) {
      var u = T.uyarilar(s);
      if (u.length) li.push('<li>' + esc((s.mahalle || s.koy) + ' · ' + s.ada + '/' + s.parsel + ' · ' + (s.tarla_ad || '')) +
        '<div class="cks-alt">' + esc(u.join(' ')) + '</div></li>');
    });
    if (!li.length) return '';
    return '<details class="cks-bolum"><summary>Taahhütname: kontrol et (' + li.length + ')</summary><ul class="cks-liste">' + li.join('') + '</ul></details>';
  }

  function ciz() {
    if (!kap) return;
    var baslik = '<summary>Taahhütname ve kira sözleşmeleri' + (d.satirlar ? ' (' + d.satirlar.length + ')' : '') + '</summary>';
    if (d.hata) { kap.innerHTML = '<details class="cks-bolum" open>' + baslik + '<p class="cks-mesaj">' + esc(d.hata) + '</p></details>'; return; }
    if (!d.satirlar) { kap.innerHTML = '<details class="cks-bolum" open>' + baslik + '<p class="cks-mesaj">Hazırlanıyor…</p></details>'; return; }
    if (!d.satirlar.length) {
      kap.innerHTML = '<details class="cks-bolum">' + baslik + '<p class="cks-alt">Bu sezon beyanda taahhütnameli ya da kiralık parsel yok.</p></details>';
      return;
    }
    var say = { gecerli: 0, yenilenmeli: 0, yok: 0 };
    d.satirlar.forEach(function (s) { say[T.durum(s, d.yil)]++; });
    kap.innerHTML = '<details class="cks-bolum" open>' + baslik +
      '<p class="cks-alt">' + say.gecerli + ' geçerli · ' + say.yenilenmeli + ' yenilenmeli · ' + say.yok + ' belgesi yok. ' +
      'Geçerli sayılması için belge ' + d.yil + ' sezonu bitene (31.08.' + d.yil + ') kadar sürmeli.</p>' +
      d.satirlar.map(satirHtml).join('') +
      (d.form ? formHtml() : '<div class="cks-dugmeler cks-th-dugmeler">' +
        '<button type="button" class="buton buton-ikincil" data-th-is="yenile-ac">Seçilenleri yenile</button>' +
        '<button type="button" class="buton buton-ikincil" data-th-is="yazdir">Taahhütnameleri yazdır</button></div>') +
      '<p class="cks-alt">Taahhütnamede kişilerin adı ve TC\'si basılır. Kira sözleşmesi yazdırma sonraki adımda gelecek.</p></details>' +
      kontrolHtml();
  }

  function formAc() {
    var sec = secililer();
    if (!sec.length) { Arayuz.toastGoster('Yenilenecek parsel seçili değil.'); return; }
    var oneriler = sec.map(T.oneri);
    var kira = oneriler.filter(function (o) { return o === 'Kira'; }).length;
    var tur = kira === sec.length ? 'Kira' : 'Taahhütname';
    var not = kira && kira < sec.length ? 'Seçilenlerden ' + kira + ' tanesi tek sahipli ve tamamı işleniyor: onlara kira sözleşmesi daha güvenli.'
      : kira ? 'Tek sahipli ve tamamı işlenen parseller: kira sözleşmesi daha güvenli.' : '';
    d.form = { ids: sec.map(function (s) { return s.kadastro_id; }), tur: tur, bas: T.varsayilanBaslangic(d.yil), yilSay: tur === 'Kira' ? 5 : 4, not: not };
    ciz();
  }

  function formOku() {
    var f = d.form;
    f.tur = $('tur').value;
    f.bas = $('bas').value;
    var enCok = f.tur === 'Taahhütname' ? 5 : 10;
    f.yilSay = Math.max(1, Math.min(enCok, Math.round(Number($('yilsay').value) || 1)));
  }

  function yenile(dugme) {
    formOku();
    var f = d.form;
    if (!f.bas) { Arayuz.toastGoster('Başlangıç tarihini gir.'); return; }
    var bitis = T.bitisHesapla(f.bas, f.yilSay);
    Arayuz.onayAc(f.ids.length + ' parselin belgesi ' + (f.tur === 'Kira' ? 'kira sözleşmesi' : 'taahhütname') + ' olarak ' + tarih(f.bas) + '–' +
      tarih(bitis) + ' tarihleriyle yenilensin mi?', function () {
      dugme.disabled = true;
      TarlaVeri.cksBelgeYenile(f.ids, f.tur, f.bas, bitis).then(function (n) {
        Arayuz.toastGoster(n + ' parselin belgesi yenilendi.');
        d.form = null;
        if (d.yenilendi) d.yenilendi(); else yukle(); // beyan da yeni tarihlerle yeniden hazirlanir
      }).catch(function (e) {
        Arayuz.toastGoster('Yenilenemedi: ' + (e && e.message ? e.message : 'internetini kontrol et.'), 'hata');
        dugme.disabled = false;
      });
    });
  }

  function yazdir() {
    var sec = secililer(), o = T.yazdirOzeti(sec, d.yil);
    if (!o.basilan) { Arayuz.toastGoster('Yazdırılacak taahhütname yok: işaretli satırlarda tarihli taahhütname bulunmalı.'); return; }
    var notlar = [];
    if (o.atlanan) notlar.push(o.atlanan + ' işaretli satır basılmayacak (kira, tarihi ya da tapu alanı yok, ya da çok parselli tarlada kısmi parsel).');
    if (!d.ayar || !d.ayar.ciftci) notlar.push('Taahhüt eden çiftçi seçilmemiş: çiftçi bilgileri boş basılır.');
    var bas = function () { d.yazdir(T.taahhutHtml(T.sayfalar(sec), d.ayar), false); };
    if (o.eski) {
      Arayuz.onayAc(o.eski + ' parselin taahhütname dönemi ' + d.yil + ' sezonunu kapsamıyor; önce yenilemen gerekir. ' +
        notlar.join(' ') + ' Yine de eski tarihlerle yazdırılsın mı?', bas);
      return;
    }
    if (notlar.length) Arayuz.toastGoster(notlar.join(' '));
    bas();
  }

  function tikla(e) {
    var h = e.target.closest('[data-th-is]');
    if (!h) return;
    var is = h.getAttribute('data-th-is');
    if (is === 'yenile-ac') formAc();
    else if (is === 'vazgec') { d.form = null; ciz(); }
    else if (is === 'yenile') yenile(h);
    else if (is === 'yazdir') yazdir();
  }

  function degisti(e) {
    var el = e.target;
    if (el.hasAttribute('data-th-sec')) { d.secim[el.value] = el.checked; return; }
    if (d.form && el.getAttribute('data-th')) {
      formOku();
      if (e.type === 'change' && el.getAttribute('data-th') === 'yilsay') el.value = d.form.yilSay;
      if (el.getAttribute('data-th') === 'tur') { ciz(); return; }
      var b = $('bitis');
      if (b) b.textContent = 'Bitiş: ' + (d.form.bas ? tarih(T.bitisHesapla(d.form.bas, d.form.yilSay)) : '—');
    }
  }

  // el: bolumun kutusu; ayar: cksAyarGetir sonucu; yazdirIslev(html, yatay): CksEkran'in yazdirma kutusu;
  // yenilendi: belge yenilenince butun ekrani (beyan dahil) yeniden hazirlar.
  function ac(el, yil, ayar, yazdirIslev, yenilendi) {
    d.yenilendi = yenilendi || null;
    if (yil !== d.yil) { d.secim = {}; d.form = null; }
    d.yil = yil;
    d.ayar = ayar;
    d.yazdir = yazdirIslev;
    kap = el;
    kap.addEventListener('click', tikla);
    kap.addEventListener('change', degisti);
    kap.addEventListener('input', degisti);
    yukle();
  }

  return { ac: ac, secimVarsayilan: secimVarsayilan };
})();
