-- Fieldmate finans modulu, gocu 007: satir duzeyi guvenlik. Yalnizca `yoneticiler`'deki kullanici okur/yazar.
-- Anon anahtar tek basina hicbir sey okutmaz. Gorunumler security_invoker, fonksiyonlar cagiranin yetkisiyle calisir.

-- yoneticiler tablosunun kendi politikasinda ozyineleme olmasin diye RLS'i atlayan dar bir yardimci.
create or replace function yonetici_mi() returns boolean
  language sql stable security definer set search_path = public, pg_temp
  as $$ select exists (select 1 from public.yoneticiler where kullanici_id = auth.uid()) $$;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists yonetici_hepsi on %I', t);
    execute format('create policy yonetici_hepsi on %I for all to authenticated using (yonetici_mi()) with check (yonetici_mi())', t);
  end loop;
end $$;

-- Yetkiler: once her seyi kapat, sonra yalniz gerekeni ac. Silme yok (iptal var); tek istisna turetilmis
-- kullanim dagitimi satirlarinin yeniden uretilmesi.
revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all sequences in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

grant usage on schema public to anon, authenticated;
grant select, insert, update on all tables in schema public to authenticated;
grant delete on kullanim_dagitimlari to authenticated;
grant execute on all functions in schema public to authenticated;

-- Sonradan eklenen nesneler anon/authenticated'a otomatik acilmasin.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;

-- Yedek betigi (Apps Script, servis anahtari) icin: yeni Supabase projelerinde service_role'e otomatik yetki verilmez.
-- service_role RLS'i zaten asar; burada yalniz tablo/sira yetkisi verilir. Anonim ve herkese acik erisim degismez.
grant usage on schema public to service_role;
grant select, insert, update on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
