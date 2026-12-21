-- kredi alt kapisi: banka bir kisi (muhatap, tur kurum), kredi odemeleri, kredi_defteri gorunumu.
-- Tum fonksiyonlar invoker (security definer degil); erisimi tablo politikalari belirler.

alter table krediler add column muhatap_id bigint references muhataplar (id);

-- Banka adindan muhatap bulur (buyuk/kucuk harf ve bosluk onemsiz), yoksa kurum olarak ekler.
create function krediler_muhatap_bagla() returns trigger language plpgsql as $$
begin
  select id into new.muhatap_id from muhataplar
   where tur = 'kurum' and lower(btrim(ad)) = lower(btrim(new.banka))
   order by id limit 1;
  if new.muhatap_id is null then
    insert into muhataplar (ad, tur) values (btrim(new.banka), 'kurum') returning id into new.muhatap_id;
  end if;
  return new;
end $$;
create trigger krediler_muhatap before insert or update of banka on krediler
  for each row execute function krediler_muhatap_bagla();
update krediler set banka = banka where muhatap_id is null;

-- Vade sonunda odenecek toplam: anapara + vadeye kadar faiz (web/js/finans/kredi-hesap.js ile ayni formul).
create function kredi_borcu(p_kredi_id bigint) returns numeric
  language sql stable as $$
  select k.tutar + coalesce(round(k.tutar * k.faiz_yillik_yuzde / 100 * (k.vade_tarihi - k.kullanim_tarihi) / 365, 2), 0)
    from krediler k where k.id = p_kredi_id $$;

create table kredi_odemeleri (
  id bigint generated always as identity primary key,
  ciftlik_id uuid not null default finans_ciftlik() references isletme.ciftlikler (ciftlik_id),
  kredi_id bigint not null references krediler (id),
  tarih date not null,
  tutar numeric(14, 2) not null check (tutar > 0),
  yontem text not null check (yontem in ('nakit', 'havale', 'kart', 'cek')),
  islem_no uuid not null default gen_random_uuid(),
  notlar text,
  iptal boolean not null default false,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);
create trigger kredi_odemeleri_zaman before update on kredi_odemeleri for each row execute function zaman_damgasi();
create index kredi_odemeleri_kredi on kredi_odemeleri (kredi_id);
create index kredi_odemeleri_islem on kredi_odemeleri (islem_no);

create function kredi_odemesi_dogrula() returns trigger language plpgsql as $$
declare
  v_kredi krediler%rowtype;
  v_diger numeric;
begin
  if new.iptal then return new; end if;
  select * into v_kredi from krediler where id = new.kredi_id for update;
  if v_kredi.iptal then raise exception 'İptal edilmiş krediye ödeme girilemez.'; end if;
  if new.tarih < v_kredi.kullanim_tarihi then
    raise exception 'Ödeme tarihi kredinin kullanım tarihinden önce olamaz.';
  end if;
  select coalesce(sum(tutar), 0) into v_diger from kredi_odemeleri
   where kredi_id = new.kredi_id and not iptal and id is distinct from new.id;
  if v_diger + new.tutar > kredi_borcu(new.kredi_id) then
    raise exception 'Ödeme, kalan kredi borcunu aşıyor.';
  end if;
  return new;
end $$;
create trigger kredi_odemeleri_dogrula before insert or update on kredi_odemeleri
  for each row execute function kredi_odemesi_dogrula();

alter table kredi_odemeleri enable row level security;
create policy kapi_hepsi on kredi_odemeleri for all to authenticated
  using (yonetici_mi() and finans_kapisi(ciftlik_id, 'finans.kredi'))
  with check (yonetici_mi() and finans_kapisi(ciftlik_id, 'finans.kredi'));
revoke all on kredi_odemeleri from public, anon, authenticated;
grant select, insert, update on kredi_odemeleri to authenticated, service_role;
grant usage, select on all sequences in schema public to service_role;

create function kredi_odemesi_ekle(p_kredi_id bigint, p_tarih date, p_tutar numeric, p_yontem text,
                                   p_not text, p_islem_no uuid) returns bigint
  language plpgsql as $$
declare v_id bigint;
begin
  insert into kredi_odemeleri (kredi_id, tarih, tutar, yontem, notlar, islem_no)
  values (p_kredi_id, p_tarih, p_tutar, p_yontem, p_not, coalesce(p_islem_no, gen_random_uuid()))
  returning id into v_id;
  return v_id;
end $$;

-- Ayni islem_no'lu odemeleri iptal eder; kac satir iptal edildigini dondurur.
create function kredi_islem_iptal(p_islem_no uuid) returns integer
  language plpgsql as $$
declare v_n integer;
begin
  update kredi_odemeleri set iptal = true where islem_no = p_islem_no and not iptal;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Defter satirlari (18 sutun, plan "Ledger row shape"). Iptal edilmis kredi ve odemeler yok.
create view kredi_defteri with (security_invoker = true) as
select finans_ciftlik() as ciftlik_id, 'kredi'::text as kaynak, k.id::bigint as kaynak_id,
       ('kredi:' || k.id)::text as yukumluluk, 'beklenen'::text as durum, 'cikis'::text as yon,
       k.vade_tarihi::date as tarih, (select s.id from sezonlar s where k.kullanim_tarihi between s.baslangic and s.bitis)::bigint as sezon_id,
       k.muhatap_id::bigint as muhatap_id, 'kredi'::text as ne, null::text as mahsul, null::bigint as tarla_id,
       'TL'::text as birim, kredi_borcu(k.id)::numeric as miktar, kredi_borcu(k.id)::numeric as tl_karsilik,
       null::text as yontem, null::uuid as islem_no, k.kullanim_amaci::text as aciklama
  from krediler k where not k.iptal
union all
select finans_ciftlik(), 'kredi', k.id, null, 'gerceklesen', 'giris',
       k.kullanim_tarihi, (select s.id from sezonlar s where k.kullanim_tarihi between s.baslangic and s.bitis),
       k.muhatap_id, 'kredi_kullanimi', null, null,
       'TL', k.tutar::numeric, k.tutar::numeric, null, null, k.kullanim_amaci
  from krediler k where not k.iptal
union all
select finans_ciftlik(), 'kredi', k.id, null, 'gerceklesen', 'cikis',
       k.kullanim_tarihi, (select s.id from sezonlar s where k.kullanim_tarihi between s.baslangic and s.bitis),
       k.muhatap_id, 'kredi_masrafi', null, null,
       'TL', k.masraf_tutari::numeric, k.masraf_tutari::numeric, null, null, k.kullanim_amaci
  from krediler k where not k.iptal and k.masraf_tutari > 0
union all
select o.ciftlik_id, 'kredi_odeme', o.id, 'kredi:' || o.kredi_id, 'gerceklesen', 'cikis',
       o.tarih, (select s.id from sezonlar s where o.tarih between s.baslangic and s.bitis),
       k.muhatap_id, 'kredi', null, null,
       'TL', o.tutar::numeric, o.tutar::numeric, o.yontem, o.islem_no, o.notlar
  from kredi_odemeleri o join krediler k on k.id = o.kredi_id
 where not o.iptal and not k.iptal;

revoke all on function krediler_muhatap_bagla() from public, anon;
revoke all on function kredi_odemesi_dogrula() from public, anon;
revoke all on function kredi_borcu(bigint) from public, anon;
revoke all on function kredi_odemesi_ekle(bigint, date, numeric, text, text, uuid) from public, anon;
revoke all on function kredi_islem_iptal(uuid) from public, anon;
grant execute on function krediler_muhatap_bagla() to authenticated, service_role;
grant execute on function kredi_odemesi_dogrula() to authenticated, service_role;
grant execute on function kredi_borcu(bigint) to authenticated, service_role;
grant execute on function kredi_odemesi_ekle(bigint, date, numeric, text, text, uuid) to authenticated, service_role;
grant execute on function kredi_islem_iptal(uuid) to authenticated, service_role;
revoke all on kredi_defteri from public, anon, authenticated;
grant select on kredi_defteri to authenticated, service_role;
