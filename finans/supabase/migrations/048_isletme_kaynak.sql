-- Fieldmate, goc 048: okuma fonksiyonlarinin kaynagi. isletme.kaynak_<x> gorunumleri `vt` ciftlikte yeni tablolari,
-- `sheet` ciftlikte bugunku kopyayi (ayna_<x>) ayni (ciftlik_id, anahtar, veri) bicimiyle verir. Boylece durum, tarlalar,
-- makine_listesi, bakim_ozet, is_secenekleri ve tarla_isleri govdeleri degismez, yalniz kaynak adlari degisir.
-- Gorunumler security_invoker: iki kaynagin RLS'i ve sutun yetkileri gecerli.

create function isletme.vt_ciftlikler() returns uuid[]
  language sql stable security definer set search_path = isletme, pg_temp
  as $$ select coalesce(array_agg(ciftlik_id), '{}') from isletme.ciftlikler where kayit_yeri = 'vt' $$;

-- ---- yeni tablolarin kopya bicimi (karsilastirma da bunlari okur) ----
create view isletme.vt_tarlalar with (security_invoker = true) as
  select t.ciftlik_id, t.tarla_id as anahtar, jsonb_build_object('tarla_id', t.tarla_id, 'ad', t.ad, 'koy', t.koy, 'mahsul', t.mahsul,
      'alan_da', t.alan_da, 'merkez_enlem', coalesce(to_jsonb(t.merkez_enlem), '""'), 'merkez_boylam', coalesce(to_jsonb(t.merkez_boylam), '""'),
      'yol_tarifi_url', t.yol_tarifi_url, 'geometri', t.geometri, 'aktif', case when t.aktif then 'Evet' else 'Hayır' end, 'sira', t.sira) as veri
    from isletme.tarlalar t;
create view isletme.vt_is_turleri with (security_invoker = true) as
  select t.ciftlik_id, t.is_turu as anahtar, jsonb_build_object('is_turu', t.is_turu, 'kisaltma', t.kisaltma,
      'girdi_gerekir', case when t.girdi_gerekir then 'Evet' else 'Hayır' end, 'sira', t.sira) as veri from isletme.is_turleri t;
create view isletme.vt_is_emirleri with (security_invoker = true) as
  select i.ciftlik_id, i.is_id as anahtar, jsonb_build_object('is_id', i.is_id, 'tarla', i.tarla_adi,
      'planlanan_tarih', coalesce(to_char(i.planlanan_tarih, 'YYYY-MM-DD'), ''), 'bitis_tarihi', coalesce(to_char(i.bitis_tarihi, 'YYYY-MM-DD'), ''),
      'is_turu', i.is_turu, 'alt_tur', i.alt_tur, 'alan_da', i.alan_da, 'plan_notu', i.plan_notu, 'durum', i.durum,
      'ilerleme_yuzde', coalesce(to_jsonb(i.ilerleme_yuzde), '""'), 'baslayanlar', array_to_string(i.baslayanlar, ', '), 'tamamlayan', i.tamamlayan,
      'baslama_zamani', coalesce(to_char(i.baslama_zamani at time zone 'Europe/Istanbul', 'YYYY-MM-DD"T"HH24:MI:SS'), ''),
      'tamamlanma_zamani', coalesce(to_char(i.tamamlanma_zamani at time zone 'Europe/Istanbul', 'YYYY-MM-DD"T"HH24:MI:SS'), ''),
      'sofor_notu', i.sofor_notu, 'su_lt_da', coalesce(to_jsonb(i.su_lt_da), '""'), 'planli_makineler', array_to_string(i.planli_makineler, ', '),
      'sira', i.sira, '_tarla_id', coalesce(i.tarla_id, ''), '_grup_id', i.grup_id, '_baslama_kaynagi', i.baslama_kaynagi,
      '_tamamlama_kaynagi', i.tamamlama_kaynagi)
      || case when i.hava is null then '{}' else (select jsonb_object_agg(case h.key when 'durum' then 'hava_durumu' else 'hava_' || h.key end, h.value) from jsonb_each(i.hava) h) end
      || coalesce((select jsonb_object_agg('girdi_' || x.sira, x.girdi_adi) || jsonb_object_agg('doz_' || x.sira, coalesce(to_jsonb(x.doz), '""'))
                     from isletme.is_girdileri x where x.ciftlik_id = i.ciftlik_id and x.is_id = i.is_id), '{}') as veri
    from isletme.is_emirleri i;
create view isletme.vt_konumlar with (security_invoker = true) as
  select k.ciftlik_id, k.sofor as anahtar, jsonb_build_object('sofor', k.sofor, 'enlem', k.enlem, 'boylam', k.boylam,
      'zaman', to_char(k.zaman at time zone 'Europe/Istanbul', 'YYYY-MM-DD"T"HH24:MI:SS'), 'sira', 0) as veri from isletme.konumlar k;
create view isletme.vt_makineler with (security_invoker = true) as
  select m.ciftlik_id, m.makine_id as anahtar, jsonb_build_object('makine_id', m.makine_id, 'ad', m.ad, 'tur', m.tur, 'durum', m.durum,
      'aktif', case when m.aktif then 'Evet' else 'Hayır' end, 'sayac', m.sayac, 'ekipman_turu', m.ekipman_turu, 'marka', m.marka,
      'model', m.model, 'sira', m.sira) as veri from isletme.makineler m;
create view isletme.vt_is_makineleri with (security_invoker = true) as
  select s.ciftlik_id, s.is_id || '|' || s.sofor as anahtar, jsonb_build_object('is_id', s.is_id, 'sofor', s.sofor,
      'traktor_id', coalesce(s.traktor_id, ''), 'ekipman_id', coalesce(s.ekipman_id, ''), 'sira', s.sira) as veri from isletme.is_makineleri s;
create view isletme.vt_ayarlar with (security_invoker = true) as
  select a.ciftlik_id, a.anahtar, jsonb_build_object('deger', a.deger, 'sira', 0) as veri from isletme.ayarlar a;
create view isletme.vt_servisler with (security_invoker = true) as
  select s.ciftlik_id, s.servis_id as anahtar, jsonb_build_object('servis_id', s.servis_id, 'ad', s.ad, 'tur', s.tur, 'telefon', s.telefon,
      'sofor_gorebilir', case when s.sofor_gorebilir then 'Evet' else 'Hayır' end, 'not', s.not_metni, 'kisiler', s.kisiler, 'sira', s.sira) as veri
    from isletme.servisler s;

-- Hesaplanan satirlar (saklanmaz). Cekirdekler oturumlara kapali; gor_* kapilari izne bakar.
create function isletme.bugun() returns date
  language sql stable set search_path = pg_catalog, pg_temp as $$ select (now() at time zone 'Europe/Istanbul')::date $$;
create function isletme.saat_sorusu_satirlari(p_c uuid) returns table (anahtar text, veri jsonb)
  language sql stable set search_path = isletme, pg_temp
  as $$ select s.makine_id, jsonb_build_object('son_saat', s.son_saat, 'son_saat_tarihi', s.son_saat_tarihi, 'sira', s.sira)
          || case when s.bakima_kalan_saat is null then '{}' else jsonb_build_object('bakima_kalan_saat', s.bakima_kalan_saat) end
          from isletme.saat_sorulari(p_c, isletme.bugun()) s $$;
create function isletme.makine_saati_satirlari(p_c uuid) returns table (anahtar text, veri jsonb)
  language sql stable set search_path = isletme, pg_temp
  as $$ select s.makine_id, jsonb_build_object('son_saat', s.son_saat, 'son_saat_tarihi', s.son_saat_tarihi, 'tahmini_saat', s.tahmini_saat,
          'sira', s.sira) from isletme.makine_saatleri(p_c) s $$;
create function isletme.bakim_satirlari(p_c uuid) returns table (anahtar text, veri jsonb)
  language sql stable set search_path = isletme, pg_temp
  as $$ select concat_ws('|', b.tur, b.makine_id, b.plan_id), jsonb_build_object('anlatim', a.plan_id is not null, 'makine_id', b.makine_id,
          'tur', b.tur, 'plan_id', b.plan_id, 'ad', b.ad, 'durum', b.durum, 'kalan_saat', b.kalan_saat, 'kalan_gun', b.kalan_gun,
          'kalan_dekar', b.kalan_dekar, 'aralik_saat', coalesce(to_jsonb(b.aralik_saat), '""'), 'aralik_ay', coalesce(to_jsonb(b.aralik_ay), '""'),
          'aralik_dekar', coalesce(to_jsonb(b.aralik_dekar), '""'), 'bitis', b.bitis, 'gun', isletme.bugun()::text, 'sira', b.sira)
          from isletme.bakim_durumlari(p_c, isletme.bugun()) b
          left join isletme.bakim_anlatimlari a on a.ciftlik_id = p_c and a.plan_id = b.plan_id $$;
-- Urunlerin kaydi public.girdiler; fiyat ve stok bu listede yoktur (042).
create function isletme.girdi_satirlari() returns table (anahtar text, veri jsonb)
  language sql stable security definer set search_path = isletme, pg_temp
  as $$ select g.v ->> 'girdi_adi', jsonb_strip_nulls(g.v) || jsonb_build_object('sira', g.n - 1)
          from jsonb_array_elements(isletme.girdi_listesi()) with ordinality g (v, n) $$;

create function isletme.gor_saat_sorulari(p_c uuid) returns table (anahtar text, veri jsonb)
  language sql stable security definer set search_path = isletme, pg_temp
  as $$ select s.* from isletme.saat_sorusu_satirlari(p_c) s where isletme.izin_kapsami(p_c, 'makineler.sofor', 'okur') is not null
          or isletme.izin_kapsami(p_c, 'makineler', 'okur') is not null $$;
create function isletme.gor_makine_saatleri(p_c uuid) returns table (anahtar text, veri jsonb)
  language sql stable security definer set search_path = isletme, pg_temp
  as $$ select s.* from isletme.makine_saati_satirlari(p_c) s where isletme.izin_kapsami(p_c, 'makineler', 'okur') is not null $$;
create function isletme.gor_bakim_durumlari(p_c uuid) returns table (anahtar text, veri jsonb)
  language sql stable security definer set search_path = isletme, pg_temp
  as $$ select s.* from isletme.bakim_satirlari(p_c) s where isletme.izin_kapsami(p_c, 'makineler', 'okur') is not null $$;
create function isletme.gor_girdiler(p_c uuid) returns table (anahtar text, veri jsonb)
  language sql stable security definer set search_path = isletme, pg_temp
  as $$ select s.* from isletme.girdi_satirlari() s where isletme.izin_kapsami(p_c, 'isler.havuz', 'okur') is not null $$;

-- ---- kaynak gorunumleri ----
do $$
declare t text;
begin
  foreach t in array array['tarlalar', 'is_turleri', 'is_emirleri', 'konumlar', 'makineler', 'is_makineleri', 'ayarlar', 'servisler'] loop
    execute format('create view isletme.kaynak_%1$s with (security_invoker = true) as
      select a.ciftlik_id, a.anahtar, a.veri from isletme.ayna_%1$s a where a.ciftlik_id <> all ((select isletme.vt_ciftlikler())::uuid[])
      union all select v.ciftlik_id, v.anahtar, v.veri from isletme.vt_%1$s v where v.ciftlik_id = any ((select isletme.vt_ciftlikler())::uuid[])', t);
  end loop;
  foreach t in array array['girdiler', 'saat_sorulari', 'makine_saatleri', 'bakim_durumlari'] loop
    execute format('create view isletme.kaynak_%1$s with (security_invoker = true) as
      select a.ciftlik_id, a.anahtar, a.veri from isletme.ayna_%1$s a where a.ciftlik_id <> all ((select isletme.vt_ciftlikler())::uuid[])
      union all select c.id, v.anahtar, v.veri from unnest(isletme.vt_ciftlikler()) c (id) cross join lateral isletme.gor_%1$s(c.id) v', t);
  end loop;
end $$;
-- Ada ve parselin kaydi public.tarla_kadastro (yonetici ekrani dogrudan okur); `vt` ciftlikte burada satir yoktur.
create view isletme.kaynak_tarla_kadastro with (security_invoker = true) as
  select a.ciftlik_id, a.anahtar, a.veri from isletme.ayna_tarla_kadastro a where a.ciftlik_id <> all ((select isletme.vt_ciftlikler())::uuid[]);

-- ---- mevcut fonksiyonlar: govde ayni, kaynak adi degisir (yetkileri korunur) ----
do $$
declare f regprocedure; v_eski text; v_yeni text;
begin
  foreach f in array array['isletme.ayar(uuid,text)', 'isletme.durum_isleri(uuid,text,text,boolean,text,text,text)',
      'isletme.durum_makineler(uuid,text)', 'isletme.durum_konumlar(uuid)', 'api.tarlalar(uuid)', 'api.makine_listesi(uuid)',
      'api.bakim_ozet(uuid)', 'api.is_secenekleri(uuid)', 'api.tarla_isleri(text,uuid)']::regprocedure[] loop
    v_eski := pg_get_functiondef(f);
    v_yeni := regexp_replace(v_eski, 'isletme\.ayna_(?!sira)', 'isletme.kaynak_', 'g');
    if v_yeni = v_eski then raise exception 'kaynak bulunamadi: %', f; end if;
    execute v_yeni;
  end loop;
end $$;

-- ---- tazelik: `vt` ciftlikte kopya yoktur, okunan kaydin kendisidir ----
create function isletme.vt_mi(p_ciftlik uuid) returns boolean
  language sql stable security definer set search_path = isletme, pg_temp
  as $$ select coalesce((select kayit_yeri = 'vt' from isletme.ciftlikler where ciftlik_id = p_ciftlik), false) $$;
create or replace function isletme.kopya_guncel(p_ciftlik uuid) returns boolean
  language sql stable security definer set search_path = isletme, pg_temp
  as $$
    select isletme.vt_mi(p_ciftlik) or (isletme.nabiz_taze(p_ciftlik)
       and not exists (select 1 from isletme.ayna_durumu d where d.ciftlik_id = p_ciftlik and d.kirli
                          and d.sekme <> all (isletme.yonetici_sekmeleri())))
  $$;
create or replace function isletme.kopya_guncel_yonetici(p_ciftlik uuid) returns boolean
  language sql stable security definer set search_path = isletme, pg_temp
  as $$
    select isletme.vt_mi(p_ciftlik) or (isletme.nabiz_taze(p_ciftlik)
       and not exists (select 1 from isletme.ayna_durumu d where d.ciftlik_id = p_ciftlik and d.kirli))
  $$;
create or replace function isletme.sekmeler_guncel(p_ciftlik uuid, p_sekmeler text[]) returns boolean
  language sql stable security definer set search_path = isletme, pg_temp
  as $$
    select isletme.vt_mi(p_ciftlik) or (isletme.nabiz_taze(p_ciftlik)
       and not exists (select 1 from unnest(p_sekmeler) s (sekme)
                         left join isletme.ayna_durumu d on d.ciftlik_id = p_ciftlik and d.sekme = s.sekme
                        where d.son_itme is null or d.kirli))
  $$;
create or replace function isletme.bakim_bugun(p_ciftlik uuid) returns boolean
  language sql stable security definer set search_path = isletme, pg_temp
  as $$
    select isletme.vt_mi(p_ciftlik) or (
       coalesce((select (d.son_itme at time zone 'Europe/Istanbul')::date = isletme.bugun()
                       from isletme.ayna_durumu d where d.ciftlik_id = p_ciftlik and d.sekme = 'Bakim_Durumlari'), false)
       and not exists (select 1 from isletme.ayna_bakim_durumlari b where b.ciftlik_id = p_ciftlik
                          and b.veri ->> 'gun' is distinct from isletme.bugun()::text))
  $$;

-- Is listesi: `vt` ciftlikte once aday isler secilir, yalniz onlarin govdesi kurulur (binlerce eski is her istekte hazirlanmasin).
-- Asil suzgec asagida aynen durur; adaylar onun ust kumesidir. null: suzme yok (`sheet` ciftlik ya da `tumu`).
create function isletme.is_adaylari(p_c uuid, p_tumu boolean, p_aralik boolean, p_baslangic text, p_bitis text, p_bugun text) returns text[]
  language sql stable set search_path = isletme, pg_temp
  as $$
    select case when p_tumu or not isletme.vt_mi(p_c) then null else (
      select coalesce(array_agg(i.is_id), '{}') from isletme.is_emirleri i where i.ciftlik_id = p_c and case
        when p_aralik then to_char(i.planlanan_tarih, 'YYYY-MM-DD') <= p_bitis collate "C"
          and to_char(greatest(i.planlanan_tarih, i.bitis_tarihi), 'YYYY-MM-DD') >= p_baslangic collate "C"
        when i.durum = 'İptal' then false
        when i.durum = 'Tamamlandı' then to_char(i.tamamlanma_zamani at time zone 'Europe/Istanbul', 'YYYY-MM-DD') = p_bugun
        else true end) end $$;
do $$
declare v_eski text := pg_get_functiondef('isletme.durum_isleri(uuid,text,text,boolean,text,text,text)'::regprocedure); v_yeni text;
begin
  v_yeni := replace(v_eski, E'         where a.ciftlik_id = p_c\n      ) e', E'         where a.ciftlik_id = p_c and (v_adaylar is null or a.anahtar = any (v_adaylar))\n      ) e');
  if v_yeni = v_eski then raise exception 'durum_isleri suzgeci bulunamadi'; end if;
  v_eski := v_yeni;
  v_yeni := replace(v_eski, 'v_tur jsonb; v_birim jsonb;', 'v_adaylar text[] := isletme.is_adaylari(p_c, v_tumu, v_aralik, p_baslangic, v_bitis, p_bugun); v_tur jsonb; v_birim jsonb;');
  if v_yeni = v_eski then raise exception 'durum_isleri tanimi bulunamadi'; end if;
  execute v_yeni;
end $$;

-- kayit_yeri yalniz `vt` iken yanitta: uygulama yazmalarini nereye gonderecegini buradan ogrenir, yoksa Apps Script.
create function isletme.kayit_yeri_eki(p_ciftlik uuid) returns jsonb
  language sql stable set search_path = isletme, pg_temp
  as $$ select case when isletme.vt_mi(p_ciftlik) then '{"kayit_yeri": "vt"}'::jsonb else '{}' end $$;
alter function api.durum(uuid, boolean, text, text) rename to durum_govde;
alter function api.durum_govde(uuid, boolean, text, text) set schema isletme;
create function api.durum(p_ciftlik uuid default null, p_tumu boolean default false, p_baslangic text default null,
                          p_bitis text default null) returns jsonb
  language plpgsql stable security invoker set search_path = isletme, pg_temp
  as $$
  declare v jsonb := isletme.durum_govde(p_ciftlik, p_tumu, p_baslangic, p_bitis);
  begin
    if not (v ->> 'ok')::boolean then return v; end if;
    return v || isletme.kayit_yeri_eki((select o_ciftlik from isletme.cagiran(p_ciftlik)));
  end $$;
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
      'kopya_guncel_yonetici', isletme.kopya_guncel_yonetici(k.o_ciftlik)) || isletme.kayit_yeri_eki(k.o_ciftlik);
  end $$;

-- Urun ya da doz degisince `vt` ciftliklerin is numarasi artar (Sheet'te bunu gunluk yenileme + itme yapiyordu).
create function isletme.urun_tetik() returns trigger
  language plpgsql security definer set search_path = isletme, pg_temp
  as $$ begin perform isletme.kapi_arttir(c, 'isler') from unnest(isletme.vt_ciftlikler()) c; return null; end $$;
create trigger isletme_urun after insert or update or delete on public.girdiler for each statement execute function isletme.urun_tetik();
create trigger isletme_urun after insert or update or delete on public.girdi_dozlari for each statement execute function isletme.urun_tetik();

-- ---- gecis karsilastirmasi (yalniz servis): kopya satirlari ile yeni tablolar. Deger donmez, yalniz yeri. ----
-- Ayni anlama gelen yazimlar esit sayilir: 20,5 = 20.5, 5455 = "5455", listede bosluk, bos onay kutusunun varsayilani.
create function isletme.hucre_ayni(p_alan text, p_kopya jsonb, p_yeni jsonb) returns boolean
  language plpgsql immutable set search_path = isletme, pg_temp
  as $$
  declare a text := isletme.h_metin(p_kopya); b text := isletme.h_metin(p_yeni);
  begin
    if jsonb_typeof(p_kopya) in ('object', 'array') or jsonb_typeof(p_yeni) in ('object', 'array') then
      return coalesce(p_kopya, 'null') = coalesce(p_yeni, 'null');
    end if;
    a := coalesce(a, ''); b := coalesce(b, '');
    if a = b or replace(a, ' ', '') = replace(b, ' ', '') then return true; end if;
    if a = '' then return (p_alan in ('aktif', 'girdi_gerekir') and b = 'Evet') or (p_alan = 'sofor_gorebilir' and b = 'Hayır')
      or (p_alan = 'alan_da' and b = '0') or (p_alan = 'durum' and b = 'Yapılacak'); end if;
    if replace(a, ',', '.') ~ '^-?[0-9]+(\.[0-9]+)?$' and b ~ '^-?[0-9]+(\.[0-9]+)?$' then return replace(a, ',', '.')::numeric = b::numeric; end if;
    return false;
  end $$;
create function isletme.karsilastir_satirlari(p_c uuid) returns table (sekme text, anahtar text, kopya jsonb, yeni jsonb)
  language sql stable set search_path = isletme, pg_temp
  as $$
    with k (sekme, anahtar, veri) as (
      select 'Tarlalar', a.anahtar, a.veri from isletme.ayna_tarlalar a where a.ciftlik_id = p_c
      union all select 'Is_Turleri', a.anahtar, a.veri from isletme.ayna_is_turleri a where a.ciftlik_id = p_c
      union all select 'Is_Emirleri', a.anahtar, a.veri from isletme.ayna_is_emirleri a where a.ciftlik_id = p_c
      union all select 'Girdiler', a.anahtar, a.veri from isletme.ayna_girdiler a where a.ciftlik_id = p_c
      union all select 'Konumlar', a.anahtar, a.veri from isletme.ayna_konumlar a where a.ciftlik_id = p_c
      union all select 'Makineler', a.anahtar, a.veri from isletme.ayna_makineler a where a.ciftlik_id = p_c
      union all select 'Is_Makineleri', a.anahtar, a.veri from isletme.ayna_is_makineleri a where a.ciftlik_id = p_c
      union all select 'Ayarlar', a.anahtar, a.veri from isletme.ayna_ayarlar a where a.ciftlik_id = p_c and a.anahtar <> 'sheet_url'
      union all select 'Servisler', a.anahtar, a.veri from isletme.ayna_servisler a where a.ciftlik_id = p_c
      union all select 'Saat_Sorulari', a.anahtar, a.veri from isletme.ayna_saat_sorulari a where a.ciftlik_id = p_c
      union all select 'Makine_Saatleri', a.anahtar, a.veri from isletme.ayna_makine_saatleri a where a.ciftlik_id = p_c
      union all select 'Bakim_Durumlari', a.anahtar, a.veri from isletme.ayna_bakim_durumlari a where a.ciftlik_id = p_c),
    y (sekme, anahtar, veri) as (
      select 'Tarlalar', v.anahtar, v.veri from isletme.vt_tarlalar v where v.ciftlik_id = p_c
      union all select 'Is_Turleri', v.anahtar, v.veri from isletme.vt_is_turleri v where v.ciftlik_id = p_c
      union all select 'Is_Emirleri', v.anahtar, v.veri from isletme.vt_is_emirleri v where v.ciftlik_id = p_c
      union all select 'Girdiler', v.anahtar, v.veri from isletme.girdi_satirlari() v
      union all select 'Konumlar', v.anahtar, v.veri from isletme.vt_konumlar v where v.ciftlik_id = p_c
      union all select 'Makineler', v.anahtar, v.veri from isletme.vt_makineler v where v.ciftlik_id = p_c
      union all select 'Is_Makineleri', v.anahtar, v.veri from isletme.vt_is_makineleri v where v.ciftlik_id = p_c
      -- Kopyaya yalniz listelenen ayarlar girer; digerleri burada fark sayilmaz.
      union all select 'Ayarlar', v.anahtar, v.veri from isletme.vt_ayarlar v where v.ciftlik_id = p_c
        and v.anahtar in ('yenileme_saniye', 'konum_saniye', 'saat_dilimi', 'okuma_kaynagi', 'yonetici_okuma_kaynagi')
      union all select 'Servisler', v.anahtar, v.veri from isletme.vt_servisler v where v.ciftlik_id = p_c
      union all select 'Saat_Sorulari', v.anahtar, v.veri from isletme.saat_sorusu_satirlari(p_c) v
      union all select 'Makine_Saatleri', v.anahtar, v.veri from isletme.makine_saati_satirlari(p_c) v
      union all select 'Bakim_Durumlari', v.anahtar, v.veri from isletme.bakim_satirlari(p_c) v)
    select sekme, anahtar, k.veri, y.veri from k full join y using (sekme, anahtar)
  $$;
create function api.tasima_karsilastir(p_ciftlik_kod text) returns jsonb
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare v_c uuid; v jsonb;
  begin
    select ciftlik_id into v_c from isletme.ciftlikler where kod = p_ciftlik_kod;
    if v_c is null then return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok'); end if;
    select coalesce(jsonb_agg(jsonb_build_object('sekme', f.sekme, 'anahtar', f.anahtar, 'alan', f.alan) order by f.sekme, f.anahtar, f.alan), '[]') into v from (
      select s.sekme, s.anahtar, '(satir)' as alan from isletme.karsilastir_satirlari(v_c) s
       where s.yeni is null or (s.kopya is null and not (s.sekme = 'Ayarlar'))
      union all
      select s.sekme, s.anahtar, a.alan from isletme.karsilastir_satirlari(v_c) s cross join lateral (
          select jsonb_object_keys(s.kopya) as alan union select jsonb_object_keys(s.yeni)) a
       where s.kopya is not null and s.yeni is not null and a.alan <> 'sira'
         and not isletme.hucre_ayni(a.alan, s.kopya -> a.alan, s.yeni -> a.alan)) f;
    return jsonb_build_object('ok', true, 'farklar', v);
  end $$;

-- ---- yetkiler ----
revoke all on isletme.vt_tarlalar, isletme.vt_is_turleri, isletme.vt_is_emirleri, isletme.vt_konumlar, isletme.vt_makineler, isletme.vt_is_makineleri,
  isletme.vt_ayarlar, isletme.vt_servisler, isletme.kaynak_tarlalar, isletme.kaynak_is_turleri, isletme.kaynak_is_emirleri, isletme.kaynak_konumlar,
  isletme.kaynak_makineler, isletme.kaynak_is_makineleri, isletme.kaynak_ayarlar, isletme.kaynak_servisler, isletme.kaynak_girdiler,
  isletme.kaynak_saat_sorulari, isletme.kaynak_makine_saatleri, isletme.kaynak_bakim_durumlari, isletme.kaynak_tarla_kadastro from public, anon, authenticated;
grant select on isletme.vt_tarlalar, isletme.vt_is_turleri, isletme.vt_is_emirleri, isletme.vt_konumlar, isletme.vt_makineler, isletme.vt_is_makineleri,
  isletme.vt_ayarlar, isletme.vt_servisler, isletme.kaynak_tarlalar, isletme.kaynak_is_turleri, isletme.kaynak_is_emirleri, isletme.kaynak_konumlar,
  isletme.kaynak_makineler, isletme.kaynak_is_makineleri, isletme.kaynak_ayarlar, isletme.kaynak_servisler, isletme.kaynak_girdiler,
  isletme.kaynak_saat_sorulari, isletme.kaynak_makine_saatleri, isletme.kaynak_bakim_durumlari, isletme.kaynak_tarla_kadastro to authenticated;
revoke all on function isletme.vt_ciftlikler(), isletme.bugun(), isletme.saat_sorusu_satirlari(uuid), isletme.makine_saati_satirlari(uuid),
  isletme.bakim_satirlari(uuid), isletme.girdi_satirlari(), isletme.gor_saat_sorulari(uuid), isletme.gor_makine_saatleri(uuid),
  isletme.gor_bakim_durumlari(uuid), isletme.gor_girdiler(uuid), isletme.vt_mi(uuid), isletme.kayit_yeri_eki(uuid), isletme.urun_tetik(),
  isletme.is_adaylari(uuid, boolean, boolean, text, text, text),
  isletme.hucre_ayni(text, jsonb, jsonb), isletme.karsilastir_satirlari(uuid), api.tasima_karsilastir(text),
  api.durum(uuid, boolean, text, text) from public, anon, authenticated;
grant execute on function isletme.vt_ciftlikler(), isletme.gor_saat_sorulari(uuid), isletme.gor_makine_saatleri(uuid),
  isletme.gor_bakim_durumlari(uuid), isletme.gor_girdiler(uuid), isletme.vt_mi(uuid), isletme.kayit_yeri_eki(uuid),
  api.durum(uuid, boolean, text, text), isletme.is_adaylari(uuid, boolean, boolean, text, text, text) to authenticated;
grant execute on function api.tasima_karsilastir(text) to service_role;
