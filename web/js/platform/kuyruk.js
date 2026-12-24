// Giden istek kuyrugu: her POST once localStorage'a yazilir, ekran
// iyimser olarak hemen guncellenir, sonra gonderilir. Basarisiz olursa
// 15 saniyede bir ve 'online' olayinda yeniden denenir (CLAUDE.md bolum 11).
// Ayni istemci_islem_id tekrar gonderilirse sunucu islemi tekrarlamaz.

var Kuyruk = (function () {
  var ANAHTAR = 'tarla_kuyruk';
  var gonderiliyor = false;
  var dinleyiciler = [];
  var sonucDinleyicisi = null;

  function oku() {
    try {
      var ham = localStorage.getItem(ANAHTAR);
      return ham ? JSON.parse(ham) : [];
    } catch (err) {
      return [];
    }
  }

  function yaz(liste) {
    try { localStorage.setItem(ANAHTAR, JSON.stringify(liste)); } catch (err) { /* yoksay */ }
    dinleyiciler.forEach(function (fn) { fn(liste.length); });
  }

  function uuid() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    return 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2);
  }

  function ekle(eylem, params) {
    var liste = oku();
    var kayit = {
      id: uuid(),
      eylem: eylem,
      // istemci_zamani: sofor dokundugu an; cevrimdisi gonderimde sunucuya
      // ulasma zamani degil, gercek zaman kaydedilsin.
      params: Object.assign({}, params, { istemci_islem_id: uuid(), istemci_zamani: Date.now() }),
      // token: islemi yapan kisi; paylasilan cihazda kullanici degisse de
      // islem onu ekleyene yazilir.
      token: Oturum.token(),
      cift: Oturum.cift()
    };
    liste.push(kayit);
    yaz(liste);
    gonder();
    return kayit;
  }

  function sayisi() { return oku().length; }

  function dinle(fn) { dinleyiciler.push(fn); }

  function sonucDinle(fn) { sonucDinleyicisi = fn; }

  // Gecici sunucu yanitinda kayit kuyrukta kalir. Kilit mesgulse sunucu bir
  // sey yazmamistir: hep yeniden denenir. Sunucu hatasi kalici da olabilir:
  // kuyrugu sonsuza kadar tikamasin diye sinirli.
  var HATA_DENEME_SINIRI = 8;

  function tekrarDenenecek(kayit, yanit) {
    if (!yanit || yanit.ok) return false;
    if (yanit.hata === 'sunucu_yogun') return true;
    return yanit.hata === 'sunucu_hatasi' && (kayit.deneme || 0) + 1 < HATA_DENEME_SINIRI;
  }

  function gonder() {
    if (gonderiliyor) return;
    var liste = oku();
    if (!liste.length) return;
    gonderiliyor = true;

    var ilk = liste[0];
    Api.post(ilk.eylem, ilk.params, ilk.token, ilk.cift || '').then(function (yanit) {
      // Basari ve is mantigi hatasi (yetkisiz, is_bulunamadi vb.) kaydi
      // kuyruktan cikarir; ag hatasi ve gecici sunucu yaniti birakir.
      var guncelListe = oku();
      if (tekrarDenenecek(ilk, yanit)) {
        var ilkKez = !ilk.deneme;
        guncelListe[0].deneme = (ilk.deneme || 0) + 1;
        yaz(guncelListe);
        if (ilkKez && sonucDinleyicisi) sonucDinleyicisi(ilk, yanit);
        gonderiliyor = false;
        return; // 15 sn sonra ya da internet donunce yeniden denenir
      }
      if (yanit && yanit.hata === 'sunucu_hatasi') yanit = { ok: false, hata: 'gonderilemedi' };
      guncelListe.shift();
      yaz(guncelListe);
      if (sonucDinleyicisi) sonucDinleyicisi(ilk, yanit);
      gonderiliyor = false;
      if (guncelListe.length) gonder();
    }).catch(function () {
      gonderiliyor = false;
    });
  }

  setInterval(gonder, 15000);
  window.addEventListener('online', gonder);

  return { ekle: ekle, sayisi: sayisi, dinle: dinle, sonucDinle: sonucDinle, gonderHemen: gonder, uuid: uuid };
})();
