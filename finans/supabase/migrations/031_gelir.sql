-- gelir: alinmis destek ve diger gelir. Yalniz gerceklesen giris satiri yazar; yukumluluk olusturmaz.
-- Tum fonksiyonlar invoker (security definer degil); erisimi tablo politikalari belirler.

create table gelirler (
  id bigint generated always as identity primary key,
  ciftlik_id uuid not null default finans_ciftlik() references isletme.ciftlikler (ciftlik_id),
  tur text not null check (tur in ('destek', 'diger')),
  alt_tur text,
  sezon_id bigint not null references sezonlar (id),
  tarih date not null,
  tutar numeric(14, 2) not null check (tutar > 0),
  muhatap_id bigint references muhataplar (id),
  aciklama text,
  yontem text not null check (yontem in ('nakit', 'havale', 'kart', 'cek')),
  islem_no uuid not null default gen_random_uuid(),
  iptal boolean not null default false,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);
create trigger gelirler_zaman before update on gelirler for each row execute function zaman_damgasi();
create index gelirler_sezon on gelirler (sezon_id);
create index gelirler_islem on gelirler (islem_no);

alter table gelirler enable row level security;
create policy kapi_hepsi on gelirler for all to authenticated
  using (yonetici_mi() and finans_kapisi(ciftlik_id, 'finans.urun'))
  with check (yonetici_mi() and finans_kapisi(ciftlik_id, 'finans.urun'));
revoke all on gelirler from public, anon, authenticated;
grant select, insert, update on gelirler to authenticated, service_role;
grant usage, select on all sequences in schema public to service_role;

-- Defter satirlari (stok_defteri ile ayni 18 sutun). Iptal edilmis gelir yok.
create view gelir_defteri with (security_invoker = true) as
select g.ciftlik_id, 'gelir'::text as kaynak, g.id::bigint as kaynak_id,
       null::text as yukumluluk, 'gerceklesen'::text as durum, 'giris'::text as yon,
       g.tarih::date as tarih, g.sezon_id::bigint as sezon_id,
       g.muhatap_id::bigint as muhatap_id, 'gelir'::text as ne, null::text as mahsul, null::bigint as tarla_id,
       'TL'::text as birim, g.tutar::numeric as miktar, g.tutar::numeric as tl_karsilik,
       g.yontem::text as yontem, g.islem_no::uuid as islem_no,
       coalesce(g.aciklama, g.alt_tur, case g.tur when 'destek' then 'Destek' else 'Diğer gelir' end)::text as aciklama
  from gelirler g where not g.iptal;

-- Ayni sutunlar, ayni sira: yukumlulukler ve raporlar etkilenmez.
create or replace view defter_hareketleri with (security_invoker = true) as
select * from stok_defteri
union all select * from kira_defteri
union all select * from kredi_defteri
union all select * from urun_defteri
union all select * from gelir_defteri;

create function gelir_islem_iptal(p_islem_no uuid) returns integer
  language plpgsql as $$
declare v_n integer;
begin
  update gelirler set iptal = true where islem_no = p_islem_no and not iptal;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function islem_iptal(p_islem_no uuid) returns integer
  language plpgsql as $$
declare v_n integer;
begin
  v_n := alim_islem_iptal(p_islem_no) + kira_islem_iptal(p_islem_no)
       + kredi_islem_iptal(p_islem_no) + satis_islem_iptal(p_islem_no)
       + gelir_islem_iptal(p_islem_no);
  if v_n = 0 then
    raise exception 'İşlem bulunamadı.';
  end if;
  return v_n;
end $$;

revoke all on function gelir_islem_iptal(uuid) from public, anon;
revoke all on function islem_iptal(uuid) from public, anon;
grant execute on function gelir_islem_iptal(uuid) to authenticated, service_role;
grant execute on function islem_iptal(uuid) to authenticated, service_role;
revoke all on gelir_defteri from public, anon, authenticated;
grant select on gelir_defteri to authenticated, service_role;
grant select on defter_hareketleri to authenticated, service_role;
