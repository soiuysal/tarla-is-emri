-- Fieldmate, gocu 038: CKS beyani (docs/features/14-cks.md). Yalniz yonetici.
-- Bir yilin beyani = o yil urunu olan tarlalarin parselleri; mera ve alani eksik parsel
-- girmez. Onceki yilin kayitli beyanina (cks_beyanlari) gore eklenecek ve cikarilacak
-- parseller bulunur. TC hicbir yerde tutulmaz (formda elle yazilir).

-- Parselin CKS alanlari (2027 beyanindan bir kez doldurulur).
alter table tarla_kadastro
  add column if not exists tarim_parsel_no text,
  add column if not exists pay integer check (pay > 0),
  add column if not exists payda integer check (payda > 0),
  add column if not exists sulu boolean,
  add column if not exists tasarruf_sekli text,
  add column if not exists sozlesme_baslangic date,
  add column if not exists sozlesme_bitis date;

-- Kayitli beyan: gelecek sezon bununla karsilastirilir.
create table cks_beyanlari (
  id bigint generated always as identity primary key,
  yil integer not null check (yil between 1990 and 2100),
  koy text,
  mahalle text,
  ada text not null,
  parsel text not null,
  parsel_alani_m2 numeric,
  pay integer,
  payda integer,
  kullanilan_m2 numeric,
  vasif text,
  tarim_parsel_no text,
  urun text,
  ekim_tarihi date,
  sulu boolean,
  tasarruf_sekli text,
  sozlesme_baslangic date,
  sozlesme_bitis date,
  tarla_id bigint references tarlalar (id) on delete set null,
  olusturma_zamani timestamptz not null default clock_timestamp()
);
create index cks_beyanlari_yil_idx on cks_beyanlari (yil);

-- Uygulamadaki urun adi -> CKS'deki adi.
create table cks_urun_adlari (
  mahsul text primary key,
  cks_adi text not null check (btrim(cks_adi) <> '')
);
insert into cks_urun_adlari (mahsul, cks_adi) values
  ('Buğday', 'BUĞDAY / EKMEKLİK'),
  ('Ayçiçeği', 'AYÇİÇEĞİ / YAĞLIK'),
  ('Kanola', 'KOLZA / KANOLA'),
  ('Domates', 'DOMATES / SOFRALIK');

-- Dilekce ve form basligi (tek satir).
create table cks_ayarlari (
  id integer primary key default 1 check (id = 1),
  il text,
  ilce text,
  makam text,
  ciftci_adi text,
  adres text,
  guncelleme_zamani timestamptz not null default clock_timestamp()
);
create trigger cks_ayarlari_zaman before update on cks_ayarlari for each row execute function zaman_damgasi();

alter table cks_beyanlari enable row level security;
alter table cks_urun_adlari enable row level security;
alter table cks_ayarlari enable row level security;
create policy yonetici_hepsi on cks_beyanlari for all to authenticated using (yonetici_mi()) with check (yonetici_mi());
create policy yonetici_hepsi on cks_urun_adlari for all to authenticated using (yonetici_mi()) with check (yonetici_mi());
create policy yonetici_hepsi on cks_ayarlari for all to authenticated using (yonetici_mi()) with check (yonetici_mi());
revoke all on cks_beyanlari, cks_urun_adlari, cks_ayarlari from public, anon, authenticated;
-- Kayitli beyan yeniden kaydedilince eskisi silinir (mali kayit degildir).
grant select, insert, delete on cks_beyanlari to authenticated, service_role;
grant select, insert, update on cks_urun_adlari, cks_ayarlari to authenticated, service_role;

-- Karsilastirma icin metin: Turkce harfler ASCII'ye, kucuk harf, bosluklar sade.
create or replace function cks_metin(x text) returns text
language sql immutable set search_path = public as $$
  select btrim(regexp_replace(regexp_replace(
    lower(translate(coalesce(x, ''), 'ıİçÇşŞğĞüÜöÖâÂîÎûÛ', 'iiccssgguuooaaiiuu')),
    '\s+', ' ', 'g'), '\s*([/-])\s*', '\1', 'g'))
$$;

create or replace function cks_anahtar(koy text, mahalle text, ada text, parsel text) returns text
language sql immutable set search_path = public as $$
  select cks_metin(koy) || '|' || cks_metin(mahalle) || '|' || cks_metin(ada) || '|' || cks_metin(parsel)
$$;

-- Turkce buyuk harf (veritabani yerel ayarindan bagimsiz).
create or replace function cks_buyuk(x text) returns text
language sql immutable set search_path = public as $$
  select upper(translate(x, 'çğıiöşü', 'ÇĞIİÖŞÜ'))
$$;

-- durum: beyan (beyana girer), ekle (girer, onceki beyanda yok: ekleme dilekcesi),
-- cikar (onceki beyanda var, bu yil girmez: cikarma dilekcesi), girmez (uyari ile).
create or replace function cks_hazirla(p_yil integer)
returns table (
  durum text, koy text, mahalle text, ada text, parsel text, parsel_alani_m2 numeric,
  pay integer, payda integer, kullanilan_m2 numeric, vasif text, tarim_parsel_no text,
  urun text, ekim_tarihi date, sulu boolean, tasarruf_sekli text,
  sozlesme_baslangic date, sozlesme_bitis date, tarla_id bigint, tarla_ad text,
  uyari text, onceki_yil integer
)
language sql stable security invoker set search_path = public as $$
  with
  bugun as (select (now() at time zone 'Europe/Istanbul')::date as g),
  onceki as (select max(b.yil) as yil from cks_beyanlari b where b.yil < p_yil),
  ekili as (
    select t.id, t.ad, t.yonetim_turu, m1.mahsul as mahsul1, m1.ekim_tarihi as ekim, m2.mahsul as mahsul2
      from tarlalar t
      join tarla_mahsul_gecmisi m1 on m1.tarla_id = t.id and m1.yil = p_yil and m1.sira = 1
      left join tarla_mahsul_gecmisi m2 on m2.tarla_id = t.id and m2.yil = p_yil and m2.sira = 2
  ),
  parseller as (
    select k.*, e.ad as tarla_ad, e.yonetim_turu, e.mahsul1, e.mahsul2, e.ekim,
           u1.cks_adi as ad1, u2.cks_adi as ad2,
           cks_anahtar(k.koy, k.mahalle, k.ada, k.parsel) as anahtar,
           cks_metin(k.tapu_cinsi) like '%mera%' as mera,
           case
             when cks_metin(k.tapu_cinsi) like '%mera%' then 'Mera: beyana girmez.'
             when btrim(coalesce(k.ada, '')) = '' or btrim(coalesce(k.parsel, '')) = '' then 'Ada ya da parsel eksik.'
             when k.kullanilan_alan_m2 is null then 'Kullanılan alan girilmemiş: beyana girmez.'
           end as engel
      from ekili e
      join tarla_kadastro k on k.tarla_id = e.id
      left join cks_urun_adlari u1 on u1.mahsul = e.mahsul1
      left join cks_urun_adlari u2 on u2.mahsul = e.mahsul2
  ),
  eskiler as (
    select b.*, cks_anahtar(b.koy, b.mahalle, b.ada, b.parsel) as anahtar
      from cks_beyanlari b join onceki o on b.yil = o.yil
  )
  select
    case
      when p.engel is not null then 'girmez'
      when (select o.yil from onceki o) is null then 'beyan'
      when exists (select 1 from eskiler e where e.anahtar = p.anahtar) then 'beyan'
      else 'ekle'
    end,
    p.koy, p.mahalle, p.ada, p.parsel, p.tapu_alani_m2, p.pay, p.payda, p.kullanilan_alan_m2,
    p.tapu_cinsi, p.tarim_parsel_no,
    coalesce(p.ad1, cks_buyuk(p.mahsul1))
      || case when p.mahsul2 is not null then ' + ' || coalesce(p.ad2, cks_buyuk(p.mahsul2)) || ' (2. ürün)' else '' end,
    case when p.ekim <= (select g from bugun) then p.ekim end,
    p.sulu,
    coalesce(nullif(btrim(p.tasarruf_sekli), ''),
      case p.yonetim_turu when 'kendi_yeri' then 'Kendi Malı' when 'icar' then 'Kira' when 'musterek' then 'Taahhütname' end),
    p.sozlesme_baslangic, p.sozlesme_bitis, p.tarla_id, p.tarla_ad,
    nullif(concat_ws(' ', p.engel,
      case when p.ad1 is null then 'ÇKS ürün adı yok: ' || p.mahsul1 || '.' end,
      case when p.mahsul2 is not null and p.ad2 is null then 'ÇKS ürün adı yok: ' || p.mahsul2 || '.' end), ''),
    (select o.yil from onceki o)
  from parseller p
  union all
  select 'girmez', null, null, null, null, null, null, null, null, null, null,
         e.mahsul1, null, null, null, null, null, e.id, e.ad,
         'Ada/parsel girilmemiş: tarla detayından parsel ekle.', (select o.yil from onceki o)
    from ekili e
   where not exists (select 1 from tarla_kadastro k where k.tarla_id = e.id)
  union all
  -- Bu yil girmeyen (ekilmeyen ya da mera) onceki parsel cikarilir; alani eksik diye
  -- beyana girmeyen parsel cikarilmaz (veri eksigi, uyari olarak gorunur).
  select 'cikar', b.koy, b.mahalle, b.ada, b.parsel, b.parsel_alani_m2, b.pay, b.payda, b.kullanilan_m2,
         b.vasif, b.tarim_parsel_no, b.urun, null, b.sulu, b.tasarruf_sekli,
         b.sozlesme_baslangic, b.sozlesme_bitis, b.tarla_id, t.ad, null, b.yil
    from eskiler b
    left join tarlalar t on t.id = b.tarla_id
   where not exists (select 1 from parseller p where p.anahtar = b.anahtar and not p.mera)
$$;

-- Bu yilin beyanini (beyan + ekle) kaydeder; ayni yilin eski kaydinin yerine gecer.
create or replace function cks_beyan_kaydet(p_yil integer) returns integer
language plpgsql security invoker set search_path = public as $$
declare
  n integer;
begin
  delete from cks_beyanlari where yil = p_yil;
  insert into cks_beyanlari (yil, koy, mahalle, ada, parsel, parsel_alani_m2, pay, payda, kullanilan_m2,
    vasif, tarim_parsel_no, urun, ekim_tarihi, sulu, tasarruf_sekli, sozlesme_baslangic, sozlesme_bitis, tarla_id)
  select p_yil, h.koy, h.mahalle, h.ada, h.parsel, h.parsel_alani_m2, h.pay, h.payda, h.kullanilan_m2,
         h.vasif, h.tarim_parsel_no, h.urun, h.ekim_tarihi, h.sulu, h.tasarruf_sekli,
         h.sozlesme_baslangic, h.sozlesme_bitis, h.tarla_id
    from cks_hazirla(p_yil) h
   where h.durum in ('beyan', 'ekle');
  get diagnostics n = row_count;
  return n;
end;
$$;
