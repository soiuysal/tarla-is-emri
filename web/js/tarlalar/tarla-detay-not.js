// Tarla detayi: yalniz yoneticinin gordugu ic not ve "Haritadan gizle" (03-fields.md). Kayit
// veritabanindayken gorunur; daha once ikisi de Sheet'te elle duzenlenirdi.

var TarlaDetayNot = {
  kur: function (B) {
    function yeni(etiket, sinif, metin) {
      var o = document.createElement(etiket);
      if (sinif) o.className = sinif;
      if (metin) o.textContent = metin;
      return o;
    }

    function notCiz() {
      var el = B.bolum('not');
      if (!Api.kayitVt()) return;
      var ctx = B.ctx;
      var tarlaId = ctx.tarla.tarla_id;
      Api.get('listeler').then(function (y) {
        if (B.ctx !== ctx) return;
        if (!y.ok) throw new Error('yanit');
        var kayit = y.tarla_ekleri.filter(function (t) { return t.tarla_id === tarlaId; })[0];
        el.classList.remove('gizli');
        el.appendChild(yeni('h3', '', 'İç not'));
        el.appendChild(yeni('p', 'td-alt', 'Yalnız sen görürsün, şoförler görmez.'));
        var alan = yeni('textarea', 'tc-girdi');
        alan.rows = 3;
        alan.maxLength = 500;
        alan.value = kayit ? kayit.ic_not : '';
        alan.setAttribute('aria-label', 'İç not');
        el.appendChild(alan);

        function gonder(buton, params, bitince) {
          buton.disabled = true;
          Api.post('tarla_ek', Object.assign({ istemci_islem_id: Kuyruk.uuid(), tarla_id: tarlaId }, params)).then(function (s) {
            buton.disabled = false;
            if (!s.ok) throw new Error('yanit');
            bitince();
          }).catch(function () {
            buton.disabled = false;
            ctx.secenek.toast('Kaydedilemedi. İnternetini kontrol edip tekrar dene.', 'hata');
          });
        }

        var kaydet = yeni('button', 'buton buton-birincil', 'Notu kaydet');
        kaydet.type = 'button';
        kaydet.addEventListener('click', function () {
          gonder(kaydet, { ic_not: alan.value.trim() }, function () { ctx.secenek.toast('Not kaydedildi.', 'bilgi'); });
        });
        var dugmeler = yeni('div', 'ayar-liste');
        el.appendChild(dugmeler);
        dugmeler.appendChild(kaydet);

        var gizle = yeni('button', 'buton buton-ikincil', 'Haritadan gizle');
        gizle.type = 'button';
        gizle.addEventListener('click', function () {
          Arayuz.onayAc(ctx.tarla.ad + ' haritadan ve şoförlerin listesinden gizlensin mi? Kayıtları silinmez; "Ayarlar ve listeler" ekranından geri açabilirsin.', function () {
            gonder(gizle, { aktif: 'Hayır' }, function () {
              ctx.secenek.toast(ctx.tarla.ad + ' haritadan gizlendi.', 'bilgi');
              if (B.ctx === ctx) B.kapat();
              ctx.secenek.tarlaDegisti(tarlaId);
            });
          });
        });
        dugmeler.appendChild(gizle);
      }).catch(function () { /* bolum bos kalir; tarla yeniden acilinca denenir */ });
    }

    return { notCiz: notCiz };
  }
};
