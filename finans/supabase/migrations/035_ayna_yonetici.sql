-- Fieldmate isletme okuma kopyasi, gocu 035: yonetici sekmeleri. Hesaplanan iki sekme (Makine_Saatleri, Bakim_Durumlari),
-- hassas iki sekme (Servisler, Tarla_Kadastro: ayri tablo, ayri itme fonksiyonu, pozitif beyaz liste), yonetici tazeligi.
-- 018/019 fonksiyonlari ayni imza ile degistirilir; mevcut yetkileri korunur. isletme.yasak_anahtar_var degismez.

do $$
declare t text;
begin
  foreach t in array array['makine_saatleri', 'bakim_durumlari', 'servisler', 'tarla_kadastro'] loop
    execute format('create table isletme.%I (
      ciftlik_id uuid not null references isletme.ciftlikler (ciftlik_id),
      anahtar text not null,
      veri jsonb not null,
      primary key (ciftlik_id, anahtar))', 'ayna_' || t);
    execute format('alter table isletme.%I enable row level security', 'ayna_' || t);
    execute format('grant select on isletme.%I to authenticated', 'ayna_' || t);
  end loop;
end $$;

-- Soforde 'makineler' kapisi yok (yalniz 'makineler.sofor'): hesaplanan sekmeleri goremez.
create policy oku on isletme.ayna_makine_saatleri for select to authenticated
  using (isletme.izin_kapsami(ciftlik_id, 'makineler', 'okur') is not null);
create policy oku on isletme.ayna_bakim_durumlari for select to authenticated
  using (isletme.izin_kapsami(ciftlik_id, 'makineler', 'okur') is not null);
-- Hassas: soforun hassas.telefon kapsami 'kendi' oldugundan 'hepsi' sarti onu disarida birakir.
create policy oku on isletme.ayna_servisler for select to authenticated
  using (isletme.izin_kapsami(ciftlik_id, 'makineler', 'okur') is not null
     and isletme.izin_kapsami(ciftlik_id, 'hassas.telefon', 'okur') = 'hepsi');
create policy oku on isletme.ayna_tarla_kadastro for select to authenticated
  using (isletme.izin_kapsami(ciftlik_id, 'hassas.kadastro', 'okur') = 'hepsi');

-- Sheet'teki sofor sirasi (Soforler itmesi yazar).
alter table isletme.uyelikler add column sira int;

-- Sekme -> tablo -> kapi, tek yerde. tablo null: Soforler (kisi + uyelik). hassas: yalniz api.ayna_hassas_yaz yazar.
create function isletme.ayna_sekmeleri() returns table (sekme text, tablo text, kapi text, hassas boolean)
  language sql immutable set search_path = pg_temp
  as $$
    values ('Tarlalar', 'ayna_tarlalar', 'tarlalar', false), ('Is_Emirleri', 'ayna_is_emirleri', 'isler', false),
      ('Is_Turleri', 'ayna_is_turleri', 'isler', false), ('Girdiler', 'ayna_girdiler', 'isler', false),
      ('Konumlar', 'ayna_konumlar', 'konum', false), ('Makineler', 'ayna_makineler', 'makineler', false),
      ('Is_Makineleri', 'ayna_is_makineleri', 'makineler', false), ('Saat_Sorulari', 'ayna_saat_sorulari', 'makineler', false),
      ('Ayarlar', 'ayna_ayarlar', 'ayarlar', false), ('Soforler', null, 'ekip', false),
      ('Makine_Saatleri', 'ayna_makine_saatleri', 'makineler', false),
      ('Bakim_Durumlari', 'ayna_bakim_durumlari', 'makineler', false),
      ('Servisler', 'ayna_servisler', 'makineler', true), ('Tarla_Kadastro', 'ayna_tarla_kadastro', 'tarlalar', true)
  $$;

-- Yalniz yonetici okumalarinin kullandigi sekmeler: kirli olmalari soforun okumasini etkilemez.
create function isletme.yonetici_sekmeleri() returns text[]
  language sql immutable set search_path = pg_temp
  as $$ select array['Makine_Saatleri', 'Bakim_Durumlari', 'Servisler', 'Tarla_Kadastro'] $$;

-- ---- tazelik ----

create function isletme.nabiz_taze(p_ciftlik uuid) returns boolean
  language sql stable security definer set search_path = isletme, pg_temp
  as $$
    select coalesce((select n.son_kontrol > now() - interval '10 minutes' from isletme.nabiz n where n.ciftlik_id = p_ciftlik), false)
  $$;

-- durum, tarlalar ve degisiklik_no icin: yonetici sekmelerinin kiri sayilmaz.
create or replace function isletme.kopya_guncel(p_ciftlik uuid) returns boolean
  language sql stable security definer set search_path = isletme, pg_temp
  as $$
    select isletme.nabiz_taze(p_ciftlik)
       and not exists (select 1 from isletme.ayna_durumu d where d.ciftlik_id = p_ciftlik and d.kirli
                          and d.sekme <> all (isletme.yonetici_sekmeleri()))
  $$;

-- Nabiz taze ve hicbir sekme (yonetici sekmeleri dahil) kirli degil.
create function isletme.kopya_guncel_yonetici(p_ciftlik uuid) returns boolean
  language sql stable security definer set search_path = isletme, pg_temp
  as $$
    select isletme.nabiz_taze(p_ciftlik)
       and not exists (select 1 from isletme.ayna_durumu d where d.ciftlik_id = p_ciftlik and d.kirli)
  $$;

-- Nabiz taze; listelenen her sekme en az bir kez itilmis ve kirli degil.
create function isletme.sekmeler_guncel(p_ciftlik uuid, p_sekmeler text[]) returns boolean
  language sql stable security definer set search_path = isletme, pg_temp
  as $$
    select isletme.nabiz_taze(p_ciftlik)
       and not exists (select 1 from unnest(p_sekmeler) s (sekme)
                         left join isletme.ayna_durumu d on d.ciftlik_id = p_ciftlik and d.sekme = s.sekme
                        where d.son_itme is null or d.kirli)
  $$;

-- Bakim_Durumlari gune baglidir: son itmesi Istanbul'da bugun ve her satirin 'gun'u bugun mu (bugun bos itilen sekme: evet).
-- security definer: satirlar RLS'e takilmadan bakilir (goremeyen oturum sekmeyi bos sanmaz); yalniz boolean doner.
create function isletme.bakim_bugun(p_ciftlik uuid) returns boolean
  language sql stable security definer set search_path = isletme, pg_temp
  as $$
    select coalesce((select (d.son_itme at time zone 'Europe/Istanbul')::date = (now() at time zone 'Europe/Istanbul')::date
                       from isletme.ayna_durumu d where d.ciftlik_id = p_ciftlik and d.sekme = 'Bakim_Durumlari'), false)
       and not exists (select 1 from isletme.ayna_bakim_durumlari b where b.ciftlik_id = p_ciftlik
                          and b.veri ->> 'gun' is distinct from to_char(now() at time zone 'Europe/Istanbul', 'YYYY-MM-DD'))
  $$;

-- ---- itmenin ortak parcalari (yalniz api.ayna_yaz ve api.ayna_hassas_yaz icinden) ----

-- Ayni ciftlik+sekme itmelerini siraya koyar; goruntu saklanandan eskiyse 'eski' yanitini, degilse null dondurur.
create function isletme.ayna_itme_eski(p_c uuid, p_sekme text, p_okuma_ms bigint) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_son bigint; v_say int;
  begin
    perform pg_advisory_xact_lock(hashtext(p_c::text || p_sekme));
    if p_okuma_ms is null then return null; end if;
    select d.son_okuma_ms, d.satir_sayisi into v_son, v_say
      from isletme.ayna_durumu d where d.ciftlik_id = p_c and d.sekme = p_sekme;
    if v_son is not null and p_okuma_ms < v_son then
      return jsonb_build_object('ok', true, 'satir_sayisi', coalesce(v_say, 0), 'degisti', false, 'eski', true);
    end if;
    return null;
  end $$;

-- Satirlar [{anahtar: dolu metin, veri: nesne}] biciminde degilse true.
create function isletme.ayna_satir_gecersiz(p_satirlar jsonb) returns boolean
  language plpgsql immutable set search_path = pg_temp
  as $$
  begin
    return p_satirlar is null or jsonb_typeof(p_satirlar) <> 'array'
       or exists (select 1 from jsonb_array_elements(p_satirlar) e
                   where jsonb_typeof(e) <> 'object' or jsonb_typeof(e -> 'anahtar') is distinct from 'string'
                      or coalesce(e ->> 'anahtar', '') = '' or jsonb_typeof(e -> 'veri') is distinct from 'object');
  end $$;

create function isletme.ayna_tekrar_var(p_satirlar jsonb) returns boolean
  language sql immutable set search_path = pg_temp
  as $$ select count(*) <> count(distinct e ->> 'anahtar') from jsonb_array_elements(p_satirlar) e $$;

-- Ayna tablosunun ciftlik satirlarini verilenlerle degistirir; donus: saklanan bir sey degisti mi.
create function isletme.ayna_tablo_yaz(p_c uuid, p_tablo text, p_satirlar jsonb) returns boolean
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_silinen int; v_yazilan int;
  begin
    execute format('delete from isletme.%I where ciftlik_id = $1
      and not (anahtar = any (array(select e ->> ''anahtar'' from jsonb_array_elements($2) e)))', p_tablo)
      using p_c, p_satirlar;
    get diagnostics v_silinen = row_count;
    execute format('insert into isletme.%1$I as m (ciftlik_id, anahtar, veri)
      select $1, x.anahtar, x.veri from jsonb_to_recordset($2) as x (anahtar text, veri jsonb)
      on conflict (ciftlik_id, anahtar) do update set veri = excluded.veri where m.veri is distinct from excluded.veri', p_tablo)
      using p_c, p_satirlar;
    get diagnostics v_yazilan = row_count;
    return v_silinen > 0 or v_yazilan > 0;
  end $$;

-- Basarili itmeyi kaydeder (kir temizlenir), degistiyse kapi numarasini arttirir.
create function isletme.ayna_itme_kaydet(p_c uuid, p_sekme text, p_kapi text, p_sayi int, p_okuma_ms bigint, p_degisti boolean)
  returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  begin
    insert into isletme.ayna_durumu (ciftlik_id, sekme, son_itme, satir_sayisi, son_okuma_ms, kirli)
      values (p_c, p_sekme, now(), p_sayi, p_okuma_ms, false)
      on conflict (ciftlik_id, sekme) do update set son_itme = now(), satir_sayisi = p_sayi,
        son_okuma_ms = coalesce(p_okuma_ms, isletme.ayna_durumu.son_okuma_ms), kirli = false;
    if p_degisti then
      insert into isletme.degisiklikler (ciftlik_id, kapi, no) values (p_c, p_kapi, 1)
        on conflict (ciftlik_id, kapi) do update set no = isletme.degisiklikler.no + 1;
    end if;
    return jsonb_build_object('ok', true, 'satir_sayisi', p_sayi, 'degisti', p_degisti);
  end $$;

-- ---- servis fonksiyonlari ----

-- 018'deki kurallar aynen; yeni: iki hesaplanan sekme ve uyelik sirasi. Hassas sekmeler burada bilinmez.
create or replace function api.ayna_yaz(p_ciftlik_kod text, p_sekme text, p_satirlar jsonb,
                                        p_okuma_ms bigint default null) returns jsonb
  language plpgsql security definer set search_path = isletme, api, pg_temp
  as $$
  declare
    v_c uuid; v_tablo text; v_kapi text; v_eski jsonb; v_degisti boolean := false; v_n int;
  begin
    select ciftlik_id into v_c from isletme.ciftlikler where kod = p_ciftlik_kod;
    if v_c is null then return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok'); end if;
    select t.tablo, t.kapi into v_tablo, v_kapi from isletme.ayna_sekmeleri() t where t.sekme = p_sekme and not t.hassas;
    if v_kapi is null then return jsonb_build_object('ok', false, 'hata', 'bilinmeyen_sekme'); end if;
    v_eski := isletme.ayna_itme_eski(v_c, p_sekme, p_okuma_ms);
    if v_eski is not null then return v_eski; end if;
    if isletme.ayna_satir_gecersiz(p_satirlar) then return jsonb_build_object('ok', false, 'hata', 'satir_gecersiz'); end if;
    if isletme.yasak_anahtar_var(p_satirlar) then return jsonb_build_object('ok', false, 'hata', 'yasak_sutun'); end if;
    if isletme.ayna_tekrar_var(p_satirlar) then return jsonb_build_object('ok', false, 'hata', 'tekrar_anahtar'); end if;

    if v_tablo is not null then
      v_degisti := isletme.ayna_tablo_yaz(v_c, v_tablo, p_satirlar);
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
      insert into isletme.uyelikler as u (ciftlik_id, kisi_id, rol, aktif, sira)
        select v_c, (e -> 'veri' ->> 'kisi_id')::uuid, 'sofor', (e -> 'veri' ->> 'aktif') = 'Evet',
               case when jsonb_typeof(e -> 'veri' -> 'sira') = 'number' then (e -> 'veri' ->> 'sira')::numeric::int end
          from jsonb_array_elements(p_satirlar) e
        on conflict (ciftlik_id, kisi_id) do update set aktif = excluded.aktif, sira = excluded.sira
          where (u.aktif, u.sira) is distinct from (excluded.aktif, excluded.sira);
      get diagnostics v_n = row_count;
      v_degisti := v_degisti or v_n > 0;
      update isletme.uyelikler set aktif = false
       where ciftlik_id = v_c and rol = 'sofor' and aktif
         and kisi_id::text <> all (array(select e ->> 'anahtar' from jsonb_array_elements(p_satirlar) e));
      get diagnostics v_n = row_count;
      v_degisti := v_degisti or v_n > 0;
    end if;
    return isletme.ayna_itme_kaydet(v_c, p_sekme, v_kapi, jsonb_array_length(p_satirlar), p_okuma_ms, v_degisti);
  end $$;

-- Hassas sekmeler (telefon, kisiler, not, ada/parsel): yalniz bu iki sekme, sekme basina yalniz listelenen sutunlar.
create function api.ayna_hassas_yaz(p_ciftlik_kod text, p_sekme text, p_satirlar jsonb,
                                    p_okuma_ms bigint default null) returns jsonb
  language plpgsql security definer set search_path = isletme, api, pg_temp
  as $$
  declare v_c uuid; v_tablo text; v_kapi text; v_sutunlar text[]; v_eski jsonb;
  begin
    select ciftlik_id into v_c from isletme.ciftlikler where kod = p_ciftlik_kod;
    if v_c is null then return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok'); end if;
    v_sutunlar := case p_sekme
      when 'Servisler' then array['servis_id', 'ad', 'tur', 'telefon', 'sofor_gorebilir', 'not', 'kisiler', 'sira']
      when 'Tarla_Kadastro' then array['tarla_id', 'ada', 'parsel', 'sira'] end;
    select t.tablo, t.kapi into v_tablo, v_kapi from isletme.ayna_sekmeleri() t where t.sekme = p_sekme and t.hassas;
    if v_sutunlar is null or v_tablo is null then return jsonb_build_object('ok', false, 'hata', 'sekme_gecersiz'); end if;
    v_eski := isletme.ayna_itme_eski(v_c, p_sekme, p_okuma_ms);
    if v_eski is not null then return v_eski; end if;
    if isletme.ayna_satir_gecersiz(p_satirlar) then return jsonb_build_object('ok', false, 'hata', 'satir_gecersiz'); end if;
    if exists (select 1 from jsonb_array_elements(p_satirlar) e
                where (e - array['anahtar', 'veri']) <> '{}' or ((e -> 'veri') - v_sutunlar) <> '{}') then
      return jsonb_build_object('ok', false, 'hata', 'yasak_sutun');
    end if;
    if isletme.ayna_tekrar_var(p_satirlar) then return jsonb_build_object('ok', false, 'hata', 'tekrar_anahtar'); end if;
    return isletme.ayna_itme_kaydet(v_c, p_sekme, v_kapi, jsonb_array_length(p_satirlar), p_okuma_ms,
                                    isletme.ayna_tablo_yaz(v_c, v_tablo, p_satirlar));
  end $$;

create or replace function api.ayna_nabiz(p_ciftlik_kod text, p_kirli text[]) returns jsonb
  language plpgsql security definer set search_path = isletme, api, pg_temp
  as $$
  declare v_c uuid;
  begin
    select ciftlik_id into v_c from isletme.ciftlikler where kod = p_ciftlik_kod;
    if v_c is null then return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok'); end if;
    if exists (select 1 from unnest(coalesce(p_kirli, '{}')) s where s not in (select t.sekme from isletme.ayna_sekmeleri() t)) then
      return jsonb_build_object('ok', false, 'hata', 'bilinmeyen_sekme');
    end if;
    insert into isletme.nabiz (ciftlik_id, son_kontrol) values (v_c, now())
      on conflict (ciftlik_id) do update set son_kontrol = now();
    insert into isletme.ayna_durumu (ciftlik_id, sekme, kirli)
      select v_c, s, true from unnest(coalesce(p_kirli, '{}')) s
      on conflict (ciftlik_id, sekme) do update set kirli = true;
    return jsonb_build_object('ok', true);
  end $$;

-- p_okuma_ms ve nabiz kurallari 018'deki gibi.
create or replace function api.ayna_kirli(p_ciftlik_kod text, p_kirli text[], p_okuma_ms bigint) returns jsonb
  language plpgsql security definer set search_path = isletme, api, pg_temp
  as $$
  declare v_c uuid;
  begin
    select ciftlik_id into v_c from isletme.ciftlikler where kod = p_ciftlik_kod;
    if v_c is null then return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok'); end if;
    if exists (select 1 from unnest(coalesce(p_kirli, '{}')) s where s not in (select t.sekme from isletme.ayna_sekmeleri() t)) then
      return jsonb_build_object('ok', false, 'hata', 'bilinmeyen_sekme');
    end if;
    insert into isletme.ayna_durumu as d (ciftlik_id, sekme, kirli)
      select v_c, s, true from unnest(coalesce(p_kirli, '{}')) s
      on conflict (ciftlik_id, sekme) do update set kirli = true
        where p_okuma_ms is null or d.son_okuma_ms is null or d.son_okuma_ms < p_okuma_ms;
    return jsonb_build_object('ok', true);
  end $$;

-- Gece karsilastirmasi (yalniz servis): hassas sekmeler dahil.
create or replace function api.ayna_oku(p_ciftlik_kod text, p_sekme text) returns jsonb
  language plpgsql security definer set search_path = isletme, api, pg_temp
  as $$
  declare v_c uuid; v_tablo text; v_sonuc jsonb;
  begin
    select ciftlik_id into v_c from isletme.ciftlikler where kod = p_ciftlik_kod;
    if v_c is null then return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok'); end if;
    select t.tablo into v_tablo from isletme.ayna_sekmeleri() t where t.sekme = p_sekme;
    if v_tablo is null then return jsonb_build_object('ok', false, 'hata', 'bilinmeyen_sekme'); end if;
    execute format('select coalesce(jsonb_agg(jsonb_build_object(''anahtar'', anahtar, ''veri'', veri) order by anahtar), ''[]''::jsonb)
                      from isletme.%I where ciftlik_id = $1', v_tablo) into v_sonuc using v_c;
    return v_sonuc;
  end $$;

-- ---- istemci fonksiyonlari ----

create or replace function api.degisiklik_no(p_ciftlik uuid default null) returns jsonb
  language plpgsql stable security invoker set search_path = isletme, pg_temp
  as $$
  declare k record; v_no jsonb;
  begin
    select * into k from isletme.cagiran(p_ciftlik);
    if k.o_hata is not null then return jsonb_build_object('ok', false, 'hata', k.o_hata); end if;
    select jsonb_object_agg(x.kapi, coalesce(d.no, 0)) into v_no
      from unnest(array['tarlalar', 'isler', 'konum', 'makineler', 'ayarlar', 'ekip']) x (kapi)
      left join isletme.degisiklikler d on d.ciftlik_id = k.o_ciftlik and d.kapi = x.kapi;
    return jsonb_build_object('ok', true, 'no', v_no, 'kopya_guncel', isletme.kopya_guncel(k.o_ciftlik),
      'kopya_guncel_yonetici', isletme.kopya_guncel_yonetici(k.o_ciftlik));
  end $$;

alter table isletme.golge_farklari drop constraint golge_farklari_eylem_check;
alter table isletme.golge_farklari add constraint golge_farklari_eylem_check
  check (eylem in ('durum', 'tarlalar', 'makine_listesi', 'bakim_ozet', 'is_secenekleri', 'tarla_isleri'));

create or replace function api.golge_fark(p_eylem text, p_yollar text[]) returns jsonb
  language plpgsql volatile security invoker set search_path = isletme, pg_temp
  as $$
  declare k record;
  begin
    select * into k from isletme.cagiran(null);
    if k.o_hata is not null then return jsonb_build_object('ok', false, 'hata', k.o_hata); end if;
    if p_eylem is null or p_eylem not in ('durum', 'tarlalar', 'makine_listesi', 'bakim_ozet', 'is_secenekleri', 'tarla_isleri') then
      return jsonb_build_object('ok', false, 'hata', 'eylem_gecersiz');
    end if;
    if p_yollar is null or cardinality(p_yollar) > 20
       or exists (select 1 from unnest(p_yollar) y where y is null or length(y) > 80 or y !~ '^[A-Za-z0-9_.\[\]]+$') then
      return jsonb_build_object('ok', false, 'hata', 'yollar_gecersiz');
    end if;
    if cardinality(p_yollar) = 0 then return jsonb_build_object('ok', true); end if;
    insert into isletme.golge_farklari (ciftlik_id, kisi_id, eylem, yollar) values (k.o_ciftlik, k.o_kisi, p_eylem, p_yollar);
    return jsonb_build_object('ok', true);
  end $$;

-- Yetkiler: yeni fonksiyonlar PUBLIC'e acik dogar, once kapatilir. Degistirilenlerin yetkisi 018/019'daki gibi kalir.
revoke all on function isletme.ayna_sekmeleri(), isletme.yonetici_sekmeleri(), isletme.nabiz_taze(uuid),
  isletme.kopya_guncel_yonetici(uuid), isletme.sekmeler_guncel(uuid, text[]), isletme.bakim_bugun(uuid),
  isletme.ayna_itme_eski(uuid, text, bigint), isletme.ayna_satir_gecersiz(jsonb), isletme.ayna_tekrar_var(jsonb),
  isletme.ayna_tablo_yaz(uuid, text, jsonb), isletme.ayna_itme_kaydet(uuid, text, text, int, bigint, boolean),
  api.ayna_hassas_yaz(text, text, jsonb, bigint) from public, anon, authenticated;
grant execute on function api.ayna_hassas_yaz(text, text, jsonb, bigint) to service_role;
-- Okuma fonksiyonlari security invoker: tazelik yardimcilarini cagiran oturum calistirir (yalniz boolean doner).
grant execute on function isletme.kopya_guncel_yonetici(uuid), isletme.sekmeler_guncel(uuid, text[]),
  isletme.bakim_bugun(uuid) to authenticated;
