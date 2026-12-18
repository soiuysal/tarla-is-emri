-- ortak: ciftlik ve izin kapisi yardimcilari.
-- Pilot ciftligin kimligi public.ayarlar'da tutulur (anahtar 'ciftlik_id'); boylece
-- finans_ciftlik() security definer olmaz, yonetici olmayan RLS yuzunden null alir.
insert into public.ayarlar (anahtar, deger)
select 'ciftlik_id', c.ciftlik_id::text from isletme.ciftlikler c where c.kod = 'pilot'
on conflict (anahtar) do nothing;

create function finans_ciftlik() returns uuid
  language sql stable
  as $$ select deger::uuid from public.ayarlar where anahtar = 'ciftlik_id' $$;

-- Pilot ciftlik yoksa uygulama yuksek sesle dursun (sessiz null kalmasin).
do $$ begin if finans_ciftlik() is null then raise exception 'Pilot ciftlik bulunamadi'; end if; end $$;

-- p_kapi: izin kapisi (finans.defter, finans.kredi, ...). Roller R4'te bu govde
-- isletme.izin_kapsami'ni kullanacak; simdilik yalniz yonetici + pilot ciftlik.
create function finans_kapisi(p_ciftlik uuid, p_kapi text) returns boolean
  language sql stable
  as $$ select yonetici_mi() and p_ciftlik = finans_ciftlik() $$;

revoke all on function finans_ciftlik() from public, anon;
revoke all on function finans_kapisi(uuid, text) from public, anon;
grant execute on function finans_ciftlik() to authenticated, service_role;
grant execute on function finans_kapisi(uuid, text) to authenticated, service_role;
