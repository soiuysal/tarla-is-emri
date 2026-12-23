import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PANELLER, panelBul, ustEkranSec, geriHedefi } from '../../../web/js/finans/ortak/gezinti.js';

test('paneller: sira, ad ve not tasarimdaki gibi', () => {
  assert.deepEqual(PANELLER.map((p) => [p.ad, p.not]), [
    ['Harcama', 'Alımlar ve fiyat geçmişi'],
    ['Gelir', 'Satışlar ve destekler'],
    ['Kira', 'Sözleşmeler ve ödemeler'],
    ['Stok', 'Depoda ne var'],
    ['Kredi', 'Krediler ve taksitler'],
    ['Borç-alacak', 'Kime borç, kimden alacak'],
    ['Kâr-zarar', 'Ürün başına maliyet'],
  ]);
  for (const p of PANELLER) {
    assert.equal(p.kod, p.ekranlar[0].kod, `${p.ad}: kod ilk ekran olmali`);
    assert.equal(p.ikon, 'ik-' + p.kod);
  }
});

test('paneller: her ekran tam bir panelde, ikili paneller dogru sirada', () => {
  const hepsi = PANELLER.flatMap((p) => p.ekranlar.map((e) => e.kod));
  assert.deepEqual([...hepsi].sort(), ['cari', 'envanter', 'gelirler', 'harcama', 'kalemler', 'kira', 'krediler', 'maliyet', 'nakit', 'satislar']);
  assert.deepEqual(panelBul('harcama').ekranlar.map((e) => e.ad), ['Harcamalar', 'Kalemler']);
  assert.deepEqual(panelBul('gelirler').ekranlar.map((e) => e.ad), ['Satışlar', 'Gelirler']);
  assert.deepEqual(panelBul('nakit').ekranlar.map((e) => e.ad), ['Cari', 'Nakit']);
});

test('panelBul: ekranin paneli, panel disi null', () => {
  assert.equal(panelBul('kalemler').ad, 'Harcama');
  assert.equal(panelBul('ana'), null);
  assert.equal(panelBul('paneller'), null);
  assert.equal(panelBul('yok'), null);
});

test('ustEkranSec: Ozetten gelince Ozet, panel icinde gecince korunur, yoksa Paneller', () => {
  assert.equal(ustEkranSec('harcama', 'ana', null), 'ana');
  assert.equal(ustEkranSec('kalemler', 'harcama', 'ana'), 'ana');
  assert.equal(ustEkranSec('harcama', 'kalemler', 'paneller'), 'paneller');
  assert.equal(ustEkranSec('harcama', null, null), 'paneller');
  assert.equal(ustEkranSec('kira', 'paneller', null), 'paneller');
  assert.equal(ustEkranSec('kira', 'harcama', 'ana'), 'paneller');
  assert.equal(ustEkranSec('paneller', 'kira', 'paneller'), null);
  assert.equal(ustEkranSec('ana', 'kira', 'paneller'), null);
});

test('geriHedefi: bir ust ekran, yalniz Ozet finanstan cikar', () => {
  assert.deepEqual(geriHedefi('ana', null), { href: 'index.html', ad: 'Fieldmate ana ekranına dön' });
  assert.deepEqual(geriHedefi('paneller', null), { href: '#ana', ad: 'Özet ekranına dön' });
  assert.deepEqual(geriHedefi('kira', 'paneller'), { href: '#paneller', ad: 'Paneller ekranına dön' });
  assert.deepEqual(geriHedefi('cari', 'ana'), { href: '#ana', ad: 'Özet ekranına dön' });
  assert.deepEqual(geriHedefi('cari', null), { href: '#paneller', ad: 'Paneller ekranına dön' });
});
