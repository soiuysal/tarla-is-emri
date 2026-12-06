-- Fieldmate finans modulu, gocu 005: kira sozlesmeleri, tarlalar, odemeler, ozet, kira firsat maliyeti.

create table kira_sozlesmeleri (
  id bigint generated always as identity primary key,
  muhatap_id bigint not null references muhataplar (id),
  sezon_id bigint not null references sezonlar (id),
  tur text not null default 'kira' check (tur in ('kira', 'muvafakatname')),
  anlasilan_tutar numeric(14, 2) check (anlasilan_tutar is null or anlasilan_tutar >= 0),
  baslangic date,
  bitis date,
  belge_baglantisi text,
  notlar text,
  iptal boolean not null default false,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);

create table kira_tarlalari (
  id bigint generated always as identity primary key,
  kira_id bigint not null references kira_sozlesmeleri (id),
  tarla_id bigint not null references tarlalar (id),
  kira_alani_da numeric(10, 2) not null check (kira_alani_da >= 0),
  hisse_orani numeric(6, 4) not null default 1 check (hisse_orani > 0 and hisse_orani <= 1),
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp(),
  unique (kira_id, tarla_id)
);

create table kira_odemeleri (
  id bigint generated always as identity primary key,
  kira_id bigint not null references kira_sozlesmeleri (id),
  tarih date not null,
  tutar numeric(14, 2) not null check (tutar > 0),
  yontem text not null check (yontem in ('havale', 'nakit', 'urunle')),
  notlar text,
  iptal boolean not null default false,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);

create or replace function kira_odeme_dogrula() returns trigger
  language plpgsql as $$
declare
  v_tutar numeric;
  v_odenen numeric;
begin
  if new.iptal then return new; end if;
  select anlasilan_tutar into v_tutar from kira_sozlesmeleri where id = new.kira_id for update;
  if v_tutar is not null then
    select coalesce(sum(tutar), 0) into v_odenen from kira_odemeleri
     where kira_id = new.kira_id and not iptal and (tg_op = 'INSERT' or id <> new.id);
    if v_odenen + new.tutar > v_tutar then
      raise exception 'Ödeme, anlaşılan kirayı aşıyor.';
    end if;
  end if;
  return new;
end $$;
create trigger kira_odemeleri_dogrula before insert or update on kira_odemeleri
  for each row execute function kira_odeme_dogrula();

create trigger kira_sozlesmeleri_zaman before update on kira_sozlesmeleri for each row execute function zaman_damgasi();
create trigger kira_tarlalari_zaman before update on kira_tarlalari for each row execute function zaman_damgasi();
create trigger kira_odemeleri_zaman before update on kira_odemeleri for each row execute function zaman_damgasi();

-- Sahip + sezon bazli ozet. kalan: sozlesmelerden birinde tutar bossa hesaplanamaz (null).
create view kira_ozeti with (security_invoker = true) as
select s.sezon_id, s.muhatap_id,
       coalesce(sum(a.alan), 0) as kira_alani_da,
       sum(s.anlasilan_tutar) as anlasilan_tutar,
       coalesce(sum(o.odenen), 0) as odenen,
       case when bool_or(s.anlasilan_tutar is null) then null
            else sum(s.anlasilan_tutar) - coalesce(sum(o.odenen), 0) end as kalan,
       min(s.bitis) as en_yakin_bitis,
       coalesce(min(s.bitis) - bugun() <= 60, false) as bitis_uyarisi
from kira_sozlesmeleri s
left join lateral (select sum(kira_alani_da) as alan from kira_tarlalari where kira_id = s.id) a on true
left join lateral (select sum(tutar) as odenen from kira_odemeleri where kira_id = s.id and not iptal) o on true
where not s.iptal
group by s.sezon_id, s.muhatap_id;

-- Kira odemelerinin mahsul bazli firsat maliyeti (urunle haric). Pay: kira_alani_da orani, tarlanin mahsulune.
create or replace function kira_firsat_maliyeti(p_sezon_id bigint, p_bugun date default null)
  returns table (mahsul text, firsat_tl numeric)
  language plpgsql stable as $$
begin
  return query
  with alanlar as (
    select kira_id, sum(kira_alani_da) as toplam from kira_tarlalari group by kira_id
  ),
  paylar as (
    select t.mahsul as m, o.tarih as tarih,
           o.tutar * kt.kira_alani_da / al.toplam as pay
      from kira_odemeleri o
      join kira_sozlesmeleri s on s.id = o.kira_id
      join kira_tarlalari kt on kt.kira_id = s.id
      join alanlar al on al.kira_id = s.id and al.toplam > 0
      join tarlalar t on t.id = kt.tarla_id
     where s.sezon_id = p_sezon_id and not s.iptal and not o.iptal
       and o.yontem <> 'urunle' and t.mahsul is not null
  )
  select p.m,
         round(sum(firsat_hesapla(p.pay, p.tarih,
           case when p_bugun is null then satis_tarihi_al(p_sezon_id, p.m)
                else least(p_bugun, satis_tarihi_al(p_sezon_id, p.m)) end)), 2)
    from paylar p group by p.m;
end $$;
