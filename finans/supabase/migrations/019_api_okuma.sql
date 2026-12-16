-- Fieldmate isletme okuma kopyasi, gocu 019: okuma fonksiyonlari api.durum, api.tarlalar, api.degisiklik_no, golge farklari.
-- Kaynak kurallar Apps Script'te: isler/EylemDurum.gs (eylemDurum_), tarlalar/EylemTarlalar.gs (eylemTarlalar_),
-- makineler/IsMakine.gs, isler/TamamlamaHavasi.gs. Ayni veride ayni yaniti vermeli (Gorev 8 esitlik testi).
-- Okuma fonksiyonlari security invoker: ayna tablolarinin RLS'i gecerli. Tarih karsilastirmalari JS gibi metin
-- karsilastirmasidir; siralama JS ile ayni olsun diye collate "C" kullanilir.

-- Golge modu farklari: yalniz anahtar yollari (is_emirleri[3].durum gibi), hicbir deger saklanmaz.
create table isletme.golge_farklari (
  fark_id bigint generated always as identity primary key,
  ciftlik_id uuid not null references isletme.ciftlikler (ciftlik_id),
  kisi_id uuid not null references isletme.kisiler (kisi_id),
  zaman timestamptz not null default now(),
  eylem text not null check (eylem in ('durum', 'tarlalar')),
  yollar text[] not null check (cardinality(yollar) between 1 and 20)
);
create index golge_farklari_zaman on isletme.golge_farklari (ciftlik_id, zaman);
alter table isletme.golge_farklari enable row level security;
-- Uye yalniz kendi adina ekler; okuma yok (ozet servis fonksiyonundan).
create policy kendi_ekler on isletme.golge_farklari for insert to authenticated
  with check (kisi_id = isletme.ben(ciftlik_id) and isletme.izin_kapsami(ciftlik_id, 'tarlalar', 'okur') is not null);
grant insert on isletme.golge_farklari to authenticated;

-- ---- JS benzeri kucuk yardimcilar ----

-- JS dogruluk degeri: eksik, null, '', 0 ve false yanlis; digerleri dogru.
create or replace function isletme.js_dogru(p jsonb) returns boolean
  language sql immutable set search_path = pg_temp
  as $$
    select case when p is null then false else case jsonb_typeof(p)
      when 'null' then false
      when 'string' then (p #>> '{}') <> ''
      when 'number' then (p #>> '{}')::numeric <> 0
      when 'boolean' then (p #>> '{}')::boolean
      else true end end
  $$;

-- JS Number(x); NaN icin null. Bos ya da bosluklu metin 0, null 0, true 1. Hex ve Infinity desteklenmez (NaN sayilir).
create or replace function isletme.js_sayi(p jsonb) returns float8
  language sql immutable set search_path = pg_temp
  as $$
    select case jsonb_typeof(p)
      when 'number' then (p #>> '{}')::float8
      when 'boolean' then case when (p #>> '{}')::boolean then 1 else 0 end
      when 'null' then 0
      when 'string' then case
        when btrim(p #>> '{}', E' \t\n\r\f\v') = '' then 0
        when btrim(p #>> '{}', E' \t\n\r\f\v') ~ '^[+-]?([0-9]+\.?[0-9]*|\.[0-9]+)([eE][+-]?[0-9]{1,3})?$'
          then btrim(p #>> '{}', E' \t\n\r\f\v')::float8
        end
      end
  $$;

-- yuvarla1_ (Math.round(x*10)/10): float8 ile ve yarimlar yukari (Math.round gibi; round() cifte yuvarlar).
create or replace function isletme.yuvarla1(x float8) returns float8
  language sql immutable set search_path = pg_temp
  as $$ select floor(x * 10 + 0.5) / 10 $$;

-- Hucre degeri; anahtar yoksa bos Sheet hucresi gibi ''.
create or replace function isletme.hucre(v jsonb, k text) returns jsonb
  language sql immutable set search_path = pg_temp
  as $$ select coalesce(v -> k, '""'::jsonb) $$;

-- Itilen Sheet satir sirasi (sira alani); siralama icin.
create or replace function isletme.ayna_sira(v jsonb) returns numeric
  language sql immutable set search_path = pg_temp
  as $$ select case when jsonb_typeof(v -> 'sira') = 'number' then (v ->> 'sira')::numeric end $$;

-- Konum zamani metni (Istanbul duvar saati) -> timestamp; cozulemezse null (JS: new Date(bozuk) NaN).
-- Sonu Z ya da +03:00 gibi ise o fark dikkate alinip Istanbul saatine cevrilir.
create or replace function isletme.zaman_coz(p text) returns timestamp
  language plpgsql stable set search_path = pg_temp
  as $$
  begin
    if p is null or p !~ '^\s*[0-9]' then return null; end if;
    if p ~ '(Z|[+-][0-9]{2}(:?[0-9]{2})?)\s*$' then return (p::timestamptz) at time zone 'Europe/Istanbul'; end if;
    return p::timestamp;
  exception when others then return null;
  end $$;

-- Ayarlar sekmesinden bir deger (yoksa null).
create or replace function isletme.ayar(p_c uuid, p_anahtar text) returns jsonb
  language sql stable set search_path = isletme, pg_temp
  as $$ select a.veri -> 'deger' from isletme.ayna_ayarlar a where a.ciftlik_id = p_c and a.anahtar = p_anahtar $$;

-- Cagiran: ciftlik, kisi, rol, ad. Yalniz sofor ve yonetici; aksi halde o_hata 'yetkisiz' ya da 'ciftlik_sec'.
create or replace function isletme.cagiran(p_ciftlik uuid, out o_ciftlik uuid, out o_kisi uuid, out o_rol text,
                                           out o_ad text, out o_hata text)
  language plpgsql stable set search_path = isletme, pg_temp
  as $$
  begin
    select k.kisi_id, k.ad into o_kisi, o_ad from isletme.kisiler k where k.auth_kullanici_id = auth.uid();
    if o_kisi is null or not exists (select 1 from isletme.uyelikler u where u.kisi_id = o_kisi and u.aktif) then
      o_hata := 'yetkisiz'; return;
    end if;
    begin
      o_ciftlik := isletme.aktif_ciftlik(p_ciftlik);
    exception when raise_exception then
      o_hata := 'ciftlik_sec'; o_ciftlik := null; return;
    end;
    select u.rol into o_rol from isletme.uyelikler u where u.ciftlik_id = o_ciftlik and u.kisi_id = o_kisi and u.aktif;
    if o_rol is null or o_rol not in ('sofor', 'yonetici') then
      o_hata := 'yetkisiz'; o_ciftlik := null;
    end if;
  end $$;

-- ---- durum parcalari ----

-- Tamamlanma havasi (tamamlamaHavasiNesnesi_): hava yoksa null.
create or replace function isletme.durum_hava(v jsonb) returns jsonb
  language sql immutable set search_path = isletme, pg_temp
  as $$
    select case when isletme.js_dogru(v -> 'hava_durumu') then jsonb_build_object(
      'durum', v -> 'hava_durumu', 'sicaklik_c', isletme.hucre(v, 'hava_sicaklik_c'),
      'ruzgar_kmh', isletme.hucre(v, 'hava_ruzgar_kmh'), 'ruzgar_yonu', isletme.hucre(v, 'hava_ruzgar_yonu'),
      'hamle_kmh', isletme.hucre(v, 'hava_hamle_kmh'), 'yagis_mm', isletme.hucre(v, 'hava_yagis_mm'),
      'nem_yuzde', isletme.hucre(v, 'hava_nem_yuzde')) else 'null'::jsonb end
  $$;

-- Gorunur is emirleri, Sheet sirasiyla (eylemDurum_ dongusu). p_bugun: Istanbul 'YYYY-MM-DD'.
create or replace function isletme.durum_isleri(p_c uuid, p_rol text, p_ad text, p_tumu boolean,
                                                p_baslangic text, p_bitis text, p_bugun text) returns jsonb
  language plpgsql stable set search_path = isletme, pg_temp
  as $$
  declare
    v_yonetici boolean := p_rol = 'yonetici';
    v_tumu boolean := p_rol = 'yonetici' and coalesce(p_tumu, false);
    v_aralik boolean := p_rol = 'yonetici' and coalesce(p_baslangic, '') <> '';
    v_bitis text := coalesce(nullif(p_bitis, ''), p_baslangic);
    v_tur jsonb; v_birim jsonb; v_kul jsonb; v_sonuc jsonb;
  begin
    -- Sozlukler (JS nesneleri gibi: ayni anahtarda son satir kazanir).
    select coalesce(jsonb_object_agg(t.veri ->> 'is_turu', isletme.hucre(t.veri, 'kisaltma')
             order by isletme.ayna_sira(t.veri) nulls first, t.anahtar), '{}')
      into v_tur from isletme.ayna_is_turleri t where t.ciftlik_id = p_c and t.veri ->> 'is_turu' is not null;
    select coalesce(jsonb_object_agg(g.veri ->> 'girdi_adi', isletme.hucre(g.veri, 'birim')
             order by isletme.ayna_sira(g.veri) nulls first, g.anahtar), '{}')
      into v_birim from isletme.ayna_girdiler g where g.ciftlik_id = p_c and g.veri ->> 'girdi_adi' is not null;
    select coalesce(jsonb_object_agg(x.is_id, x.liste), '{}') into v_kul from (
      select m.veri ->> 'is_id' as is_id,
             jsonb_agg(jsonb_build_object('sofor', isletme.hucre(m.veri, 'sofor'), 'traktor_id', isletme.hucre(m.veri, 'traktor_id'),
               'ekipman_id', isletme.hucre(m.veri, 'ekipman_id')) order by isletme.ayna_sira(m.veri) nulls last, m.anahtar) as liste
        from isletme.ayna_is_makineleri m where m.ciftlik_id = p_c and isletme.js_dogru(m.veri -> 'is_id') group by 1) x;

    select coalesce(jsonb_agg(i.nesne order by i.sira nulls last, i.anahtar), '[]') into v_sonuc from (
      select e.sira, e.anahtar,
        jsonb_build_object(
          'is_id', isletme.hucre(e.v, 'is_id'), 'tarla_id', isletme.hucre(e.v, '_tarla_id'), 'planlanan_tarih', e.tarih,
          'is_turu', isletme.hucre(e.v, 'is_turu'),
          'kisaltma', case when isletme.js_dogru(v_tur -> (e.v ->> 'is_turu')) then v_tur -> (e.v ->> 'is_turu') else '""' end,
          'alt_tur', isletme.hucre(e.v, 'alt_tur'), 'alan_da', to_jsonb(e.alan),
          'girdiler', (select coalesce(jsonb_agg(jsonb_build_object('ad', g.ad, 'doz', g.doz,
              'birim', case when isletme.js_dogru(v_birim -> (g.ad #>> '{}')) then v_birim -> (g.ad #>> '{}') else '""' end,
              'toplam', case when g.doz in ('""', 'null') then '""'::jsonb
                             else coalesce(to_jsonb(isletme.yuvarla1(isletme.js_sayi(g.doz) * e.alan)), 'null') end) order by g.n), '[]')
            from (values (1, isletme.hucre(e.v, 'girdi_1'), isletme.hucre(e.v, 'doz_1')),
                         (2, isletme.hucre(e.v, 'girdi_2'), isletme.hucre(e.v, 'doz_2')),
                         (3, isletme.hucre(e.v, 'girdi_3'), isletme.hucre(e.v, 'doz_3'))) g (n, ad, doz)
           where isletme.js_dogru(g.ad)),
          'plan_notu', isletme.hucre(e.v, 'plan_notu'), 'durum', e.durum,
          'ilerleme_yuzde', isletme.hucre(e.v, 'ilerleme_yuzde'), 'baslayanlar', isletme.hucre(e.v, 'baslayanlar'),
          'baslama_zamani', isletme.hucre(e.v, 'baslama_zamani'), 'tamamlayan', isletme.hucre(e.v, 'tamamlayan'),
          'tamamlanma_zamani', isletme.hucre(e.v, 'tamamlanma_zamani'), 'sofor_notu', isletme.hucre(e.v, 'sofor_notu'),
          'su_lt_da', isletme.hucre(e.v, 'su_lt_da'))
        -- Bitis tarihi ve hava yalniz yoneticiye.
        || case when v_yonetici then jsonb_build_object(
             'bitis_tarihi', case when e.son_gun > e.tarih collate "C" then e.son_gun else '' end,
             'hava', isletme.durum_hava(e.v)) else '{}' end
        -- Faaliyetler (tumu): grup ve baslama/tamamlama kaynagi.
        || case when v_tumu then jsonb_build_object(
             'grup_id', case when isletme.js_dogru(e.v -> '_grup_id') then e.v -> '_grup_id' else '""' end,
             'baslama_kaynagi', case when isletme.js_dogru(isletme.hucre(e.v, 'baslama_zamani'))
               and isletme.js_dogru(e.v -> '_baslama_kaynagi') then e.v -> '_baslama_kaynagi' else '""' end,
             'tamamlama_kaynagi', case when isletme.js_dogru(isletme.hucre(e.v, 'tamamlanma_zamani'))
               and isletme.js_dogru(e.v -> '_tamamlama_kaynagi') then e.v -> '_tamamlama_kaynagi' else '""' end) else '{}' end
        -- Makine alanlari yalniz makineli islerde; sofor yalniz kendi secimini gorur.
        || case when jsonb_array_length(mk.planli) > 0 or jsonb_array_length(mk.kullanilan) > 0 then
             jsonb_build_object('planli_makineler', mk.planli)
             || case when v_yonetici then jsonb_build_object('makine_kullanimi', mk.kullanilan)
                else coalesce((select jsonb_build_object('makinem', jsonb_build_object('traktor_id', isletme.hucre(k.o, 'traktor_id'),
                                 'ekipman_id', isletme.hucre(k.o, 'ekipman_id')))
                                 from jsonb_array_elements(mk.kullanilan) with ordinality k (o, n)
                                where k.o -> 'sofor' = to_jsonb(p_ad) order by k.n limit 1), '{}') end
           else '{}' end as nesne
      from (
        select a.anahtar, isletme.ayna_sira(a.veri) as sira, a.veri as v, d.tarih, d.durum, d.tamam,
               case when d.bitis > d.tarih collate "C" then d.bitis else d.tarih end as son_gun,
               coalesce(nullif(isletme.js_sayi(isletme.hucre(a.veri, 'alan_da')), 0), 0) as alan
          from isletme.ayna_is_emirleri a
          cross join lateral (select coalesce(a.veri ->> 'planlanan_tarih', '') as tarih,
                                     coalesce(a.veri ->> 'bitis_tarihi', '') as bitis,
                                     coalesce(a.veri ->> 'tamamlanma_zamani', '') as tamam,
                                     case when isletme.js_dogru(a.veri -> 'durum') then a.veri -> 'durum' else '"Yapılacak"' end as durum) d
         where a.ciftlik_id = p_c
      ) e
      cross join lateral (
        select (select coalesce(jsonb_agg(to_jsonb(p.s) order by p.n), '[]') from (
                  select btrim(s.s, E' \t\n\r\f\v') as s, s.n
                    from regexp_split_to_table(case when isletme.js_dogru(e.v -> 'planli_makineler')
                                                    then e.v ->> 'planli_makineler' else '' end, ',') with ordinality s (s, n)) p
                where p.s <> '') as planli,
               coalesce(v_kul -> (e.v ->> 'is_id'), '[]') as kullanilan
      ) mk
      where case
        when v_tumu then true -- tarihi bos olanlar dahil tum isler
        when v_aralik then e.tarih <> '' and e.tarih <= v_bitis collate "C" and e.son_gun >= p_baslangic collate "C"
        when e.durum = '"İptal"' then false
        -- tarihStrYap_(Date) 'yyyy-MM-dd' verir; itilen metin zamanStr_ bicimindeyse ilk 10 karakter, degilse metnin tamami.
        when e.durum = '"Tamamlandı"' then
          (case when e.tamam ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}$' then left(e.tamam, 10) else e.tamam end) = p_bugun
        else e.tarih <= p_bugun collate "C" -- Yapilacak / Baslandi / Yarim kaldi
      end
    ) i;
    return v_sonuc;
  end $$;

-- Ust duzey makineler: sofor secilebilirleri (+ saat sorusu), yonetici hepsini.
create or replace function isletme.durum_makineler(p_c uuid, p_rol text) returns jsonb
  language sql stable set search_path = isletme, pg_temp
  as $$
    select coalesce(jsonb_agg(
             jsonb_build_object('makine_id', isletme.hucre(m.veri, 'makine_id'), 'ad', isletme.hucre(m.veri, 'ad'),
                                'tur', isletme.hucre(m.veri, 'tur'))
             || case when p_rol = 'sofor' and s.veri is not null then
                  jsonb_build_object('saat_sor', true, 'son_saat', coalesce(s.veri -> 'son_saat', 'null'),
                                     'son_saat_tarihi', isletme.hucre(s.veri, 'son_saat_tarihi'))
                  || case when s.veri ? 'bakima_kalan_saat' then jsonb_build_object('bakima_kalan_saat', s.veri -> 'bakima_kalan_saat')
                     else '{}' end
                else '{}' end
             order by isletme.ayna_sira(m.veri) nulls last, m.anahtar), '[]')
      from isletme.ayna_makineler m
      left join isletme.ayna_saat_sorulari s on s.ciftlik_id = m.ciftlik_id and s.anahtar = m.veri ->> 'makine_id'
     where m.ciftlik_id = p_c
       -- secilebilirMakine_: kimlik var, aktif 'Hayır' degil, durum 'Satıldı' degil.
       and (p_rol = 'yonetici' or (isletme.js_dogru(m.veri -> 'makine_id')
            and m.veri -> 'aktif' is distinct from '"Hayır"' and m.veri -> 'durum' is distinct from '"Satıldı"'))
  $$;

-- Konumlar (konumlariGetir_): 2 saatten eski olanlar gizlenir; zamani cozulemeyen satir kalir.
create or replace function isletme.durum_konumlar(p_c uuid) returns jsonb
  language sql stable set search_path = isletme, pg_temp
  as $$
    select coalesce(jsonb_agg(jsonb_build_object('sofor', k.veri -> 'sofor', 'enlem', isletme.hucre(k.veri, 'enlem'),
             'boylam', isletme.hucre(k.veri, 'boylam'),
             'zaman', coalesce(to_jsonb(to_char(z.t, 'YYYY-MM-DD"T"HH24:MI:SS')), k.veri -> 'zaman'))
             order by isletme.ayna_sira(k.veri) nulls last, k.anahtar), '[]')
      from isletme.ayna_konumlar k
      cross join lateral (select isletme.zaman_coz(k.veri ->> 'zaman') as t) z
     where k.ciftlik_id = p_c and isletme.js_dogru(k.veri -> 'sofor') and isletme.js_dogru(k.veri -> 'zaman')
       and (z.t is null or (now() at time zone 'Europe/Istanbul') - z.t <= interval '2 hours')
  $$;

-- ---- api ----

create or replace function api.durum(p_ciftlik uuid default null, p_tumu boolean default false,
                                     p_baslangic text default null, p_bitis text default null) returns jsonb
  language plpgsql stable security invoker set search_path = isletme, pg_temp
  as $$
  declare
    k record; v_simdi timestamp := now() at time zone 'Europe/Istanbul'; v_isler jsonb; v_sonuc jsonb;
  begin
    select * into k from isletme.cagiran(p_ciftlik);
    if k.o_hata is not null then return jsonb_build_object('ok', false, 'hata', k.o_hata); end if;
    v_isler := isletme.durum_isleri(k.o_ciftlik, k.o_rol, k.o_ad, p_tumu, p_baslangic, p_bitis, to_char(v_simdi, 'YYYY-MM-DD'));
    v_sonuc := jsonb_build_object(
      'ok', true,
      'sunucu_zamani', to_char(v_simdi, 'YYYY-MM-DD"T"HH24:MI:SS'),
      'yenileme_saniye', to_jsonb(coalesce(nullif(isletme.js_sayi(isletme.ayar(k.o_ciftlik, 'yenileme_saniye')), 0), 20)),
      'kullanici_adi', case when k.o_rol = 'yonetici' then 'Yonetici' else k.o_ad end,
      'is_emirleri', v_isler,
      'konumlar', isletme.durum_konumlar(k.o_ciftlik),
      'okuma_kaynagi', coalesce(nullif(isletme.ayar(k.o_ciftlik, 'okuma_kaynagi') #>> '{}', ''), 'sheet'),
      'kopya_guncel', isletme.kopya_guncel(k.o_ciftlik));
    if exists (select 1 from jsonb_array_elements(v_isler) e where e ? 'planli_makineler') then
      v_sonuc := v_sonuc || jsonb_build_object('makineler', isletme.durum_makineler(k.o_ciftlik, k.o_rol));
    end if;
    -- Operasyon Sheet linki yalniz yoneticiye (satir RLS ile de korunur).
    if k.o_rol = 'yonetici' then
      v_sonuc := v_sonuc || jsonb_build_object('sheet_url', coalesce(isletme.ayar(k.o_ciftlik, 'sheet_url'), '""'));
    end if;
    return v_sonuc;
  end $$;

-- Tarla beyaz listesi (tarlaBeyazListele_).
create or replace function isletme.tarla_beyaz(v jsonb) returns jsonb
  language sql immutable set search_path = isletme, pg_temp
  as $$
    select jsonb_build_object('tarla_id', isletme.hucre(v, 'tarla_id'), 'ad', isletme.hucre(v, 'ad'), 'koy', isletme.hucre(v, 'koy'),
      'mahsul', isletme.hucre(v, 'mahsul'), 'alan_da', isletme.hucre(v, 'alan_da'),
      'merkez', jsonb_build_object('enlem', isletme.hucre(v, 'merkez_enlem'), 'boylam', isletme.hucre(v, 'merkez_boylam')),
      'yol_tarifi_url', isletme.hucre(v, 'yol_tarifi_url'), 'geometri', coalesce(v -> 'geometri', 'null'))
  $$;

create or replace function api.tarlalar(p_ciftlik uuid default null) returns jsonb
  language plpgsql stable security invoker set search_path = isletme, pg_temp
  as $$
  declare k record; v_liste jsonb;
  begin
    select * into k from isletme.cagiran(p_ciftlik);
    if k.o_hata is not null then return jsonb_build_object('ok', false, 'hata', k.o_hata); end if;
    select coalesce(jsonb_agg(isletme.tarla_beyaz(t.veri) order by isletme.ayna_sira(t.veri) nulls last, t.anahtar), '[]')
      into v_liste from isletme.ayna_tarlalar t where t.ciftlik_id = k.o_ciftlik and t.veri -> 'aktif' = '"Evet"';
    return jsonb_build_object('ok', true, 'surum', left(md5(v_liste::text), 16), 'tarlalar', v_liste,
      'kopya_guncel', isletme.kopya_guncel(k.o_ciftlik));
  end $$;

-- Kapi basina degisiklik numaralari; hic itilmemis kapi 0. kopya_guncel: istemci onbellegi kullanmadan once bakar.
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
    return jsonb_build_object('ok', true, 'no', v_no, 'kopya_guncel', isletme.kopya_guncel(k.o_ciftlik));
  end $$;

-- Golge modunda iki kaynagin farkli cikan anahtar yollari. En cok 20 yol, her biri <=80 karakter ve
-- yalniz yol karakterleri (harf, rakam, _ . [ ]); deger gibi gorunen metin reddedilir.
create or replace function api.golge_fark(p_eylem text, p_yollar text[]) returns jsonb
  language plpgsql volatile security invoker set search_path = isletme, pg_temp
  as $$
  declare k record;
  begin
    select * into k from isletme.cagiran(null);
    if k.o_hata is not null then return jsonb_build_object('ok', false, 'hata', k.o_hata); end if;
    if p_eylem is null or p_eylem not in ('durum', 'tarlalar') then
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

-- Gece karsilastirmasi icin (yalniz servis): son 24 saatteki fark satiri sayisi.
create or replace function api.golge_ozet(p_ciftlik_kod text) returns jsonb
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare v_c uuid;
  begin
    select ciftlik_id into v_c from isletme.ciftlikler where kod = p_ciftlik_kod;
    if v_c is null then return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok'); end if;
    return jsonb_build_object('ok', true, 'son_24_saat',
      (select count(*)::int from isletme.golge_farklari g where g.ciftlik_id = v_c and g.zaman > now() - interval '24 hours'));
  end $$;

-- Yetkiler: yeni fonksiyonlar varsayilan olarak PUBLIC'e acilir, once kapatilir.
revoke all on function isletme.js_dogru(jsonb), isletme.js_sayi(jsonb), isletme.yuvarla1(float8), isletme.hucre(jsonb, text),
  isletme.ayna_sira(jsonb), isletme.zaman_coz(text), isletme.ayar(uuid, text), isletme.cagiran(uuid),
  isletme.durum_hava(jsonb), isletme.durum_isleri(uuid, text, text, boolean, text, text, text),
  isletme.durum_makineler(uuid, text), isletme.durum_konumlar(uuid), isletme.tarla_beyaz(jsonb),
  api.durum(uuid, boolean, text, text), api.tarlalar(uuid), api.degisiklik_no(uuid), api.golge_fark(text, text[]),
  api.golge_ozet(text) from public, anon, authenticated;
-- Yardimcilar security invoker ve RLS altinda calisir; isletme PostgREST'e acik degildir.
grant execute on function isletme.js_dogru(jsonb), isletme.js_sayi(jsonb), isletme.yuvarla1(float8), isletme.hucre(jsonb, text),
  isletme.ayna_sira(jsonb), isletme.zaman_coz(text), isletme.ayar(uuid, text), isletme.cagiran(uuid),
  isletme.durum_hava(jsonb), isletme.durum_isleri(uuid, text, text, boolean, text, text, text),
  isletme.durum_makineler(uuid, text), isletme.durum_konumlar(uuid), isletme.tarla_beyaz(jsonb) to authenticated;
grant execute on function api.durum(uuid, boolean, text, text), api.tarlalar(uuid), api.degisiklik_no(uuid),
  api.golge_fark(text, text[]) to authenticated;
grant execute on function api.golge_ozet(text) to service_role;
