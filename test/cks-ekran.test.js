// CKS ekrani: satirlarin bolumlere ayrilmasi (docs/features/14-cks.md).
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const baglam = vm.createContext({});
for (const f of ['cks-cikti.js', 'cks-ekran.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'cks', f), 'utf8'), baglam);
}
const E = vm.runInContext('CksEkran', baglam);

test('bolumler: beyan listesi eklenecekleri de icerir; uyarili beyan satiri Kontrol et listesinde', () => {
  const b = E.bolumler([
    { durum: 'beyan', ada: '1', parsel: '1', onceki_yil: null },
    { durum: 'ekle', ada: '1', parsel: '2', onceki_yil: 2027, uyari: 'ÇKS ürün adı yok: Arpa.' },
    { durum: 'cikar', ada: '9', parsel: '1', onceki_yil: 2027 },
    { durum: 'girmez', ada: '1', parsel: '3', uyari: 'Mera: beyana girmez.', onceki_yil: 2027 }
  ]);
  assert.deepStrictEqual(Array.from(b.beyan, (s) => s.parsel), ['1', '2']);
  assert.strictEqual(b.ekle.length, 1);
  assert.strictEqual(b.cikar.length, 1);
  assert.strictEqual(b.girmez.length, 1);
  assert.deepStrictEqual(Array.from(b.uyarilar, (s) => s.parsel), ['2']);
  assert.strictEqual(b.oncekiYil, 2027);
});

test('bolumler: onceki beyan yoksa oncekiYil bos', () => {
  assert.strictEqual(E.bolumler([{ durum: 'beyan', onceki_yil: null }]).oncekiYil, null);
});

test('taahhutname bolumu: yalniz yenilenmeli ve belgesi olmayan parseller baslangicta isaretli', () => {
  const b = vm.createContext({});
  for (const f of ['cks-cikti.js', 'cks-taahhut.js', 'cks-taahhut-ekran.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'js', 'cks', f), 'utf8'), b);
  }
  const TE = vm.runInContext('CksTaahhutEkran', b);
  const s = (id, bas, bit) => ({ kadastro_id: id, sozlesme_baslangic: bas, sozlesme_bitis: bit });
  assert.deepStrictEqual(Array.from(TE.secimVarsayilan([
    s(1, '2026-10-01', '2030-09-30'), s(2, '2023-10-01', '2028-08-30'), s(3, null, null)
  ], 2028)), [2, 3]);
});
