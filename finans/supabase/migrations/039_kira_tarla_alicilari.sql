-- Fieldmate, gocu 039: tarlanin kalici "kira odenen kisiler" kaydi ve sozlesme tarlalarinin kurallari.
-- Kayit (tarla_kira_alicilari) sezonsuzdur ve tarla kartindan duzenlenir; sezon sozlesmeleri ondan beslenir.
-- Tasarim: docs/superpowers/specs/2026-12-22-kira-sozlesme-tarlalari-design.md
-- Tum fonksiyonlar invoker; erisimi tablo politikalari belirler. Canliya arayuzden ONCE uygulanir.

create table tarla_kira_alicilari (
  id bigint generated always as identity primary key,
  ciftlik_id uuid not null default finans_ciftlik() references isletme.ciftlikler (ciftlik_id),
  tarla_id bigint not null references tarlalar (id),
  muhatap_id bigint not null references muhataplar (id),
  tur text not null default 'kira' check (tur in ('kira', 'muvafakatname')),
  hisse_orani numeric(6, 4) not null default 1 check (hisse_orani > 0 and hisse_orani <= 1),
  -- Tarlanin bir parcasi, temiz bir pay degil: alan elle verilmistir (da).
  ozel_alan_da numeric(10, 2) check (ozel_alan_da is null or ozel_alan_da >= 0),
  aktif boolean not null default true, -- tarladan cikan kisi silinmez, pasif olur
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);
create unique index tarla_kira_alicilari_tek on tarla_kira_alicilari (tarla_id, muhatap_id) where aktif;
create trigger tarla_kira_alicilari_zaman before update on tarla_kira_alicilari for each row execute function zaman_damgasi();
alter table tarla_kira_alicilari enable row level security;
create policy kapi_hepsi on tarla_kira_alicilari for all to authenticated
  using (yonetici_mi() and finans_kapisi(ciftlik_id, 'finans.kira'))
  with check (yonetici_mi() and finans_kapisi(ciftlik_id, 'finans.kira'));
revoke all on tarla_kira_alicilari from public, anon, authenticated;
grant select, insert, update on tarla_kira_alicilari to authenticated;
grant select, insert, update on tarla_kira_alicilari to service_role;
grant usage, select on all sequences in schema public to service_role;
grant delete on kira_tarlalari to authenticated;

alter table kira_tarlalari add column ozel_alan boolean not null default false;
alter table sezonlar add column kira_acildi boolean not null default false;

-- Bir kerelik doldurma. Payi yazilmamis (1) ama alani tarladan farkli satir ozel alandir;
-- payi yazili satirda fark, tarla alani sonradan degistigi icindir: yeni alana gore duzeltilir.
update kira_tarlalari kt set ozel_alan = true
  from tarlalar t where t.id = kt.tarla_id and kt.hisse_orani = 1 and abs(kt.kira_alani_da - t.alan_da) > 0.05;
update kira_tarlalari kt set kira_alani_da = round(t.alan_da * kt.hisse_orani, 2)
  from tarlalar t, kira_sozlesmeleri s, sezonlar z
 where t.id = kt.tarla_id and s.id = kt.kira_id and z.id = s.sezon_id and z.bitis >= bugun()
   and kt.hisse_orani < 1 and abs(kt.kira_alani_da - t.alan_da * kt.hisse_orani) > 0.05;
insert into tarla_kira_alicilari (tarla_id, muhatap_id, tur, hisse_orani, ozel_alan_da)
select kt.tarla_id, s.muhatap_id, s.tur, kt.hisse_orani, case when kt.ozel_alan then kt.kira_alani_da end
  from kira_tarlalari kt
  join kira_sozlesmeleri s on s.id = kt.kira_id and not s.iptal
  join sezonlar z on z.id = s.sezon_id and bugun() between z.baslangic and z.bitis
 order by s.id
on conflict (tarla_id, muhatap_id) where aktif do nothing;
update sezonlar set kira_acildi = true where baslangic <= bugun();

-- ---- Yardimcilar ----

create function kira_bugunku_sezon() returns bigint language sql stable as
$$ select id from sezonlar where bugun() between baslangic and bitis $$;

create function kira_sezonu_bitti(p_sezon_id bigint) returns boolean language sql stable as
$$ select exists (select 1 from sezonlar where id = p_sezon_id and bitis < bugun()) $$;

create function kira_odemesi_var(p_kira_id bigint) returns boolean language sql stable as
$$ select exists (select 1 from kira_odemeleri where kira_id = p_kira_id and not iptal) $$;

-- Tarlanin o sezondaki dolu payi (ozel alan: alan / tarla alani).
create function kira_sezon_payi(p_sezon_id bigint, p_tarla_id bigint) returns numeric language sql stable as $$
  select coalesce(sum(case when kt.ozel_alan and t.alan_da > 0 then kt.kira_alani_da / t.alan_da else kt.hisse_orani end), 0)
    from kira_tarlalari kt
    join kira_sozlesmeleri s on s.id = kt.kira_id and not s.iptal and s.sezon_id = p_sezon_id
    join tarlalar t on t.id = kt.tarla_id
   where kt.tarla_id = p_tarla_id
$$;

create function kira_kayit_payi_denetle(p_tarla_id bigint) returns void language plpgsql as $$
begin
  if (select sum(case when a.ozel_alan_da is not null and t.alan_da > 0 then a.ozel_alan_da / t.alan_da else a.hisse_orani end)
        from tarla_kira_alicilari a join tarlalar t on t.id = a.tarla_id where a.aktif and a.tarla_id = p_tarla_id) > 1.005 then
    raise exception 'Kira paylarının toplamı 1''i geçiyor.';
  end if;
end $$;

create function kira_tarlasi_denetle(p_tarla_id bigint, p_hisse numeric) returns void language plpgsql as $$
declare t tarlalar;
begin
  if p_hisse is null or p_hisse <= 0 or p_hisse > 1 then raise exception 'Pay 0 ile 1 arasında olmalı.'; end if;
  select * into t from tarlalar where id = p_tarla_id for update;
  if not found then raise exception 'Tarla bulunamadı.'; end if;
  if t.yonetim_turu is null or t.yonetim_turu not in ('icar', 'musterek') then
    raise exception '% için önce tarla kartında Yönetim şekli icar ya da müşterek seçilmeli.', t.ad;
  end if;
end $$;

-- Kisinin o sezondaki ayni turden sozlesmesi; yoksa sezon tarihleriyle yenisi.
create function kira_sozlesmesi_bul(p_sezon_id bigint, p_muhatap_id bigint, p_tur text) returns bigint language plpgsql as $$
declare v_id bigint;
begin
  select id into v_id from kira_sozlesmeleri
   where sezon_id = p_sezon_id and muhatap_id = p_muhatap_id and tur = p_tur and not iptal order by id limit 1;
  if v_id is null then
    insert into kira_sozlesmeleri (sezon_id, muhatap_id, tur, baslangic, bitis)
    select p_sezon_id, p_muhatap_id, p_tur, baslangic, bitis from sezonlar where id = p_sezon_id returning id into v_id;
  end if;
  return v_id;
end $$;

create function kira_satiri_yaz(p_kira_id bigint, p_tarla_id bigint, p_hisse numeric, p_ozel numeric) returns void language sql as $$
  insert into kira_tarlalari (kira_id, tarla_id, hisse_orani, kira_alani_da, ozel_alan)
  select p_kira_id, id, round(p_hisse, 4), coalesce(p_ozel, round(alan_da * p_hisse, 2)), p_ozel is not null
    from tarlalar where id = p_tarla_id
$$;

-- ---- Koruma ve izleme tetikleyicileri ----

create function kira_tarlalari_gecmis_koru() returns trigger language plpgsql as $$
begin
  if kira_sezonu_bitti((select sezon_id from kira_sozlesmeleri where id = old.kira_id)) then
    raise exception 'Biten sezonun sözleşme tarlaları değiştirilemez.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger kira_tarlalari_gecmis_koru before update or delete on kira_tarlalari
  for each row execute function kira_tarlalari_gecmis_koru();

create function kira_sozlesmeleri_gecmis_koru() returns trigger language plpgsql as $$
begin
  if kira_sezonu_bitti(old.sezon_id) then
    raise exception 'Biten sezonun sözleşmesi iptal edilemez, kişisi ve sezonu değiştirilemez.';
  end if;
  return new;
end $$;
create trigger kira_sozlesmeleri_gecmis_koru before update on kira_sozlesmeleri for each row
  when (new.iptal is distinct from old.iptal or new.muhatap_id is distinct from old.muhatap_id or new.sezon_id is distinct from old.sezon_id)
  execute function kira_sozlesmeleri_gecmis_koru();

-- Kira sekmesinde iptal ya da tur degisikligi tarla kaydina da yansir (yalniz bugunku sezon).
create function kira_sozlesmesi_kayda_yansit() returns trigger language plpgsql as $$
begin
  if new.sezon_id is distinct from kira_bugunku_sezon() then return new; end if;
  if new.iptal and not old.iptal then
    update tarla_kira_alicilari a set aktif = false from kira_tarlalari kt
     where a.aktif and kt.kira_id = new.id and a.tarla_id = kt.tarla_id and a.muhatap_id = old.muhatap_id and a.tur = old.tur;
  elsif new.tur is distinct from old.tur then
    update tarla_kira_alicilari a set tur = new.tur from kira_tarlalari kt
     where a.aktif and kt.kira_id = new.id and a.tarla_id = kt.tarla_id and a.muhatap_id = new.muhatap_id;
  end if;
  return new;
end $$;
create trigger kira_sozlesmesi_kayda_yansit after update on kira_sozlesmeleri for each row
  when (new.iptal is distinct from old.iptal or new.tur is distinct from old.tur)
  execute function kira_sozlesmesi_kayda_yansit();

-- ---- Kayit -> bugunku sezon ----

-- Odemesi olan sozlesmenin satiri oldugu gibi kalir (degisiklik yeni sezonda gecerli olur).
create function kira_sezonu_uyarla(p_tarla_id bigint) returns text language plpgsql as $$
declare
  v_sezon bigint := kira_bugunku_sezon();
  r record;
begin
  if v_sezon is null then return 'yeni_sezon'; end if;
  for r in select kt.id, kt.kira_id from kira_tarlalari kt
             join kira_sozlesmeleri s on s.id = kt.kira_id and not s.iptal and s.sezon_id = v_sezon
            where kt.tarla_id = p_tarla_id and not kira_odemesi_var(s.id)
              and not exists (select 1 from tarla_kira_alicilari a
                               where a.aktif and a.tarla_id = p_tarla_id and a.muhatap_id = s.muhatap_id and a.tur = s.tur)
  loop
    if (select count(*) from kira_tarlalari where kira_id = r.kira_id) = 1 then
      update kira_sozlesmeleri set iptal = true where id = r.kira_id; -- satiri kayit olarak kalir
    else
      delete from kira_tarlalari where id = r.id;
    end if;
  end loop;

  update kira_tarlalari kt
     set hisse_orani = a.hisse_orani, ozel_alan = a.ozel_alan_da is not null,
         kira_alani_da = coalesce(a.ozel_alan_da, round(t.alan_da * a.hisse_orani, 2))
    from kira_sozlesmeleri s, tarla_kira_alicilari a, tarlalar t
   where s.id = kt.kira_id and not s.iptal and s.sezon_id = v_sezon and not kira_odemesi_var(s.id)
     and kt.tarla_id = p_tarla_id and t.id = p_tarla_id
     and a.aktif and a.tarla_id = p_tarla_id and a.muhatap_id = s.muhatap_id and a.tur = s.tur
     and (kt.hisse_orani, kt.ozel_alan) is distinct from (a.hisse_orani, a.ozel_alan_da is not null);

  for r in select a.*, case when a.ozel_alan_da is not null and t.alan_da > 0 then a.ozel_alan_da / t.alan_da else a.hisse_orani end as pay
             from tarla_kira_alicilari a join tarlalar t on t.id = a.tarla_id
            where a.aktif and a.tarla_id = p_tarla_id
              and not exists (select 1 from kira_tarlalari kt join kira_sozlesmeleri s on s.id = kt.kira_id
                               where kt.tarla_id = p_tarla_id and s.sezon_id = v_sezon and not s.iptal and s.muhatap_id = a.muhatap_id)
            order by a.id
  loop
    if kira_sezon_payi(v_sezon, p_tarla_id) + r.pay <= 1.005 then
      perform kira_satiri_yaz(kira_sozlesmesi_bul(v_sezon, r.muhatap_id, r.tur), p_tarla_id, r.hisse_orani, r.ozel_alan_da);
    end if;
  end loop;

  return case when exists (
    select 1 from (select s.muhatap_id, kt.hisse_orani from kira_tarlalari kt
                     join kira_sozlesmeleri s on s.id = kt.kira_id and not s.iptal and s.sezon_id = v_sezon
                    where kt.tarla_id = p_tarla_id) x
      full join (select muhatap_id, hisse_orani from tarla_kira_alicilari where aktif and tarla_id = p_tarla_id) y using (muhatap_id, hisse_orani)
     where x.muhatap_id is null or y.muhatap_id is null) then 'yeni_sezon' else 'simdi' end;
end $$;

-- ---- Tarla karti ----
-- Donus: 'simdi' ya da 'yeni_sezon' (bu sezon odeme yapildigi icin degisiklik yeni sezonda gecerli).

create function tarla_alici_ekle(p_tarla_id bigint, p_muhatap_id bigint, p_hisse numeric) returns text language plpgsql as $$
begin
  perform kira_tarlasi_denetle(p_tarla_id, p_hisse);
  if exists (select 1 from tarla_kira_alicilari where aktif and tarla_id = p_tarla_id and muhatap_id = p_muhatap_id) then
    raise exception 'Bu kişi bu tarlada zaten var.';
  end if;
  insert into tarla_kira_alicilari (tarla_id, muhatap_id, hisse_orani) values (p_tarla_id, p_muhatap_id, round(p_hisse, 4));
  perform kira_kayit_payi_denetle(p_tarla_id);
  return kira_sezonu_uyarla(p_tarla_id);
end $$;

create function tarla_alici_degistir(p_tarla_id bigint, p_eski bigint, p_yeni bigint, p_hisse numeric) returns text language plpgsql as $$
declare a tarla_kira_alicilari; v_kira bigint;
begin
  perform kira_tarlasi_denetle(p_tarla_id, p_hisse);
  select * into a from tarla_kira_alicilari where aktif and tarla_id = p_tarla_id and muhatap_id = p_eski;
  if not found then raise exception 'Kişi bu tarlada bulunamadı; sayfayı yenile.'; end if;
  if p_yeni <> p_eski and exists (select 1 from tarla_kira_alicilari where aktif and tarla_id = p_tarla_id and muhatap_id = p_yeni) then
    raise exception 'Bu kişi bu tarlada zaten var.';
  end if;
  update tarla_kira_alicilari
     set muhatap_id = p_yeni, hisse_orani = round(p_hisse, 4),
         ozel_alan_da = case when round(p_hisse, 4) = a.hisse_orani then a.ozel_alan_da end
   where id = a.id;
  perform kira_kayit_payi_denetle(p_tarla_id);
  -- Tek tarlali, odemesiz sozlesme tutariyla birlikte yeni kisiye gecer (yeni kisinin sozlesmesi yoksa).
  if p_yeni <> p_eski then
    select s.id into v_kira from kira_sozlesmeleri s join kira_tarlalari kt on kt.kira_id = s.id and kt.tarla_id = p_tarla_id
     where s.sezon_id = kira_bugunku_sezon() and s.muhatap_id = p_eski and s.tur = a.tur and not s.iptal and not kira_odemesi_var(s.id)
       and (select count(*) from kira_tarlalari x where x.kira_id = s.id) = 1
       and not exists (select 1 from kira_sozlesmeleri y where y.sezon_id = s.sezon_id and y.muhatap_id = p_yeni and not y.iptal
                        and (y.tur = s.tur or exists (select 1 from kira_tarlalari yt where yt.kira_id = y.id and yt.tarla_id = p_tarla_id)));
    if v_kira is not null then update kira_sozlesmeleri set muhatap_id = p_yeni where id = v_kira; end if;
  end if;
  return kira_sezonu_uyarla(p_tarla_id);
end $$;

create function tarla_alici_cikar(p_tarla_id bigint, p_muhatap_id bigint) returns text language plpgsql as $$
begin
  perform 1 from tarlalar where id = p_tarla_id for update;
  update tarla_kira_alicilari set aktif = false where aktif and tarla_id = p_tarla_id and muhatap_id = p_muhatap_id;
  if not found then raise exception 'Kişi bu tarlada bulunamadı; sayfayı yenile.'; end if;
  return kira_sezonu_uyarla(p_tarla_id);
end $$;

-- Alan degisince payli satirlar da uyar; tarla artik kiralik degilse kisiler cikar.
create function tarla_kiraya_yansit() returns trigger language plpgsql as $$
begin
  if new.alan_da is distinct from old.alan_da then
    update kira_tarlalari kt set kira_alani_da = round(new.alan_da * kt.hisse_orani, 2)
      from kira_sozlesmeleri s join sezonlar z on z.id = s.sezon_id
     where s.id = kt.kira_id and kt.tarla_id = new.id and not kt.ozel_alan and z.bitis >= bugun();
  end if;
  if new.yonetim_turu is distinct from old.yonetim_turu and coalesce(new.yonetim_turu, '') not in ('icar', 'musterek') then
    update tarla_kira_alicilari set aktif = false where aktif and tarla_id = new.id;
    if found then perform kira_sezonu_uyarla(new.id); end if;
  end if;
  return new;
end $$;
create trigger tarla_kiraya_yansit after update of alan_da, yonetim_turu on tarlalar
  for each row execute function tarla_kiraya_yansit();

-- ---- Kira sekmesi ----

create function kira_tarla_ekle(p_kira_id bigint, p_tarla_id bigint, p_hisse numeric) returns void language plpgsql as $$
declare s kira_sozlesmeleri;
begin
  select * into s from kira_sozlesmeleri where id = p_kira_id and not iptal for update;
  if not found then raise exception 'Sözleşme bulunamadı.'; end if;
  if kira_sezonu_bitti(s.sezon_id) and exists (select 1 from kira_tarlalari where kira_id = s.id)
     and coalesce(current_setting('fieldmate.kira_aciliyor', true), '') <> 'evet' then
    raise exception 'Biten sezonun sözleşme tarlaları değiştirilemez.';
  end if;
  perform kira_tarlasi_denetle(p_tarla_id, p_hisse);
  if exists (select 1 from kira_tarlalari kt join kira_sozlesmeleri x on x.id = kt.kira_id
              where kt.tarla_id = p_tarla_id and x.sezon_id = s.sezon_id and x.muhatap_id = s.muhatap_id and not x.iptal) then
    raise exception 'Bu kişi bu tarlada zaten var.';
  end if;
  if kira_sezon_payi(s.sezon_id, p_tarla_id) + p_hisse > 1.005 then
    raise exception 'Kira paylarının toplamı 1''i geçiyor.';
  end if;
  perform kira_satiri_yaz(s.id, p_tarla_id, p_hisse, null);
  if s.sezon_id = kira_bugunku_sezon() then
    insert into tarla_kira_alicilari (tarla_id, muhatap_id, tur, hisse_orani) values (p_tarla_id, s.muhatap_id, s.tur, round(p_hisse, 4))
    on conflict (tarla_id, muhatap_id) where aktif do update set tur = excluded.tur, hisse_orani = excluded.hisse_orani, ozel_alan_da = null;
    perform kira_kayit_payi_denetle(p_tarla_id);
  end if;
end $$;

-- Donus: 'cikti' ya da 'iptal' (son tarlaydi, odemesiz sozlesme iptal edildi).
create function kira_tarla_cikar(p_kira_id bigint, p_tarla_id bigint) returns text language plpgsql as $$
declare s kira_sozlesmeleri;
begin
  select * into s from kira_sozlesmeleri where id = p_kira_id and not iptal for update;
  if not found or not exists (select 1 from kira_tarlalari where kira_id = p_kira_id and tarla_id = p_tarla_id) then
    raise exception 'Tarla bu sözleşmede bulunamadı; sayfayı yenile.';
  end if;
  if (select count(*) from kira_tarlalari where kira_id = p_kira_id) = 1 then
    if kira_odemesi_var(p_kira_id) then
      raise exception 'Bu, ödemesi olan sözleşmenin son tarlası; çıkarmak için önce ödemeleri iptal et.';
    end if;
    update kira_sozlesmeleri set iptal = true where id = p_kira_id; -- tetikleyici tarla kaydini da siler
    return 'iptal';
  end if;
  delete from kira_tarlalari where kira_id = p_kira_id and tarla_id = p_tarla_id;
  if s.sezon_id = kira_bugunku_sezon() then
    update tarla_kira_alicilari set aktif = false where aktif and tarla_id = p_tarla_id and muhatap_id = s.muhatap_id and tur = s.tur;
  end if;
  return 'cikti';
end $$;

-- p_tarlalar: [{"tarla_id": 1, "hisse_orani": 0.25}, ...]. Biten sezona da (unutulan) sozlesme girilebilir.
create function kira_sozlesmesi_ac(p_sezon_id bigint, p_muhatap_id bigint, p_tur text, p_tutar numeric,
                                   p_baslangic date, p_bitis date, p_notlar text, p_tarlalar jsonb) returns bigint language plpgsql as $$
declare v_id bigint; r record;
begin
  if coalesce(jsonb_array_length(p_tarlalar), 0) = 0 then raise exception 'En az bir tarla seçilmeli.'; end if;
  insert into kira_sozlesmeleri (sezon_id, muhatap_id, tur, anlasilan_tutar, baslangic, bitis, notlar)
  values (p_sezon_id, p_muhatap_id, p_tur, p_tutar, p_baslangic, p_bitis, p_notlar) returning id into v_id;
  perform set_config('fieldmate.kira_aciliyor', 'evet', true);
  for r in select * from jsonb_to_recordset(p_tarlalar) as x(tarla_id bigint, hisse_orani numeric) loop
    perform kira_tarla_ekle(v_id, r.tarla_id, r.hisse_orani);
  end loop;
  perform set_config('fieldmate.kira_aciliyor', '', true);
  return v_id;
end $$;

-- ---- Yeni sezon ----

-- Bugunku sezonun sozlesmelerini tarla kayitlarindan bir kez acar (tutarlar bos).
create function kira_sezonunu_ac() returns void language plpgsql as $$
declare v_sezon bigint; r record;
begin
  update sezonlar set kira_acildi = true where id = kira_bugunku_sezon() and not kira_acildi returning id into v_sezon;
  if v_sezon is null then return; end if;
  for r in select a.* from tarla_kira_alicilari a join tarlalar t on t.id = a.tarla_id
            where a.aktif and t.aktif and t.yonetim_turu in ('icar', 'musterek')
              and not exists (select 1 from kira_tarlalari kt join kira_sozlesmeleri s on s.id = kt.kira_id
                               where kt.tarla_id = a.tarla_id and s.sezon_id = v_sezon and not s.iptal and s.muhatap_id = a.muhatap_id)
            order by a.muhatap_id, a.id
  loop
    perform kira_satiri_yaz(kira_sozlesmesi_bul(v_sezon, r.muhatap_id, r.tur), r.tarla_id, r.hisse_orani, r.ozel_alan_da);
  end loop;
end $$;

-- 001'deki govde + bugunku sezonsa kira sozlesmelerini ac.
create or replace function sezon_garanti(p_tarih date) returns bigint
  language plpgsql as $$
declare
  v_yil integer := case when extract(month from p_tarih) >= 9
                        then extract(year from p_tarih)::integer
                        else extract(year from p_tarih)::integer - 1 end;
  v_ad text := v_yil || '-' || (v_yil + 1);
  v_id bigint;
begin
  select id into v_id from sezonlar where ad = v_ad;
  if v_id is null then
    insert into sezonlar (ad, baslangic, bitis)
    values (v_ad, make_date(v_yil, 9, 1), make_date(v_yil + 1, 8, 31))
    on conflict (ad) do nothing;
    select id into v_id from sezonlar where ad = v_ad;
  end if;
  if exists (select 1 from sezonlar where id = v_id and not kira_acildi and bugun() between baslangic and bitis) then
    perform kira_sezonunu_ac();
  end if;
  return v_id;
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname in ('kira_bugunku_sezon', 'kira_sezonu_bitti', 'kira_odemesi_var', 'kira_sezon_payi',
              'kira_kayit_payi_denetle', 'kira_tarlasi_denetle', 'kira_sozlesmesi_bul', 'kira_satiri_yaz', 'kira_tarlalari_gecmis_koru',
              'kira_sozlesmeleri_gecmis_koru', 'kira_sozlesmesi_kayda_yansit', 'kira_sezonu_uyarla', 'tarla_alici_ekle', 'tarla_alici_degistir',
              'tarla_alici_cikar', 'tarla_kiraya_yansit', 'kira_tarla_ekle', 'kira_tarla_cikar', 'kira_sozlesmesi_ac', 'kira_sezonunu_ac')
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
