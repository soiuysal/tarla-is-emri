import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gelirTaslagi, gelirDogrula, acikAlacakToplami, DESTEK_ONERILERI } from '../../../web/js/finans/defter/gelir-hesap.js';

const TEMEL = { tur: 'destek', alt_tur: ' Fark ödemesi ', sezon_id: 1, tarih: '2027-03-01', tutar: 500, yontem: 'havale' };

test('taslak: bosluk kirpilir, bos kisi null', () => {
  const t = gelirTaslagi(TEMEL);
  assert.equal(t.alt_tur, 'Fark ödemesi');
  assert.equal(t.muhatap_id, null);
  assert.equal(t.aciklama, null);
  assert.deepEqual(gelirDogrula(t), []);
  assert.equal(DESTEK_ONERILERI.length, 4);
});

test('dogrula: eksikler Turkce ileti verir', () => {
  assert.deepEqual(gelirDogrula(gelirTaslagi({ tur: 'destek' })),
    ['Hangi destek olduğunu yaz.', 'Hangi sezonun olduğunu seç.', 'Tarihi seç.', 'Tutar sıfırdan büyük olmalı.', 'Paranın nereye geldiğini seç.']);
  assert.ok(gelirDogrula(gelirTaslagi({ ...TEMEL, tur: 'diger', alt_tur: '' })).includes('Ne için geldiğini yaz.'));
  assert.ok(gelirDogrula(gelirTaslagi({ ...TEMEL, tutar: 0 })).includes('Tutar sıfırdan büyük olmalı.'));
  assert.ok(gelirDogrula(gelirTaslagi({ ...TEMEL, yontem: 'senet' })).length === 1);
});

test('acikAlacakToplami: yalniz o kisinin acik TL alacaklari', () => {
  const y = [
    { yon: 'alacak', muhatap_id: 1, kalan: 100.1, birim: 'TL' }, { yon: 'alacak', muhatap_id: 1, kalan: 50.2 },
    { yon: 'borc', muhatap_id: 1, kalan: 999 }, { yon: 'alacak', muhatap_id: 2, kalan: 7 }, { yon: 'alacak', muhatap_id: 1, kalan: 5, birim: 'kg' },
  ];
  assert.equal(acikAlacakToplami(y, 1), 150.3);
  assert.equal(acikAlacakToplami(y, null), 0);
  assert.equal(acikAlacakToplami(null, 1), 0);
});
