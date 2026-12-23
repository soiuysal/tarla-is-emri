const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');

function ciz(girdiler) {
  const el = { classList: { remove() {} }, querySelector: () => null, querySelectorAll: () => [] };
  const Arayuz = { dozStr: (n) => String(Math.round(n * 1000) / 1000).replace('.', ',') };
  const ctx = vm.createContext({ Arayuz });
  vm.runInContext(fs.readFileSync('web/js/tarlalar/tarla-detay-isler.js', 'utf8'), ctx);
  const B = { bolum: () => el, esc: String, sayi: Arayuz.dozStr };
  ctx.TarlaDetayIsler.kur(B).islerCiz([{ is_id: 'I1', is_turu: 'İlaçlama', durum: 'Tamamlandı', girdiler }]);
  return el.innerHTML;
}

test('girdi satiri toplam miktar ve dekar basi dozu gosterir', () => {
  assert.match(ciz([{ ad: 'Enforcer', doz: 0.3, birim: 'L', toplam: 4 }]), /Enforcer 4 L \(0,3 L\/da\)/);
});

test('dozu olmayan girdide yalniz ad yazar', () => {
  const html = ciz([{ ad: 'Enforcer', doz: '', birim: 'L', toplam: '' }]);
  assert.match(html, />Enforcer</);
  assert.doesNotMatch(html, /\/da/);
});
