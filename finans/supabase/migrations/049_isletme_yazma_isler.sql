-- Fieldmate, goc 049: yazma kapisi api.yaz, Apps Script gecidi api.eylem_adina ve is eylemleri (04-work-orders, 07-location).
-- Kurallar apps-script/isler/{EylemSoforIs,EylemIsOlustur,EylemIsGuncelle,EylemIsIsaretle}.gs ve platform/YazmaHatti.gs ile ayni.
-- Her yazma: kimlik -> ciftlik -> rol -> ciftlik kilidi -> kayit yeri -> tekrar mi -> eylem -> kayit, tek islemde.

-- ---- kimlik: oturum ya da gecidin adina calistigi kisi ----
-- 'isletme.adina' yalniz api.eylem_adina icinde (servis anahtari) ve yalniz o islem boyunca doludur. PostgREST bu degiskeni yazdirmaz.
create function isletme.oturum_kisi() returns uuid
  language sql stable security definer set search_path = isletme, pg_temp
  as $$ select coalesce(nullif(current_setting('isletme.adina', true), '')::uuid,
                        (select k.kisi_id from isletme.kisiler k where k.auth_kullanici_id = auth.uid())) $$;
create or replace function isletme.ben(p_ciftlik uuid) returns uuid
  language sql stable security definer set search_path = isletme, pg_temp as $$ select isletme.oturum_kisi() $$;
create or replace function isletme.izin_kapsami(p_ciftlik uuid, p_kapi text, p_erisim text) returns text
  language sql stable security definer set search_path = isletme, pg_temp
  as $$
    select case when bool_or(ri.kapsam = 'hepsi') then 'hepsi' else 'kendi' end
      from isletme.uyelikler u
      join isletme.rol_izinleri ri on ri.rol = u.rol and ri.izin_kapisi = p_kapi
       and (ri.erisim = p_erisim or (p_erisim = 'okur' and ri.erisim = 'yazar'))
     where u.kisi_id = (select isletme.oturum_kisi()) and u.ciftlik_id = p_ciftlik and u.aktif
    having count(*) > 0
  $$;
create or replace function isletme.izinli_ciftlikler(p_kapi text, p_hepsi boolean default false) returns uuid[]
  language sql stable security definer set search_path = isletme, pg_temp
  as $$ select coalesce(array_agg(u.ciftlik_id), '{}') from isletme.uyelikler u where u.kisi_id = (select isletme.oturum_kisi()) and u.aktif
          and case when p_hepsi then isletme.izin_kapsami(u.ciftlik_id, p_kapi, 'okur') = 'hepsi' else isletme.izin_kapsami(u.ciftlik_id, p_kapi, 'okur') is not null end $$;
-- Kopya tablolarinin politikalari da ayni bicime gecer: satir basina denetim, yukaridaki ek sorguyla iki kat yavaslardi. Kural degismez.
do $$
declare r record; v text;
begin
  for r in select p.tablename as t, p.qual as q from pg_policies p where p.schemaname = 'isletme' and p.policyname = 'oku' and p.tablename like 'ayna\_%' loop
    v := regexp_replace(r.q, $x$\(?(isletme\.)?izin_kapsami\(ciftlik_id, '([a-z._]+)'::text, 'okur'::text\) IS NOT NULL\)?$x$, $x$(ciftlik_id = any ((select isletme.izinli_ciftlikler('\2'))::uuid[]))$x$, 'g');
    v := regexp_replace(v, $x$\(?(isletme\.)?izin_kapsami\(ciftlik_id, '([a-z._]+)'::text, 'okur'::text\) = 'hepsi'::text\)?$x$, $x$(ciftlik_id = any ((select isletme.izinli_ciftlikler('\2', true))::uuid[]))$x$, 'g');
    if v like '%izin_kapsami%' then raise exception 'politika cevrilemedi: % %', r.t, r.q; end if;
    execute format('alter policy oku on isletme.%I using (%s)', r.t, v);
  end loop;
end $$;
create or replace function isletme.aktif_ciftlik(p_ciftlik uuid) returns uuid
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare v_idler uuid[];
  begin
    select array_agg(u.ciftlik_id) into v_idler from isletme.uyelikler u where u.kisi_id = isletme.oturum_kisi() and u.aktif;
    if p_ciftlik is not null and p_ciftlik = any (coalesce(v_idler, '{}')) then return p_ciftlik; end if;
    if coalesce(array_length(v_idler, 1), 0) = 1 then return v_idler[1]; end if;
    raise exception 'ciftlik_sec';
  end $$;
-- Yalniz cagiranin kendi satiri doner; security definer: gecitte RLS'in tanidigi bir oturum yoktur.
create or replace function isletme.cagiran(p_ciftlik uuid, out o_ciftlik uuid, out o_kisi uuid, out o_rol text, out o_ad text, out o_hata text)
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  begin
    select k.kisi_id, k.ad into o_kisi, o_ad from isletme.kisiler k where k.kisi_id = isletme.oturum_kisi();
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

-- ---- eylem tablosu (Eylemler.gs karsiligi). servis: yalniz gecitten (Drive dosyasi Apps Script'te yazilir) ----
create table isletme.eylemler (eylem text primary key, roller text[] not null, id_gerekli boolean not null default false,
  gizli_alanlar text[] not null default '{}', servis boolean not null default false);
alter table isletme.eylemler enable row level security;
revoke all on isletme.eylemler from public, anon, authenticated;
insert into isletme.eylemler (eylem, roller, id_gerekli) values ('basla', '{sofor}', false), ('yarim', '{sofor}', false),
  ('tamamla', '{sofor}', false), ('geri_al', '{sofor,yonetici}', false), ('not_ekle', '{sofor}', false), ('is_olustur', '{yonetici}', true),
  ('is_guncelle', '{yonetici}', true), ('is_iptal', '{yonetici}', false), ('is_isaretle', '{yonetici}', true), ('konum', '{sofor}', false);

create function isletme.hata(p text) returns jsonb
  language sql immutable set search_path = pg_catalog, pg_temp as $$ select jsonb_build_object('ok', false, 'hata', p) $$;

-- gizli_alanlar (yeni giris kodu) yalniz ilk yanitta doner; saklanmaz, tekrar isteginde yoktur.
create function isletme.eylem_calistir(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p_eylem text, p_params jsonb, p_servis boolean) returns jsonb
  language plpgsql set search_path = isletme, pg_temp set lock_timeout = '5s'
  as $$
  declare t isletme.eylemler; v_id text; v_yer text; v jsonb;
  begin
    if jsonb_typeof(p_params) is distinct from 'object' then return isletme.hata('gecersiz_istek'); end if;
    select * into t from isletme.eylemler where eylem = p_eylem;
    if t.eylem is null or (t.servis and not p_servis) then return isletme.hata('bilinmeyen_eylem'); end if;
    if p_rol <> all (t.roller) then return isletme.hata('yetkisiz'); end if;
    v_id := coalesce(p_params ->> 'istemci_islem_id', '');
    if length(v_id) > 200 then return isletme.hata('gecersiz_istek'); end if;
    begin
      -- Ciftligin yazmalari sirayla; kayit yeri degisimi de bu satiri bekler.
      select kayit_yeri into v_yer from isletme.ciftlikler where ciftlik_id = p_c for no key update;
      if v_yer <> 'vt' then return isletme.hata('kayit_yeri'); end if;
      if v_id <> '' and p_eylem <> 'konum' then
        select i.yanit || '{"tekrar": true}' into v from isletme.islemler i where i.ciftlik_id = p_c and i.islem_id = v_id;
        if v is not null then return v; end if;
      end if;
      if t.id_gerekli and v_id = '' then return isletme.hata('islem_id_gerekli'); end if;
      execute format('select isletme.%I($1, $2, $3, $4, $5)', 'e_' || p_eylem) into v
        using p_c, p_kisi, p_rol, case when p_rol = 'yonetici' then 'Yonetici' else p_ad end, p_params;
      if (v ->> 'ok')::boolean and v_id <> '' and p_eylem <> 'konum' then
        insert into isletme.islemler (ciftlik_id, islem_id, eylem, yanit) values (p_c, v_id, p_eylem, v - t.gizli_alanlar);
      end if;
      return v;
    exception
      when lock_not_available then return isletme.hata('sunucu_yogun');
      when others then
        raise warning 'eylem % basarisiz: %', p_eylem, sqlstate; -- ayrinti ve istek icerigi yazilmaz
        return isletme.hata('sunucu_hatasi');
    end;
  end $$;

create function api.yaz(p_eylem text, p_params jsonb) returns jsonb
  language plpgsql security definer set search_path = isletme, pg_temp
  as $$
  declare k record;
  begin
    select * into k from isletme.cagiran(null);
    if k.o_hata is not null then return isletme.hata(k.o_hata); end if;
    return isletme.eylem_calistir(k.o_ciftlik, k.o_kisi, k.o_rol, k.o_ad, p_eylem, p_params, false);
  end $$;

-- Gecidin okumalari: ayni api fonksiyonlari (metin parametreler URL'den gelir).
create function isletme.oku(p_eylem text, p jsonb) returns jsonb
  language plpgsql stable set search_path = isletme, pg_temp
  as $$
  begin
    return case p_eylem
      when 'durum' then api.durum(p_tumu => coalesce(p ->> 'tumu', '') <> '', p_baslangic => p ->> 'baslangic', p_bitis => p ->> 'bitis')
      when 'tarlalar' then api.tarlalar() when 'makine_listesi' then api.makine_listesi() when 'bakim_ozet' then api.bakim_ozet()
      when 'is_secenekleri' then api.is_secenekleri() when 'tarla_isleri' then api.tarla_isleri(p ->> 'tarla_id') end;
  end $$;

create function api.eylem_adina(p_ciftlik_kod text, p_token_ozet text, p_kisi uuid, p_eylem text, p_params jsonb) returns jsonb
  language plpgsql security definer set search_path = isletme, pg_temp
  as $$
  declare v_c uuid; v_kisi uuid; v_rol text; v_ad text; v jsonb;
  begin
    select ciftlik_id into v_c from isletme.ciftlikler where kod = p_ciftlik_kod;
    v_kisi := coalesce((select o.kisi_id from isletme.cihaz_oturumlari o where o.token_ozet = p_token_ozet and o.ciftlik_id = v_c),
                       case when p_token_ozet is null then p_kisi end);
    select u.rol, k.ad into v_rol, v_ad from isletme.uyelikler u join isletme.kisiler k on k.kisi_id = u.kisi_id
     where u.ciftlik_id = v_c and u.kisi_id = v_kisi and u.aktif and u.rol in ('sofor', 'yonetici');
    if v_rol is null then return isletme.hata('yetkisiz'); end if;
    if exists (select 1 from isletme.eylemler e where e.eylem = p_eylem) then
      return isletme.eylem_calistir(v_c, v_kisi, v_rol, v_ad, p_eylem, coalesce(p_params, '{}'), true);
    end if;
    perform set_config('isletme.adina', v_kisi::text, true);
    v := isletme.oku(p_eylem, coalesce(p_params, '{}'));
    perform set_config('isletme.adina', '', true);
    return coalesce(v, isletme.hata('bilinmeyen_eylem'));
  end $$;

-- ---- ortak parcalar ----
create function isletme.kaydet(p_c uuid, p_kisi uuid, p_sofor text, p jsonb, p_konu text, p_eylem text, p_onceki text default '',
                               p_yeni text default '', p_deger text default '') returns void
  language sql set search_path = isletme, pg_temp
  as $$ insert into isletme.kayitlar (ciftlik_id, konu_id, kisi_id, sofor, eylem, onceki_durum, yeni_durum, deger, islem_id)
        values (p_c, p_konu, p_kisi, p_sofor, p_eylem, p_onceki, p_yeni, coalesce(p_deger, ''), coalesce(p ->> 'istemci_islem_id', '')) $$;

-- olayZamani_: dokunma ani; 5 dakikadan ileri ya da 7 gunden eskiyse sunucu saati.
create function isletme.olay_zamani(p jsonb) returns timestamptz
  language plpgsql stable set search_path = isletme, pg_temp
  as $$
  declare ms float8 := isletme.js_sayi(p -> 'istemci_zamani'); s float8 := extract(epoch from now()) * 1000;
  begin
    if ms is null or ms <= 0 or ms > s + 5 * 60000 or ms < s - 7 * 86400000.0 then return now(); end if;
    return to_timestamp(ms / 1000);
  end $$;
create function isletme.dolu(p jsonb, k text) returns boolean -- undefined/null degil
  language sql immutable set search_path = pg_catalog, pg_temp as $$ select coalesce(jsonb_typeof(p -> k) <> 'null', false) $$;
create function isletme.metin(p jsonb, k text) returns text -- String(x || '').trim()
  language sql immutable set search_path = pg_catalog, pg_temp as $$ select btrim(coalesce(p ->> k, ''), E' \t\n\r\f\v') $$;
create function isletme.gun_coz(p text) returns date -- takvimde olmayan gun null
  language plpgsql immutable set search_path = pg_catalog, pg_temp
  as $$ begin
    if p is null or p !~ '^\d{4}-\d{2}-\d{2}$' then return null; end if;
    return make_date(left(p, 4)::int, substr(p, 6, 2)::int, right(p, 2)::int);
  exception when others then return null; end $$;
-- suDegeri_ ve dozlar: bos -> null; gecersiz -> -1.
create function isletme.olcu_coz(v jsonb) returns numeric
  language plpgsql immutable set search_path = isletme, pg_temp
  as $$
  declare s text; n float8;
  begin
    if v is null or jsonb_typeof(v) = 'null' then return null; end if;
    s := replace(btrim(v #>> '{}'), ',', '.');
    if s = '' then return null; end if;
    n := isletme.js_sayi(to_jsonb(s));
    return case when n is null or n < 0 or jsonb_typeof(v) not in ('string', 'number') then -1 else s::numeric end;
  end $$;
create function isletme.sonraki_no(p_on text, p_idler text[], p_hane int) returns int
  language sql immutable set search_path = pg_catalog, pg_temp
  as $$ select coalesce(max(substr(x, length(p_on) + 1)::int), 0) + 1 from unnest(p_idler) x where x ~ ('^' || p_on || '\d{1,9}$') $$;
create function isletme.no_yaz(p_on text, p_no int, p_hane int) returns text
  language sql immutable set search_path = pg_catalog, pg_temp as $$ select p_on || lpad(p_no::text, greatest(p_hane, length(p_no::text)), '0') $$;

-- Secilebilir makineler; planliMakineDogrula_: bilinmeyen makine varsa null, yoksa tekrarsiz liste.
create function isletme.makine_uygun(p_c uuid, p_id text, p_traktor boolean) returns boolean
  language sql stable set search_path = isletme, pg_temp
  as $$ select exists (select 1 from isletme.makineler m where m.ciftlik_id = p_c and m.makine_id = p_id and m.aktif and m.durum <> 'Satıldı'
          and (p_traktor is null or (m.tur = 'Traktör') = p_traktor)) $$;
create function isletme.planli_coz(p_c uuid, v jsonb) returns text[]
  language sql stable set search_path = isletme, pg_temp
  as $$ select case when jsonb_typeof(v) is distinct from 'array' then '{}'::text[] else (
          select case when coalesce(bool_and(isletme.makine_uygun(p_c, x, null)), true) then coalesce(array_agg(x order by ilk), '{}') end
            from (select e.x, min(e.n) as ilk from jsonb_array_elements_text(v) with ordinality e (x, n) group by e.x) t) end $$;

-- isMakineYaz_: secilen makine; yoksa eskisi, o da yoksa plandaki tek makine. Isi asla engellemez.
create function isletme.is_makine_yaz(p_c uuid, p_is text, p_sofor text, p jsonb, p_zaman timestamptz) returns void
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_planli text[]; e record; v_t text; v_e text; v_tr text := coalesce(p ->> 'traktor_id', ''); v_ek text := coalesce(p ->> 'ekipman_id', '');
  begin
    select planli_makineler into v_planli from isletme.is_emirleri where ciftlik_id = p_c and is_id = p_is;
    if cardinality(v_planli) = 0 and v_tr = '' and v_ek = '' then return; end if;
    if not exists (select 1 from isletme.makineler m where m.ciftlik_id = p_c and m.aktif and m.durum <> 'Satıldı') then return; end if;
    select traktor_id, ekipman_id into e from isletme.is_makineleri where ciftlik_id = p_c and is_id = p_is and sofor = p_sofor;
    v_t := case when isletme.makine_uygun(p_c, v_tr, true) then v_tr else coalesce(e.traktor_id,
      (select min(x) from unnest(v_planli) x where isletme.makine_uygun(p_c, x, true) having count(*) = 1)) end;
    v_e := case when isletme.makine_uygun(p_c, v_ek, false) then v_ek else coalesce(e.ekipman_id,
      (select min(x) from unnest(v_planli) x where isletme.makine_uygun(p_c, x, false) having count(*) = 1)) end;
    if v_t is null and v_e is null then return; end if;
    insert into isletme.is_makineleri (ciftlik_id, is_id, sofor, sira, traktor_id, ekipman_id, zaman)
      values (p_c, p_is, p_sofor, (select coalesce(max(sira), -1) + 1 from isletme.is_makineleri where ciftlik_id = p_c), v_t, v_e, p_zaman)
      on conflict (ciftlik_id, is_id, sofor) do update set traktor_id = excluded.traktor_id, ekipman_id = excluded.ekipman_id, zaman = excluded.zaman;
  end $$;

-- ---- sofor eylemleri ----
create function isletme.zaten_tamam(i isletme.is_emirleri) returns jsonb
  language sql stable set search_path = isletme, pg_temp
  as $$ select jsonb_build_object('ok', true, 'zatenTamam', true, 'tamamlayan', i.tamamlayan, 'zaman', isletme.z_an(i.tamamlanma_zamani)) $$;

create function isletme.e_basla(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare i isletme.is_emirleri; v_an timestamptz := isletme.olay_zamani(p);
  begin
    select * into i from isletme.is_emirleri where ciftlik_id = p_c and is_id = p ->> 'is_id';
    if i.is_id is null then return isletme.hata('is_bulunamadi'); end if;
    perform isletme.is_makine_yaz(p_c, i.is_id, p_ad, p, v_an);
    if i.durum = 'Tamamlandı' then return isletme.zaten_tamam(i); end if;
    update isletme.is_emirleri set durum = 'Başlandı', baslama_zamani = coalesce(baslama_zamani, v_an), son_guncelleme = now(),
        baslayanlar = case when p_ad = any (baslayanlar) then baslayanlar else baslayanlar || p_ad end
      where ciftlik_id = p_c and is_id = i.is_id;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, i.is_id, 'basla', i.durum, 'Başlandı');
    perform isletme.is_izi_tazele(p_c, i.is_id);
    return '{"ok": true}';
  end $$;
create function isletme.e_yarim(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare i isletme.is_emirleri; v_y float8 := isletme.js_sayi(p -> 'yuzde');
  begin
    select * into i from isletme.is_emirleri where ciftlik_id = p_c and is_id = p ->> 'is_id';
    if i.is_id is null then return isletme.hata('is_bulunamadi'); end if;
    if v_y is null or v_y not in (25, 50, 75) then return isletme.hata('gecersiz_yuzde'); end if;
    perform isletme.is_makine_yaz(p_c, i.is_id, p_ad, p, isletme.olay_zamani(p));
    if i.durum = 'Tamamlandı' then return isletme.zaten_tamam(i); end if;
    update isletme.is_emirleri set durum = 'Yarım kaldı', ilerleme_yuzde = v_y::int, son_guncelleme = now(),
        sofor_notu = coalesce(nullif(p ->> 'not', ''), sofor_notu) where ciftlik_id = p_c and is_id = i.is_id;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, i.is_id, 'yarim', i.durum, 'Yarım kaldı', v_y::int::text);
    perform isletme.is_izi_tazele(p_c, i.is_id);
    return '{"ok": true}';
  end $$;
-- deger: eski yuzde; geri_al bununla doner. hava_bekliyor: havayi Apps Script'in tetikleyicisi doldurur.
create function isletme.e_tamamla(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare i isletme.is_emirleri; v_an timestamptz := isletme.olay_zamani(p);
  begin
    select * into i from isletme.is_emirleri where ciftlik_id = p_c and is_id = p ->> 'is_id';
    if i.is_id is null then return isletme.hata('is_bulunamadi'); end if;
    perform isletme.is_makine_yaz(p_c, i.is_id, p_ad, p, v_an);
    if i.durum = 'Tamamlandı' then return isletme.zaten_tamam(i); end if;
    update isletme.is_emirleri set durum = 'Tamamlandı', ilerleme_yuzde = 100, tamamlayan = p_ad, tamamlanma_zamani = v_an, son_guncelleme = now(),
        sofor_notu = coalesce(nullif(p ->> 'not', ''), sofor_notu), hava = null, hava_bekliyor = true where ciftlik_id = p_c and is_id = i.is_id;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, i.is_id, 'tamamla', i.durum, 'Tamamlandı', nullif(i.ilerleme_yuzde, 0)::text);
    perform isletme.is_izi_tazele(p_c, i.is_id);
    return '{"ok": true}';
  end $$;
create function isletme.e_not_ekle(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  begin
    update isletme.is_emirleri set sofor_notu = coalesce(p ->> 'not', ''), son_guncelleme = now() where ciftlik_id = p_c and is_id = p ->> 'is_id';
    if not found then return isletme.hata('is_bulunamadi'); end if;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, p ->> 'is_id', 'not_ekle', '', '', p ->> 'not');
    return '{"ok": true}';
  end $$;

-- Art arda geri_al bir onceki adima iner. Sofor yalniz kendi son adimini, 30 dakika icinde geri alir.
create function isletme.e_geri_al(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare k isletme.kayitlar; s isletme.kayitlar; v_atla int := 0; v_is text := p ->> 'is_id'; v_yeni text;
  begin
    for k in select * from isletme.kayitlar where ciftlik_id = p_c and konu_id = v_is
        and eylem in ('geri_al', 'basla', 'yarim', 'tamamla', 'yonetici_basla', 'yonetici_tamamla') order by kayit_no desc loop
      if k.eylem = 'geri_al' then v_atla := v_atla + 1;
      elsif v_atla > 0 then v_atla := v_atla - 1;
      else s := k; exit;
      end if;
    end loop;
    if s.kayit_no is null then return isletme.hata('kayit_bulunamadi'); end if;
    if p_rol = 'sofor' then
      if s.eylem like 'yonetici%' or not (s.sofor = p_ad or s.kisi_id is not distinct from p_kisi) then return isletme.hata('yetkisiz'); end if;
      if clock_timestamp() - s.zaman > interval '30 minutes' then return isletme.hata('sure_gecti'); end if;
    end if;
    v_yeni := coalesce(nullif(s.onceki_durum, ''), 'Yapılacak');
    update isletme.is_emirleri set durum = v_yeni, son_guncelleme = now(),
        baslayanlar = case when s.eylem = 'yonetici_basla' then '{}' else baslayanlar end,
        baslama_zamani = case when s.eylem = 'yonetici_basla' then null else baslama_zamani end where ciftlik_id = p_c and is_id = v_is;
    if not found then return isletme.hata('is_bulunamadi'); end if;
    if s.eylem like '%tamamla' then
      update isletme.is_emirleri set tamamlayan = '', tamamlanma_zamani = null, ilerleme_yuzde = nullif(s.deger, '')::numeric::int, hava = null,
          hava_bekliyor = false where ciftlik_id = p_c and is_id = v_is;
    end if;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, v_is, 'geri_al', s.yeni_durum, v_yeni);
    perform isletme.is_izi_tazele(p_c, v_is);
    return '{"ok": true}';
  end $$;

create function isletme.e_konum(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  begin
    if isletme.js_dogru(p -> 'sil') then
      delete from isletme.konumlar where ciftlik_id = p_c and kisi_id = p_kisi;
      return '{"ok": true}';
    end if;
    if jsonb_typeof(p -> 'enlem') is distinct from 'number' or jsonb_typeof(p -> 'boylam') is distinct from 'number'
       or abs((p ->> 'enlem')::float8) > 90 or abs((p ->> 'boylam')::float8) > 180 then return isletme.hata('konum_gecersiz'); end if;
    insert into isletme.konumlar (ciftlik_id, kisi_id, sofor, enlem, boylam, dogruluk_m, zaman)
      values (p_c, p_kisi, p_ad, (p ->> 'enlem')::float8, (p ->> 'boylam')::float8, case when jsonb_typeof(p -> 'dogruluk_m') = 'number' then (p ->> 'dogruluk_m')::numeric end, now())
      on conflict (ciftlik_id, kisi_id) do update set sofor = excluded.sofor, enlem = excluded.enlem, boylam = excluded.boylam, dogruluk_m = excluded.dogruluk_m, zaman = excluded.zaman;
    return '{"ok": true}';
  end $$;

-- ---- yonetici eylemleri ----
-- Aktif urunler: ad -> kopya satiri. Fiyat yoktur (042).
create function isletme.aktif_urunler() returns jsonb
  language sql stable set search_path = isletme, pg_temp
  as $$ select coalesce(jsonb_object_agg(g.anahtar, g.veri), '{}') from isletme.girdi_satirlari() g where g.veri ->> 'aktif' <> 'Hayır' $$;
create function isletme.hazir_doz(p_urunler jsonb, p_ad text, p_mahsul text) returns numeric
  language sql immutable set search_path = pg_catalog, pg_temp
  as $$ select (p_urunler -> p_ad ->> case p_mahsul when 'Buğday' then 'doz_bugday' when 'Ayçiçeği' then 'doz_aycicegi' when 'Kanola' then 'doz_kanola' end)::numeric $$;
-- Gonderilen girdiler: [{ad, doz}] ya da {"hata": ...}. p_ek: isin kendi urunleri (listeden kalksa da gecerli).
create function isletme.girdiler_coz(v jsonb, p_urunler jsonb, p_ek text[]) returns jsonb
  language plpgsql immutable set search_path = isletme, pg_temp
  as $$
  declare g jsonb; d numeric; s jsonb := '[]';
  begin
    if jsonb_array_length(v) > 3 then return '{"hata": "girdi_fazla"}'; end if;
    for g in select * from jsonb_array_elements(v) loop
      if jsonb_typeof(g -> 'ad') is distinct from 'string' or not (p_urunler ? (g ->> 'ad') or g ->> 'ad' = any (p_ek)) then return '{"hata": "girdi_gecersiz"}'; end if;
      d := isletme.olcu_coz(g -> 'doz');
      if d < 0 then return '{"hata": "doz_gecersiz"}'; end if;
      s := s || jsonb_build_array(jsonb_build_object('ad', g ->> 'ad', 'doz', d));
    end loop;
    return s;
  end $$;
-- isEmirleriniSec_: istenen isler sirasiyla; hata varsa o_hata.
create function isletme.isleri_sec(p_c uuid, p jsonb, out o_idler text[], out o_hata text)
  language plpgsql stable set search_path = isletme, pg_temp
  as $$
  begin
    o_idler := case when jsonb_typeof(p -> 'is_idler') = 'array' then (select coalesce(array_agg(x order by n), '{}') from jsonb_array_elements_text(p -> 'is_idler') with ordinality e (x, n))
                    when coalesce(p ->> 'is_id', '') <> '' then array[p ->> 'is_id'] else '{}' end;
    if cardinality(o_idler) = 0 then o_hata := 'is_gerekli'; return; end if;
    if cardinality(o_idler) > 200 then o_hata := 'is_fazla'; return; end if;
    if exists (select 1 from unnest(o_idler) x where not exists (select 1 from isletme.is_emirleri i where i.ciftlik_id = p_c and i.is_id = x)) then o_hata := 'is_bulunamadi'; end if;
  end $$;

create function isletme.e_is_olustur(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_bas date := isletme.gun_coz(p ->> 'planlanan_tarih'); v_bit date; v_tur text := coalesce(p ->> 'is_turu', ''); v_su numeric; v_urun jsonb; v_g jsonb := '[]';
    v_idler text[]; v_planli text[]; v_no int; v_sira int; v_adet int := 0; t record; v_id text;
  begin
    if v_bas is null then return isletme.hata('tarih_gecersiz'); end if;
    if coalesce(p ->> 'bitis_tarihi', '') <> '' then
      v_bit := isletme.gun_coz(p ->> 'bitis_tarihi');
      if v_bit is null or v_bit < v_bas then return isletme.hata('bitis_gecersiz'); end if;
    end if;
    if not exists (select 1 from isletme.is_turleri x where x.ciftlik_id = p_c and x.is_turu = v_tur) then return isletme.hata('is_turu_gecersiz'); end if;
    if length(isletme.metin(p, 'alt_tur')) > 60 or length(isletme.metin(p, 'plan_notu')) > 500 then return isletme.hata('metin_uzun'); end if;
    v_su := isletme.olcu_coz(p -> 'su_lt_da');
    if v_su < 0 then return isletme.hata('su_gecersiz'); end if;
    v_urun := isletme.aktif_urunler();
    if jsonb_typeof(p -> 'girdiler') = 'array' then v_g := isletme.girdiler_coz(p -> 'girdiler', v_urun, '{}'); end if;
    if v_g ? 'hata' then return isletme.hata(v_g ->> 'hata'); end if;
    if jsonb_typeof(p -> 'tarla_idler') is distinct from 'array' or jsonb_array_length(p -> 'tarla_idler') = 0 then return isletme.hata('tarla_gerekli'); end if;
    if jsonb_array_length(p -> 'tarla_idler') > 200 then return isletme.hata('tarla_fazla'); end if;
    select array_agg(x order by ilk) into v_idler from (select e.x, min(e.n) as ilk from jsonb_array_elements_text(p -> 'tarla_idler') with ordinality e (x, n) group by e.x) u;
    if exists (select 1 from unnest(v_idler) x where not exists (select 1 from isletme.tarlalar l where l.ciftlik_id = p_c and l.tarla_id = x and l.aktif)) then
      return isletme.hata('tarla_bulunamadi');
    end if;
    v_planli := isletme.planli_coz(p_c, p -> 'planli_makineler');
    if v_planli is null then return isletme.hata('makine_gecersiz'); end if;

    select isletme.sonraki_no('IE-', array_agg(is_id), 4), coalesce(max(sira), -1) + 1 into v_no, v_sira from isletme.is_emirleri where ciftlik_id = p_c;
    for t in select l.*, u.n from unnest(v_idler) with ordinality u (id, n) join isletme.tarlalar l on l.ciftlik_id = p_c and l.tarla_id = u.id order by u.n loop
      v_id := isletme.no_yaz('IE-', v_no + v_adet, 4);
      insert into isletme.is_emirleri (ciftlik_id, is_id, sira, planlanan_tarih, bitis_tarihi, tarla_id, tarla_adi, is_turu, alt_tur, alan_da, plan_notu, su_lt_da, planli_makineler, grup_id)
        values (p_c, v_id, v_sira + v_adet, v_bas, case when v_bit > v_bas then v_bit end, t.tarla_id, t.ad, v_tur, isletme.metin(p, 'alt_tur'), t.alan_da,
          isletme.metin(p, 'plan_notu'), case when v_tur = 'İlaçlama' then v_su end, v_planli, p ->> 'istemci_islem_id');
      insert into isletme.is_girdileri (ciftlik_id, is_id, sira, girdi_adi, doz)
        select p_c, v_id, g.n, g.v ->> 'ad', coalesce((g.v ->> 'doz')::numeric, isletme.hazir_doz(v_urun, g.v ->> 'ad', t.mahsul)) from jsonb_array_elements(v_g) with ordinality g (v, n);
      perform isletme.kaydet(p_c, p_kisi, p_ad, p, v_id, 'is_olustur', '', 'Yapılacak');
      v_adet := v_adet + 1;
    end loop;
    return jsonb_build_object('ok', true, 'adet', v_adet);
  end $$;

-- Yalniz gonderilen alanlar, yalniz baslanmamis islerde. Dozu bos girdi isin kendi dozunu korur, yeni girdiyse hazir dozu alir.
create function isletme.e_is_guncelle(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare s record; v_bas date; v_bit date; v_su numeric; v_planli text[]; v_urun jsonb := isletme.aktif_urunler(); v_g jsonb; v_degisen text; v_adet int := 0; i record;
    v_tarih boolean := isletme.dolu(p, 'planlanan_tarih'); v_bitis boolean := isletme.dolu(p, 'bitis_tarihi'); v_gvar boolean := isletme.dolu(p, 'girdiler');
  begin
    select * into s from isletme.isleri_sec(p_c, p);
    if s.o_hata is not null then return isletme.hata(s.o_hata); end if;
    if v_tarih then v_bas := isletme.gun_coz(p ->> 'planlanan_tarih'); if v_bas is null then return isletme.hata('tarih_gecersiz'); end if; end if;
    if v_bitis and p ->> 'bitis_tarihi' <> '' then v_bit := isletme.gun_coz(p ->> 'bitis_tarihi'); if v_bit is null then return isletme.hata('bitis_gecersiz'); end if; end if;
    if length(isletme.metin(p, 'alt_tur')) > 60 or length(isletme.metin(p, 'plan_notu')) > 500 then return isletme.hata('metin_uzun'); end if;
    v_su := isletme.olcu_coz(p -> 'su_lt_da');
    if v_su < 0 then return isletme.hata('su_gecersiz'); end if;
    v_planli := isletme.planli_coz(p_c, p -> 'planli_makineler');
    if v_planli is null then return isletme.hata('makine_gecersiz'); end if;
    if v_gvar then
      if jsonb_typeof(p -> 'girdiler') <> 'array' then return isletme.hata('girdi_fazla'); end if;
      v_g := isletme.girdiler_coz(p -> 'girdiler', v_urun, array(select girdi_adi from isletme.is_girdileri where ciftlik_id = p_c and is_id = any (s.o_idler)));
      if v_g ? 'hata' then return isletme.hata(v_g ->> 'hata'); end if;
    end if;
    v_degisen := concat_ws(', ', case when v_tarih or v_bitis then 'tarih' end, case when isletme.dolu(p, 'alt_tur') then 'alt tür' end, case when v_gvar then 'girdi' end,
      case when isletme.dolu(p, 'plan_notu') then 'not' end, case when isletme.dolu(p, 'su_lt_da') then 'su' end, case when isletme.dolu(p, 'planli_makineler') then 'makine' end);
    if v_degisen = '' then return isletme.hata('degisiklik_yok'); end if;
    if v_bit is not null and exists (select 1 from isletme.is_emirleri x where x.ciftlik_id = p_c and x.is_id = any (s.o_idler) and x.durum = 'Yapılacak'
         and v_bit < coalesce(v_bas, x.planlanan_tarih)) then return isletme.hata('bitis_gecersiz'); end if;

    for i in select x.*, t.mahsul from unnest(s.o_idler) with ordinality u (id, n) join isletme.is_emirleri x on x.ciftlik_id = p_c and x.is_id = u.id
        left join isletme.tarlalar t on t.ciftlik_id = p_c and t.tarla_id = x.tarla_id where x.durum = 'Yapılacak' order by u.n loop
      update isletme.is_emirleri x set planlanan_tarih = coalesce(v_bas, x.planlanan_tarih),
          bitis_tarihi = case when not (v_tarih or v_bitis) then x.bitis_tarihi
            when (case when v_bitis then v_bit else x.bitis_tarihi end) > coalesce(v_bas, x.planlanan_tarih, '-infinity') then case when v_bitis then v_bit else x.bitis_tarihi end end,
          alt_tur = case when isletme.dolu(p, 'alt_tur') then isletme.metin(p, 'alt_tur') else x.alt_tur end,
          plan_notu = case when isletme.dolu(p, 'plan_notu') then isletme.metin(p, 'plan_notu') else x.plan_notu end,
          su_lt_da = case when isletme.dolu(p, 'su_lt_da') and x.is_turu = 'İlaçlama' then v_su else x.su_lt_da end,
          planli_makineler = case when isletme.dolu(p, 'planli_makineler') then v_planli else x.planli_makineler end, son_guncelleme = now()
        where x.ciftlik_id = p_c and x.is_id = i.is_id;
      if v_gvar then
        with eski as (delete from isletme.is_girdileri where ciftlik_id = p_c and is_id = i.is_id returning girdi_adi, doz, sira)
        select coalesce(jsonb_object_agg(girdi_adi, doz order by sira), '{}') into v_g from eski;
        insert into isletme.is_girdileri (ciftlik_id, is_id, sira, girdi_adi, doz)
          select p_c, i.is_id, g.n, g.v ->> 'ad', coalesce(isletme.olcu_coz(g.v -> 'doz'), (v_g ->> (g.v ->> 'ad'))::numeric, isletme.hazir_doz(v_urun, g.v ->> 'ad', i.mahsul))
            from jsonb_array_elements(p -> 'girdiler') with ordinality g (v, n);
      end if;
      perform isletme.kaydet(p_c, p_kisi, p_ad, p, i.is_id, 'is_guncelle', '', '', v_degisen);
      v_adet := v_adet + 1;
    end loop;
    return jsonb_build_object('ok', true, 'adet', v_adet, 'atlanan', cardinality(s.o_idler) - v_adet);
  end $$;

create function isletme.e_is_iptal(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare s record; v_id text; v_adet int := 0;
  begin
    select * into s from isletme.isleri_sec(p_c, p);
    if s.o_hata is not null then return isletme.hata(s.o_hata); end if;
    foreach v_id in array s.o_idler loop
      update isletme.is_emirleri set durum = 'İptal', son_guncelleme = now() where ciftlik_id = p_c and is_id = v_id and durum = 'Yapılacak';
      continue when not found;
      perform isletme.kaydet(p_c, p_kisi, p_ad, p, v_id, 'is_iptal', 'Yapılacak', 'İptal');
      v_adet := v_adet + 1;
    end loop;
    if v_adet = 0 then return isletme.hata('is_baslamis'); end if;
    return jsonb_build_object('ok', true, 'adet', v_adet, 'atlanan', cardinality(s.o_idler) - v_adet);
  end $$;

-- Sofor dokunmadiysa yonetici onun adina isaretler; kayitta eylem yonetici_*, sofor adina isaretlenen kisi.
create function isletme.e_is_isaretle(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare s record; i isletme.is_emirleri; v_durum text := coalesce(p ->> 'durum', ''); v_sofor text := coalesce(p ->> 'sofor', ''); v_saat text := coalesce(p ->> 'saat', '');
    v_gun date := isletme.gun_coz(p ->> 'tarih'); v_an timestamptz; v_z timestamptz; v_izinli text[]; v_is text[] := '{}'; v_zaman timestamptz[] := '{}'; n int;
  begin
    v_izinli := case v_durum when 'Başlandı' then array['Yapılacak'] when 'Tamamlandı' then array['Yapılacak', 'Başlandı', 'Yarım kaldı'] end;
    if v_izinli is null then return isletme.hata('durum_gecersiz'); end if;
    if not exists (select 1 from isletme.uyelikler u join isletme.kisiler k on k.kisi_id = u.kisi_id where u.ciftlik_id = p_c and u.rol = 'sofor' and u.aktif and k.ad = v_sofor and k.ad <> '') then
      return isletme.hata('sofor_gecersiz');
    end if;
    if v_gun is null or v_gun > isletme.bugun() then return isletme.hata('tarih_gecersiz'); end if;
    if v_saat <> '' and v_saat !~ '^([01]\d|2[0-3]):[0-5]\d$' then return isletme.hata('saat_gecersiz'); end if;
    -- Saat bossa ogle; bugun ogleden once isaretlenirse su an.
    v_an := (v_gun + coalesce(nullif(v_saat, ''), '12:00')::time) at time zone 'Europe/Istanbul';
    if v_an > now() then
      if v_saat <> '' then return isletme.hata('saat_gecersiz'); end if;
      v_an := now();
    end if;
    select * into s from isletme.isleri_sec(p_c, p);
    if s.o_hata is not null then return isletme.hata(s.o_hata); end if;
    -- Once hepsi denetlenir: biri gecersizse hicbiri yazilmaz.
    for i in select x.* from unnest(s.o_idler) with ordinality u (id, sn) join isletme.is_emirleri x on x.ciftlik_id = p_c and x.is_id = u.id order by u.sn loop
      continue when i.durum <> all (v_izinli) or i.is_id = any (v_is);
      v_z := v_an;
      if v_durum = 'Tamamlandı' and i.baslama_zamani is not null then
        if v_gun < (i.baslama_zamani at time zone 'Europe/Istanbul')::date then return isletme.hata('baslamadan_once'); end if;
        if v_z < i.baslama_zamani then
          if v_saat <> '' then return isletme.hata('baslamadan_once'); end if;
          v_z := i.baslama_zamani; -- ayni gun, saat yazilmadi
        end if;
      end if;
      v_is := v_is || i.is_id; v_zaman := v_zaman || v_z;
    end loop;
    if cardinality(v_is) = 0 then return isletme.hata('uygun_is_yok'); end if;
    for n in 1..cardinality(v_is) loop
      select * into i from isletme.is_emirleri where ciftlik_id = p_c and is_id = v_is[n];
      if v_durum = 'Başlandı' then
        update isletme.is_emirleri set durum = v_durum, baslayanlar = array[v_sofor], baslama_zamani = v_zaman[n], son_guncelleme = now() where ciftlik_id = p_c and is_id = i.is_id;
      else
        update isletme.is_emirleri set durum = v_durum, ilerleme_yuzde = 100, tamamlayan = v_sofor, tamamlanma_zamani = v_zaman[n], son_guncelleme = now(), hava = null,
            hava_bekliyor = true where ciftlik_id = p_c and is_id = i.is_id;
      end if;
      perform isletme.is_makine_yaz(p_c, i.is_id, v_sofor, p, v_zaman[n]);
      perform isletme.kaydet(p_c, p_kisi, v_sofor, p, i.is_id, case v_durum when 'Başlandı' then 'yonetici_basla' else 'yonetici_tamamla' end, i.durum, v_durum,
        case when v_durum = 'Tamamlandı' then nullif(i.ilerleme_yuzde, 0)::text end);
      perform isletme.is_izi_tazele(p_c, i.is_id);
    end loop;
    return jsonb_build_object('ok', true, 'adet', cardinality(v_is), 'atlanan', cardinality(s.o_idler) - cardinality(v_is));
  end $$;

-- ---- yetkiler: isletme'nin yeni yazma parcalari hicbir oturuma acik degil ----
revoke all on function isletme.oturum_kisi(), isletme.hata(text), isletme.eylem_calistir(uuid, uuid, text, text, text, jsonb, boolean), isletme.oku(text, jsonb),
  isletme.kaydet(uuid, uuid, text, jsonb, text, text, text, text, text), isletme.olay_zamani(jsonb), isletme.dolu(jsonb, text), isletme.metin(jsonb, text), isletme.gun_coz(text),
  isletme.olcu_coz(jsonb), isletme.sonraki_no(text, text[], int), isletme.no_yaz(text, int, int), isletme.makine_uygun(uuid, text, boolean), isletme.planli_coz(uuid, jsonb),
  isletme.is_makine_yaz(uuid, text, text, jsonb, timestamptz), isletme.zaten_tamam(isletme.is_emirleri), isletme.e_basla(uuid, uuid, text, text, jsonb),
  isletme.e_yarim(uuid, uuid, text, text, jsonb), isletme.e_tamamla(uuid, uuid, text, text, jsonb), isletme.e_not_ekle(uuid, uuid, text, text, jsonb),
  isletme.e_geri_al(uuid, uuid, text, text, jsonb), isletme.e_konum(uuid, uuid, text, text, jsonb), isletme.aktif_urunler(), isletme.hazir_doz(jsonb, text, text),
  isletme.girdiler_coz(jsonb, jsonb, text[]), isletme.isleri_sec(uuid, jsonb), isletme.e_is_olustur(uuid, uuid, text, text, jsonb),
  isletme.e_is_guncelle(uuid, uuid, text, text, jsonb), isletme.e_is_iptal(uuid, uuid, text, text, jsonb), isletme.e_is_isaretle(uuid, uuid, text, text, jsonb),
  api.yaz(text, jsonb), api.eylem_adina(text, text, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function api.yaz(text, jsonb) to authenticated;
grant execute on function api.eylem_adina(text, text, uuid, text, jsonb) to service_role;
