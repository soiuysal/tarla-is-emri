// rapor/halka.js: dilimin uzerine gelince aciklama satiri, satirin uzerine gelince dilim vurgulanir. Kucuk sahte DOM ile.
import { test } from 'node:test';
import assert from 'node:assert/strict';

class SahteDugum {
  constructor() { this.cocuklar = []; }
  append(...liste) { for (const c of liste) this.cocuklar.push(c); }
}
class SahteMetin extends SahteDugum { constructor(t) { super(); this.metin = t; } }
class SahteOge extends SahteDugum {
  constructor(etiket) {
    super(); this.etiket = etiket; this.ozellikler = {}; this.dinleyiciler = {}; this.siniflar = new Set();
    const s = this.siniflar;
    this.classList = { add: (...a) => a.forEach((x) => s.add(x)), remove: (...a) => a.forEach((x) => s.delete(x)), contains: (x) => s.has(x),
      toggle: (x, acik) => { if (acik === undefined ? !s.has(x) : acik) s.add(x); else s.delete(x); } };
  }
  set className(v) { this.siniflar.clear(); for (const x of String(v).split(/\s+/).filter(Boolean)) this.siniflar.add(x); }
  get className() { return [...this.siniflar].join(' '); }
  setAttribute(k, v) { this.ozellikler[k] = v; if (k === 'class') this.className = v; }
  addEventListener(ad, f) { (this.dinleyiciler[ad] ||= []).push(f); }
  tetikle(ad) { for (const f of this.dinleyiciler[ad] || []) f({ type: ad }); }
}
globalThis.Node = SahteDugum;
globalThis.document = { createElement: (e) => new SahteOge(e), createElementNS: (_, e) => new SahteOge(e), createTextNode: (t) => new SahteMetin(t) };
const { halkaCiz } = await import('../../../web/js/finans/rapor/halka.js');

const bul = (k, f, liste = []) => { if (k instanceof SahteOge) { if (f(k)) liste.push(k); k.cocuklar.forEach((c) => bul(c, f, liste)); } return liste; };
const DILIMLER = [{ ad: 'Gübre', tutar: 600, yuzde: 60 }, { ad: 'Tohum', tutar: 300, yuzde: 30 }, { ad: 'Diğer', tutar: 100, yuzde: 10 }];
const kur = () => {
  const kutu = halkaCiz(DILIMLER, () => {});
  return { kutu, dilimler: bul(kutu, (o) => o.siniflar.has('halka-dilim')), satirlar: bul(kutu, (o) => o.siniflar.has('halka-satir')) };
};
const vurgulular = (liste) => liste.map((o) => o.siniflar.has('vurgulu'));

test('dilimin uzerine gelince ayni sirali aciklama satiri vurgulanir, ayrilinca kalkar', () => {
  const { kutu, dilimler, satirlar } = kur();
  assert.equal(dilimler.length, 3); assert.equal(satirlar.length, 3);
  dilimler[1].tetikle('mouseenter');
  assert.deepEqual(vurgulular(satirlar), [false, true, false]);
  assert.deepEqual(vurgulular(dilimler), [false, true, false]);
  assert.ok(kutu.siniflar.has('vurgu-var'));
  dilimler[1].tetikle('mouseleave');
  assert.deepEqual(vurgulular(satirlar), [false, false, false]);
  assert.ok(!kutu.siniflar.has('vurgu-var'));
});

test('aciklama satirinin uzerine gelince ya da odaklaninca dilim vurgulanir', () => {
  const { dilimler, satirlar } = kur();
  satirlar[2].tetikle('mouseenter');
  assert.deepEqual(vurgulular(dilimler), [false, false, true]);
  satirlar[2].tetikle('mouseleave');
  satirlar[0].tetikle('focus');
  assert.deepEqual(vurgulular(dilimler), [true, false, false]);
  satirlar[0].tetikle('blur');
  assert.deepEqual(vurgulular(dilimler), [false, false, false]);
});
