-- Fieldmate finans, gocu 029 (1. bolum): alim duzeltme ve "odenenin altina inemez" korumalari.
-- Duzeltme = iptal et ve yeniden yaz: eski alim 'iptal' kalir, yeni alim ona baglanir.

-- 12345.5 -> '12.345,50' (yerel ayardan bagimsiz); hata iletilerinde kullanilir.
create function tl_yaz(p numeric) returns text
  language sql immutable as $$
    select regexp_replace(trunc(abs(round(p, 2)))::text, '(\d)(?=(\d{3})+$)', '\1.', 'g')
           || ',' || lpad((abs(round(p, 2)) * 100 % 100)::bigint::text, 2, '0')
  $$;
revoke all on function tl_yaz(numeric) from public, anon;
grant execute on function tl_yaz(numeric) to authenticated, service_role;

alter table alimlar add column duzeltilen_alim_id bigint references alimlar (id);

create or replace function alim_duzelt(p_alim_id bigint, p_taslak jsonb) returns bigint
  language plpgsql as $$
declare
  v_eski alimlar%rowtype;
  v_yeni bigint;
  v_odenen numeric;
  v_toplam numeric;
begin
  select * into v_eski from alimlar where id = p_alim_id for update;
  if not found then
    raise exception 'Alım bulunamadı.';
  end if;
  if v_eski.iptal then
    raise exception 'İptal edilmiş alım düzenlenemez.';
  end if;
  if v_eski.islem_no is not null then
    raise exception 'Bu kayıt bir peşin harcama; peşin harcamayı düzenle.';
  end if;
  v_yeni := alim_kaydet(p_taslak);
  update alimlar set duzeltilen_alim_id = p_alim_id where id = v_yeni;
  select coalesce(sum(tutar), 0) into v_odenen from odemeler where alim_id = p_alim_id and not iptal;
  v_toplam := alim_odenecek_toplam(v_yeni);
  if v_odenen > v_toplam then
    raise exception '% TL ödenmiş; yeni toplam % TL bundan az olamaz.',
      tl_yaz(v_odenen), tl_yaz(v_toplam);
  end if;
  update odemeler set alim_id = v_yeni where alim_id = p_alim_id and not iptal;
  update alimlar set iptal = true where id = p_alim_id;
  return v_yeni;
end $$;

-- Tutar, o ana kadar odenen/tahsil edilenin altina indirilemez (iptal edilmis kayit haric).
create function krediler_odenen_koru() returns trigger
  language plpgsql as $$
declare v_odenen numeric;
begin
  if new.iptal then return new; end if;
  select coalesce(sum(tutar), 0) into v_odenen from kredi_odemeleri where kredi_id = new.id and not iptal;
  if v_odenen > kredi_borcu(new.id) then
    raise exception '% TL ödenmiş; yeni borç % TL bundan az olamaz.',
      tl_yaz(v_odenen), tl_yaz(kredi_borcu(new.id));
  end if;
  return new;
end $$;
create trigger krediler_odenen_koru after update on krediler
  for each row execute function krediler_odenen_koru();

create function satislar_odenen_koru() returns trigger
  language plpgsql as $$
declare v_tahsil numeric;
begin
  if new.iptal then return new; end if;
  select coalesce(sum(tutar), 0) into v_tahsil from satis_tahsilatlari where satis_id = new.id and not iptal;
  if v_tahsil > new.net_tutar then
    raise exception '% TL tahsil edilmiş; yeni net tutar % TL bundan az olamaz.',
      tl_yaz(v_tahsil), tl_yaz(new.net_tutar);
  end if;
  return new;
end $$;
create trigger satislar_odenen_koru after update on satislar
  for each row execute function satislar_odenen_koru();

create function kira_sozlesmeleri_odenen_koru() returns trigger
  language plpgsql as $$
declare v_odenen numeric;
begin
  if new.iptal or new.anlasilan_tutar is null then return new; end if;
  select coalesce(sum(tutar), 0) into v_odenen from kira_odemeleri where kira_id = new.id and not iptal;
  if v_odenen > new.anlasilan_tutar then
    raise exception '% TL ödenmiş; anlaşılan tutar % TL bundan az olamaz.',
      tl_yaz(v_odenen), tl_yaz(new.anlasilan_tutar);
  end if;
  return new;
end $$;
create trigger kira_sozlesmeleri_odenen_koru after update on kira_sozlesmeleri
  for each row execute function kira_sozlesmeleri_odenen_koru();

revoke all on function alim_duzelt(bigint, jsonb) from public, anon;
revoke all on function krediler_odenen_koru() from public, anon;
revoke all on function satislar_odenen_koru() from public, anon;
revoke all on function kira_sozlesmeleri_odenen_koru() from public, anon;
grant execute on function alim_duzelt(bigint, jsonb) to authenticated, service_role;
grant execute on function krediler_odenen_koru() to authenticated, service_role;
grant execute on function satislar_odenen_koru() to authenticated, service_role;
grant execute on function kira_sozlesmeleri_odenen_koru() to authenticated, service_role;
