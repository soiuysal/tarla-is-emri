-- Fieldmate, goc 046: Sheet'ten yeni tablolara aktarma (prova ve gecis) ve geri donus icin okuma. Yalniz servis anahtari.
-- Kural: tek bir hucre bile beklenen bicimde degilse hicbir satir yazilmaz; sorun sekme, satir, sutun ve kodla bildirilir,
-- hucrenin degeri yanita girmez. Ciftlik `vt` iken aktarma calismaz (canli kayitlarin uzerine yazilmasin).

-- Apps Script'in gonderdigi ham satirlar: veri = {sutun: hucre}. Tarih hucreleri ISO (…Z) metnidir.
create table isletme.tasima_ham (
  ciftlik_id uuid not null references isletme.ciftlikler, sekme text not null, satir_no int not null check (satir_no >= 2),
  veri jsonb not null, primary key (ciftlik_id, sekme, satir_no));
alter table isletme.tasima_ham enable row level security;
revoke all on isletme.tasima_ham from public, anon, authenticated;

-- ---- hucre cevirileri: bos hucre bos/null; bicim yanlissa hata (tasima_gecerli yakalar) ----
create function isletme.h_metin(v jsonb) returns text
  language sql immutable set search_path = pg_catalog, pg_temp
  as $$ select case jsonb_typeof(v) when 'null' then '' when 'number' then trim_scale((v #>> '{}')::numeric)::text
    when 'string' then btrim(regexp_replace(v #>> '{}', '^''', ''), E' \t\n\r') else coalesce(v #>> '{}', '') end $$;
create function isletme.h_sayi(v jsonb) returns numeric
  language plpgsql immutable set search_path = isletme, pg_catalog, pg_temp
  as $$
  declare s text := isletme.h_metin(v);
  begin
    if s = '' then return null; end if;
    if jsonb_typeof(v) = 'number' then return (v #>> '{}')::numeric; end if;
    if s !~ '^-?[0-9]+([.,][0-9]+)?$' then raise exception 'sayi_degil'; end if;
    return replace(s, ',', '.')::numeric;
  end $$;
create function isletme.h_tam(v jsonb) returns int
  language plpgsql immutable set search_path = isletme, pg_catalog, pg_temp
  as $$ declare n numeric := isletme.h_sayi(v); begin
    if n <> trunc(n) then raise exception 'tam_sayi_degil'; end if; return n::int; end $$;
create function isletme.h_an(v jsonb) returns timestamptz
  language plpgsql stable set search_path = isletme, pg_catalog, pg_temp
  as $$
  declare s text := isletme.h_metin(v);
  begin
    if s = '' then return null; end if;
    if s ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2}(\.[0-9]+)?)?(Z|[+-][0-9]{2}:[0-9]{2})$' then return s::timestamptz; end if;
    if s ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}([T ][0-9]{2}:[0-9]{2}(:[0-9]{2})?)?$' then return s::timestamp at time zone 'Europe/Istanbul'; end if;
    raise exception 'zaman_degil';
  end $$;
create function isletme.h_gun(v jsonb) returns date
  language sql stable set search_path = isletme, pg_catalog, pg_temp
  as $$ select (isletme.h_an(v) at time zone 'Europe/Istanbul')::date $$;
create function isletme.h_evet(v jsonb, p_bos boolean) returns boolean
  language plpgsql immutable set search_path = isletme, pg_catalog, pg_temp
  as $$ begin return case isletme.h_metin(v) when 'Evet' then true when 'Hayır' then false when '' then p_bos else null end; end $$;
create function isletme.h_liste(v jsonb) returns text[]
  language sql immutable set search_path = isletme, pg_catalog, pg_temp
  as $$ select coalesce(array_agg(btrim(x) order by n) filter (where btrim(x) <> ''), '{}')
          from regexp_split_to_table(isletme.h_metin(v), ',') with ordinality t (x, n) $$;
create function isletme.h_bos_null(v jsonb) returns text
  language sql immutable set search_path = isletme, pg_catalog, pg_temp as $$ select nullif(isletme.h_metin(v), '') $$;

-- Beklenen sutunlar. tur: metin | sayi | tam | gun | an | evet | json | secim (secenekler); gerekli: bos olamaz.
create function isletme.tasima_sutunlari() returns table (sekme text, sutun text, tur text, gerekli boolean, secenekler text[])
  language sql immutable set search_path = pg_catalog, pg_temp
  as $$ values
    ('Tarlalar', 'tarla_id', 'metin', true, null::text[]), ('Tarlalar', 'ad', 'metin', true, null), ('Tarlalar', 'alan_da', 'sayi', false, null),
    ('Tarlalar', 'merkez_enlem', 'sayi', false, null), ('Tarlalar', 'merkez_boylam', 'sayi', false, null),
    ('Tarlalar', 'geometri', 'json', false, null), ('Tarlalar', 'aktif', 'secim', true, array['Evet', 'Hayır']),
    ('Tarlalar', 'kaynak', 'secim', false, array['xfarm', 'uygulama', 'sinir']),
    ('Is_Turleri', 'is_turu', 'metin', true, null), ('Is_Turleri', 'girdi_gerekir', 'evet', false, null),
    ('Is_Hizlari', 'is_turu', 'metin', true, null), ('Is_Hizlari', 'dekar_saat', 'sayi', true, null),
    ('Is_Emirleri', 'is_id', 'metin', true, null), ('Is_Emirleri', 'planlanan_tarih', 'gun', false, null),
    ('Is_Emirleri', 'bitis_tarihi', 'gun', false, null), ('Is_Emirleri', 'alan_da', 'sayi', false, null),
    ('Is_Emirleri', 'doz_1', 'sayi', false, null), ('Is_Emirleri', 'doz_2', 'sayi', false, null), ('Is_Emirleri', 'doz_3', 'sayi', false, null),
    ('Is_Emirleri', 'durum', 'secim', false, array['Yapılacak', 'Başlandı', 'Yarım kaldı', 'Tamamlandı', 'İptal']),
    ('Is_Emirleri', 'ilerleme_yuzde', 'tam', false, null), ('Is_Emirleri', 'baslama_zamani', 'an', false, null),
    ('Is_Emirleri', 'tamamlanma_zamani', 'an', false, null), ('Is_Emirleri', 'su_lt_da', 'sayi', false, null),
    ('Is_Emirleri', 'hava_sicaklik_c', 'sayi', false, null), ('Is_Emirleri', 'hava_ruzgar_kmh', 'sayi', false, null),
    ('Is_Emirleri', 'hava_hamle_kmh', 'sayi', false, null), ('Is_Emirleri', 'hava_yagis_mm', 'sayi', false, null),
    ('Is_Emirleri', 'hava_nem_yuzde', 'sayi', false, null),
    ('Soforler', 'ad', 'metin', true, null), ('Soforler', 'aktif', 'evet', false, null), ('Soforler', 'kisi_id', 'metin', true, null),
    ('Konumlar', 'sofor', 'metin', true, null), ('Konumlar', 'enlem', 'sayi', false, null), ('Konumlar', 'boylam', 'sayi', false, null),
    ('Konumlar', 'dogruluk_m', 'sayi', false, null), ('Konumlar', 'zaman', 'an', false, null),
    ('Kayitlar', 'eylem', 'metin', true, null), ('Kayitlar', 'zaman', 'an', true, null),
    ('Ayarlar', 'anahtar', 'metin', true, null),
    ('Makineler', 'makine_id', 'metin', true, null), ('Makineler', 'ad', 'metin', true, null),
    ('Makineler', 'tur', 'secim', true, array['Traktör', 'Römork', 'Ekipman']), ('Makineler', 'sayac', 'secim', true, array['saat', 'dekar', 'yok']),
    ('Makineler', 'durum', 'secim', true, array['Çalışıyor', 'Arızalı', 'Serviste', 'Satıldı']),
    ('Makineler', 'model_yili', 'tam', false, null), ('Makineler', 'satin_alma_yili', 'tam', false, null),
    ('Makineler', 'sigorta_bitis', 'gun', false, null), ('Makineler', 'garanti_bitis', 'gun', false, null),
    ('Makineler', 'muayene_bitis', 'gun', false, null), ('Makineler', 'aktif', 'evet', false, null),
    ('Servisler', 'servis_id', 'metin', true, null), ('Servisler', 'ad', 'metin', true, null), ('Servisler', 'sofor_gorebilir', 'evet', false, null),
    ('Saat_Okumalari', 'okuma_id', 'metin', true, null), ('Saat_Okumalari', 'zaman', 'an', true, null),
    ('Saat_Okumalari', 'makine_id', 'metin', true, null), ('Saat_Okumalari', 'saat', 'sayi', true, null), ('Saat_Okumalari', 'gecersiz', 'evet', false, null),
    ('Bakim_Planlari', 'plan_id', 'metin', true, null), ('Bakim_Planlari', 'makine_id', 'metin', true, null), ('Bakim_Planlari', 'bakim_adi', 'metin', true, null),
    ('Bakim_Planlari', 'aralik_saat', 'tam', false, null), ('Bakim_Planlari', 'aralik_dekar', 'tam', false, null),
    ('Bakim_Planlari', 'aralik_ay', 'tam', false, null), ('Bakim_Planlari', 'ilk_saat', 'tam', false, null),
    ('Bakim_Planlari', 'onayli', 'evet', false, null), ('Bakim_Planlari', 'aktif', 'evet', false, null),
    ('Bakim_Kayitlari', 'kayit_id', 'metin', true, null), ('Bakim_Kayitlari', 'makine_id', 'metin', true, null),
    ('Bakim_Kayitlari', 'tarih', 'gun', true, null), ('Bakim_Kayitlari', 'saat', 'sayi', false, null), ('Bakim_Kayitlari', 'gecersiz', 'evet', false, null),
    ('Bakim_Anlatimlari', 'plan_id', 'metin', true, null),
    ('Is_Makineleri', 'is_id', 'metin', true, null), ('Is_Makineleri', 'sofor', 'metin', true, null), ('Is_Makineleri', 'zaman', 'an', false, null),
    ('Makine_Belgeleri', 'belge_id', 'metin', true, null), ('Makine_Belgeleri', 'makine_id', 'metin', true, null),
    ('Makine_Belgeleri', 'dosya_id', 'metin', true, null), ('Makine_Belgeleri', 'zaman', 'an', false, null), ('Makine_Belgeleri', 'aktif', 'evet', false, null)
  $$;

create function isletme.tasima_gecerli(p_tur text, p_secenekler text[], v jsonb) returns boolean
  language plpgsql stable set search_path = isletme, pg_catalog, pg_temp
  as $$
  declare s text := isletme.h_metin(v);
  begin
    if s = '' then return true; end if;
    case p_tur
      when 'sayi' then perform isletme.h_sayi(v);
      when 'tam' then perform isletme.h_tam(v);
      when 'an' then perform isletme.h_an(v);
      when 'gun' then perform isletme.h_gun(v);
      when 'evet' then return s in ('Evet', 'Hayır');
      when 'secim' then return s = any (p_secenekler);
      when 'json' then return jsonb_typeof(s::jsonb) = 'object';
      else null;
    end case;
    return true;
  exception when others then return false;
  end $$;

create function api.tasima_yaz(p_ciftlik_kod text, p_sekme text, p_satirlar jsonb) returns jsonb
  language plpgsql security definer set search_path = isletme, pg_temp
  as $$
  declare v_c uuid; v_yer text; v_n int;
  begin
    select ciftlik_id, kayit_yeri into v_c, v_yer from isletme.ciftlikler where kod = p_ciftlik_kod;
    if v_c is null then return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok'); end if;
    if v_yer <> 'sheet' then return jsonb_build_object('ok', false, 'hata', 'kayit_yeri'); end if;
    if p_sekme is null or p_sekme not in (select t.sekme from isletme.tasima_sutunlari() t) then
      return jsonb_build_object('ok', false, 'hata', 'bilinmeyen_sekme');
    end if;
    if jsonb_typeof(p_satirlar) is distinct from 'array' or exists (select 1 from jsonb_array_elements(p_satirlar) e
         where jsonb_typeof(e -> 'satir') is distinct from 'number' or jsonb_typeof(e -> 'veri') is distinct from 'object'
            or e -> 'veri' ?| array['token', 'kod', 'tc_no']) then
      return jsonb_build_object('ok', false, 'hata', 'satir_gecersiz');
    end if;
    delete from isletme.tasima_ham where ciftlik_id = v_c and sekme = p_sekme;
    -- Tamamen bos satirlar atlanir.
    insert into isletme.tasima_ham select v_c, p_sekme, (e ->> 'satir')::int, e -> 'veri' from jsonb_array_elements(p_satirlar) e
      where exists (select 1 from jsonb_each(e -> 'veri') h where isletme.h_metin(h.value) <> '');
    get diagnostics v_n = row_count;
    return jsonb_build_object('ok', true, 'satir_sayisi', v_n);
  end $$;

-- grup_id, baslama_kaynagi ve tamamlama_kaynagi: kayitlar'dan (isGruplari_, isKaynaklari_). p_is null: ciftligin butun isleri.
create function isletme.is_izi_tazele(p_c uuid, p_is text default null) returns void
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare i record; k record; v_grup text; v_yigin text[]; v_bas text; v_bit text;
  begin
    for i in select is_id from isletme.is_emirleri where ciftlik_id = p_c and (p_is is null or is_id = p_is) loop
      v_grup := ''; v_yigin := '{}';
      for k in select eylem, islem_id from isletme.kayitlar where ciftlik_id = p_c and konu_id = i.is_id order by kayit_no loop
        if k.eylem = 'is_olustur' then v_grup := k.islem_id;
        elsif k.eylem = 'geri_al' then v_yigin := v_yigin[1:cardinality(v_yigin) - 1];
        elsif k.eylem in ('basla', 'yarim', 'tamamla', 'yonetici_basla', 'yonetici_tamamla') then v_yigin := v_yigin || k.eylem;
        end if;
      end loop;
      select (array_agg(e order by n) filter (where e like '%basla'))[1], (array_agg(e order by n desc) filter (where e like '%tamamla'))[1]
        into v_bas, v_bit from unnest(v_yigin) with ordinality t (e, n);
      update isletme.is_emirleri set grup_id = v_grup,
          baslama_kaynagi = case when v_bas is null then '' when v_bas like 'yonetici%' then 'yonetici' else 'sofor' end,
          tamamlama_kaynagi = case when v_bit is null then '' when v_bit like 'yonetici%' then 'yonetici' else 'sofor' end
        where ciftlik_id = p_c and is_id = i.is_id;
    end loop;
  end $$;

create function isletme.tasima_sorunlari(p_c uuid) returns table (sekme text, satir int, sutun text, kod text)
  language sql stable set search_path = isletme, pg_temp
  as $$
    with h as (select * from isletme.tasima_ham where ciftlik_id = p_c),
    anahtar (sekme, sutunlar) as (values ('Tarlalar', array['tarla_id']), ('Is_Emirleri', array['is_id']),
      ('Soforler', array['kisi_id']), ('Konumlar', array['sofor']), ('Ayarlar', array['anahtar']), ('Makineler', array['makine_id']),
      ('Servisler', array['servis_id']), ('Saat_Okumalari', array['okuma_id']), ('Bakim_Planlari', array['plan_id']),
      ('Bakim_Kayitlari', array['kayit_id']), ('Bakim_Anlatimlari', array['plan_id']), ('Is_Makineleri', array['is_id', 'sofor']),
      ('Makine_Belgeleri', array['belge_id']), ('Is_Hizlari', array['is_turu', 'alt_tur'])),
    -- Baska satira baglanan sutunlar.
    bag (sekme, sutun, hedef, hedef_sutun) as (values ('Is_Emirleri', 'tarla_id', 'Tarlalar', 'tarla_id'),
      ('Is_Makineleri', 'is_id', 'Is_Emirleri', 'is_id'), ('Is_Makineleri', 'traktor_id', 'Makineler', 'makine_id'),
      ('Is_Makineleri', 'ekipman_id', 'Makineler', 'makine_id'), ('Makineler', 'servis_id', 'Servisler', 'servis_id'),
      ('Saat_Okumalari', 'makine_id', 'Makineler', 'makine_id'), ('Saat_Okumalari', 'kayit_id', 'Bakim_Kayitlari', 'kayit_id'),
      ('Bakim_Planlari', 'makine_id', 'Makineler', 'makine_id'), ('Bakim_Kayitlari', 'makine_id', 'Makineler', 'makine_id'),
      ('Bakim_Anlatimlari', 'plan_id', 'Bakim_Planlari', 'plan_id'), ('Makine_Belgeleri', 'makine_id', 'Makineler', 'makine_id'),
      ('Konumlar', 'sofor', 'Soforler', 'ad'))
    select h.sekme, h.satir_no, s.sutun, 'bos' from h join isletme.tasima_sutunlari() s on s.sekme = h.sekme
      where s.gerekli and isletme.h_metin(h.veri -> s.sutun) is not distinct from '' or (s.gerekli and s.sekme = h.sekme and not h.veri ? s.sutun)
    union all
    select h.sekme, h.satir_no, s.sutun, s.tur || '_degil' from h join isletme.tasima_sutunlari() s on s.sekme = h.sekme
      where h.veri ? s.sutun and not isletme.tasima_gecerli(s.tur, s.secenekler, h.veri -> s.sutun)
    union all
    select x.sekme, x.satir_no, x.sutunlar[1], 'tekrar' from (
      select h.sekme, h.satir_no, a.sutunlar, row_number() over (partition by h.sekme,
               (select string_agg(isletme.ad_anahtari(isletme.h_metin(h.veri -> c)), '|' order by n) from unnest(a.sutunlar) with ordinality u (c, n))
               order by h.satir_no) as kacinci
        from h join anahtar a on a.sekme = h.sekme) x where x.kacinci > 1
    union all
    select 'Tarlalar', x.satir_no, 'ad', 'tekrar' from (select h.satir_no, row_number() over (
        partition by isletme.ad_anahtari(isletme.h_metin(h.veri -> 'ad')) order by h.satir_no) as kacinci from h where h.sekme = 'Tarlalar') x where x.kacinci > 1
    union all
    select 'Soforler', x.satir_no, 'ad', 'tekrar' from (select h.satir_no, row_number() over (
        partition by isletme.ad_anahtari(isletme.h_metin(h.veri -> 'ad')) order by h.satir_no) as kacinci from h where h.sekme = 'Soforler') x where x.kacinci > 1
    union all
    select h.sekme, h.satir_no, b.sutun, 'karsiligi_yok' from h join bag b on b.sekme = h.sekme
      where isletme.h_metin(h.veri -> b.sutun) <> '' and not exists (select 1 from h t where t.sekme = b.hedef
        and isletme.h_metin(t.veri -> b.hedef_sutun) = isletme.h_metin(h.veri -> b.sutun))
    union all
    -- Kodu yazilmamis is, adindan bulunur; ad da yoksa bildirilir.
    select h.sekme, h.satir_no, 'tarla', 'karsiligi_yok' from h where h.sekme = 'Is_Emirleri' and isletme.h_metin(h.veri -> 'tarla_id') = ''
      and isletme.h_metin(h.veri -> 'tarla') <> '' and not exists (select 1 from h t where t.sekme = 'Tarlalar'
        and isletme.h_metin(t.veri -> 'ad') = isletme.h_metin(h.veri -> 'tarla'))
    union all
    select 'Soforler', h.satir_no, 'kisi_id', 'kimlik_degil' from h where h.sekme = 'Soforler' and isletme.h_metin(h.veri -> 'kisi_id') <> ''
      and isletme.h_metin(h.veri -> 'kisi_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    union all
    select 'Soforler', h.satir_no, 'token', 'ozet_degil' from h where h.sekme = 'Soforler' and isletme.h_metin(h.veri -> 'token_ozet') <> ''
      and isletme.h_metin(h.veri -> 'token_ozet') !~ '^[0-9a-f]{64}$'
    union all
    select 'Is_Hizlari', h.satir_no, 'dekar_saat', 'sifir' from h where h.sekme = 'Is_Hizlari'
      and isletme.tasima_gecerli('sayi', null, h.veri -> 'dekar_saat') and isletme.h_sayi(h.veri -> 'dekar_saat') <= 0
    union all
    select h.sekme, h.satir_no, s.sutun, 'eksi' from h join (values ('Tarlalar', 'alan_da'), ('Is_Emirleri', 'alan_da'), ('Is_Emirleri', 'doz_1'),
        ('Is_Emirleri', 'doz_2'), ('Is_Emirleri', 'doz_3'), ('Is_Emirleri', 'su_lt_da'), ('Saat_Okumalari', 'saat')) s (sekme, sutun) on s.sekme = h.sekme
      where isletme.h_metin(h.veri -> s.sutun) ~ '^-'
    union all
    select 'Is_Emirleri', h.satir_no, 'ilerleme_yuzde', 'aralik_disi' from h where h.sekme = 'Is_Emirleri'
      and isletme.tasima_gecerli('tam', null, h.veri -> 'ilerleme_yuzde') and isletme.h_tam(h.veri -> 'ilerleme_yuzde') not between 0 and 100
    union all
    -- Finansin tarla listesinde olmayan kod (yalniz finansi olan ciftlik).
    select 'Tarlalar', h.satir_no, 'tarla_id', 'finansta_yok' from h where h.sekme = 'Tarlalar' and p_c = public.finans_ciftlik()
      and not exists (select 1 from public.tarlalar t where t.tarla_id = isletme.h_metin(h.veri -> 'tarla_id'))
    order by 1, 2, 3, 4
  $$;

create function api.tasima_uygula(p_ciftlik_kod text) returns jsonb
  language plpgsql security definer set search_path = isletme, pg_temp
  as $$
  declare v_c uuid; v_yer text; v_sorun jsonb; v_sayi jsonb := '{}'; t text; v_n int;
    v_tablolar constant text[] := array['cihaz_oturumlari', 'sofor_bilgileri', 'konumlar', 'islemler', 'kayitlar', 'is_makineleri',
      'is_girdileri', 'is_emirleri', 'makine_belgeleri', 'bakim_anlatimlari', 'saat_okumalari', 'bakim_kayitlari', 'bakim_planlari',
      'makineler', 'servisler', 'is_hizlari', 'is_turleri', 'ayarlar', 'tarlalar'];
  begin
    select ciftlik_id, kayit_yeri into v_c, v_yer from isletme.ciftlikler where kod = p_ciftlik_kod for update;
    if v_c is null then return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok'); end if;
    if v_yer <> 'sheet' then return jsonb_build_object('ok', false, 'hata', 'kayit_yeri'); end if;
    if not exists (select 1 from isletme.tasima_ham where ciftlik_id = v_c and sekme = 'Tarlalar') then
      return jsonb_build_object('ok', false, 'hata', 'veri_yok');
    end if;
    select jsonb_agg(to_jsonb(s)) into v_sorun from isletme.tasima_sorunlari(v_c) s;
    if v_sorun is not null then return jsonb_build_object('ok', false, 'hata', 'sorun_var', 'sorunlar', v_sorun); end if;

    foreach t in array v_tablolar loop execute format('delete from isletme.%I where ciftlik_id = $1', t) using v_c; end loop;

    insert into isletme.tarlalar (ciftlik_id, tarla_id, sira, ad, koy, mahsul, alan_da, merkez_enlem, merkez_boylam, yol_tarifi_url,
        geometri, aktif, ic_not, kaynak, kaynak_ad)
      select v_c, h_metin(veri -> 'tarla_id'), satir_no - 2, h_metin(veri -> 'ad'), h_metin(veri -> 'koy'), h_metin(veri -> 'mahsul'),
        coalesce(h_sayi(veri -> 'alan_da'), 0), h_sayi(veri -> 'merkez_enlem'), h_sayi(veri -> 'merkez_boylam'), h_metin(veri -> 'yol_tarifi_url'),
        h_bos_null(veri -> 'geometri')::jsonb, h_evet(veri -> 'aktif', false), h_metin(veri -> 'ic_not'), h_metin(veri -> 'kaynak'), h_metin(veri -> 'kaynak_ad')
        from isletme.tasima_ham where ciftlik_id = v_c and sekme = 'Tarlalar';

    -- Tekrar yazilan is turunde son satir gecerli (bugunku kural).
    insert into isletme.is_turleri (ciftlik_id, is_turu, sira, girdi_gerekir, kisaltma)
      select distinct on (h_metin(veri -> 'is_turu')) v_c, h_metin(veri -> 'is_turu'), satir_no - 2, h_evet(veri -> 'girdi_gerekir', true), h_metin(veri -> 'kisaltma')
        from isletme.tasima_ham where ciftlik_id = v_c and sekme = 'Is_Turleri' order by h_metin(veri -> 'is_turu'), satir_no desc;
    insert into isletme.is_hizlari (ciftlik_id, is_turu, alt_tur, dekar_saat)
      select v_c, h_metin(veri -> 'is_turu'), h_metin(veri -> 'alt_tur'), h_sayi(veri -> 'dekar_saat')
        from isletme.tasima_ham where ciftlik_id = v_c and sekme = 'Is_Hizlari';
    insert into isletme.ayarlar (ciftlik_id, anahtar, deger)
      select v_c, h_metin(veri -> 'anahtar'), h_metin(veri -> 'deger') from isletme.tasima_ham where ciftlik_id = v_c and sekme = 'Ayarlar';

    -- Kisiler: kopya itmesiyle ayni kural; listede olmayan sofor pasif olur.
    insert into isletme.kisiler as k (kisi_id, ad)
      select h_metin(veri -> 'kisi_id')::uuid, h_metin(veri -> 'ad') from isletme.tasima_ham where ciftlik_id = v_c and sekme = 'Soforler'
      on conflict (kisi_id) do update set ad = excluded.ad where k.ad is distinct from excluded.ad;
    insert into isletme.uyelikler as u (ciftlik_id, kisi_id, rol, aktif, sira)
      select v_c, h_metin(veri -> 'kisi_id')::uuid, 'sofor', h_evet(veri -> 'aktif', false), satir_no - 2
        from isletme.tasima_ham where ciftlik_id = v_c and sekme = 'Soforler'
      on conflict (ciftlik_id, kisi_id) do update set aktif = excluded.aktif, sira = excluded.sira where (u.aktif, u.sira) is distinct from (excluded.aktif, excluded.sira);
    update isletme.uyelikler u set aktif = false where u.ciftlik_id = v_c and u.rol = 'sofor' and u.aktif and not exists (
      select 1 from isletme.tasima_ham h where h.ciftlik_id = v_c and h.sekme = 'Soforler' and h_metin(h.veri -> 'kisi_id')::uuid = u.kisi_id);
    insert into isletme.sofor_bilgileri (ciftlik_id, kisi_id, telefon, foto, not_metni, kod_tuz, kod_ozet)
      select v_c, h_metin(veri -> 'kisi_id')::uuid, h_metin(veri -> 'telefon'), h_metin(veri -> 'foto'), h_metin(veri -> 'not'),
        h_metin(veri -> 'kod_tuz'), h_metin(veri -> 'kod_ozet') from isletme.tasima_ham where ciftlik_id = v_c and sekme = 'Soforler';
    insert into isletme.cihaz_oturumlari (token_ozet, ciftlik_id, kisi_id)
      select h_metin(veri -> 'token_ozet'), v_c, h_metin(veri -> 'kisi_id')::uuid from isletme.tasima_ham
       where ciftlik_id = v_c and sekme = 'Soforler' and h_metin(veri -> 'token_ozet') <> '';
    -- Onceki geciste giris yapmis telefonlar (geri donusten sonra Apps Script'te duran ozetler).
    insert into isletme.cihaz_oturumlari (token_ozet, ciftlik_id, kisi_id)
      select distinct o, v_c, h_metin(veri -> 'kisi_id')::uuid from isletme.tasima_ham, regexp_split_to_table(h_metin(veri -> 'cihaz_ozetleri'), ',') o
       where ciftlik_id = v_c and sekme = 'Soforler' and o ~ '^[0-9a-f]{64}$'
      on conflict (token_ozet) do nothing;
    insert into isletme.konumlar (ciftlik_id, kisi_id, sofor, enlem, boylam, dogruluk_m, zaman)
      select v_c, h_metin(s.veri -> 'kisi_id')::uuid, h_metin(k.veri -> 'sofor'), h_sayi(k.veri -> 'enlem'), h_sayi(k.veri -> 'boylam'),
        h_sayi(k.veri -> 'dogruluk_m'), h_an(k.veri -> 'zaman')
        from isletme.tasima_ham k join isletme.tasima_ham s on s.ciftlik_id = k.ciftlik_id and s.sekme = 'Soforler' and h_metin(s.veri -> 'ad') = h_metin(k.veri -> 'sofor')
       where k.ciftlik_id = v_c and k.sekme = 'Konumlar' and h_sayi(k.veri -> 'enlem') is not null and h_sayi(k.veri -> 'boylam') is not null
         and h_an(k.veri -> 'zaman') is not null;

    insert into isletme.is_emirleri (ciftlik_id, is_id, sira, planlanan_tarih, bitis_tarihi, tarla_id, tarla_adi, is_turu, alt_tur, alan_da,
        plan_notu, durum, ilerleme_yuzde, baslayanlar, baslama_zamani, tamamlayan, tamamlanma_zamani, sofor_notu, su_lt_da, planli_makineler,
        hava, son_guncelleme)
      select v_c, h_metin(veri -> 'is_id'), satir_no - 2, h_gun(veri -> 'planlanan_tarih'), h_gun(veri -> 'bitis_tarihi'),
        coalesce(h_bos_null(veri -> 'tarla_id'), (select t.tarla_id from isletme.tarlalar t where t.ciftlik_id = v_c and t.ad = h_metin(veri -> 'tarla'))),
        h_metin(veri -> 'tarla'), h_metin(veri -> 'is_turu'), h_metin(veri -> 'alt_tur'), coalesce(h_sayi(veri -> 'alan_da'), 0),
        h_metin(veri -> 'plan_notu'), coalesce(h_bos_null(veri -> 'durum'), 'Yapılacak'), h_tam(veri -> 'ilerleme_yuzde'),
        h_liste(veri -> 'baslayanlar'), h_an(veri -> 'baslama_zamani'), h_metin(veri -> 'tamamlayan'), h_an(veri -> 'tamamlanma_zamani'),
        h_metin(veri -> 'sofor_notu'), h_sayi(veri -> 'su_lt_da'), h_liste(veri -> 'planli_makineler'),
        case when h_metin(veri -> 'hava_durumu') <> '' then jsonb_strip_nulls(jsonb_build_object('durum', h_metin(veri -> 'hava_durumu'),
          'sicaklik_c', h_sayi(veri -> 'hava_sicaklik_c'), 'ruzgar_kmh', h_sayi(veri -> 'hava_ruzgar_kmh'),
          'ruzgar_yonu', h_bos_null(veri -> 'hava_ruzgar_yonu'), 'hamle_kmh', h_sayi(veri -> 'hava_hamle_kmh'),
          'yagis_mm', h_sayi(veri -> 'hava_yagis_mm'), 'nem_yuzde', h_sayi(veri -> 'hava_nem_yuzde'))) end,
        coalesce(case when tasima_gecerli('an', null, veri -> 'son_guncelleme') then h_an(veri -> 'son_guncelleme') end, now())
        from isletme.tasima_ham where ciftlik_id = v_c and sekme = 'Is_Emirleri';
    insert into isletme.is_girdileri (ciftlik_id, is_id, sira, girdi_adi, doz)
      select v_c, h_metin(veri -> 'is_id'), g.n, h_metin(veri -> ('girdi_' || g.n)), h_sayi(veri -> ('doz_' || g.n))
        from isletme.tasima_ham cross join generate_series(1, 3) g (n)
       where ciftlik_id = v_c and sekme = 'Is_Emirleri' and h_metin(veri -> ('girdi_' || g.n)) <> '';

    insert into isletme.servisler (ciftlik_id, servis_id, sira, ad, tur, telefon, sofor_gorebilir, not_metni, kisiler)
      select v_c, h_metin(veri -> 'servis_id'), satir_no - 2, h_metin(veri -> 'ad'), h_metin(veri -> 'tur'), h_metin(veri -> 'telefon'),
        h_evet(veri -> 'sofor_gorebilir', false), h_metin(veri -> 'not'),
        (select coalesce(jsonb_agg(jsonb_build_object('ad', split_part(s, '|', 1), 'telefon', split_part(s, '|', 2), 'rol', split_part(s, '|', 3)) order by n), '[]')
           from regexp_split_to_table(coalesce(veri ->> 'kisiler', ''), E'\n') with ordinality x (s, n) where btrim(s) <> '')
        from isletme.tasima_ham where ciftlik_id = v_c and sekme = 'Servisler';
    insert into isletme.makineler (ciftlik_id, makine_id, sira, ad, tur, ekipman_turu, marka, model, model_yili, satin_alma_yili, seri_no, plaka,
        sayac, durum, servis_id, parca_kodlari, sigorta_bitis, garanti_bitis, muayene_bitis, kitapcik_dosya_id, ic_not, aktif, foto, ruhsat_dosya_id)
      select v_c, h_metin(veri -> 'makine_id'), satir_no - 2, h_metin(veri -> 'ad'), h_metin(veri -> 'tur'), h_metin(veri -> 'ekipman_turu'),
        h_metin(veri -> 'marka'), h_metin(veri -> 'model'), h_tam(veri -> 'model_yili'), h_tam(veri -> 'satin_alma_yili'), h_metin(veri -> 'seri_no'),
        h_metin(veri -> 'plaka'), h_metin(veri -> 'sayac'), h_metin(veri -> 'durum'), h_bos_null(veri -> 'servis_id'), h_metin(veri -> 'parca_kodlari'),
        h_gun(veri -> 'sigorta_bitis'), h_gun(veri -> 'garanti_bitis'), h_gun(veri -> 'muayene_bitis'), h_metin(veri -> 'kitapcik_dosya_id'),
        h_metin(veri -> 'ic_not'), h_evet(veri -> 'aktif', true), h_metin(veri -> 'foto'), h_metin(veri -> 'ruhsat_dosya_id')
        from isletme.tasima_ham where ciftlik_id = v_c and sekme = 'Makineler';
    insert into isletme.bakim_planlari (ciftlik_id, plan_id, sira, makine_id, bakim_adi, aralik_saat, aralik_dekar, aralik_ay, ilk_saat, kaynak, onayli, aktif)
      select v_c, h_metin(veri -> 'plan_id'), satir_no - 2, h_metin(veri -> 'makine_id'), h_metin(veri -> 'bakim_adi'), h_tam(veri -> 'aralik_saat'),
        h_tam(veri -> 'aralik_dekar'), h_tam(veri -> 'aralik_ay'), h_tam(veri -> 'ilk_saat'), h_metin(veri -> 'kaynak'),
        h_evet(veri -> 'onayli', false), h_evet(veri -> 'aktif', true) from isletme.tasima_ham where ciftlik_id = v_c and sekme = 'Bakim_Planlari';
    insert into isletme.bakim_kayitlari (ciftlik_id, kayit_id, sira, makine_id, tarih, saat, plan_idler, yapilanlar, yapan, giren, not_metni, gecersiz)
      select v_c, h_metin(veri -> 'kayit_id'), satir_no - 2, h_metin(veri -> 'makine_id'), h_gun(veri -> 'tarih'), h_sayi(veri -> 'saat'),
        h_liste(veri -> 'plan_idler'), h_metin(veri -> 'yapilanlar'), h_metin(veri -> 'yapan'), h_metin(veri -> 'giren'), h_metin(veri -> 'not'),
        h_evet(veri -> 'gecersiz', false) from isletme.tasima_ham where ciftlik_id = v_c and sekme = 'Bakim_Kayitlari';
    insert into isletme.saat_okumalari (ciftlik_id, okuma_id, sira, zaman, makine_id, saat, giren, kaynak, gecersiz, kayit_id)
      select v_c, h_metin(veri -> 'okuma_id'), satir_no - 2, h_an(veri -> 'zaman'), h_metin(veri -> 'makine_id'), h_sayi(veri -> 'saat'),
        h_metin(veri -> 'giren'), h_metin(veri -> 'kaynak'), h_evet(veri -> 'gecersiz', false), h_bos_null(veri -> 'kayit_id')
        from isletme.tasima_ham where ciftlik_id = v_c and sekme = 'Saat_Okumalari';
    insert into isletme.bakim_anlatimlari (ciftlik_id, plan_id, gerekenler, adimlar, dikkat, sayfalar, resimler)
      select v_c, h_metin(veri -> 'plan_id'), h_metin(veri -> 'gerekenler'), h_metin(veri -> 'adimlar'), h_metin(veri -> 'dikkat'),
        h_metin(veri -> 'sayfalar'), h_metin(veri -> 'resimler') from isletme.tasima_ham where ciftlik_id = v_c and sekme = 'Bakim_Anlatimlari';
    insert into isletme.makine_belgeleri (ciftlik_id, belge_id, sira, makine_id, ad, dosya_id, zaman, aktif)
      select v_c, h_metin(veri -> 'belge_id'), satir_no - 2, h_metin(veri -> 'makine_id'), h_metin(veri -> 'ad'), h_metin(veri -> 'dosya_id'),
        coalesce(h_an(veri -> 'zaman'), now()), h_evet(veri -> 'aktif', true) from isletme.tasima_ham where ciftlik_id = v_c and sekme = 'Makine_Belgeleri';
    insert into isletme.is_makineleri (ciftlik_id, is_id, sofor, sira, traktor_id, ekipman_id, zaman)
      select v_c, h_metin(veri -> 'is_id'), h_metin(veri -> 'sofor'), satir_no - 2, h_bos_null(veri -> 'traktor_id'), h_bos_null(veri -> 'ekipman_id'),
        coalesce(h_an(veri -> 'zaman'), now()) from isletme.tasima_ham where ciftlik_id = v_c and sekme = 'Is_Makineleri';

    insert into isletme.kayitlar (ciftlik_id, zaman, konu_id, kisi_id, sofor, eylem, onceki_durum, yeni_durum, deger, islem_id)
      select v_c, h_an(h.veri -> 'zaman'), h_metin(h.veri -> 'is_id'),
        (select k.kisi_id from isletme.uyelikler u join isletme.kisiler k on k.kisi_id = u.kisi_id
          where u.ciftlik_id = v_c and u.rol = 'sofor' and k.ad = h_metin(h.veri -> 'sofor') limit 1),
        h_metin(h.veri -> 'sofor'), h_metin(h.veri -> 'eylem'), h_metin(h.veri -> 'onceki_durum'), h_metin(h.veri -> 'yeni_durum'),
        h_metin(h.veri -> 'deger'), h_metin(h.veri -> 'istemci_islem_id')
        from isletme.tasima_ham h where h.ciftlik_id = v_c and h.sekme = 'Kayitlar' order by h.satir_no;
    -- Sheet'e yazilmis ama yaniti telefona ulasmamis islem, gecisten sonra yeniden gelirse ikinci kez yazilmasin.
    insert into isletme.islemler (ciftlik_id, islem_id, eylem, yanit)
      select distinct on (k.islem_id) v_c, k.islem_id, k.eylem, jsonb_build_object('ok', true) || case when k.eylem = 'tarla_ekle' then
          jsonb_build_object('tarla_id', k.konu_id, 'alan_da', (select t.alan_da from isletme.tarlalar t where t.ciftlik_id = v_c and t.tarla_id = k.konu_id)) else '{}' end
        from isletme.kayitlar k where k.ciftlik_id = v_c and k.islem_id <> '' order by k.islem_id, k.kayit_no;
    perform isletme.is_izi_tazele(v_c);

    foreach t in array v_tablolar loop
      execute format('select count(*) from isletme.%I where ciftlik_id = $1', t) into v_n using v_c;
      v_sayi := v_sayi || jsonb_build_object(t, v_n);
    end loop;
    return jsonb_build_object('ok', true, 'sayilar', v_sayi);
  end $$;

-- ---- geri donus: sekmenin satirlari, BASLIKLAR'daki sutun adlariyla. Kod ve cihaz anahtari yoktur. ----
create function isletme.z_gun(p date) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$ select coalesce(to_char(p, 'YYYY-MM-DD'), '') $$;
create function isletme.z_an(p timestamptz) returns text language sql stable set search_path = pg_catalog, pg_temp
  as $$ select coalesce(to_char(p at time zone 'Europe/Istanbul', 'YYYY-MM-DD"T"HH24:MI:SS'), '') $$;
create function isletme.z_evet(p boolean) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$ select case when p then 'Evet' else 'Hayır' end $$;

create function api.arsiv_oku(p_ciftlik_kod text, p_sekme text) returns jsonb
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare v_c uuid; v jsonb;
  begin
    select ciftlik_id into v_c from isletme.ciftlikler where kod = p_ciftlik_kod;
    if v_c is null then return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok'); end if;
    case p_sekme
    when 'Tarlalar' then select jsonb_agg(to_jsonb(t) - array['ciftlik_id', 'sira', 'aktif'] || jsonb_build_object('aktif', z_evet(t.aktif)) order by t.sira) into v from isletme.tarlalar t where t.ciftlik_id = v_c;
    when 'Is_Turleri' then select jsonb_agg(jsonb_build_object('is_turu', is_turu, 'girdi_gerekir', z_evet(girdi_gerekir), 'kisaltma', kisaltma) order by sira) into v from isletme.is_turleri where ciftlik_id = v_c;
    when 'Is_Hizlari' then select jsonb_agg(jsonb_build_object('is_turu', is_turu, 'alt_tur', alt_tur, 'dekar_saat', dekar_saat) order by is_turu, alt_tur) into v from isletme.is_hizlari where ciftlik_id = v_c;
    when 'Ayarlar' then select jsonb_agg(jsonb_build_object('anahtar', anahtar, 'deger', deger) order by anahtar) into v from isletme.ayarlar where ciftlik_id = v_c;
    when 'Is_Emirleri' then select jsonb_agg(jsonb_build_object('is_id', i.is_id, 'planlanan_tarih', z_gun(i.planlanan_tarih), 'bitis_tarihi', z_gun(i.bitis_tarihi),
        'tarla', i.tarla_adi, 'tarla_id', coalesce(i.tarla_id, ''), 'is_turu', i.is_turu, 'alt_tur', i.alt_tur, 'alan_da', i.alan_da, 'plan_notu', i.plan_notu, 'durum', i.durum,
        'ilerleme_yuzde', i.ilerleme_yuzde, 'baslayanlar', array_to_string(i.baslayanlar, ', '), 'baslama_zamani', z_an(i.baslama_zamani),
        'tamamlayan', i.tamamlayan, 'tamamlanma_zamani', z_an(i.tamamlanma_zamani), 'sofor_notu', i.sofor_notu, 'su_lt_da', i.su_lt_da,
        'planli_makineler', array_to_string(i.planli_makineler, ', '), 'son_guncelleme', z_an(i.son_guncelleme), 'hava_durumu', i.hava ->> 'durum',
        'hava_sicaklik_c', i.hava -> 'sicaklik_c', 'hava_ruzgar_kmh', i.hava -> 'ruzgar_kmh', 'hava_ruzgar_yonu', i.hava ->> 'ruzgar_yonu',
        'hava_hamle_kmh', i.hava -> 'hamle_kmh', 'hava_yagis_mm', i.hava -> 'yagis_mm', 'hava_nem_yuzde', i.hava -> 'nem_yuzde')
        || coalesce((select jsonb_object_agg('girdi_' || g.sira, g.girdi_adi) || jsonb_object_agg('doz_' || g.sira, g.doz)
                       from isletme.is_girdileri g where g.ciftlik_id = v_c and g.is_id = i.is_id), '{}') order by i.sira) into v from isletme.is_emirleri i where i.ciftlik_id = v_c;
    when 'Kayitlar' then select jsonb_agg(jsonb_build_object('zaman', z_an(zaman), 'is_id', konu_id, 'sofor', sofor, 'eylem', eylem, 'onceki_durum', onceki_durum,
        'yeni_durum', yeni_durum, 'deger', deger, 'istemci_islem_id', islem_id) order by kayit_no) into v from isletme.kayitlar where ciftlik_id = v_c;
    when 'Soforler' then select jsonb_agg(jsonb_build_object('kisi_id', k.kisi_id, 'ad', k.ad, 'aktif', z_evet(u.aktif), 'telefon', coalesce(b.telefon, ''),
        'foto', coalesce(b.foto, ''), 'not', coalesce(b.not_metni, '')) order by u.sira nulls last, k.ad) into v
        from isletme.uyelikler u join isletme.kisiler k on k.kisi_id = u.kisi_id left join isletme.sofor_bilgileri b on b.ciftlik_id = v_c and b.kisi_id = u.kisi_id
       where u.ciftlik_id = v_c and u.rol = 'sofor';
    when 'Konumlar' then select jsonb_agg(jsonb_build_object('sofor', sofor, 'enlem', enlem, 'boylam', boylam, 'dogruluk_m', dogruluk_m, 'zaman', z_an(zaman)) order by sofor) into v from isletme.konumlar where ciftlik_id = v_c;
    when 'Makineler' then select jsonb_agg(to_jsonb(m) - array['ciftlik_id', 'sira', 'aktif'] || jsonb_build_object('aktif', z_evet(m.aktif)) order by m.sira) into v from isletme.makineler m where m.ciftlik_id = v_c;
    when 'Servisler' then select jsonb_agg(jsonb_build_object('servis_id', s.servis_id, 'ad', s.ad, 'tur', s.tur, 'telefon', s.telefon, 'sofor_gorebilir', z_evet(s.sofor_gorebilir),
        'not', s.not_metni, 'kisiler', (select coalesce(string_agg(concat_ws('|', e ->> 'ad', e ->> 'telefon', e ->> 'rol'), E'\n' order by n), '')
          from jsonb_array_elements(s.kisiler) with ordinality x (e, n))) order by s.sira) into v from isletme.servisler s where s.ciftlik_id = v_c;
    when 'Saat_Okumalari' then select jsonb_agg(jsonb_build_object('okuma_id', okuma_id, 'zaman', z_an(zaman), 'makine_id', makine_id, 'saat', saat, 'giren', giren,
        'kaynak', kaynak, 'gecersiz', case when gecersiz then 'Evet' else '' end, 'kayit_id', coalesce(kayit_id, '')) order by sira) into v from isletme.saat_okumalari where ciftlik_id = v_c;
    when 'Bakim_Planlari' then select jsonb_agg(to_jsonb(p) - array['ciftlik_id', 'sira', 'onayli', 'aktif'] || jsonb_build_object('onayli', z_evet(p.onayli), 'aktif', z_evet(p.aktif)) order by p.sira) into v from isletme.bakim_planlari p where p.ciftlik_id = v_c;
    when 'Bakim_Kayitlari' then select jsonb_agg(jsonb_build_object('kayit_id', kayit_id, 'makine_id', makine_id, 'tarih', z_gun(tarih), 'saat', saat, 'plan_idler', array_to_string(plan_idler, ','),
        'yapilanlar', yapilanlar, 'yapan', yapan, 'giren', giren, 'not', not_metni, 'gecersiz', case when gecersiz then 'Evet' else '' end) order by sira) into v from isletme.bakim_kayitlari where ciftlik_id = v_c;
    when 'Bakim_Anlatimlari' then select jsonb_agg(to_jsonb(a) - 'ciftlik_id' order by a.plan_id) into v from isletme.bakim_anlatimlari a where a.ciftlik_id = v_c;
    when 'Is_Makineleri' then select jsonb_agg(jsonb_build_object('is_id', is_id, 'sofor', sofor, 'traktor_id', coalesce(traktor_id, ''), 'ekipman_id', coalesce(ekipman_id, ''), 'zaman', z_an(zaman)) order by sira) into v from isletme.is_makineleri where ciftlik_id = v_c;
    when 'Makine_Belgeleri' then select jsonb_agg(jsonb_build_object('belge_id', belge_id, 'makine_id', makine_id, 'ad', ad, 'dosya_id', dosya_id, 'zaman', z_an(zaman), 'aktif', z_evet(aktif)) order by sira) into v from isletme.makine_belgeleri where ciftlik_id = v_c;
    when 'Cihazlar' then select jsonb_agg(jsonb_build_object('kisi_id', kisi_id, 'token_ozet', token_ozet) order by olusturma, token_ozet) into v from isletme.cihaz_oturumlari where ciftlik_id = v_c;
    else return jsonb_build_object('ok', false, 'hata', 'bilinmeyen_sekme');
    end case;
    return jsonb_build_object('ok', true, 'satirlar', coalesce(v, '[]'));
  end $$;

-- Tek degerlik anahtar. Suren yazma (ayni satiri kilitler) bitmeden degismez.
create function api.kayit_yeri_degistir(p_ciftlik_kod text, p_yer text) returns jsonb
  language plpgsql security definer set search_path = isletme, pg_temp
  as $$
  begin
    if p_yer is null or p_yer not in ('sheet', 'vt') then return jsonb_build_object('ok', false, 'hata', 'yer_gecersiz'); end if;
    update isletme.ciftlikler set kayit_yeri = p_yer where kod = p_ciftlik_kod;
    if not found then return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok'); end if;
    return jsonb_build_object('ok', true, 'kayit_yeri', p_yer);
  end $$;
create function api.kayit_yeri(p_ciftlik_kod text) returns jsonb
  language sql stable security definer set search_path = isletme, pg_temp
  as $$ select coalesce((select jsonb_build_object('ok', true, 'kayit_yeri', kayit_yeri) from isletme.ciftlikler where kod = p_ciftlik_kod),
                        jsonb_build_object('ok', false, 'hata', 'ciftlik_yok')) $$;

revoke all on function isletme.h_metin(jsonb), isletme.h_sayi(jsonb), isletme.h_tam(jsonb), isletme.h_an(jsonb), isletme.h_gun(jsonb),
  isletme.h_evet(jsonb, boolean), isletme.h_liste(jsonb), isletme.h_bos_null(jsonb), isletme.tasima_sutunlari(),
  isletme.tasima_gecerli(text, text[], jsonb), isletme.is_izi_tazele(uuid, text), isletme.tasima_sorunlari(uuid),
  isletme.z_gun(date), isletme.z_an(timestamptz), isletme.z_evet(boolean),
  api.tasima_yaz(text, text, jsonb), api.tasima_uygula(text), api.arsiv_oku(text, text), api.kayit_yeri_degistir(text, text), api.kayit_yeri(text)
  from public, anon, authenticated;
grant execute on function api.tasima_yaz(text, text, jsonb), api.tasima_uygula(text), api.arsiv_oku(text, text),
  api.kayit_yeri_degistir(text, text), api.kayit_yeri(text) to service_role;
