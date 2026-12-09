-- Fieldmate, gocu 012: kisi karti (TC), hissedarlar, tarla iletisim kisisi ve ek kadastro alanlari.
-- TC yalniz burada durur: Sheet'e, sofor tarafina ve haftalik yedege yazilmaz.

alter table muhataplar add column tc_no text check (tc_no is null or tc_no ~ '^[0-9]{11}$');

alter table tarlalar add column iletisim_muhatap_id bigint references muhataplar (id);

alter table tarla_kadastro
  add column ilce text,
  add column koy text,
  add column mahalle text,
  add column hisseli boolean,
  add column tapu_alani_m2 numeric(12, 2) check (tapu_alani_m2 is null or tapu_alani_m2 >= 0),
  add column kullanilan_alan_m2 numeric(12, 2) check (kullanilan_alan_m2 is null or kullanilan_alan_m2 >= 0);

create table tarla_hissedarlari (
  id bigint generated always as identity primary key,
  tarla_id bigint not null references tarlalar (id),
  muhatap_id bigint not null references muhataplar (id),
  hisse text,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp(),
  unique (tarla_id, muhatap_id)
);
create trigger tarla_hissedarlari_zaman before update on tarla_hissedarlari for each row execute function zaman_damgasi();

alter table tarla_hissedarlari enable row level security;
create policy yonetici_hepsi on tarla_hissedarlari for all to authenticated using (yonetici_mi()) with check (yonetici_mi());
revoke all on tarla_hissedarlari from public, anon, authenticated;
grant select, insert, update, delete on tarla_hissedarlari to authenticated;
grant select, insert, update on tarla_hissedarlari to service_role;
grant usage, select on all sequences in schema public to service_role;
