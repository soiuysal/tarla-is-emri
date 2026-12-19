// ortak/ui.js: el() cocuk duzlestirme ve acik katmanlarin (alt sayfa, iletisim) kapatilmasi. Kucuk sahte DOM ile.
import { test } from 'node:test';
import assert from 'node:assert/strict';

class SahteDugum {
  constructor() { this.cocuklar = []; this.ebeveyn = null; }
  append(...liste) { for (const c of liste) { c.ebeveyn = this; this.cocuklar.push(c); } }
  remove() { if (this.ebeveyn) this.ebeveyn.cocuklar = this.ebeveyn.cocuklar.filter((c) => c !== this); this.ebeveyn = null; }
}
class SahteMetin extends SahteDugum { constructor(t) { super(); this.metin = t; } get textContent() { return this.metin; } }
class SahteOge extends SahteDugum {
  constructor(etiket) { super(); this.etiket = etiket; this.ozellikler = {}; this.dinleyiciler = {}; this.classList = { add() {}, remove() {} }; }
  setAttribute(k, v) { this.ozellikler[k] = v; }
  addEventListener(ad, f) { this.dinleyiciler[ad] = f; }
  get textContent() { return this.cocuklar.map((c) => c.textContent).join(''); }
}
globalThis.Node = SahteDugum;
globalThis.document = { createElement: (e) => new SahteOge(e), createTextNode: (t) => new SahteMetin(t), body: new SahteOge('body') };
const { el, iletisim, onayIste, katmanAc, acikKatmanlariKapat } = await import('../../../web/js/finans/ortak/ui.js');

test('el: ic ice diziler ve null/false cocuklar duzlenir ("[object ...]" yazilmaz)', () => {
  const kok = el('section', {}, el('h2', {}, 'Başlık'), [[el('h3', {}, 'Bu hafta'), el('ul', {}, [el('li', {}, 'a'), [null, el('li', {}, 'b')]])], [null, false]], 'son');
  assert.deepEqual(kok.cocuklar.map((c) => c.etiket ?? 'metin'), ['h2', 'h3', 'ul', 'metin']);
  assert.equal(kok.textContent, 'BaşlıkBu haftaabson');
  assert.ok(!kok.textContent.includes('[object'));
});

test('acikKatmanlariKapat: alt sayfa ve iletisim kapanir; kapat bir kez calisir', () => {
  let kapandi = 0;
  const arka = el('div', { class: 'kaydet-arka' });
  const kapat = katmanAc(arka, () => { kapandi += 1; });
  iletisim('Başlık', el('p', {}, 'x'), [{ ad: 'Kapat' }]);
  assert.equal(document.body.cocuklar.length, 2);
  acikKatmanlariKapat();
  assert.equal(document.body.cocuklar.length, 0);
  kapat();
  assert.equal(kapandi, 1);
});

test('onayIste: rota degisimiyle kapanirsa Vazgec (false) sayilir', async () => {
  const cevap = onayIste('Silinsin mi?');
  acikKatmanlariKapat();
  assert.equal(await cevap, false);
});
