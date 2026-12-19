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
  -- Net tutar degisince tahsil_tarihi eskimesin (ic guncelleme net_tutari degistirmez, dongu yok).
  if new.net_tutar is distinct from old.net_tutar then
    perform satis_tahsil_tarihi_yenile(new.id);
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

-- Kredi duzenlenirken banka adi ayni kaldiysa kisiyi yeniden baglama
-- ("Kisiyi duzenle" ile yeniden adlandirilmis kisi bosta kalmasin). Gerisi 021 ile ayni.
create or replace function krediler_muhatap_bagla() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.banka is not distinct from old.banka then
    return new;
  end if;
  select id into new.muhatap_id from muhataplar
   where tur = 'kurum' and lower(btrim(ad)) = lower(btrim(new.banka))
   order by id limit 1;
  if new.muhatap_id is null then
    insert into muhataplar (ad, tur) values (btrim(new.banka), 'kurum') returning id into new.muhatap_id;
  end if;
  return new;
end $$;

revoke all on function alim_duzelt(bigint, jsonb) from public, anon;
revoke all on function krediler_odenen_koru() from public, anon;
revoke all on function satislar_odenen_koru() from public, anon;
revoke all on function kira_sozlesmeleri_odenen_koru() from public, anon;
grant execute on function alim_duzelt(bigint, jsonb) to authenticated, service_role;
grant execute on function krediler_odenen_koru() to authenticated, service_role;
grant execute on function satislar_odenen_koru() to authenticated, service_role;
grant execute on function kira_sozlesmeleri_odenen_koru() to authenticated, service_role;

-- ---- Odeme / tahsilat / pesin harcama duzeltme (islem_no uzerinden) ----

-- Bir islemin (islem_no) iptal edilmemis satirlarini ve turunu dondurur.
create or replace function islem_getir(p_islem_no uuid) returns jsonb
  language plpgsql stable as $$
declare
  v_satirlar jsonb;
  v_ilk jsonb;
  v_pesin jsonb;
  v_alim alimlar%rowtype;
begin
  select * into v_alim from alimlar where islem_no = p_islem_no and not iptal limit 1;
  select jsonb_agg(jsonb_build_object('kaynak', t.kaynak, 'kaynak_id', t.kaynak_id, 'tutar', t.tutar) order by t.sira, t.id),
         (array_agg(jsonb_build_object('yon', t.yon, 'tarih', t.tarih, 'yontem', t.yontem, 'not', t.notlar) order by t.sira, t.id))[1]
    into v_satirlar, v_ilk
  from (
    select 1 as sira, id, 'alim'::text as kaynak, alim_id as kaynak_id, tutar, 'cikis'::text as yon, tarih, yontem, notlar
      from odemeler where islem_no = p_islem_no and not iptal
    union all
    select 2, id, 'kira', kira_id, tutar, 'cikis', tarih, yontem, notlar
      from kira_odemeleri where islem_no = p_islem_no and not iptal
    union all
    select 3, id, 'kredi', kredi_id, tutar, 'cikis', tarih, yontem, notlar
      from kredi_odemeleri where islem_no = p_islem_no and not iptal
    union all
    select 4, id, 'satis', satis_id, tutar, 'giris', tarih, yontem, notlar
      from satis_tahsilatlari where islem_no = p_islem_no and not iptal
  ) t;
  if v_satirlar is null then
    raise exception 'İşlem bulunamadı.';
  end if;
  if v_alim.id is not null then
    select jsonb_build_object(
             'kategori_id', k.kategori_id, 'personel_id', k.personel_id, 'muhatap_id', v_alim.muhatap_id,
             'mahsul', k.mahsul, 'aciklama', k.aciklama, 'tutar', k.tutar,
             'tarih', v_ilk->>'tarih', 'yontem', v_ilk->>'yontem', 'not', v_alim.notlar)
      into v_pesin
      from alim_kalemleri k where k.alim_id = v_alim.id order by k.id limit 1;
  end if;
  return jsonb_build_object('tur', case when v_alim.id is not null then 'pesin' else 'odeme' end,
    'yon', v_ilk->>'yon', 'tarih', v_ilk->>'tarih', 'yontem', v_ilk->>'yontem', 'not', v_ilk->>'not',
    'satirlar', v_satirlar, 'pesin', v_pesin);
end $$;

-- Odeme / tahsilat duzeltme (yerinde). Tarih, yontem, not her zaman; tutar yalniz tek satirli islemde.
-- Kalan borc ve tarih kurallarini mevcut dogrulama tetikleyicileri uygular.
create or replace function islem_duzelt(p_islem_no uuid, p_taslak jsonb) returns uuid
  language plpgsql as $$
declare
  v_tarih date := nullif(p_taslak->>'tarih', '')::date;
  v_yontem text := nullif(p_taslak->>'yontem', '');
  v_not_var boolean := p_taslak ? 'not';
  v_not text := nullif(p_taslak->>'not', '');
  v_tutar_var boolean := nullif(p_taslak->>'tutar', '') is not null;
  v_tutar numeric := nullif(p_taslak->>'tutar', '')::numeric;
  v_n integer;
begin
  if exists (select 1 from alimlar where islem_no = p_islem_no and not iptal) then
    raise exception 'Bu işlem bir peşin harcama; peşin harcamayı düzenle.';
  end if;
  v_n := (select count(*) from odemeler where islem_no = p_islem_no and not iptal)
       + (select count(*) from kira_odemeleri where islem_no = p_islem_no and not iptal)
       + (select count(*) from kredi_odemeleri where islem_no = p_islem_no and not iptal)
       + (select count(*) from satis_tahsilatlari where islem_no = p_islem_no and not iptal);
  if v_n = 0 then
    raise exception 'İşlem bulunamadı.';
  end if;
  if v_tutar_var then
    if v_n > 1 then
      raise exception 'Bu ödeme birden çok borcu kapatıyor; tutarını değiştirmek için iptal edip yeniden gir.';
    end if;
    if v_tutar <= 0 then
      raise exception 'Tutar sıfırdan büyük olmalı.';
    end if;
  end if;
  update odemeler set tarih = coalesce(v_tarih, tarih), yontem = coalesce(v_yontem, yontem),
         notlar = case when v_not_var then v_not else notlar end, tutar = coalesce(v_tutar, tutar)
   where islem_no = p_islem_no and not iptal;
  update kira_odemeleri set tarih = coalesce(v_tarih, tarih), yontem = coalesce(v_yontem, yontem),
         notlar = case when v_not_var then v_not else notlar end, tutar = coalesce(v_tutar, tutar)
   where islem_no = p_islem_no and not iptal;
  update kredi_odemeleri set tarih = coalesce(v_tarih, tarih), yontem = coalesce(v_yontem, yontem),
         notlar = case when v_not_var then v_not else notlar end, tutar = coalesce(v_tutar, tutar)
   where islem_no = p_islem_no and not iptal;
  update satis_tahsilatlari set tarih = coalesce(v_tarih, tarih), yontem = coalesce(v_yontem, yontem),
         notlar = case when v_not_var then v_not else notlar end, tutar = coalesce(v_tutar, tutar)
   where islem_no = p_islem_no and not iptal;
  return p_islem_no;
end $$;

-- Pesin harcama duzeltme: alim ile odemesi birlikte esit kalmali, o yuzden iptal et ve yeniden yaz.
create or replace function pesin_harcama_duzelt(p_islem_no uuid, p_taslak jsonb) returns bigint
  language plpgsql as $$
begin
  if not exists (select 1 from alimlar where islem_no = p_islem_no and not iptal) then
    raise exception 'Bu işlem peşin harcama değil.';
  end if;
  perform alim_islem_iptal(p_islem_no);
  return pesin_harcama_kaydet(p_taslak);
end $$;

revoke all on function islem_getir(uuid) from public, anon;
revoke all on function islem_duzelt(uuid, jsonb) from public, anon;
revoke all on function pesin_harcama_duzelt(uuid, jsonb) from public, anon;
grant execute on function islem_getir(uuid) to authenticated, service_role;
grant execute on function islem_duzelt(uuid, jsonb) to authenticated, service_role;
grant execute on function pesin_harcama_duzelt(uuid, jsonb) to authenticated, service_role;
