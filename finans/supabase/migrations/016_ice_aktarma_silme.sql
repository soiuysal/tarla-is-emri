-- mahsul_ice_aktar sunucu anahtariyla calisir ve sezonun eski kayitlarini siler.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant delete on tarla_mahsul_gecmisi to service_role;
  end if;
end $$;
