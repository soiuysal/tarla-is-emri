-- Fieldmate isletme okuma kopyasi, gocu 017: temel sema. Ciftlik, kisi, uyelik, rol izinleri ve izin yardimcilari.
-- Sema `isletme` PostgREST'e acilmaz; yalniz `api` (sonraki goclerde) acilir. 007 yalniz `public` tablolarini dolasir, buna dokunmaz.

create schema if not exists isletme;
create schema if not exists api;

-- Sonradan eklenen nesneler anon/authenticated'a otomatik acilmasin (007 ile ayni desen).
alter default privileges in schema isletme revoke all on tables from anon, authenticated;
alter default privileges in schema isletme revoke all on functions from public, anon, authenticated;
alter default privileges in schema isletme revoke all on sequences from anon, authenticated;
alter default privileges in schema api revoke all on tables from anon, authenticated;
alter default privileges in schema api revoke all on functions from public, anon, authenticated;
alter default privileges in schema api revoke all on sequences from anon, authenticated;

create table isletme.ciftlikler (
  ciftlik_id uuid primary key default gen_random_uuid(),
  kod text not null unique,
  ad text not null
);
insert into isletme.ciftlikler (kod, ad) values ('pilot', 'Pilot ciftlik');

create table isletme.kisiler (
  kisi_id uuid primary key default gen_random_uuid(),
  auth_kullanici_id uuid unique,
  ad text not null
);

create table isletme.uyelikler (
  ciftlik_id uuid not null references isletme.ciftlikler (ciftlik_id),
  kisi_id uuid not null references isletme.kisiler (kisi_id),
  rol text not null check (rol in ('sofor', 'yonetici', 'ziraat_muhendisi', 'muhasebeci')),
  aktif boolean not null default true,
  primary key (ciftlik_id, kisi_id)
);

create table isletme.rol_izinleri (
  rol text not null check (rol in ('sofor', 'yonetici', 'ziraat_muhendisi', 'muhasebeci')),
  izin_kapisi text not null,
  erisim text not null check (erisim in ('okur', 'yazar')),
  kapsam text not null check (kapsam in ('hepsi', 'kendi')),
  primary key (rol, izin_kapisi)
);

-- Pilot rol tablosu (spec: 2026-12-13-supabase-hibrit-ve-roller-design.md). "-" olan hucreler satir degildir.
-- Not: sofor konum satiri yalniz yazma/kendi; baskalarinin konumunu okuma ilgili okuma fonksiyonunca verilir.
insert into isletme.rol_izinleri (rol, izin_kapisi, erisim, kapsam) values
  ('sofor', 'tarlalar', 'okur', 'hepsi'), ('yonetici', 'tarlalar', 'yazar', 'hepsi'),
  ('ziraat_muhendisi', 'tarlalar', 'okur', 'hepsi'), ('muhasebeci', 'tarlalar', 'okur', 'hepsi'),
  ('sofor', 'isler.havuz', 'okur', 'hepsi'), ('yonetici', 'isler.havuz', 'yazar', 'hepsi'),
  ('ziraat_muhendisi', 'isler.havuz', 'okur', 'hepsi'), ('muhasebeci', 'isler.havuz', 'okur', 'hepsi'),
  ('sofor', 'isler.ilerlet', 'yazar', 'hepsi'), ('yonetici', 'isler.ilerlet', 'yazar', 'hepsi'),
  ('yonetici', 'isler.plan', 'yazar', 'hepsi'),
  ('sofor', 'isler.not', 'yazar', 'kendi'), ('yonetici', 'isler.not', 'yazar', 'hepsi'),
  ('ziraat_muhendisi', 'isler.not', 'yazar', 'kendi'),
  ('yonetici', 'isler.gecmis', 'okur', 'hepsi'), ('ziraat_muhendisi', 'isler.gecmis', 'okur', 'hepsi'),
  ('muhasebeci', 'isler.gecmis', 'okur', 'hepsi'),
  ('sofor', 'girdiler', 'okur', 'hepsi'), ('yonetici', 'girdiler', 'yazar', 'hepsi'),
  ('ziraat_muhendisi', 'girdiler', 'okur', 'hepsi'), ('muhasebeci', 'girdiler', 'okur', 'hepsi'),
  ('sofor', 'makineler.sofor', 'yazar', 'kendi'), ('yonetici', 'makineler.sofor', 'yazar', 'hepsi'),
  ('yonetici', 'makineler', 'yazar', 'hepsi'),
  ('sofor', 'konum', 'yazar', 'kendi'), ('yonetici', 'konum', 'okur', 'hepsi'),
  ('sofor', 'ekip', 'okur', 'hepsi'), ('yonetici', 'ekip', 'yazar', 'hepsi'),
  ('ziraat_muhendisi', 'ekip', 'okur', 'hepsi'), ('muhasebeci', 'ekip', 'okur', 'hepsi'),
  ('sofor', 'ayarlarim', 'yazar', 'kendi'), ('yonetici', 'ayarlarim', 'yazar', 'kendi'),
  ('ziraat_muhendisi', 'ayarlarim', 'yazar', 'kendi'), ('muhasebeci', 'ayarlarim', 'yazar', 'kendi'),
  ('sofor', 'hava', 'okur', 'hepsi'), ('yonetici', 'hava', 'okur', 'hepsi'),
  ('ziraat_muhendisi', 'hava', 'okur', 'hepsi'), ('muhasebeci', 'hava', 'okur', 'hepsi'),
  ('yonetici', 'finans', 'yazar', 'hepsi'), ('muhasebeci', 'finans', 'yazar', 'hepsi'),
  ('yonetici', 'hassas.para', 'yazar', 'hepsi'), ('muhasebeci', 'hassas.para', 'yazar', 'hepsi'),
  ('yonetici', 'hassas.sahiplik', 'yazar', 'hepsi'), ('muhasebeci', 'hassas.sahiplik', 'okur', 'hepsi'),
  ('yonetici', 'hassas.kadastro', 'yazar', 'hepsi'), ('muhasebeci', 'hassas.kadastro', 'okur', 'hepsi'),
  ('sofor', 'hassas.telefon', 'yazar', 'kendi'), ('yonetici', 'hassas.telefon', 'yazar', 'hepsi'),
  ('ziraat_muhendisi', 'hassas.telefon', 'yazar', 'kendi'), ('muhasebeci', 'hassas.telefon', 'yazar', 'kendi'),
  ('yonetici', 'hassas.not', 'yazar', 'hepsi'),
  ('yonetici', 'yetki', 'yazar', 'hepsi');

alter table isletme.ciftlikler enable row level security;
alter table isletme.kisiler enable row level security;
alter table isletme.uyelikler enable row level security;
alter table isletme.rol_izinleri enable row level security;

-- Kisi yalniz kendi satirini ve kendi uyeliklerini gorur; rol_izinleri tablosu herkese (giris yapmis) okunur.
create policy kendi_kisi on isletme.kisiler for select to authenticated using (auth_kullanici_id = auth.uid());
create policy kendi_uyelik on isletme.uyelikler for select to authenticated
  using (kisi_id in (select kisi_id from isletme.kisiler where auth_kullanici_id = auth.uid()));
create policy izinleri_oku on isletme.rol_izinleri for select to authenticated using (true);

grant usage on schema isletme, api to authenticated;
grant select on isletme.kisiler, isletme.uyelikler, isletme.rol_izinleri to authenticated;

-- Cagiranin kisi_id'si (cift lik verilen alanda uyeligi olmasa da kisi bilinir; ciftlik yalniz imza uyumu icin).
create or replace function isletme.ben(p_ciftlik uuid) returns uuid
  language sql stable security definer set search_path = isletme, pg_temp
  as $$ select kisi_id from isletme.kisiler where auth_kullanici_id = auth.uid() $$;

-- Cagiranin bu ciftlikteki izin kapsami: 'hepsi' | 'kendi' | null. `yazar` satiri `okur` istegini de karsilar.
create or replace function isletme.izin_kapsami(p_ciftlik uuid, p_kapi text, p_erisim text) returns text
  language sql stable security definer set search_path = isletme, pg_temp
  as $$
    select case when bool_or(ri.kapsam = 'hepsi') then 'hepsi' else 'kendi' end
      from isletme.kisiler k
      join isletme.uyelikler u on u.kisi_id = k.kisi_id and u.ciftlik_id = p_ciftlik and u.aktif
      join isletme.rol_izinleri ri on ri.rol = u.rol and ri.izin_kapisi = p_kapi
       and (ri.erisim = p_erisim or (p_erisim = 'okur' and ri.erisim = 'yazar'))
     where k.auth_kullanici_id = auth.uid()
    having count(*) > 0
  $$;

-- Verilen ciftlik (cagiran aktif uyeyse), yoksa tek aktif uyelik; aksi halde `ciftlik_sec` hatasi.
create or replace function isletme.aktif_ciftlik(p_ciftlik uuid) returns uuid
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare v_idler uuid[];
  begin
    select array_agg(u.ciftlik_id) into v_idler
      from isletme.kisiler k join isletme.uyelikler u on u.kisi_id = k.kisi_id and u.aktif
     where k.auth_kullanici_id = auth.uid();
    if p_ciftlik is not null and p_ciftlik = any (coalesce(v_idler, '{}')) then return p_ciftlik; end if;
    if coalesce(array_length(v_idler, 1), 0) = 1 then return v_idler[1]; end if;
    raise exception 'ciftlik_sec';
  end $$;

revoke all on all functions in schema isletme from public, anon, authenticated;
grant execute on function isletme.izin_kapsami(uuid, text, text), isletme.aktif_ciftlik(uuid) to authenticated;
-- ben anon icin de calisir ve null doner (oturum yok); baska bir sey acmaz.
grant usage on schema isletme to anon;
grant execute on function isletme.ben(uuid) to anon, authenticated;
