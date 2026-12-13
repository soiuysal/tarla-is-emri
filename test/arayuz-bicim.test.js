// Ekranda gorunen bicimler: doz, tarih, gecen sure, hata mesaji.
// Calistirma: node --test "test/*.test.js"
const test = require('node:test');
const assert = require('node:assert');
const Arayuz = require('../web/js/arayuz/arayuz.js');

test('dozStr: ilac dozu yuvarlanmaz (0,28 L/da, 0,3 olmaz)', () => {
  assert.strictEqual(Arayuz.dozStr(0.28), '0,28');
  assert.strictEqual(Arayuz.dozStr('0.125'), '0,125');
  assert.strictEqual(Arayuz.dozStr(15), '15');
});

test('dozStr: kayan nokta artigi ve bos deger', () => {
  assert.strictEqual(Arayuz.dozStr(0.1 + 0.2), '0,3');
  assert.strictEqual(Arayuz.dozStr(''), '');
  assert.strictEqual(Arayuz.dozStr(null), '');
});

test('tarihStr: "9 Ara" bicimi, baska yilsa yil da yazar', () => {
  assert.strictEqual(Arayuz.tarihStr('2026-12-09', 2026), '9 Ara');
  assert.strictEqual(Arayuz.tarihStr('2027-03-01', 2026), '1 Mar 2027');
  assert.strictEqual(Arayuz.tarihStr('', 2026), '');
});

test('gecenSureStr: dakika, saat, gun', () => {
  assert.strictEqual(Arayuz.gecenSureStr(0), 'az önce');
  assert.strictEqual(Arayuz.gecenSureStr(5), '5 dk önce');
  assert.strictEqual(Arayuz.gecenSureStr(572), '9 sa önce');
  assert.strictEqual(Arayuz.gecenSureStr(3000), '2 gün önce');
});

test('havaStr: tamamlanma havasi tek okunur satir; eksik alan atlanir', () => {
  assert.strictEqual(Arayuz.havaStr({ durum: 'Parçalı bulutlu', sicaklik_c: 18.4, ruzgar_kmh: 13, ruzgar_yonu: 'KB',
    hamle_kmh: 25, yagis_mm: 0, nem_yuzde: 62 }), 'Parçalı bulutlu · 18,4 °C · rüzgar 13 km/sa kuzeybatıdan, ani esinti 25 km/sa · yağış yok · nem %62');
  assert.strictEqual(Arayuz.havaStr({ durum: 'Yağmurlu', sicaklik_c: -2, ruzgar_kmh: 0, ruzgar_yonu: '', hamle_kmh: '', yagis_mm: 1.2, nem_yuzde: '' }),
    'Yağmurlu · -2 °C · rüzgar 0 km/sa · yağış 1,2 mm');
  assert.strictEqual(Arayuz.havaStr(null), '');
  assert.strictEqual(Arayuz.havaStr({ durum: '' }), '');
});

function toastMetni(hata) {
  const el = { textContent: '', className: '', classList: { add() {}, remove() {} } };
  global.document = { getElementById: () => el };
  Arayuz.kuyrukSonucBildir({}, { ok: false, hata: hata });
  delete global.document;
  return el.textContent;
}

test('hata mesajlari Turkce karakterli', () => {
  assert.strictEqual(toastMetni('sure_gecti'), 'Geri alma süresi (30 dakika) geçti.');
  assert.strictEqual(toastMetni('sunucu_yogun'), 'Sunucu şu an yoğun, birazdan tekrar denenecek.');
});

function sahteDom() {
  const els = {};
  global.document = {
    getElementById: (id) => (els[id] = els[id] || { textContent: '', classList: { add() {}, remove() {} } })
  };
  return els;
}

test('onayAc: Onayla yalniz onay, kapatma yalniz iptal cagirir', () => {
  const els = sahteDom();
  let onay = 0, iptal = 0;
  Arayuz.onayAc('Silinsin mi?', () => onay++, () => iptal++);
  els['onay-onayla'].onclick();
  assert.deepStrictEqual([onay, iptal], [1, 0]);

  Arayuz.onayAc('Silinsin mi?', () => onay++, () => iptal++);
  Arayuz.onayModalKapat(); // Vazgec ya da arka plana dokunma
  Arayuz.onayModalKapat();
  assert.deepStrictEqual([onay, iptal], [1, 1]);
  delete global.document;
});

// Cihaz nerede olursa olsun (Munih) saatler ciftligin saatidir.
test('istanbulDamgasi / istanbulMs: cihazin saat diliminden bagimsiz', () => {
  const ms = Date.UTC(2026, 11, 10, 13, 27, 15);
  assert.strictEqual(Arayuz.istanbulDamgasi(ms), '2026-12-10T16:27:15');
  assert.strictEqual(Arayuz.istanbulMs('2026-12-10T16:27:15'), ms);
  assert.ok(isNaN(Arayuz.istanbulMs('')));
});
