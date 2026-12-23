import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gelirTaslagi, gelirDogrula, acikAlacakToplami, DESTEKLER, DIGER_DESTEK, destekSecimi, sezonSecenekleri } from '../../../web/js/finans/defter/gelir-hesap.js';

const TEMEL = { tur: 'destek', alt_tur: ' Fark ödemesi ', sezon_id: 1, tarih: '2027-03-01', tutar: 500, yontem: 'havale' };

test('taslak: bosluk kirpilir, bos kisi null', () => {
  const t = gelirTaslagi(TEMEL);
  assert.equal(t.alt_tur, 'Fark ödemesi');
  assert.equal(t.muhatap_id, null);
  assert.equal(t.aciklama, null);
  assert.deepEqual(gelirDogrula(t), []);
});

test('dogrula: eksikler Turkce ileti verir', () => {
  assert.deepEqual(gelirDogrula(gelirTaslagi({ tur: 'destek' })),
    ['Hangi destek olduğunu seç ya da yaz.', 'Hangi sezonun olduğunu seç.', 'Tarihi seç.', 'Tutar sıfırdan büyük olmalı.', 'Paranın nereye geldiğini seç.']);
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

test('destek listesi: Bakanligin bitkisel uretim destekleri, tekrarsiz; Diger ayri', () => {
  assert.deepEqual(DESTEKLER, ['Temel destek', 'Planlı üretim desteği', 'Sertifikalı tohum kullanım desteği', 'Sertifikalı fidan kullanım desteği',
    'Organik tarım desteği', 'İyi tarım uygulamaları desteği', 'Katı organik-organomineral gübre desteği', 'Biyolojik ve biyoteknik mücadele desteği']);
  assert.ok(!DESTEKLER.includes(DIGER_DESTEK));
});

test('destekSecimi: listedeki ad secilir, listede olmayan eski kayit Diger ve metniyle acilir, yeni kayit bos', () => {
  assert.deepEqual(destekSecimi('Temel destek'), { secim: 'Temel destek', metin: '' });
  assert.deepEqual(destekSecimi('Mazot-gübre desteği'), { secim: DIGER_DESTEK, metin: 'Mazot-gübre desteği' });
  assert.deepEqual(destekSecimi(null), { secim: '', metin: '' });
});

test('sezonSecenekleri: kayitli sezonlar ve bugunden iki onceki sezon, yeniden eskiye', () => {
  const s = [{ id: 1, ad: '2026-2027', baslangic: '2026-09-01', bitis: '2027-08-31' }];
  assert.deepEqual(sezonSecenekleri(s, '2026-12-23'), [
    { deger: '1', ad: '2026-2027', baslangic: '2026-09-01' },
    { deger: 'yeni:2025-09-01', ad: '2025-2026', baslangic: '2025-09-01' },
    { deger: 'yeni:2024-09-01', ad: '2024-2025', baslangic: '2024-09-01' }]);
  assert.deepEqual(sezonSecenekleri(s, '2027-08-31').map((x) => x.ad), ['2026-2027', '2025-2026', '2024-2025']);
  const iki = [...s, { id: 7, ad: '2025-2026', baslangic: '2025-09-01', bitis: '2026-08-31' }, { id: 9, ad: '2020-2021', baslangic: '2020-09-01', bitis: '2021-08-31' }];
  assert.deepEqual(sezonSecenekleri(iki, '2026-12-23').map((x) => x.deger), ['1', '7', 'yeni:2024-09-01', '9']);
});
