-- kira alt kapisi: kira odemelerine islem_no, kart/cek yontemleri, odeme/iptal fonksiyonlari, kira_defteri gorunumu.
-- Tum fonksiyonlar invoker (security definer degil); erisimi tablo politikalari belirler.

alter table kira_odemeleri add column islem_no uuid;
create index kira_odemeleri_islem on kira_odemeleri (islem_no);

-- Yontem kumesi genisler (kart, cek). Kisit adi 005'teki satir ici kontrolden gelir.
alter table kira_odemeleri drop constraint kira_odemeleri_yontem_check;
alter table kira_odemeleri add constraint kira_odemeleri_yontem_check
  check (yontem in ('havale', 'nakit', 'kart', 'cek', 'urunle'));

create function kira_odemesi_ekle(p_kira_id bigint, p_tarih date, p_tutar numeric, p_yontem text,
                                  p_not text, p_islem_no uuid) returns bigint
  language plpgsql as $$
declare v_id bigint;
begin
  insert into kira_odemeleri (kira_id, tarih, tutar, yontem, notlar, islem_no)
  values (p_kira_id, p_tarih, p_tutar, p_yontem, p_not, coalesce(p_islem_no, gen_random_uuid()))
  returning id into v_id;
  return v_id;
end $$;

-- Ayni islem_no'lu odemeleri iptal eder; kac satir iptal edildigini dondurur.
create function kira_islem_iptal(p_islem_no uuid) returns integer
  language plpgsql as $$
declare v_n integer;
begin
  update kira_odemeleri set iptal = true where islem_no = p_islem_no and not iptal;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Defter satirlari (18 sutun, plan "Ledger row shape"). Iptal edilmis sozlesme ve odemeleri yok.
create view kira_defteri with (security_invoker = true) as
select finans_ciftlik() as ciftlik_id, 'kira'::text as kaynak, s.id::bigint as kaynak_id,
       ('kira:' || s.id)::text as yukumluluk, 'beklenen'::text as durum, 'cikis'::text as yon,
       null::date as tarih, s.sezon_id::bigint as sezon_id, s.muhatap_id::bigint as muhatap_id,
       'kira'::text as ne, null::text as mahsul, null::bigint as tarla_id, 'TL'::text as birim,
       s.anlasilan_tutar::numeric as miktar, s.anlasilan_tutar::numeric as tl_karsilik,
       null::text as yontem, null::uuid as islem_no,
       ((case s.tur when 'muvafakatname' then 'Muvafakatname ' else 'Kira ' end) || z.ad)::text as aciklama
  from kira_sozlesmeleri s join sezonlar z on z.id = s.sezon_id
 where not s.iptal and s.anlasilan_tutar is not null
union all
select finans_ciftlik(), 'kira_odeme', o.id, 'kira:' || o.kira_id, 'gerceklesen', 'cikis',
       o.tarih, s.sezon_id, s.muhatap_id, 'kira', null, null::bigint, 'TL',
       o.tutar::numeric, o.tutar::numeric, o.yontem, o.islem_no, o.notlar
  from kira_odemeleri o join kira_sozlesmeleri s on s.id = o.kira_id
 where not o.iptal and not s.iptal;

revoke all on function kira_odemesi_ekle(bigint, date, numeric, text, text, uuid) from public, anon;
revoke all on function kira_islem_iptal(uuid) from public, anon;
grant execute on function kira_odemesi_ekle(bigint, date, numeric, text, text, uuid) to authenticated, service_role;
grant execute on function kira_islem_iptal(uuid) to authenticated, service_role;
revoke all on kira_defteri from public, anon, authenticated;
grant select on kira_defteri to authenticated, service_role;
