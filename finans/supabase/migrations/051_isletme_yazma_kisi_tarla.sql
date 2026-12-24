-- Fieldmate, goc 051: sofor girisi ve ayarlari, tarla eylemleri, listeler; tarla bilgisinin finansla ayni islemde esitlenmesi.
-- Kurallar apps-script/kullanicilar/{Soforler,SoforAyarlar}.gs ve apps-script/tarlalar/*.gs (01 §1.7-1.8, 03).
-- DIKKAT: public tablolarina yazan parcalar search_path = public ile calisir; oradaki eski tetikleyiciler
-- tablolari semasiz anar, isletme yolu ile cagrilirsa isletme.tarlalar'a yazarlardi.
insert into isletme.eylemler (eylem, roller, id_gerekli, gizli_alanlar) values ('ayar_telefon', '{sofor}', false, '{}'), ('ayar_foto', '{sofor}', false, '{}'),
  ('ayar_kod', '{sofor}', false, '{}'), ('sofor_ekle', '{yonetici}', false, '{kod}'), ('sofor_guncelle', '{yonetici}', false, '{}'), ('sofor_kod_yenile', '{yonetici}', false, '{kod}'),
  ('tarla_ekle', '{yonetici}', true, '{}'), ('tarla_guncelle', '{yonetici}', false, '{}'), ('tarla_duzenle', '{yonetici}', true, '{}'), ('mahsul_yenile', '{yonetici}', false, '{}'),
  ('tarla_ek', '{yonetici}', false, '{}'), ('ayar_kaydet', '{yonetici}', false, '{}'), ('is_turu_kaydet', '{yonetici}', false, '{}'), ('is_hizi_kaydet', '{yonetici}', false, '{}');

-- ---- giris kodu ----
create function isletme.kod_yaz(p_c uuid, p_kisi uuid, p_kod text) returns void
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_tuz text := replace(gen_random_uuid()::text, '-', '');
  begin
    insert into isletme.sofor_bilgileri as b (ciftlik_id, kisi_id, kod_tuz, kod_ozet) values (p_c, p_kisi, v_tuz, encode(sha256(convert_to(v_tuz || p_kod, 'UTF8')), 'hex'))
      on conflict (ciftlik_id, kisi_id) do update set kod_tuz = excluded.kod_tuz, kod_ozet = excluded.kod_ozet;
  end $$;
create function isletme.rastgele_kod() returns text -- kriptografik rastgele (gen_random_uuid)
  language sql volatile set search_path = pg_catalog, pg_temp
  as $$ select lpad((('x' || left(gen_random_uuid()::text, 8))::bit(32)::bigint % 10000)::text, 4, '0') $$;
-- soforKoduDene_: 5 yanlis -> 60 sn kilit; gunde 20 yanlis -> ertesi gune kadar. Dogruysa null, degilse hata yaniti.
create function isletme.kod_dene(p_c uuid, p_kisi uuid, p_kod text) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare b isletme.sofor_bilgileri; v_bugun date := isletme.bugun(); v_gunluk int; v_sayi int;
  begin
    select * into b from isletme.sofor_bilgileri where ciftlik_id = p_c and kisi_id = p_kisi for update;
    if b.kisi_id is null then return isletme.hata('kod_yanlis'); end if;
    v_gunluk := case when b.gun = v_bugun then b.gunluk_yanlis else 0 end;
    if v_gunluk >= 20 then return isletme.hata('gunluk_sinir'); end if;
    if b.kilit_bitis > now() then
      return isletme.hata('kilitli') || jsonb_build_object('kalan_saniye', ceil(extract(epoch from b.kilit_bitis - now()))::int);
    end if;
    if b.kod_ozet <> '' and b.kod_ozet = encode(sha256(convert_to(b.kod_tuz || p_kod, 'UTF8')), 'hex') then
      update isletme.sofor_bilgileri set yanlis_sayisi = 0, yanlis_zamani = null, kilit_bitis = null where ciftlik_id = p_c and kisi_id = p_kisi;
      return null;
    end if;
    v_sayi := case when b.yanlis_zamani > now() - interval '10 minutes' then b.yanlis_sayisi else 0 end + 1;
    update isletme.sofor_bilgileri set gun = v_bugun, gunluk_yanlis = v_gunluk + 1, yanlis_zamani = now(), yanlis_sayisi = case when v_sayi >= 5 then 0 else v_sayi end,
        kilit_bitis = case when v_sayi >= 5 then now() + interval '60 seconds' end where ciftlik_id = p_c and kisi_id = p_kisi;
    return isletme.hata('kod_yanlis');
  end $$;

create function api.profiller(p_ciftlik_kod text) returns jsonb
  language sql stable security definer set search_path = isletme, pg_temp
  as $$ select jsonb_build_object('ok', true, 'profiller', coalesce(jsonb_agg(jsonb_build_object('ad', k.ad)
            || case when isletme.foto_gecerli(to_jsonb(b.foto)) then jsonb_build_object('foto', b.foto) else '{}' end order by u.sira nulls last, k.ad), '[]'))
          from isletme.ciftlikler c join isletme.uyelikler u on u.ciftlik_id = c.ciftlik_id and u.rol = 'sofor' and u.aktif join isletme.kisiler k on k.kisi_id = u.kisi_id
          left join isletme.sofor_bilgileri b on b.ciftlik_id = u.ciftlik_id and b.kisi_id = u.kisi_id where c.kod = p_ciftlik_kod $$;
-- Cihaz anahtarini Apps Script uretir; buraya yalniz ozeti gelir.
create function api.giris_dene(p_ciftlik_kod text, p_ad text, p_kod text, p_token_ozet text) returns jsonb
  language plpgsql security definer set search_path = isletme, pg_temp set lock_timeout = '5s'
  as $$
  declare c isletme.ciftlikler; v_kisi uuid; v jsonb;
  begin
    if coalesce(p_ad, '') = '' or coalesce(p_kod, '') = '' then return isletme.hata('eksik_parametre'); end if;
    select * into c from isletme.ciftlikler where kod = p_ciftlik_kod;
    if c.kayit_yeri is distinct from 'vt' then return isletme.hata('kayit_yeri'); end if;
    select u.kisi_id into v_kisi from isletme.uyelikler u join isletme.kisiler k on k.kisi_id = u.kisi_id
      where u.ciftlik_id = c.ciftlik_id and u.rol = 'sofor' and u.aktif and k.ad = p_ad order by u.sira limit 1;
    if v_kisi is null then return isletme.hata('kod_yanlis'); end if;
    v := isletme.kod_dene(c.ciftlik_id, v_kisi, p_kod);
    if v is not null then return v; end if;
    insert into isletme.cihaz_oturumlari (token_ozet, ciftlik_id, kisi_id) values (p_token_ozet, c.ciftlik_id, v_kisi);
    return '{"ok": true}';
  exception when lock_not_available then return isletme.hata('mesgul');
  end $$;

-- ---- soforun kendi ayarlari. Numara, foto ve kod kayda yazilmaz. ----
create function isletme.telefon_yazilabilir(p text) returns boolean
  language sql immutable set search_path = pg_catalog, pg_temp as $$ select p ~ '^[0-9+() -]{0,20}$' $$;
create function isletme.e_ayar_telefon(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  begin
    if jsonb_typeof(p -> 'telefon') is distinct from 'string' then return isletme.hata('eksik_parametre'); end if;
    if not isletme.telefon_yazilabilir(isletme.metin(p, 'telefon')) then return isletme.hata('telefon_gecersiz'); end if;
    insert into isletme.sofor_bilgileri (ciftlik_id, kisi_id, telefon) values (p_c, p_kisi, isletme.metin(p, 'telefon'))
      on conflict (ciftlik_id, kisi_id) do update set telefon = excluded.telefon;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, '', 'ayar_telefon');
    return '{"ok": true}';
  end $$;
create function isletme.e_ayar_foto(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  begin
    if p -> 'foto' is distinct from '""' and not isletme.foto_gecerli(p -> 'foto') then return isletme.hata('foto_gecersiz'); end if;
    insert into isletme.sofor_bilgileri (ciftlik_id, kisi_id, foto) values (p_c, p_kisi, p ->> 'foto') on conflict (ciftlik_id, kisi_id) do update set foto = excluded.foto;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, '', 'ayar_foto');
    return '{"ok": true}';
  end $$;
create function isletme.e_ayar_kod(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v jsonb;
  begin
    if coalesce(p ->> 'yeni_kod', '') !~ '^\d{4}$' then return isletme.hata('yeni_kod_gecersiz'); end if;
    v := isletme.kod_dene(p_c, p_kisi, coalesce(p ->> 'eski_kod', ''));
    if v is not null then return v; end if;
    perform isletme.kod_yaz(p_c, p_kisi, p ->> 'yeni_kod');
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, '', 'ayar_kod');
    return '{"ok": true}';
  end $$;

-- ---- yonetici: soforler. Ad kimliktir, sonradan degismez. ----
create function isletme.sofor_bul(p_c uuid, p_ad text, p_pasif boolean default false) returns uuid
  language sql stable set search_path = isletme, pg_temp
  as $$ select u.kisi_id from isletme.uyelikler u join isletme.kisiler k on k.kisi_id = u.kisi_id
         where u.ciftlik_id = p_c and u.rol = 'sofor' and (u.aktif or p_pasif) and k.ad = p_ad and p_ad <> '' order by u.aktif desc, u.sira limit 1 $$;
create function isletme.sofor_bilgi_hatasi(p jsonb) returns text
  language sql immutable set search_path = isletme, pg_temp
  as $$ select case when coalesce(jsonb_typeof(p -> 'telefon'), 'string') <> 'string' or coalesce(jsonb_typeof(p -> 'not'), 'string') <> 'string' then 'eksik_parametre'
          when not isletme.telefon_yazilabilir(isletme.metin(p, 'telefon')) then 'telefon_gecersiz' when length(isletme.metin(p, 'not')) > 300 then 'not_cok_uzun' end $$;
create function isletme.e_sofor_ekle(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_ad text := isletme.metin(p, 'ad'); v_hata text := isletme.sofor_bilgi_hatasi(p); v_id uuid := gen_random_uuid(); v_kod text := isletme.rastgele_kod();
  begin
    if jsonb_typeof(p -> 'ad') is distinct from 'string' or v_ad !~ '^[A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû][A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû .''-]{0,39}$' then return isletme.hata('ad_gecersiz'); end if;
    if v_hata is not null then return isletme.hata(v_hata); end if;
    if exists (select 1 from isletme.uyelikler u join isletme.kisiler k on k.kisi_id = u.kisi_id where u.ciftlik_id = p_c and u.rol = 'sofor'
        and isletme.ad_anahtari(k.ad) = isletme.ad_anahtari(v_ad)) then return isletme.hata('ad_kullanimda'); end if;
    insert into isletme.kisiler (kisi_id, ad) values (v_id, v_ad);
    insert into isletme.uyelikler (ciftlik_id, kisi_id, rol, sira) values (p_c, v_id, 'sofor', (select coalesce(max(sira), -1) + 1 from isletme.uyelikler where ciftlik_id = p_c and rol = 'sofor'));
    insert into isletme.sofor_bilgileri (ciftlik_id, kisi_id, telefon, not_metni) values (p_c, v_id, isletme.metin(p, 'telefon'), isletme.metin(p, 'not'));
    perform isletme.kod_yaz(p_c, v_id, v_kod);
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, '', 'sofor_ekle', '', '', v_ad);
    perform isletme.kapi_arttir(p_c, 'isler');
    return jsonb_build_object('ok', true, 'kod', v_kod);
  end $$;
-- aktif verilirse (Sheet'teki hucrenin yerine) sofor pasif/etkin olur; o istekte gonderilmeyen telefon ve not korunur.
create function isletme.e_sofor_guncelle(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_ad text := isletme.metin(p, 'ad'); v_hata text := isletme.sofor_bilgi_hatasi(p); v_id uuid; v_aktif boolean := isletme.dolu(p, 'aktif');
  begin
    if v_hata is not null then return isletme.hata(v_hata); end if;
    if v_aktif and p ->> 'aktif' not in ('Evet', 'Hayır') then return isletme.hata('alan_gecersiz'); end if;
    v_id := isletme.sofor_bul(p_c, v_ad, v_aktif);
    if v_id is null then return isletme.hata('sofor_bulunamadi'); end if;
    insert into isletme.sofor_bilgileri as b (ciftlik_id, kisi_id, telefon, not_metni) values (p_c, v_id, isletme.metin(p, 'telefon'), isletme.metin(p, 'not'))
      on conflict (ciftlik_id, kisi_id) do update set telefon = case when v_aktif and not p ? 'telefon' then b.telefon else excluded.telefon end,
        not_metni = case when v_aktif and not p ? 'not' then b.not_metni else excluded.not_metni end;
    if v_aktif then
      update isletme.uyelikler set aktif = p ->> 'aktif' = 'Evet' where ciftlik_id = p_c and kisi_id = v_id;
      if p ->> 'aktif' = 'Hayır' then delete from isletme.konumlar where ciftlik_id = p_c and kisi_id = v_id; end if;
      perform isletme.kapi_arttir(p_c, 'isler');
    end if;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, '', 'sofor_guncelle', '', '', v_ad || case when v_aktif then ', aktif: ' || (p ->> 'aktif') else '' end);
    return '{"ok": true}';
  end $$;
create function isletme.e_sofor_kod_yenile(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_id uuid := isletme.sofor_bul(p_c, p ->> 'ad'); v_kod text := isletme.rastgele_kod();
  begin
    if v_id is null then return isletme.hata('sofor_bulunamadi'); end if;
    perform isletme.kod_yaz(p_c, v_id, v_kod);
    update isletme.sofor_bilgileri set yanlis_sayisi = 0, yanlis_zamani = null, kilit_bitis = null, gun = null, gunluk_yanlis = 0 where ciftlik_id = p_c and kisi_id = v_id;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, '', 'sofor_kod_yenile', '', '', p ->> 'ad');
    return jsonb_build_object('ok', true, 'kod', v_kod);
  end $$;

-- ---- geometri (Geometri.gs): halka = [[boylam, enlem], ...], kapatma noktasi yok ----
create function isletme.geo_nokta_gecerli(p jsonb) returns boolean
  language sql immutable set search_path = pg_catalog, pg_temp
  as $$ select case when jsonb_typeof(p) = 'array' then case when jsonb_typeof(p -> 0) = 'number' and jsonb_typeof(p -> 1) = 'number'
          then abs((p ->> 1)::numeric) <= 90 and abs((p ->> 0)::numeric) <= 180 else false end else false end $$;
create function isletme.geo_yerel(p_halka jsonb) returns table (i int, x float8, y float8, n int)
  language sql immutable set search_path = pg_catalog, pg_temp
  as $$ select o::int, ((p ->> 0)::float8 - (p_halka -> 0 ->> 0)::float8) * (111320 * cos((p_halka -> 0 ->> 1)::float8 * pi() / 180)),
          ((p ->> 1)::float8 - (p_halka -> 0 ->> 1)::float8) * 110574, jsonb_array_length(p_halka) from jsonb_array_elements(p_halka) with ordinality e (p, o) order by o $$;
create function isletme.geometri_dogrula(g jsonb) returns jsonb
  language plpgsql immutable set search_path = isletme, pg_temp
  as $$
  declare v_ham jsonb; v_halka jsonb; v_n int;
  begin
    if jsonb_typeof(g) is distinct from 'object' or g ->> 'type' is distinct from 'Polygon' or jsonb_typeof(g -> 'coordinates') is distinct from 'array' then return isletme.hata('geometri_hatali'); end if;
    v_ham := g -> 'coordinates' -> 0;
    if jsonb_array_length(g -> 'coordinates') <> 1 or jsonb_typeof(v_ham) <> 'array' then return isletme.hata('geometri_hatali'); end if;
    if exists (select 1 from jsonb_array_elements(v_ham) p where not isletme.geo_nokta_gecerli(p)) then return isletme.hata('koordinat_gecersiz'); end if;
    -- Kapatma noktasi atilir, ard arda tekrar eden nokta tek sayilir.
    v_n := jsonb_array_length(v_ham);
    if v_n > 1 and (v_ham -> 0 -> 0, v_ham -> 0 -> 1) = (v_ham -> -1 -> 0, v_ham -> -1 -> 1) then v_ham := v_ham - -1; end if;
    select coalesce(jsonb_agg(jsonb_build_array(b, e) order by o), '[]') into v_halka from (
      select p -> 0 as b, p -> 1 as e, o, lag(p -> 0) over w as ob, lag(p -> 1) over w as oe from jsonb_array_elements(v_ham) with ordinality x (p, o) window w as (order by o)) t
      where o = 1 or (b, e) <> (ob, oe);
    v_n := jsonb_array_length(v_halka);
    if v_n < 3 then return isletme.hata('koseler_yetersiz'); end if;
    if v_n > 200 then return isletme.hata('kose_fazla'); end if;
    -- Komsu olmayan iki kenar kesisir ya da degerse gecersiz. d: noktanin kenara gore yonu (1e-9 payla -1, 0, 1).
    if exists (
      with nokta as materialized (select * from isletme.geo_yerel(v_halka)),
      kenar as materialized (select a.i, a.x as x1, a.y as y1, b.x as x2, b.y as y2 from nokta a join nokta b on b.i = a.i % v_n + 1)
      select 1 from kenar a join kenar b on b.i > a.i + 1 and not (a.i = 1 and b.i = v_n)
        cross join lateral (select (a.x2 - a.x1) * (b.y1 - a.y1) - (a.y2 - a.y1) * (b.x1 - a.x1) as c1, (a.x2 - a.x1) * (b.y2 - a.y1) - (a.y2 - a.y1) * (b.x2 - a.x1) as c2,
                                   (b.x2 - b.x1) * (a.y1 - b.y1) - (b.y2 - b.y1) * (a.x1 - b.x1) as c3, (b.x2 - b.x1) * (a.y2 - b.y1) - (b.y2 - b.y1) * (a.x2 - b.x1) as c4) c
        cross join lateral (select case when c1 > 1e-9 then 1 when c1 < -1e-9 then -1 else 0 end as d1, case when c2 > 1e-9 then 1 when c2 < -1e-9 then -1 else 0 end as d2,
                                   case when c3 > 1e-9 then 1 when c3 < -1e-9 then -1 else 0 end as d3, case when c4 > 1e-9 then 1 when c4 < -1e-9 then -1 else 0 end as d4) d
      where (d1 <> d2 and d3 <> d4)
         or (d1 = 0 and b.x1 between least(a.x1, a.x2) - 1e-9 and greatest(a.x1, a.x2) + 1e-9 and b.y1 between least(a.y1, a.y2) - 1e-9 and greatest(a.y1, a.y2) + 1e-9)
         or (d2 = 0 and b.x2 between least(a.x1, a.x2) - 1e-9 and greatest(a.x1, a.x2) + 1e-9 and b.y2 between least(a.y1, a.y2) - 1e-9 and greatest(a.y1, a.y2) + 1e-9)
         or (d3 = 0 and a.x1 between least(b.x1, b.x2) - 1e-9 and greatest(b.x1, b.x2) + 1e-9 and a.y1 between least(b.y1, b.y2) - 1e-9 and greatest(b.y1, b.y2) + 1e-9)
         or (d4 = 0 and a.x2 between least(b.x1, b.x2) - 1e-9 and greatest(b.x1, b.x2) + 1e-9 and a.y2 between least(b.y1, b.y2) - 1e-9 and greatest(b.y1, b.y2) + 1e-9)
    ) then return isletme.hata('kendini_kesiyor'); end if;
    return jsonb_build_object('ok', true, 'halka', v_halka);
  end $$;
create function isletme.alan_da(p_halka jsonb) returns numeric -- dekar, 1 ondalik
  language sql immutable set search_path = isletme, pg_temp
  as $$ with k as (select a.i, a.x * b.y - b.x * a.y as c from isletme.geo_yerel(p_halka) a join isletme.geo_yerel(p_halka) b on b.i = a.i % a.n + 1)
        select isletme.yuvarla1((abs(sum(c order by i)) / 2 / 1000)::float8)::numeric from k $$;
create function isletme.merkez(p_halka jsonb) returns jsonb -- alan agirlikli; 7 ondalik
  language sql immutable set search_path = isletme, pg_temp
  as $$ with k as (select a.i, a.x * b.y - b.x * a.y as c, a.x + b.x as x, a.y + b.y as y from isletme.geo_yerel(p_halka) a join isletme.geo_yerel(p_halka) b on b.i = a.i % a.n + 1),
        t as (select sum(c order by i) as a2, sum(x * c order by i) as cx, sum(y * c order by i) as cy, (p_halka -> 0 ->> 1)::float8 as e0, (p_halka -> 0 ->> 0)::float8 as b0 from k),
        m as (select case when abs(a2) < 1e-9 then e0 else e0 + (cy / (3 * a2)) / 110574 end as e,
                     case when abs(a2) < 1e-9 then b0 else b0 + (cx / (3 * a2)) / (111320 * cos(e0 * pi() / 180)) end as b from t)
        select jsonb_build_object('enlem', floor(e * 1e7 + 0.5) / 1e7, 'boylam', floor(b * 1e7 + 0.5) / 1e7) from m $$;
create function isletme.geojson(p_halka jsonb) returns jsonb -- kapali, 7 ondalik
  language sql immutable set search_path = pg_catalog, pg_temp
  as $$ select jsonb_build_object('type', 'Polygon', 'coordinates', jsonb_build_array(jsonb_agg(jsonb_build_array(
          floor((p ->> 0)::float8 * 1e7 + 0.5) / 1e7, floor((p ->> 1)::float8 * 1e7 + 0.5) / 1e7) order by o)))
        from jsonb_array_elements(p_halka || jsonb_build_array(p_halka -> 0)) with ordinality x (p, o) $$;
create function isletme.yol_tarifi(p_enlem float8, p_boylam float8) returns text
  language sql immutable set search_path = pg_catalog, pg_temp
  as $$ select coalesce('https://www.google.com/maps/dir/?api=1&destination=' || p_enlem || ',' || p_boylam, '') $$;

-- ---- finans kopyasi: yalniz finansi olan ciftlik, yalniz kayit yeri veritabaniyken ----
create function isletme.tarla_finansa() returns trigger
  language plpgsql security definer set search_path = public, pg_temp
  as $$
  begin
    if new.ciftlik_id is distinct from public.finans_ciftlik() or not isletme.vt_mi(new.ciftlik_id) then return null; end if;
    insert into public.tarlalar as t (tarla_id, ad, koy, mahsul, alan_da, aktif) values (new.tarla_id, new.ad, nullif(new.koy, ''), nullif(new.mahsul, ''), new.alan_da, new.aktif)
      on conflict (tarla_id) do update set ad = excluded.ad, koy = excluded.koy, alan_da = excluded.alan_da, aktif = excluded.aktif
        where (t.ad, t.koy, t.alan_da, t.aktif) is distinct from (excluded.ad, excluded.koy, excluded.alan_da, excluded.aktif);
    return null;
  end $$;
create trigger finansa after insert or update of ad, koy, alan_da, aktif on isletme.tarlalar for each row execute function isletme.tarla_finansa();
create function isletme.mahsul_finanstan() returns trigger
  language plpgsql security definer set search_path = isletme, pg_temp
  as $$
  declare v_c uuid := public.finans_ciftlik();
  begin
    if isletme.vt_mi(v_c) then
      update isletme.tarlalar set mahsul = coalesce(new.mahsul, '') where ciftlik_id = v_c and tarla_id = new.tarla_id and mahsul <> coalesce(new.mahsul, '');
    end if;
    return null;
  end $$;
create trigger isletme_mahsul after update of mahsul on public.tarlalar for each row when (old.mahsul is distinct from new.mahsul) execute function isletme.mahsul_finanstan();
-- Uygulamada girilen urun, tek urun kaydina (tarla_mahsul_gecmisi) bu sezonun urunu olarak yazilir.
create function isletme.mahsul_kaydet(p_c uuid, p_tarla text) returns void
  language plpgsql set search_path = public, pg_temp
  as $$
  begin
    if p_c is distinct from public.finans_ciftlik() then return; end if;
    perform public.mahsul_ice_aktar(public.mahsul_sezonu(isletme.bugun()), jsonb_agg(jsonb_build_object('tarla_id', t.tarla_id, 'ad', t.ad, 'alan_da', t.alan_da, 'mahsul', t.mahsul)))
      from isletme.tarlalar t where t.ciftlik_id = p_c and t.tarla_id = p_tarla and t.mahsul <> '' having count(*) > 0;
  end $$;
create function isletme.kadastro_yaz(p_c uuid, p_tarla text, p jsonb) returns text -- hata kodu ya da null
  language plpgsql set search_path = public, pg_temp
  as $$
  declare v_id bigint; v_n int;
  begin
    if p_c is distinct from public.finans_ciftlik() or (isletme.metin(p, 'ada') = '' and isletme.metin(p, 'parsel') = '') then return null; end if;
    select t.id, (select count(*) from public.tarla_kadastro k where k.tarla_id = t.id) into v_id, v_n from public.tarlalar t where t.tarla_id = p_tarla;
    if v_n > 1 then return 'parsel_coklu'; end if; -- birden cok parsel yalniz tarla kartindan duzenlenir
    if v_n = 0 then insert into public.tarla_kadastro (tarla_id, ada, parsel) values (v_id, nullif(isletme.metin(p, 'ada'), ''), nullif(isletme.metin(p, 'parsel'), ''));
    else update public.tarla_kadastro set ada = case when isletme.dolu(p, 'ada') then nullif(isletme.metin(p, 'ada'), '') else ada end,
        parsel = case when isletme.dolu(p, 'parsel') then nullif(isletme.metin(p, 'parsel'), '') else parsel end where tarla_id = v_id;
    end if;
    return null;
  end $$;
create function isletme.mahsul_esitle(p_c uuid) returns int
  language plpgsql set search_path = public, pg_temp
  as $$
  declare v_once jsonb;
  begin
    if p_c is distinct from public.finans_ciftlik() then return 0; end if;
    select jsonb_object_agg(tarla_id, mahsul) into v_once from isletme.tarlalar where ciftlik_id = p_c;
    perform public.guncel_mahsul_yenile();
    update isletme.tarlalar i set mahsul = coalesce(t.mahsul, '') from public.tarlalar t where i.ciftlik_id = p_c and t.tarla_id = i.tarla_id and i.mahsul <> coalesce(t.mahsul, '')
      and exists (select 1 from public.tarla_mahsul_gecmisi g where g.tarla_id = t.id and g.ekim_tarihi is not null);
    return (select count(*) from isletme.tarlalar where ciftlik_id = p_c and mahsul is distinct from v_once ->> tarla_id);
  end $$;

-- ---- tarla eylemleri ----
create function isletme.ad_hatasi(p_c uuid, p_ad text, p_haric text) returns text
  language sql stable set search_path = isletme, pg_temp
  as $$ select case when p_ad = '' then 'ad_gerekli' when length(p_ad) > 80 then 'ad_gecersiz' when exists (select 1 from isletme.tarlalar t
          where t.ciftlik_id = p_c and t.tarla_id <> p_haric and isletme.ad_anahtari(t.ad) = isletme.ad_anahtari(p_ad)) then 'ad_mevcut' end $$;
create function isletme.e_tarla_ekle(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_ad text := isletme.metin(p, 'ad'); v_hata text := isletme.ad_hatasi(p_c, isletme.metin(p, 'ad'), ''); g jsonb; m jsonb; v_id text; v_alan numeric;
  begin
    if v_hata is not null then return isletme.hata(v_hata); end if;
    if length(isletme.metin(p, 'koy')) > 60 or length(isletme.metin(p, 'mahsul')) > 40 then return isletme.hata('alan_gecersiz'); end if;
    g := isletme.geometri_dogrula(p -> 'geometri');
    if g ? 'hata' then return g; end if;
    m := isletme.merkez(g -> 'halka'); v_alan := isletme.alan_da(g -> 'halka');
    v_id := isletme.no_yaz('T', isletme.sonraki_no('T', array(select tarla_id from isletme.tarlalar where ciftlik_id = p_c), 3), 3);
    insert into isletme.tarlalar (ciftlik_id, tarla_id, sira, ad, koy, mahsul, alan_da, merkez_enlem, merkez_boylam, yol_tarifi_url, geometri, kaynak)
      values (p_c, v_id, (select coalesce(max(sira), -1) + 1 from isletme.tarlalar where ciftlik_id = p_c), v_ad, isletme.metin(p, 'koy'), isletme.metin(p, 'mahsul'), v_alan,
        (m ->> 'enlem')::float8, (m ->> 'boylam')::float8, isletme.yol_tarifi((m ->> 'enlem')::float8, (m ->> 'boylam')::float8), isletme.geojson(g -> 'halka'), 'uygulama');
    perform isletme.mahsul_kaydet(p_c, v_id);
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, v_id, 'tarla_ekle', '', '', v_ad);
    return jsonb_build_object('ok', true, 'tarla_id', v_id, 'alan_da', v_alan);
  end $$;
create function isletme.e_tarla_duzenle(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare t isletme.tarlalar; y isletme.tarlalar; v_ad text := isletme.metin(p, 'ad'); v_hata text; g jsonb; m jsonb; v_is int := 0;
  begin
    if isletme.metin(p, 'tarla_id') = '' then return isletme.hata('tarla_gerekli'); end if;
    select * into t from isletme.tarlalar where ciftlik_id = p_c and tarla_id = isletme.metin(p, 'tarla_id');
    if t.tarla_id is null then return isletme.hata('tarla_bulunamadi'); end if;
    if not isletme.dolu(p, 'ad') and not isletme.dolu(p, 'geometri') then return isletme.hata('degisiklik_yok'); end if;
    y := t;
    if isletme.dolu(p, 'ad') then
      v_hata := isletme.ad_hatasi(p_c, v_ad, t.tarla_id);
      if v_hata is not null then return isletme.hata(v_hata); end if;
      -- Kaynak dosyadaki ad saklanir; ice aktarma tarlayi onunla tanir.
      if v_ad <> t.ad and t.kaynak <> 'uygulama' and t.kaynak_ad = '' then y.kaynak_ad := t.ad; end if;
      y.ad := v_ad;
    end if;
    if isletme.dolu(p, 'geometri') then
      g := isletme.geometri_dogrula(p -> 'geometri');
      if g ? 'hata' then return g; end if;
      m := isletme.merkez(g -> 'halka');
      y.merkez_enlem := (m ->> 'enlem')::float8; y.merkez_boylam := (m ->> 'boylam')::float8;
      y.geometri := isletme.geojson(g -> 'halka'); y.alan_da := isletme.alan_da(g -> 'halka');
      -- Elle girilmis yol tarifi korunur.
      if t.yol_tarifi_url in ('', isletme.yol_tarifi(t.merkez_enlem, t.merkez_boylam)) then y.yol_tarifi_url := isletme.yol_tarifi(y.merkez_enlem, y.merkez_boylam); end if;
      if t.kaynak <> 'uygulama' then y.kaynak := 'sinir'; end if;
    end if;
    update isletme.tarlalar set ad = y.ad, kaynak_ad = y.kaynak_ad, merkez_enlem = y.merkez_enlem, merkez_boylam = y.merkez_boylam, geometri = y.geometri, alan_da = y.alan_da,
        yol_tarifi_url = y.yol_tarifi_url, kaynak = y.kaynak where ciftlik_id = p_c and tarla_id = t.tarla_id;
    -- Tamamlanan ve iptal edilen isler eski alaniyla kalir.
    if g is not null then
      update isletme.is_emirleri set alan_da = y.alan_da where ciftlik_id = p_c and tarla_id = t.tarla_id and durum not in ('Tamamlandı', 'İptal') and alan_da <> y.alan_da;
      get diagnostics v_is = row_count;
    end if;
    update isletme.is_emirleri set tarla_adi = y.ad where ciftlik_id = p_c and tarla_id = t.tarla_id and tarla_adi <> y.ad;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, t.tarla_id, 'tarla_duzenle', '', '', concat_ws(', ', case when isletme.dolu(p, 'ad') then 'ad: ' || v_ad end,
      case when g is not null then 'sinir: ' || trim_scale(y.alan_da) || ' da' end));
    return jsonb_build_object('ok', true, 'tarla_id', t.tarla_id, 'alan_da', trim_scale(y.alan_da), 'guncellenen_is', v_is);
  end $$;
create function isletme.e_tarla_guncelle(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_id text := isletme.metin(p, 'tarla_id'); v_kaynak text; v_hata text; v_degisen text;
  begin
    if v_id = '' then return isletme.hata('tarla_gerekli'); end if;
    if length(isletme.metin(p, 'koy')) > 60 or length(isletme.metin(p, 'mahsul')) > 40 or length(isletme.metin(p, 'ada')) > 20 or length(isletme.metin(p, 'parsel')) > 20 then return isletme.hata('alan_gecersiz'); end if;
    v_degisen := (select string_agg(k, ',' order by n) from unnest(array['koy', 'mahsul', 'ada', 'parsel']) with ordinality x (k, n) where isletme.dolu(p, k));
    if v_degisen is null then return isletme.hata('degisiklik_yok'); end if;
    select kaynak into v_kaynak from isletme.tarlalar where ciftlik_id = p_c and tarla_id = v_id;
    if v_kaynak is null then return isletme.hata('tarla_bulunamadi'); end if;
    if v_kaynak <> 'uygulama' then return isletme.hata('tarla_kaynakli'); end if;
    v_hata := isletme.kadastro_yaz(p_c, v_id, p);
    if v_hata is not null then return isletme.hata(v_hata); end if;
    update isletme.tarlalar set koy = case when isletme.dolu(p, 'koy') then isletme.metin(p, 'koy') else koy end,
        mahsul = case when isletme.dolu(p, 'mahsul') then isletme.metin(p, 'mahsul') else mahsul end where ciftlik_id = p_c and tarla_id = v_id;
    if isletme.metin(p, 'mahsul') <> '' then perform isletme.mahsul_kaydet(p_c, v_id); end if;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, v_id, 'tarla_guncelle', '', '', v_degisen);
    return jsonb_build_object('ok', true, 'tarla_id', v_id);
  end $$;
create function isletme.e_mahsul_yenile(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language sql set search_path = isletme, pg_temp as $$ select jsonb_build_object('ok', true, 'guncellenen', isletme.mahsul_esitle(p_c)) $$;
-- Sheet'te elle yapilanlar: ic not ve haritada gosterme. Notun metni kayda yazilmaz.
create function isletme.e_tarla_ek(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  begin
    if not isletme.dolu(p, 'ic_not') and not isletme.dolu(p, 'aktif') then return isletme.hata('degisiklik_yok'); end if;
    if length(isletme.metin(p, 'ic_not')) > 500 then return isletme.hata('metin_uzun'); end if;
    if isletme.dolu(p, 'aktif') and p ->> 'aktif' not in ('Evet', 'Hayır') then return isletme.hata('alan_gecersiz'); end if;
    update isletme.tarlalar set ic_not = case when isletme.dolu(p, 'ic_not') then isletme.metin(p, 'ic_not') else ic_not end,
        aktif = case when isletme.dolu(p, 'aktif') then p ->> 'aktif' = 'Evet' else aktif end where ciftlik_id = p_c and tarla_id = isletme.metin(p, 'tarla_id');
    if not found then return isletme.hata('tarla_bulunamadi'); end if;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, isletme.metin(p, 'tarla_id'), 'tarla_ek', '', '', concat_ws(', ', case when isletme.dolu(p, 'ic_not') then 'not' end, 'aktif: ' || (p ->> 'aktif')));
    return '{"ok": true}';
  end $$;

-- ---- listeler ----
create function isletme.e_ayar_kaydet(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare k text := coalesce(p ->> 'anahtar', ''); v text := isletme.metin(p, 'deger'); v_uygun boolean;
  begin
    v_uygun := case when k in ('gun_sonu_raporu', 'eposta_bildirimi') then v in ('Evet', 'Hayır')
      when k = 'yonetici_eposta' then v = '' or (v ~ '^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$' and length(v) <= 120)
      when k = 'yenileme_saniye' then case when v ~ '^\d{1,3}$' then v::int between 10 and 600 else false end
      when k in ('yakin_esik_saat', 'yakin_esik_gun', 'yakin_esik_dekar', 'belge_hatirlatma_gun', 'saat_sor_saat', 'saat_sor_gun', 'yakin_sor_saat', 'yakin_sor_gun') then v ~ '^([1-9]\d{0,3})?$' end;
    if v_uygun is null then return isletme.hata('ayar_gecersiz'); end if;
    if not v_uygun then return isletme.hata('deger_gecersiz'); end if;
    insert into isletme.ayarlar (ciftlik_id, anahtar, deger) values (p_c, k, v) on conflict (ciftlik_id, anahtar) do update set deger = excluded.deger;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, '', 'ayar_kaydet', '', '', k);
    return '{"ok": true}';
  end $$;
create function isletme.e_is_turu_kaydet(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_tur text := isletme.metin(p, 'is_turu'); v_var boolean;
  begin
    if v_tur = '' then return isletme.hata('ad_gerekli'); end if;
    if length(v_tur) > 40 or length(isletme.metin(p, 'kisaltma')) > 6 then return isletme.hata('metin_uzun'); end if;
    v_var := exists (select 1 from isletme.is_turleri where ciftlik_id = p_c and is_turu = v_tur);
    if p -> 'sil' = 'true' then
      if not v_var then return isletme.hata('is_turu_gecersiz'); end if;
      if exists (select 1 from isletme.is_emirleri where ciftlik_id = p_c and is_turu = v_tur) then return isletme.hata('is_turu_kullanimda'); end if;
      delete from isletme.is_hizlari where ciftlik_id = p_c and is_turu = v_tur;
      delete from isletme.is_turleri where ciftlik_id = p_c and is_turu = v_tur;
    else
      if not v_var and exists (select 1 from isletme.is_turleri where ciftlik_id = p_c and isletme.ad_anahtari(is_turu) = isletme.ad_anahtari(v_tur)) then return isletme.hata('ad_mevcut'); end if;
      insert into isletme.is_turleri as t (ciftlik_id, is_turu, sira, girdi_gerekir, kisaltma)
        values (p_c, v_tur, (select coalesce(max(sira), -1) + 1 from isletme.is_turleri where ciftlik_id = p_c), p ->> 'girdi_gerekir' is distinct from 'Hayır', isletme.metin(p, 'kisaltma'))
        on conflict (ciftlik_id, is_turu) do update set girdi_gerekir = case when isletme.dolu(p, 'girdi_gerekir') then excluded.girdi_gerekir else t.girdi_gerekir end,
          kisaltma = case when isletme.dolu(p, 'kisaltma') then excluded.kisaltma else t.kisaltma end;
    end if;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, '', 'is_turu_kaydet', '', '', v_tur || case when p -> 'sil' = 'true' then ' (silindi)' else '' end);
    return '{"ok": true}';
  end $$;
create function isletme.e_is_hizi_kaydet(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_tur text := isletme.metin(p, 'is_turu'); v_alt text := isletme.metin(p, 'alt_tur'); v_hiz numeric := isletme.olcu_coz(p -> 'dekar_saat');
  begin
    if p -> 'sil' = 'true' then
      delete from isletme.is_hizlari where ciftlik_id = p_c and is_turu = v_tur and alt_tur = v_alt;
      if not found then return isletme.hata('hiz_bulunamadi'); end if;
    else
      if not exists (select 1 from isletme.is_turleri where ciftlik_id = p_c and is_turu = v_tur) then return isletme.hata('is_turu_gecersiz'); end if;
      if length(v_alt) > 60 then return isletme.hata('metin_uzun'); end if;
      if v_hiz is null or v_hiz <= 0 or v_hiz > 10000 then return isletme.hata('deger_gecersiz'); end if;
      insert into isletme.is_hizlari (ciftlik_id, is_turu, alt_tur, dekar_saat) values (p_c, v_tur, v_alt, v_hiz) on conflict (ciftlik_id, is_turu, alt_tur) do update set dekar_saat = excluded.dekar_saat;
    end if;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, '', 'is_hizi_kaydet', '', '', concat_ws(' / ', v_tur, nullif(v_alt, '')));
    return '{"ok": true}';
  end $$;

-- ---- yetkiler ----
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'isletme'::regnamespace and p.proname = any (array['kod_yaz', 'rastgele_kod', 'kod_dene', 'telefon_yazilabilir',
      'sofor_bul', 'sofor_bilgi_hatasi', 'geo_nokta_gecerli', 'geo_yerel', 'geometri_dogrula', 'alan_da', 'merkez', 'geojson', 'yol_tarifi', 'tarla_finansa', 'mahsul_finanstan', 'mahsul_kaydet',
      'kadastro_yaz', 'mahsul_esitle', 'ad_hatasi']) or (p.pronamespace = 'isletme'::regnamespace and p.proname like 'e\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
revoke all on function api.profiller(text), api.giris_dene(text, text, text, text) from public, anon, authenticated;
grant execute on function api.profiller(text), api.giris_dene(text, text, text, text) to service_role;
