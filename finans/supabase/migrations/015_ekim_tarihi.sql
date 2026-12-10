-- Tek mahsul kaydi: tarla_mahsul_gecmisi + ekim tarihi. tarlalar.mahsul (finans ve
-- harita kopyasi) bu kayittan turetilir. Tarihsiz kayit plandir, hicbir seyi degistirmez.
alter table tarla_mahsul_gecmisi add column ekim_tarihi date;

-- Sezon: 1 Eylul - 31 Agustos, ertesi yilin adini alir.
create or replace function mahsul_sezonu(p_gun date) returns int language sql immutable as $$
  select extract(year from p_gun)::int + case when extract(month from p_gun) >= 9 then 1 else 0 end
$$;

-- Ekili urun: ekim tarihi gelmis en son kayit. p_tarla bos ise tarihli kaydi olan tum tarlalar.
-- Tarihli kaydi hic olmayan tarlaya dokunulmaz.
create or replace function guncel_mahsul_yenile(p_tarla bigint default null, p_bugun date default null)
returns void language sql as $$
  update tarlalar t set mahsul = (
      select g.mahsul from tarla_mahsul_gecmisi g
       where g.tarla_id = t.id
         and g.ekim_tarihi <= coalesce(p_bugun, (now() at time zone 'Europe/Istanbul')::date)
       order by g.ekim_tarihi desc, g.yil desc, g.sira desc limit 1)
   where (p_tarla is null or t.id = p_tarla)
     and exists (select 1 from tarla_mahsul_gecmisi g
                  where g.tarla_id = t.id
                    and g.ekim_tarihi <= coalesce(p_bugun, (now() at time zone 'Europe/Istanbul')::date))
$$;

create or replace function mahsul_kaydi_degisti() returns trigger language plpgsql as $$
declare
  v_tarla bigint := case when tg_op = 'DELETE' then old.tarla_id else new.tarla_id end;
begin
  perform guncel_mahsul_yenile(v_tarla);
  -- Son tarihli kayit silindiyse urun bosalir.
  if tg_op <> 'INSERT' and old.ekim_tarihi is not null and not exists (
       select 1 from tarla_mahsul_gecmisi g where g.tarla_id = v_tarla and g.ekim_tarihi is not null) then
    update tarlalar set mahsul = null where id = v_tarla;
  end if;
  return null;
end $$;

create trigger tarla_mahsul_gecmisi_guncel
  after insert or update or delete on tarla_mahsul_gecmisi
  for each row execute function mahsul_kaydi_degisti();

-- Dosyadan ice aktarma: verilen sezonun kayitlari dosyadakiyle degisir (tek islemde).
create or replace function mahsul_ice_aktar(p_sezon int, p_satirlar jsonb) returns int language plpgsql as $$
declare
  r record;
  v_id bigint;
  n int := 0;
begin
  for r in select * from jsonb_to_recordset(p_satirlar) as x(tarla_id text, ad text, alan_da numeric, mahsul text) loop
    continue when coalesce(trim(r.mahsul), '') = '';
    select id into v_id from tarlalar where tarla_id = r.tarla_id;
    if v_id is null then
      insert into tarlalar (tarla_id, ad, alan_da) values (r.tarla_id, r.ad, coalesce(r.alan_da, 0)) returning id into v_id;
    end if;
    delete from tarla_mahsul_gecmisi where tarla_id = v_id and yil = p_sezon;
    insert into tarla_mahsul_gecmisi (tarla_id, yil, sira, mahsul, ekim_tarihi)
      values (v_id, p_sezon, 1, trim(r.mahsul), make_date(p_sezon - 1, 9, 1));
    n := n + 1;
  end loop;
  return n;
end $$;

-- Mevcut veriyi yeni kurala tasir.
create or replace function mahsul_geri_doldur(p_bugun date default null) returns void language plpgsql as $$
declare
  v_bugun date := coalesce(p_bugun, (now() at time zone 'Europe/Istanbul')::date);
  v_sezon int := mahsul_sezonu(v_bugun);
begin
  update tarla_mahsul_gecmisi
     set ekim_tarihi = least((olusturma_zamani at time zone 'Europe/Istanbul')::date, v_bugun)
   where yil = v_sezon and ekim_tarihi is null;
  insert into tarla_mahsul_gecmisi (tarla_id, yil, sira, mahsul, ekim_tarihi)
  select t.id, v_sezon, 1, t.mahsul, make_date(v_sezon - 1, 9, 1)
    from tarlalar t
   where t.mahsul is not null
     and not exists (select 1 from tarla_mahsul_gecmisi g where g.tarla_id = t.id and g.yil = v_sezon);
end $$;

select mahsul_geri_doldur();

revoke execute on function mahsul_sezonu(date), guncel_mahsul_yenile(bigint, date), mahsul_kaydi_degisti(),
  mahsul_ice_aktar(int, jsonb), mahsul_geri_doldur(date) from public, anon;
grant execute on function mahsul_sezonu(date), guncel_mahsul_yenile(bigint, date), mahsul_kaydi_degisti(),
  mahsul_ice_aktar(int, jsonb), mahsul_geri_doldur(date) to authenticated;

-- Apps Script servis anahtariyla cagirir.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function mahsul_sezonu(date), guncel_mahsul_yenile(bigint, date), mahsul_ice_aktar(int, jsonb) to service_role;
  end if;
end $$;
