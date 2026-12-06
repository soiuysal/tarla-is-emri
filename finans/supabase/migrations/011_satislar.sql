-- Fieldmate finans modulu, gocu 011: mahsul satislari (gelir) ve 'alici' muhatap turu.
-- Brut/stopaj/net veritabaninda hesaplanir; arayuz ayni formulu yalniz onizleme icin kullanir.

alter table muhataplar drop constraint if exists muhataplar_tur_check;
alter table muhataplar add constraint muhataplar_tur_check
  check (tur in ('tedarikci', 'mal_sahibi', 'sofor', 'isci', 'kurum', 'diger', 'alici'));

create table satislar (
  id bigint generated always as identity primary key,
  sezon_id bigint not null references sezonlar (id),
  mahsul text not null check (length(btrim(mahsul)) > 0),
  tarih date not null,
  alici_id bigint not null references muhataplar (id),
  miktar_ton numeric(12, 3) not null check (miktar_ton > 0),
  birim_fiyat numeric(14, 2) not null check (birim_fiyat >= 0),            -- TL / ton
  stopaj_yuzde numeric(5, 2) not null default 0 check (stopaj_yuzde >= 0 and stopaj_yuzde <= 100),
  diger_kesinti numeric(14, 2) not null default 0 check (diger_kesinti >= 0),
  brut_tutar numeric(14, 2) generated always as (round(miktar_ton * birim_fiyat, 2)) stored,
  stopaj_tutari numeric(14, 2) generated always as (round(miktar_ton * birim_fiyat * stopaj_yuzde / 100, 2)) stored,
  net_tutar numeric(14, 2) generated always as (
    round(miktar_ton * birim_fiyat, 2) - round(miktar_ton * birim_fiyat * stopaj_yuzde / 100, 2) - diger_kesinti) stored,
  beklenen_tahsilat date not null,
  tahsil_tarihi date,                                                       -- bos = henuz tahsil edilmedi
  notlar text,
  iptal boolean not null default false,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp(),
  check (beklenen_tahsilat >= tarih),
  check (tahsil_tarihi is null or tahsil_tarihi >= tarih),
  check (net_tutar >= 0)
);
create index satislar_sezon_idx on satislar (sezon_id);
create trigger satislar_zaman before update on satislar for each row execute function zaman_damgasi();

alter table satislar enable row level security;
create policy yonetici_hepsi on satislar for all to authenticated using (yonetici_mi()) with check (yonetici_mi());
revoke all on satislar from public, anon, authenticated;
grant select, insert, update on satislar to authenticated, service_role;
grant usage, select on all sequences in schema public to service_role;
