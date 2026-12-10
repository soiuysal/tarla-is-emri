-- Fieldmate, gocu 014: hissedarin m2 payi ve 'hissedar' kisi turu.
-- 'hissedar' kisiler alim/satis secicilerinde listelenmez.

alter table tarla_hissedarlari
  add column hisse_m2 numeric(12, 2) check (hisse_m2 is null or hisse_m2 >= 0);

alter table muhataplar drop constraint muhataplar_tur_check;
alter table muhataplar add constraint muhataplar_tur_check
  check (tur in ('tedarikci', 'mal_sahibi', 'sofor', 'isci', 'kurum', 'diger', 'alici', 'hissedar'));
