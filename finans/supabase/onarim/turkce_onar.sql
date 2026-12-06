-- Bozuk Turkce karakterleri (Mac Roman olarak okunmus UTF-8) tum metin kolonlarinda onarir.
-- Tekrar calistirmak zararsizdir (bozuk dizi kalmadiysa hicbir seye dokunmaz).
create or replace function pg_temp.onar(t text) returns text language sql immutable as $$
  select replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(t,
    'ƒü','ğ'),'ƒû','Ğ'),'√º','ü'),'√ú','Ü'),'≈ü','ş'),'≈û','Ş'),'ƒ±','ı'),'ƒ∞','İ'),'√∂','ö'),'√ñ','Ö'),'√ß','ç'),'√á','Ç')
$$;
do $$
declare k record;
begin
  for k in select table_name, column_name from information_schema.columns
           where table_schema='public' and data_type in ('text','character varying')
             and table_name in (select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE') loop
    execute format('update public.%I set %I = pg_temp.onar(%I) where %I ~ ''[√ƒ≈]''', k.table_name, k.column_name, k.column_name, k.column_name);
  end loop;
end $$;
select ad from girdiler limit 5;
