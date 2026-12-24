// Yonetici: bir ya da birden fazla isi sofor adina "Baslandi" / "Tamamlandi"
// isaretleme formu. Yalniz yonetici modunda, ilk kullanimda yuklenir.

var IsIsaretle = (function () {
  var HATALAR = {
    sofor_gecersiz: 'Şoför listede yok, sayfayı yenile.', tarih_gecersiz: 'Tarih bugünden ileri olamaz.',
    saat_gecersiz: 'Saat şu andan ileri olamaz.', baslamadan_once: 'Bitiş, başlama zamanından önce olamaz.',
    uygun_is_yok: 'Seçili işler zaten işaretli, listeyi yenile.', is_bulunamadi: 'İş bulunamadı, sayfayı yenile.',
    sunucu_yogun: 'Sunucu meşgul, tekrar dene.'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function form() { return document.getElementById('yonetici-form'); }
  function kapat() { form().classList.add('gizli'); form().innerHTML = ''; }
  function bugunStr() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
  }

  // opts: { isler, adlar (tarla adlari), hedef 'Başlandı'|'Tamamlandı', toast(metin, tur), bitti() }
  function ac(opts) {
    var isler = opts.isler;
    var baslik = opts.hedef === 'Başlandı' ? 'Başladı işaretle' : 'Tamamlandı işaretle';
    form().innerHTML = '<div class="td-ust"><button type="button" class="td-geri" data-f="geri" aria-label="Geri"><svg class="ik" aria-hidden="true"><use href="#ik-geri"/></svg></button>' +
      '<div class="td-baslik"><h2>' + baslik + '</h2><div class="td-alt">' +
      (isler.length > 1 ? isler.length + ' iş' : esc(isler[0].is_turu)) + '</div></div></div>' +
      '<div class="td-govde"><section class="td-kart"><div data-f="govde" class="td-bos">Yükleniyor…</div></section>' +
      '<section class="td-kart"><div class="td-alt">' + opts.adlar.map(esc).join(' · ') + '</div></section></div>';
    form().classList.remove('gizli');
    form().scrollTop = 0;
    form().querySelector('[data-f="geri"]').addEventListener('click', kapat);
    Api.get('is_secenekleri').then(function (y) {
      if (!y.ok) throw new Error(y.hata);
      alanlar(opts, y.soforler || [], baslik, y.makineler || []);
    }).catch(function () {
      var g = form().querySelector('[data-f="govde"]');
      if (g) g.textContent = 'Şoför listesi alınamadı, internetini kontrol et.';
    });
  }

  function alanlar(opts, soforler, baslik, makineler) {
    var govde = form().querySelector('[data-f="govde"]');
    if (!govde) return;
    if (!soforler.length) { govde.textContent = 'Aktif şoför yok. Önce Soforler sekmesine şoför ekle.'; return; }
    var bugun = bugunStr();
    // Birden fazla iste yalniz hepsinde ayni olan plan on secim sayilir.
    var planlar = opts.isler.map(function (i) { return (i.planli_makineler || []).slice().sort().join(); });
    var ortakPlan = planlar.every(function (p) { return p === planlar[0]; }) && planlar[0] ? planlar[0].split(',') : [];
    govde.classList.remove('td-bos');
    govde.innerHTML = '<div class="td-izgara td-tek"><label>Şoför<select class="tc-girdi" data-f="sofor">' +
      (soforler.length > 1 ? '<option value="">Seç</option>' : '') +
      soforler.map(function (ad) { return '<option>' + esc(ad) + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="td-izgara"><label>Tarih<input type="date" class="tc-girdi" data-f="tarih" max="' + bugun + '" value="' + bugun + '"></label>' +
      '<label>Saat (isteğe bağlı)<input type="time" class="tc-girdi" data-f="saat"></label></div>' +
      MakineSecim.secimKutulari(makineler, ortakPlan) +
      '<p class="td-alt">Saat boşsa öğlen 12:00 yazılır. Kayıtta "yönetici girdi" olarak görünür.</p>' +
      '<button type="button" class="buton buton-birincil yf-kaydet" data-f="kaydet">' + baslik + '</button>';

    var buton = govde.querySelector('[data-f="kaydet"]');
    // Ayni formdan tekrar deneme ayni islem kimligiyle gider: cift kayit olmaz.
    var islemId = 'isaret-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    buton.addEventListener('click', function () {
      function deger(ad) { return govde.querySelector('[data-f="' + ad + '"]').value; }
      if (!deger('sofor')) { opts.toast('Şoförü seç.', 'hata'); return; }
      if (!deger('tarih')) { opts.toast('Tarihi seç.', 'hata'); return; }
      buton.disabled = true;
      var secim = {};
      govde.querySelectorAll('[data-makine]').forEach(function (k) { if (k.value) secim[k.getAttribute('data-makine')] = k.value; });
      Api.post('is_isaretle', {
        traktor_id: secim.traktor_id || '', ekipman_id: secim.ekipman_id || '',
        is_idler: opts.isler.map(function (i) { return i.is_id; }),
        durum: opts.hedef, sofor: deger('sofor'), tarih: deger('tarih'), saat: deger('saat').slice(0, 5),
        istemci_islem_id: islemId
      }).then(function (y) {
        if (!y.ok) {
          buton.disabled = false;
          opts.toast(HATALAR[y.hata] || 'Kaydedilemedi. İnternetini kontrol edip tekrar dene.', 'hata');
          return;
        }
        kapat();
        opts.toast((y.adet ? y.adet + ' iş işaretlendi' : 'İşaretlendi') +
          (y.atlanan ? ' · ' + y.atlanan + ' iş değişmedi' : '') + '.', 'bilgi');
        opts.bitti();
      }).catch(function () {
        buton.disabled = false;
        opts.toast('Bağlantı yok, işaretlenmedi.', 'hata');
      });
    });
  }

  return { ac: ac, kapat: kapat };
})();
