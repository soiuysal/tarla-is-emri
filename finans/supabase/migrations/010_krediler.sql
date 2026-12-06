-- Fieldmate finans modulu, gocu 010: krediler (banka, tutar, faiz, masraf, kullanim yeri).
-- 007_rls.sql'den sonra eklenen tablolar icin satir duzeyi guvenlik ve yetkiler burada da verilir.

create table krediler (
  id bigint generated always as identity primary key,
  banka text not null check (length(btrim(banka)) > 0),
  tutar numeric(14, 2) not null check (tutar > 0),
  faiz_yillik_yuzde numeric(7, 3) not null check (faiz_yillik_yuzde >= 0),
  kullanim_tarihi date not null,
  vade_tarihi date,
  masraf_tutari numeric(14, 2) not null default 0 check (masraf_tutari >= 0),
  kullanim_amaci text,
  notlar text,
  iptal boolean not null default false,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp(),
  check (vade_tarihi is null or vade_tarihi >= kullanim_tarihi)
);
create trigger krediler_zaman before update on krediler for each row execute function zaman_damgasi();

alter table krediler enable row level security;
create policy yonetici_hepsi on krediler for all to authenticated using (yonetici_mi()) with check (yonetici_mi());
revoke all on krediler from public, anon, authenticated;
grant select, insert, update on krediler to authenticated, service_role;
grant usage, select on all sequences in schema public to service_role;
