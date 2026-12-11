// Saat sorusu is surerken de sorulur (docs/features/12-machinery.md 12.5):
// Basladim, Yarim kaldi ve Tamamlandi eylemi kuyruga girdikten sonra.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

// Her cagrisi ve alani yine kendisi olan sahte nesne; verilenler gercek kalir.
function sahte(alanlar) {
  const hedef = function () {};
  const p = new Proxy(hedef, {
    get: (_, k) => {
      if (alanlar && k in alanlar) return alanlar[k];
      if (k === 'then') return undefined;
      if (k === Symbol.toPrimitive) return () => '';
      return p;
    },
    apply: () => p
  });
  return p;
}

// Soforun ekranini onbellekteki tek isle acar; karttaki eylemleri dondurur.
function uygulamaAc() {
  const olaylar = [];
  let tikla, eylemler;
  const is = { is_id: 'IE-1', tarla_id: 'T1', durum: 'Yapılacak', planli_makineler: ['M001'] };
  const onbellek = {
    tarlalar: { veri: { tarlalar: [{ tarla_id: 'T1' }] }, zaman: 0 },
    durum: { veri: { is_emirleri: [is], makineler: [], kullanici_adi: 'A' }, zaman: 0 }
  };
  const ctx = vm.createContext({
    console,
    setTimeout: () => 0,
    setInterval: () => 0,
    clearInterval: () => {},
    navigator: sahte(),
    window: sahte(),
    document: sahte({ addEventListener: () => {} }),
    Oturum: sahte({ girisBekliyorMu: () => false, gecerliMi: () => true, mod: () => 'sofor' }),
    Depo: sahte({ oku: (k) => onbellek[k] }),
    Harita: sahte({ ciz: (_a, _b, f) => { tikla = f; } }),
    Arayuz: sahte({
      kartGoster: (k) => { eylemler = k.eylemler; },
      onayAc: (_m, f) => f(),
      yarimModalAc: (f) => f(50, ''),
      istanbulDamgasi: () => '2026-12-11 10:00:00',
      istanbulMs: () => 0,
      bugunIstanbul: () => '2026-12-11'
    }),
    MakineSecim: sahte({
      baslarken: () => ({ gruplar: [], secim: { traktor_id: 'M001' } }),
      saatIste: (i, _m, _bugun, gonder) => {
        olaylar.push(['saatIste', i.makinem.traktor_id]);
        gonder({ makine_id: 'M001', saat: '100' });
      }
    }),
    Kuyruk: sahte({ ekle: (eylem) => { olaylar.push(['kuyruk', eylem]); } }),
    HaritaTarlalarim: sahte(), Konum: sahte(), SoforAyarlar: sahte(), SoforGiris: sahte(),
    Api: sahte({ get: () => new Promise(() => {}) }), HavaWidget: sahte(), HavaGetir: sahte(), Olcum: sahte(), TarlaCiz: sahte()
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'app.js'), 'utf8'), ctx);
  vm.runInContext('Uygulama.baslat()', ctx);
  tikla('T1');
  return { eylemler, olaylar };
}

['basla', 'yarimAc', 'tamamla'].forEach((ad) => {
  const kuyrukAdi = ad === 'yarimAc' ? 'yarim' : ad;
  test(kuyrukAdi + ': is kuyruga girdikten sonra traktor saati sorulur', () => {
    const u = uygulamaAc();
    u.eylemler[ad]('IE-1');
    assert.deepStrictEqual(u.olaylar, [['kuyruk', kuyrukAdi], ['saatIste', 'M001'], ['kuyruk', 'saat_gir']]);
  });
});
