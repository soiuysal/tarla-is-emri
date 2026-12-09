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
      token: Oturum.token()
    };
    liste.push(kayit);
    yaz(liste);
    gonder();
    return kayit;
  }

  function sayisi() { return oku().length; }

  function dinle(fn) { dinleyiciler.push(fn); }

  function sonucDinle(fn) { sonucDinleyicisi = fn; }

  function gonder() {
    if (gonderiliyor) return;
    var liste = oku();
    if (!liste.length) return;
    gonderiliyor = true;

    var ilk = liste[0];
    Api.post(ilk.eylem, ilk.params, ilk.token).then(function (yanit) {
      // Sunucuya ulasildi: basarili olsun ya da is mantigi hatasi olsun
      // (yetkisiz, is_bulunamadi vb.) kayit kuyruktan cikar; sadece agdaki
      // (fetch reddi) bir hata kaydi kuyrukta birakir.
      var guncelListe = oku();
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
