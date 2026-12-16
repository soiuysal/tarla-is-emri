-- Fieldmate isletme okuma kopyasi, gocu 018: ayna tablolari, servis itme fonksiyonlari, degisiklik numaralari.
-- Apps Script her sekmeyi butunuyle `api.ayna_yaz` ile iter; okuma fonksiyonlari (sonraki goc) bu tablolardan yanit uretir.
-- Yalniz service_role api.* fonksiyonlarini calistirir; authenticated yalniz RLS'li ayna tablolarini okur.

-- Ayna tablolari: ciftlik basina anahtar -> veri (jsonb). Sheet satiri oldugu gibi degil, beyaz listeli alanlar.
do $$
declare t text;
begin
  foreach t in array array['tarlalar', 'is_emirleri', 'is_turleri', 'girdiler', 'konumlar', 'makineler',
                           'is_makineleri', 'saat_sorulari', 'ayarlar'] loop
    execute format('create table isletme.%I (
      ciftlik_id uuid not null references isletme.ciftlikler (ciftlik_id),
      anahtar text not null,
      veri jsonb not null,
      primary key (ciftlik_id, anahtar))', 'ayna_' || t);
    execute format('alter table isletme.%I enable row level security', 'ayna_' || t);
    execute format('grant select on isletme.%I to authenticated', 'ayna_' || t);
  end loop;
end $$;

-- Okuma izni kapiya bagli (izin_kapsami null degilse); yazma hakki yok, yalniz servis fonksiyonlari yazar.
create policy oku on isletme.ayna_tarlalar for select to authenticated
  using (isletme.izin_kapsami(ciftlik_id, 'tarlalar', 'okur') is not null);
create policy oku on isletme.ayna_is_emirleri for select to authenticated
  using (isletme.izin_kapsami(ciftlik_id, 'isler.havuz', 'okur') is not null);
create policy oku on isletme.ayna_is_turleri for select to authenticated
  using (isletme.izin_kapsami(ciftlik_id, 'isler.havuz', 'okur') is not null);
create policy oku on isletme.ayna_girdiler for select to authenticated
  using (isletme.izin_kapsami(ciftlik_id, 'isler.havuz', 'okur') is not null);
-- Sofor konum yazar/kendi oldugundan 'okur' istegini karsilar: tum konum satirlari okunur (uygulama bugun de boyle).
create policy oku on isletme.ayna_konumlar for select to authenticated
  using (isletme.izin_kapsami(ciftlik_id, 'konum', 'okur') is not null);
create policy oku on isletme.ayna_makineler for select to authenticated
  using (isletme.izin_kapsami(ciftlik_id, 'makineler.sofor', 'okur') is not null
      or isletme.izin_kapsami(ciftlik_id, 'makineler', 'okur') is not null);
create policy oku on isletme.ayna_is_makineleri for select to authenticated
  using (isletme.izin_kapsami(ciftlik_id, 'makineler.sofor', 'okur') is not null
      or isletme.izin_kapsami(ciftlik_id, 'makineler', 'okur') is not null);
create policy oku on isletme.ayna_saat_sorulari for select to authenticated
  using (isletme.izin_kapsami(ciftlik_id, 'makineler.sofor', 'okur') is not null
      or isletme.izin_kapsami(ciftlik_id, 'makineler', 'okur') is not null);
-- sheet_url yalniz yetki sahibine; diger ayarlar tarlalar okuyucusuna.
create policy oku on isletme.ayna_ayarlar for select to authenticated
  using ((anahtar <> 'sheet_url' and isletme.izin_kapsami(ciftlik_id, 'tarlalar', 'okur') is not null)
      or isletme.izin_kapsami(ciftlik_id, 'yetki', 'okur') is not null);

-- Her sekmenin son itmesi; kirli = nabiz kontrolu Sheet'in kopyadan farkli oldugunu gordu.
create table isletme.ayna_durumu (
  ciftlik_id uuid not null references isletme.ciftlikler (ciftlik_id),
  sekme text not null,
  son_itme timestamptz,
  satir_sayisi int,
  son_okuma_ms bigint,
  kirli boolean not null default false,
  primary key (ciftlik_id, sekme)
);
-- Apps Script 5 dakikalik kontrolcusunun son nabzi.
create table isletme.nabiz (
  ciftlik_id uuid primary key references isletme.ciftlikler (ciftlik_id),
  son_kontrol timestamptz not null
);
-- Kapi basina degisiklik numarasi: yalniz saklanan satirlar gercekten degisince artar.
create table isletme.degisiklikler (
  ciftlik_id uuid not null references isletme.ciftlikler (ciftlik_id),
  kapi text not null,
  no bigint not null default 0,
  primary key (ciftlik_id, kapi)
);
alter table isletme.ayna_durumu enable row level security;
alter table isletme.nabiz enable row level security;
alter table isletme.degisiklikler enable row level security;
-- Numaralari her aktif uye okuyabilir (okuma fonksiyonlari yanita koyar); durumu/nabiz yalniz servis ve kopya_guncel.
create policy uye_oku on isletme.degisiklikler for select to authenticated
  using (ciftlik_id in (select u.ciftlik_id from isletme.uyelikler u where u.aktif));
grant select on isletme.degisiklikler to authenticated;

-- Itme icinde yasak anahtar (herhangi bir derinlikte) var mi.
create or replace function isletme.yasak_anahtar_var(p_veri jsonb) returns boolean
  language plpgsql immutable set search_path = pg_temp
  as $$
  declare k text; v jsonb;
  begin
    if jsonb_typeof(p_veri) = 'object' then
      for k, v in select * from jsonb_each(p_veri) loop
        if k in ('ic_not', 'telefon', 'token', 'kod', 'link', 'foto', 'not', 'yonetici_eposta', 'ada', 'parsel', 'yonetim_turu') then return true; end if;
        if isletme.yasak_anahtar_var(v) then return true; end if;
      end loop;
    elsif jsonb_typeof(p_veri) = 'array' then
      for v in select * from jsonb_array_elements(p_veri) loop
        if isletme.yasak_anahtar_var(v) then return true; end if;
      end loop;
    end if;
    return false;
  end $$;

-- Kopya guncel mi: nabiz 10 dakikadan yeni ve kirli sekme yok.
create or replace function isletme.kopya_guncel(p_ciftlik uuid) returns boolean
  language sql stable security definer set search_path = isletme, pg_temp
  as $$
    select coalesce((select n.son_kontrol > now() - interval '10 minutes' from isletme.nabiz n where n.ciftlik_id = p_ciftlik), false)
       and not exists (select 1 from isletme.ayna_durumu d where d.ciftlik_id = p_ciftlik and d.kirli)
  $$;

-- Sekmenin tum satirlarini degistirir. Donus {ok, satir_sayisi, degisti}. Soforler ayna degil, kisi + uyelik yazar.
-- p_okuma_ms: Apps Script'in sekmeyi okudugu an (ms); saklanandan eskiyse hicbir sey yazilmaz ({eski:true}).
create or replace function api.ayna_yaz(p_ciftlik_kod text, p_sekme text, p_satirlar jsonb,
                                        p_okuma_ms bigint default null) returns jsonb
  language plpgsql security definer set search_path = isletme, api, pg_temp
  as $$
  declare
    v_c uuid; v_tablo text; v_kapi text; v_sayi int;
    v_degisti boolean := false; v_n int; v_anahtarlar text[]; v_son bigint; v_say int;
  begin
    select ciftlik_id into v_c from isletme.ciftlikler where kod = p_ciftlik_kod;
    if v_c is null then return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok'); end if;
    select t.tablo, t.kapi into v_tablo, v_kapi from (values
      ('Tarlalar', 'ayna_tarlalar', 'tarlalar'), ('Is_Emirleri', 'ayna_is_emirleri', 'isler'),
      ('Is_Turleri', 'ayna_is_turleri', 'isler'), ('Girdiler', 'ayna_girdiler', 'isler'),
      ('Konumlar', 'ayna_konumlar', 'konum'), ('Makineler', 'ayna_makineler', 'makineler'),
      ('Is_Makineleri', 'ayna_is_makineleri', 'makineler'), ('Saat_Sorulari', 'ayna_saat_sorulari', 'makineler'),
      ('Ayarlar', 'ayna_ayarlar', 'ayarlar'), ('Soforler', null, 'ekip')
    ) as t (sekme, tablo, kapi) where t.sekme = p_sekme;
    if v_kapi is null then return jsonb_build_object('ok', false, 'hata', 'bilinmeyen_sekme'); end if;
    -- Ayni ciftlik+sekme itmeleri sirayla islenir (cakisan itme ve kilitlenme olmasin).
    perform pg_advisory_xact_lock(hashtext(v_c::text || p_sekme));
    if p_okuma_ms is not null then
      select d.son_okuma_ms, d.satir_sayisi into v_son, v_say
        from isletme.ayna_durumu d where d.ciftlik_id = v_c and d.sekme = p_sekme;
      if v_son is not null and p_okuma_ms < v_son then
        return jsonb_build_object('ok', true, 'satir_sayisi', coalesce(v_say, 0), 'degisti', false, 'eski', true);
      end if;
    end if;
    if p_satirlar is null or jsonb_typeof(p_satirlar) <> 'array'
       or exists (select 1 from jsonb_array_elements(p_satirlar) e
                   where jsonb_typeof(e) <> 'object' or jsonb_typeof(e -> 'anahtar') is distinct from 'string'
                      or coalesce(e ->> 'anahtar', '') = '' or jsonb_typeof(e -> 'veri') is distinct from 'object') then
      return jsonb_build_object('ok', false, 'hata', 'satir_gecersiz');
    end if;
    if isletme.yasak_anahtar_var(p_satirlar) then return jsonb_build_object('ok', false, 'hata', 'yasak_sutun'); end if;
    select coalesce(array_agg(e ->> 'anahtar'), '{}'), count(*)::int into v_anahtarlar, v_sayi
      from jsonb_array_elements(p_satirlar) e;
    if v_sayi <> (select count(distinct a) from unnest(v_anahtarlar) a) then
      return jsonb_build_object('ok', false, 'hata', 'tekrar_anahtar');
    end if;

    if v_tablo is not null then
      execute format('delete from isletme.%I where ciftlik_id = $1 and not (anahtar = any ($2))', v_tablo)
        using v_c, v_anahtarlar;
      get diagnostics v_n = row_count;
      v_degisti := v_n > 0;
      execute format('insert into isletme.%1$I as m (ciftlik_id, anahtar, veri)
        select $1, x.anahtar, x.veri from jsonb_to_recordset($2) as x (anahtar text, veri jsonb)
        on conflict (ciftlik_id, anahtar) do update set veri = excluded.veri where m.veri is distinct from excluded.veri', v_tablo)
        using v_c, p_satirlar;
      get diagnostics v_n = row_count;
      v_degisti := v_degisti or v_n > 0;
    else
      -- Soforler: kisi + uyelik. Kisi_id uuid olmali; eksik kisiler silinmez, pasif olur.
      if exists (select 1 from jsonb_array_elements(p_satirlar) e
                  where coalesce(e -> 'veri' ->> 'kisi_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
        return jsonb_build_object('ok', false, 'hata', 'satir_gecersiz');
      end if;
      insert into isletme.kisiler as k (kisi_id, ad)
        select (e -> 'veri' ->> 'kisi_id')::uuid, coalesce(e -> 'veri' ->> 'ad', '') from jsonb_array_elements(p_satirlar) e
        on conflict (kisi_id) do update set ad = excluded.ad where k.ad is distinct from excluded.ad;
      get diagnostics v_n = row_count;
      v_degisti := v_n > 0;
      insert into isletme.uyelikler as u (ciftlik_id, kisi_id, rol, aktif)
        select v_c, (e -> 'veri' ->> 'kisi_id')::uuid, 'sofor', (e -> 'veri' ->> 'aktif') = 'Evet' from jsonb_array_elements(p_satirlar) e
        on conflict (ciftlik_id, kisi_id) do update set aktif = excluded.aktif where u.aktif is distinct from excluded.aktif;
      get diagnostics v_n = row_count;
      v_degisti := v_degisti or v_n > 0;
      update isletme.uyelikler set aktif = false
       where ciftlik_id = v_c and rol = 'sofor' and aktif and kisi_id::text <> all (v_anahtarlar);
      get diagnostics v_n = row_count;
      v_degisti := v_degisti or v_n > 0;
    end if;

    insert into isletme.ayna_durumu (ciftlik_id, sekme, son_itme, satir_sayisi, son_okuma_ms, kirli)
      values (v_c, p_sekme, now(), v_sayi, p_okuma_ms, false)
      on conflict (ciftlik_id, sekme) do update set son_itme = now(), satir_sayisi = v_sayi,
        son_okuma_ms = coalesce(p_okuma_ms, isletme.ayna_durumu.son_okuma_ms), kirli = false;
    if v_degisti then
      insert into isletme.degisiklikler (ciftlik_id, kapi, no) values (v_c, v_kapi, 1)
        on conflict (ciftlik_id, kapi) do update set no = isletme.degisiklikler.no + 1;
    end if;
    return jsonb_build_object('ok', true, 'satir_sayisi', v_sayi, 'degisti', v_degisti);
  end $$;

-- Kontrolcu nabzi: son_kontrol = simdi; listelenen sekmeler kirli (Sheet kopyadan farkli).
create or replace function api.ayna_nabiz(p_ciftlik_kod text, p_kirli text[]) returns jsonb
  language plpgsql security definer set search_path = isletme, api, pg_temp
  as $$
  declare v_c uuid;
  begin
    select ciftlik_id into v_c from isletme.ciftlikler where kod = p_ciftlik_kod;
    if v_c is null then return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok'); end if;
    if exists (select 1 from unnest(coalesce(p_kirli, '{}')) s
                where s not in ('Tarlalar', 'Is_Emirleri', 'Is_Turleri', 'Girdiler', 'Konumlar', 'Makineler',
                                'Is_Makineleri', 'Saat_Sorulari', 'Ayarlar', 'Soforler')) then
      return jsonb_build_object('ok', false, 'hata', 'bilinmeyen_sekme');
    end if;
    insert into isletme.nabiz (ciftlik_id, son_kontrol) values (v_c, now())
      on conflict (ciftlik_id) do update set son_kontrol = now();
    insert into isletme.ayna_durumu (ciftlik_id, sekme, kirli)
      select v_c, s, true from unnest(coalesce(p_kirli, '{}')) s
      on conflict (ciftlik_id, sekme) do update set kirli = true;
    return jsonb_build_object('ok', true);
  end $$;

-- Yazma yolu itmesi hizli basarisiz olunca: sekmeler hemen kirli (okuyucular kopya_guncel=false gorur, Apps Script'e duser).
-- p_okuma_ms: itme denemesinin basladigi an; kopyada o andan sonra okunmus bir itme varsa sekme zaten guncel, dokunulmaz.
-- Nabiz yazmaz: durmus 5 dakikalik denetci yazma yoluyla gizlenmez.
create or replace function api.ayna_kirli(p_ciftlik_kod text, p_kirli text[], p_okuma_ms bigint) returns jsonb
  language plpgsql security definer set search_path = isletme, api, pg_temp
  as $$
  declare v_c uuid;
  begin
    select ciftlik_id into v_c from isletme.ciftlikler where kod = p_ciftlik_kod;
    if v_c is null then return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok'); end if;
    if exists (select 1 from unnest(coalesce(p_kirli, '{}')) s
                where s not in ('Tarlalar', 'Is_Emirleri', 'Is_Turleri', 'Girdiler', 'Konumlar', 'Makineler',
                                'Is_Makineleri', 'Saat_Sorulari', 'Ayarlar', 'Soforler')) then
      return jsonb_build_object('ok', false, 'hata', 'bilinmeyen_sekme');
    end if;
    insert into isletme.ayna_durumu as d (ciftlik_id, sekme, kirli)
      select v_c, s, true from unnest(coalesce(p_kirli, '{}')) s
      on conflict (ciftlik_id, sekme) do update set kirli = true
        where p_okuma_ms is null or d.son_okuma_ms is null or d.son_okuma_ms < p_okuma_ms;
    return jsonb_build_object('ok', true);
  end $$;

-- Gece karsilastirmasi icin saklanan satirlar.
create or replace function api.ayna_oku(p_ciftlik_kod text, p_sekme text) returns jsonb
  language plpgsql security definer set search_path = isletme, api, pg_temp
  as $$
  declare v_c uuid; v_tablo text; v_sonuc jsonb;
  begin
    select ciftlik_id into v_c from isletme.ciftlikler where kod = p_ciftlik_kod;
    if v_c is null then return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok'); end if;
    v_tablo := case p_sekme when 'Tarlalar' then 'ayna_tarlalar' when 'Is_Emirleri' then 'ayna_is_emirleri'
      when 'Is_Turleri' then 'ayna_is_turleri' when 'Girdiler' then 'ayna_girdiler' when 'Konumlar' then 'ayna_konumlar'
      when 'Makineler' then 'ayna_makineler' when 'Is_Makineleri' then 'ayna_is_makineleri'
      when 'Saat_Sorulari' then 'ayna_saat_sorulari' when 'Ayarlar' then 'ayna_ayarlar' end;
    if v_tablo is null then return jsonb_build_object('ok', false, 'hata', 'bilinmeyen_sekme'); end if;
    execute format('select coalesce(jsonb_agg(jsonb_build_object(''anahtar'', anahtar, ''veri'', veri) order by anahtar), ''[]''::jsonb)
                      from isletme.%I where ciftlik_id = $1', v_tablo) into v_sonuc using v_c;
    return v_sonuc;
  end $$;

-- Oturum koprusu: kisiyi (gerekirse kaydederek) auth kullanicisina baglar / baglantiyi okur. Pasif uyelik reddedilir.
create or replace function api.kisi_auth(p_ciftlik_kod text, p_kisi_id uuid, p_auth_id uuid default null,
                                         p_ad text default null, p_rol text default null) returns jsonb
  language plpgsql security definer set search_path = isletme, api, pg_temp
  as $$
  declare v_c uuid; v_auth uuid;
  begin
    select ciftlik_id into v_c from isletme.ciftlikler where kod = p_ciftlik_kod;
    if v_c is null then return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok'); end if;
    if p_ad is not null and p_rol is not null then
      if p_rol not in ('sofor', 'yonetici', 'ziraat_muhendisi', 'muhasebeci') then
        return jsonb_build_object('ok', false, 'hata', 'rol_gecersiz');
      end if;
      insert into isletme.kisiler (kisi_id, ad) values (p_kisi_id, p_ad)
        on conflict (kisi_id) do update set ad = excluded.ad;
      insert into isletme.uyelikler (ciftlik_id, kisi_id, rol, aktif) values (v_c, p_kisi_id, p_rol, true)
        on conflict (ciftlik_id, kisi_id) do update set rol = excluded.rol, aktif = true;
    end if;
    if not exists (select 1 from isletme.uyelikler where ciftlik_id = v_c and kisi_id = p_kisi_id and aktif) then
      return jsonb_build_object('ok', false, 'hata', 'kisi_pasif');
    end if;
    if p_auth_id is null then
      select auth_kullanici_id into v_auth from isletme.kisiler where kisi_id = p_kisi_id;
      return jsonb_build_object('ok', true, 'auth_kullanici_id', v_auth);
    end if;
    update isletme.kisiler set auth_kullanici_id = p_auth_id where kisi_id = p_kisi_id;
    return jsonb_build_object('ok', true);
  end $$;

-- Yetkiler: varsayilan kapali; api.* yalniz service_role, kopya_guncel okuma fonksiyonlari icin authenticated.
-- Not: 017'deki execute yetkileri bu gocte yeniden verilir (toplu revoke onlari da alir).
revoke all on all functions in schema isletme from public, anon, authenticated;
revoke all on all functions in schema api from public, anon, authenticated;
grant usage on schema api, isletme to service_role;
grant execute on function api.ayna_yaz(text, text, jsonb, bigint), api.ayna_nabiz(text, text[]),
  api.ayna_kirli(text, text[], bigint), api.ayna_oku(text, text),
  api.kisi_auth(text, uuid, uuid, text, text) to service_role;
grant execute on function isletme.kopya_guncel(uuid) to authenticated;
grant execute on function isletme.izin_kapsami(uuid, text, text), isletme.aktif_ciftlik(uuid) to authenticated;
grant execute on function isletme.ben(uuid) to anon, authenticated;
