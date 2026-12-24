-- Fieldmate, goc 049: makine eylemleri (docs/features/12-machinery.md). Kurallar apps-script/makineler/{Makine,EylemMakineYaz,IsMakine}.gs.
insert into isletme.eylemler (eylem, roller, servis) values ('is_makine', '{sofor}', false), ('saat_gir', '{sofor}', false), ('makine_kaydet', '{yonetici}', false),
  ('makine_foto', '{yonetici}', false), ('makine_ruhsat', '{yonetici}', true), ('makine_kilavuz', '{yonetici}', true), ('servis_kaydet', '{yonetici}', false),
  ('saat_ekle', '{yonetici}', false), ('saat_gecersiz', '{yonetici}', false), ('bakim_plani_kaydet', '{yonetici}', false),
  ('bakim_kaydi_ekle', '{sofor,yonetici}', false), ('bakim_kaydi_gecersiz', '{yonetici}', false);

-- ---- ortak parcalar ----
-- Binlik nokta kabul edilmez: "1.250" yanlislikla 1,25 saat olmasin. Gecersizse null.
create function isletme.saat_coz(p text) returns numeric
  language sql immutable set search_path = pg_catalog, pg_temp
  as $$ select case when btrim(coalesce(p, '')) ~ '^\d{1,6}([.,]\d)?$' then replace(btrim(p), ',', '.')::numeric end $$;
-- Gunde 24 saatten fazla artis onay ister. Donus: hata kodu ya da null.
create function isletme.saat_kontrol(p_yeni numeric, p_son_saat float8, p_son_zaman timestamptz, p_an timestamptz, p_emin boolean) returns text
  language sql immutable set search_path = pg_catalog, pg_temp
  as $$ select case when p_son_zaman is null then null when p_yeni < p_son_saat then 'saat_kucuk'
          when p_emin is not true and p_yeni - p_son_saat > 24 * greatest(1, ceil(extract(epoch from p_an - p_son_zaman) / 86400)) then 'saat_sicrama' end $$;
create function isletme.okuma_ekle(p_c uuid, p_makine text, p_saat numeric, p_giren text, p_kaynak text, p_zaman timestamptz, p_kayit text default null) returns text
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_id text;
  begin
    v_id := isletme.no_yaz('O', isletme.sonraki_no('O', array(select okuma_id from isletme.saat_okumalari where ciftlik_id = p_c), 5), 5);
    insert into isletme.saat_okumalari (ciftlik_id, okuma_id, sira, zaman, makine_id, saat, giren, kaynak, kayit_id)
      values (p_c, v_id, (select coalesce(max(sira), -1) + 1 from isletme.saat_okumalari where ciftlik_id = p_c), p_zaman, p_makine, p_saat, p_giren, p_kaynak, p_kayit);
    return v_id;
  end $$;
create function isletme.telefon_gecerli(p text) returns boolean
  language sql immutable set search_path = pg_catalog, pg_temp as $$ select p ~ '^[0-9 +()-]{7,20}$' $$;
-- fotoGecerli_: kucuk bir veri adresi.
create function isletme.foto_gecerli(v jsonb) returns boolean
  language sql immutable set search_path = pg_catalog, pg_temp
  as $$ select coalesce(jsonb_typeof(v) = 'string' and length(v #>> '{}') <= 40000 and v #>> '{}' ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$', false) $$;

-- ---- sofor ----
create function isletme.e_is_makine(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_t text := coalesce(p ->> 'traktor_id', ''); v_e text := coalesce(p ->> 'ekipman_id', '');
  begin
    if not exists (select 1 from isletme.is_emirleri where ciftlik_id = p_c and is_id = p ->> 'is_id') then return isletme.hata('is_bulunamadi'); end if;
    if (v_t = '' and v_e = '') or (v_t <> '' and not isletme.makine_uygun(p_c, v_t, true)) or (v_e <> '' and not isletme.makine_uygun(p_c, v_e, false)) then
      return isletme.hata('makine_gecersiz');
    end if;
    perform isletme.is_makine_yaz(p_c, p ->> 'is_id', p_ad, p, isletme.olay_zamani(p));
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, p ->> 'is_id', 'is_makine', '', '', concat_ws(' + ', nullif(v_t, ''), nullif(v_e, '')));
    return '{"ok": true}';
  end $$;
-- Cevrimdisi okuma dokunulan ani tasir ama son okumadan geriye dusmez.
create function isletme.e_saat_gir(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare m record; s record; v_saat numeric; v_an timestamptz; v_hata text;
  begin
    select * into m from isletme.makineler where ciftlik_id = p_c and makine_id = p ->> 'makine_id' and aktif and durum <> 'Satıldı';
    if m.makine_id is null then return isletme.hata('makine_bulunamadi'); end if;
    if m.sayac <> 'saat' then return isletme.hata('sayac_yok'); end if;
    v_saat := isletme.saat_coz(p ->> 'saat');
    if v_saat is null then return isletme.hata('saat_gecersiz'); end if;
    select * into s from isletme.son_okumalar(p_c) where makine_id = m.makine_id;
    v_an := greatest(isletme.olay_zamani(p), s.zaman);
    v_hata := isletme.saat_kontrol(v_saat, s.saat, s.zaman, v_an, p -> 'emin' = 'true');
    if v_hata is not null then return isletme.hata(v_hata); end if;
    perform isletme.okuma_ekle(p_c, m.makine_id, v_saat, p_ad, 'soru', v_an);
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, m.makine_id, 'saat_gir', '', '', trim_scale(v_saat)::text);
    return '{"ok": true}';
  end $$;

-- ---- yonetici: makine ve servis ----
create function isletme.e_makine_kaydet(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_id text := coalesce(p ->> 'makine_id', ''); v_yeni boolean; m isletme.makineler; k text; v text; v_ilk numeric; v_bu_yil int := extract(year from isletme.bugun());
  begin
    v_yeni := v_id = '';
    if not v_yeni then
      select * into m from isletme.makineler where ciftlik_id = p_c and makine_id = v_id;
      if m.makine_id is null then return isletme.hata('makine_bulunamadi'); end if;
    end if;
    m.ciftlik_id := p_c; m.ad := isletme.metin(p, 'ad');
    if m.ad = '' then return isletme.hata('ad_gerekli'); end if;
    if length(m.ad) > 80 then return isletme.hata('ad_gecersiz'); end if;
    if exists (select 1 from isletme.makineler x where x.ciftlik_id = p_c and x.makine_id <> v_id and isletme.ad_anahtari(x.ad) = isletme.ad_anahtari(m.ad)) then return isletme.hata('ad_mevcut'); end if;
    m.tur := isletme.metin(p, 'tur');
    if m.tur not in ('Traktör', 'Römork', 'Ekipman') then return isletme.hata('tur_gecersiz'); end if;
    m.sayac := coalesce(nullif(isletme.metin(p, 'sayac'), ''), case m.tur when 'Traktör' then 'saat' when 'Römork' then 'yok' else 'dekar' end);
    if m.sayac not in ('saat', 'dekar', 'yok') then return isletme.hata('sayac_gecersiz'); end if;
    m.durum := coalesce(nullif(isletme.metin(p, 'durum'), ''), 'Çalışıyor');
    if m.durum not in ('Çalışıyor', 'Arızalı', 'Serviste', 'Satıldı') then return isletme.hata('durum_gecersiz'); end if;
    m.aktif := p ->> 'aktif' is distinct from 'Hayır';
    foreach k in array array['ekipman_turu', 'marka', 'model', 'seri_no', 'plaka', 'parca_kodlari', 'ic_not'] loop
      if length(isletme.metin(p, k)) > 500 then return isletme.hata('metin_uzun'); end if;
    end loop;
    m.ekipman_turu := case when m.tur = 'Ekipman' then isletme.metin(p, 'ekipman_turu') else '' end;
    m.marka := isletme.metin(p, 'marka'); m.model := isletme.metin(p, 'model'); m.seri_no := isletme.metin(p, 'seri_no'); m.plaka := isletme.metin(p, 'plaka');
    m.parca_kodlari := isletme.metin(p, 'parca_kodlari'); m.ic_not := isletme.metin(p, 'ic_not');
    foreach k in array array['model_yili', 'satin_alma_yili'] loop
      v := isletme.metin(p, k);
      if v <> '' and (v !~ '^\d{4}$' or v::int not between 1950 and v_bu_yil + 1) then return isletme.hata('yil_gecersiz'); end if;
    end loop;
    m.model_yili := nullif(isletme.metin(p, 'model_yili'), '')::int; m.satin_alma_yili := nullif(isletme.metin(p, 'satin_alma_yili'), '')::int;
    foreach k in array array['sigorta_bitis', 'garanti_bitis', 'muayene_bitis'] loop
      if isletme.metin(p, k) <> '' and isletme.gun_coz(isletme.metin(p, k)) is null then return isletme.hata('tarih_gecersiz'); end if;
    end loop;
    m.sigorta_bitis := isletme.gun_coz(isletme.metin(p, 'sigorta_bitis')); m.garanti_bitis := isletme.gun_coz(isletme.metin(p, 'garanti_bitis'));
    m.muayene_bitis := isletme.gun_coz(isletme.metin(p, 'muayene_bitis'));
    m.servis_id := nullif(isletme.metin(p, 'servis_id'), '');
    if m.servis_id is not null and not exists (select 1 from isletme.servisler where ciftlik_id = p_c and servis_id = m.servis_id) then return isletme.hata('servis_gecersiz'); end if;
    -- Drive paylasim baglantisi ya da ciplak dosya kimligi.
    v := isletme.metin(p, 'kitapcik');
    m.kitapcik_dosya_id := coalesce(substring(v from '/d/([-\w]{20,})'), substring(v from '[?&]id=([-\w]{20,})'), substring(v from '^([-\w]{20,})$'), '');
    if v <> '' and m.kitapcik_dosya_id = '' then return isletme.hata('kitapcik_gecersiz'); end if;

    if v_yeni then
      if m.sayac = 'saat' and isletme.metin(p, 'ilk_saat') <> '' then
        v_ilk := isletme.saat_coz(p ->> 'ilk_saat');
        if v_ilk is null then return isletme.hata('saat_gecersiz'); end if;
      end if;
      m.makine_id := isletme.no_yaz('M', isletme.sonraki_no('M', array(select makine_id from isletme.makineler where ciftlik_id = p_c), 3), 3);
      m.sira := (select coalesce(max(sira), -1) + 1 from isletme.makineler where ciftlik_id = p_c);
      m.foto := ''; m.ruhsat_dosya_id := '';
      insert into isletme.makineler select m.*;
      if v_ilk is not null then perform isletme.okuma_ekle(p_c, m.makine_id, v_ilk, p_ad, 'elle', now()); end if;
    else
      update isletme.makineler set (ad, tur, sayac, durum, aktif, ekipman_turu, marka, model, seri_no, plaka, parca_kodlari, ic_not, model_yili, satin_alma_yili,
          sigorta_bitis, garanti_bitis, muayene_bitis, servis_id, kitapcik_dosya_id)
        = (m.ad, m.tur, m.sayac, m.durum, m.aktif, m.ekipman_turu, m.marka, m.model, m.seri_no, m.plaka, m.parca_kodlari, m.ic_not, m.model_yili, m.satin_alma_yili,
          m.sigorta_bitis, m.garanti_bitis, m.muayene_bitis, m.servis_id, m.kitapcik_dosya_id) where ciftlik_id = p_c and makine_id = v_id;
    end if;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, m.makine_id, case when v_yeni then 'makine_ekle' else 'makine_guncelle' end, '', '', m.ad);
    return jsonb_build_object('ok', true, 'makine_id', m.makine_id);
  end $$;

create function isletme.e_makine_foto(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  begin
    if p -> 'foto' is distinct from '""' and not isletme.foto_gecerli(p -> 'foto') then return isletme.hata('foto_gecersiz'); end if;
    update isletme.makineler set foto = p ->> 'foto' where ciftlik_id = p_c and makine_id = p ->> 'makine_id';
    if not found then return isletme.hata('makine_bulunamadi'); end if;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, p ->> 'makine_id', 'makine_foto', '', '', case when p ->> 'foto' = '' then 'kaldirildi' else 'eklendi' end);
    return '{"ok": true}';
  end $$;
-- dosya_id bossa baglanti kalkar; Drive'daki dosya kalir. Dosya denetimi Apps Script'te.
create function isletme.e_makine_ruhsat(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  begin
    update isletme.makineler set ruhsat_dosya_id = coalesce(p ->> 'dosya_id', '') where ciftlik_id = p_c and makine_id = p ->> 'makine_id';
    if not found then return isletme.hata('makine_bulunamadi'); end if;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, p ->> 'makine_id', 'makine_ruhsat', '', '', case when coalesce(p ->> 'dosya_id', '') = '' then 'kaldirildi' else 'eklendi' end);
    return '{"ok": true}';
  end $$;
create function isletme.e_makine_kilavuz(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_m text := p ->> 'makine_id'; v_dosya text := coalesce(p ->> 'dosya_id', '');
  begin
    if not exists (select 1 from isletme.makineler where ciftlik_id = p_c and makine_id = v_m) then return isletme.hata('makine_bulunamadi'); end if;
    if v_dosya = '' then
      update isletme.makine_belgeleri set aktif = false where ciftlik_id = p_c and belge_id = p ->> 'belge_id' and makine_id = v_m;
      if not found then return isletme.hata('belge_bulunamadi'); end if;
    else
      insert into isletme.makine_belgeleri (ciftlik_id, belge_id, sira, makine_id, ad, dosya_id)
        select p_c, isletme.no_yaz('B', isletme.sonraki_no('B', array_agg(belge_id), 4), 4), coalesce(max(sira), -1) + 1, v_m,
            coalesce(nullif(left(regexp_replace(isletme.metin(p, 'dosya_adi'), '\.(pdf|jpe?g|png|heic)$', '', 'i'), 80), ''), 'Kılavuz'), v_dosya
          from isletme.makine_belgeleri where ciftlik_id = p_c;
    end if;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, v_m, 'makine_kilavuz', '', '', case when v_dosya = '' then 'kaldirildi' else 'eklendi' end);
    return '{"ok": true}';
  end $$;

create function isletme.e_servis_kaydet(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_id text := coalesce(p ->> 'servis_id', ''); v_yeni boolean; v_ad text := isletme.metin(p, 'ad'); v_tel text := isletme.metin(p, 'telefon'); v_kisiler jsonb := '[]';
    k jsonb; a text; t text; r text;
  begin
    v_yeni := v_id = '';
    if not v_yeni and not exists (select 1 from isletme.servisler where ciftlik_id = p_c and servis_id = v_id) then return isletme.hata('servis_bulunamadi'); end if;
    if v_ad = '' then return isletme.hata('ad_gerekli'); end if;
    if length(v_ad) > 80 then return isletme.hata('ad_gecersiz'); end if;
    if exists (select 1 from isletme.servisler x where x.ciftlik_id = p_c and x.servis_id <> v_id and isletme.ad_anahtari(x.ad) = isletme.ad_anahtari(v_ad)) then return isletme.hata('ad_mevcut'); end if;
    if isletme.metin(p, 'tur') not in ('Bayi servisi', 'Usta', 'Lastikçi', 'Diğer') then return isletme.hata('tur_gecersiz'); end if;
    if v_tel <> '' and not isletme.telefon_gecerli(v_tel) then return isletme.hata('telefon_gecersiz'); end if;
    if length(isletme.metin(p, 'not')) > 500 then return isletme.hata('metin_uzun'); end if;
    if jsonb_typeof(p -> 'kisiler') = 'array' then
      if jsonb_array_length(p -> 'kisiler') > 10 then return isletme.hata('cok_kisi'); end if;
      for k in select * from jsonb_array_elements(p -> 'kisiler') loop
        a := left(btrim(regexp_replace(coalesce(k ->> 'ad', ''), '[|\r\n]+', ' ', 'g')), 80);
        t := left(btrim(regexp_replace(coalesce(k ->> 'telefon', ''), '[|\r\n]+', ' ', 'g')), 20);
        r := left(btrim(regexp_replace(coalesce(k ->> 'rol', ''), '[|\r\n]+', ' ', 'g')), 40);
        continue when a = '' and t = '' and r = '';
        if a = '' then return isletme.hata('ad_gerekli'); end if;
        if t <> '' and not isletme.telefon_gecerli(t) then return isletme.hata('telefon_gecersiz'); end if;
        v_kisiler := v_kisiler || jsonb_build_object('ad', a, 'telefon', t, 'rol', r);
      end loop;
    end if;
    if v_yeni then v_id := isletme.no_yaz('S', isletme.sonraki_no('S', array(select servis_id from isletme.servisler where ciftlik_id = p_c), 3), 3); end if;
    insert into isletme.servisler (ciftlik_id, servis_id, sira, ad, tur, telefon, sofor_gorebilir, not_metni, kisiler)
      values (p_c, v_id, (select coalesce(max(sira), -1) + 1 from isletme.servisler where ciftlik_id = p_c), v_ad, isletme.metin(p, 'tur'), v_tel,
        coalesce(p ->> 'sofor_gorebilir' = 'Evet', false), isletme.metin(p, 'not'), v_kisiler)
      on conflict (ciftlik_id, servis_id) do update set ad = excluded.ad, tur = excluded.tur, telefon = excluded.telefon, sofor_gorebilir = excluded.sofor_gorebilir,
        not_metni = excluded.not_metni, kisiler = excluded.kisiler;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, v_id, case when v_yeni then 'servis_ekle' else 'servis_guncelle' end, '', '', v_ad);
    return jsonb_build_object('ok', true, 'servis_id', v_id);
  end $$;

-- ---- yonetici: saat okumalari ----
create function isletme.e_saat_ekle(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare m record; s record; v_saat numeric; v_hata text; v_id text;
  begin
    select * into m from isletme.makineler where ciftlik_id = p_c and makine_id = p ->> 'makine_id';
    if m.makine_id is null then return isletme.hata('makine_bulunamadi'); end if;
    if m.sayac <> 'saat' then return isletme.hata('sayac_yok'); end if;
    v_saat := isletme.saat_coz(p ->> 'saat');
    if v_saat is null then return isletme.hata('saat_gecersiz'); end if;
    select * into s from isletme.son_okumalar(p_c) where makine_id = m.makine_id;
    v_hata := isletme.saat_kontrol(v_saat, s.saat, s.zaman, now(), p -> 'emin' = 'true');
    if v_hata is not null then return isletme.hata(v_hata); end if;
    v_id := isletme.okuma_ekle(p_c, m.makine_id, v_saat, p_ad, 'elle', now());
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, m.makine_id, 'saat_ekle', '', '', trim_scale(v_saat)::text);
    return jsonb_build_object('ok', true, 'okuma_id', v_id);
  end $$;
create function isletme.e_saat_gecersiz(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_m text;
  begin
    update isletme.saat_okumalari set gecersiz = true where ciftlik_id = p_c and okuma_id = p ->> 'okuma_id' returning makine_id into v_m;
    if v_m is null then return isletme.hata('okuma_bulunamadi'); end if;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, v_m, 'saat_gecersiz', '', '', p ->> 'okuma_id');
    return '{"ok": true}';
  end $$;

-- ---- bakim planlari ve kayitlari ----
create function isletme.e_bakim_plani_kaydet(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare e isletme.bakim_planlari; v_id text := coalesce(p ->> 'plan_id', ''); v_yeni boolean; v_m text; v_sayac text; k text; v_ad text; v_kaynak text; q jsonb;
  begin
    v_yeni := v_id = '';
    if not v_yeni then select * into e from isletme.bakim_planlari where ciftlik_id = p_c and plan_id = v_id; end if;
    if e.plan_id is null and (not v_yeni or p -> 'onayla' = 'true') then return isletme.hata('plan_bulunamadi'); end if;
    if p -> 'onayla' = 'true' then
      update isletme.bakim_planlari set onayli = true where ciftlik_id = p_c and plan_id = v_id;
      perform isletme.kaydet(p_c, p_kisi, p_ad, p, v_id, 'plan_onayla', '', '', e.bakim_adi);
      return jsonb_build_object('ok', true, 'plan_id', v_id);
    end if;
    v_m := case when v_yeni then p ->> 'makine_id' else e.makine_id end;
    if not v_yeni and coalesce(p ->> 'makine_id', '') not in ('', v_m) then return isletme.hata('makine_degisemez'); end if;
    select sayac into v_sayac from isletme.makineler where ciftlik_id = p_c and makine_id = v_m;
    if v_sayac is null then return isletme.hata('makine_bulunamadi'); end if;
    -- Duzenlemede gonderilmeyen onay, aktiflik ve kaynak korunur.
    q := case when v_yeni then p else jsonb_build_object('onayli', isletme.z_evet(e.onayli), 'aktif', isletme.z_evet(e.aktif), 'kaynak', e.kaynak) || p end;
    v_ad := isletme.metin(q, 'bakim_adi');
    if v_ad = '' then return isletme.hata('ad_gerekli'); end if;
    if length(v_ad) > 120 then return isletme.hata('metin_uzun'); end if;
    foreach k in array array['aralik_saat', 'aralik_dekar', 'aralik_ay', 'ilk_saat'] loop
      if isletme.metin(q, k) <> '' and isletme.metin(q, k) !~ '^[1-9]\d{0,5}$' then return isletme.hata('aralik_gecersiz'); end if;
    end loop;
    if v_sayac <> 'saat' and isletme.metin(q, 'aralik_saat') || isletme.metin(q, 'ilk_saat') <> '' then return isletme.hata('aralik_gecersiz'); end if;
    if v_sayac <> 'dekar' and isletme.metin(q, 'aralik_dekar') <> '' then return isletme.hata('aralik_gecersiz'); end if;
    if isletme.metin(q, 'aralik_saat') || isletme.metin(q, 'aralik_dekar') || isletme.metin(q, 'aralik_ay') = '' then return isletme.hata('aralik_gerekli'); end if;
    v_kaynak := isletme.metin(q, 'kaynak');
    if length(v_kaynak) > 80 then return isletme.hata('metin_uzun'); end if;
    if v_yeni then v_id := isletme.no_yaz('P', isletme.sonraki_no('P', array(select plan_id from isletme.bakim_planlari where ciftlik_id = p_c), 4), 4); end if;
    insert into isletme.bakim_planlari (ciftlik_id, plan_id, sira, makine_id, bakim_adi, aralik_saat, aralik_dekar, aralik_ay, ilk_saat, kaynak, onayli, aktif)
      values (p_c, v_id, (select coalesce(max(sira), -1) + 1 from isletme.bakim_planlari where ciftlik_id = p_c), v_m, v_ad, nullif(isletme.metin(q, 'aralik_saat'), '')::int,
        nullif(isletme.metin(q, 'aralik_dekar'), '')::int, nullif(isletme.metin(q, 'aralik_ay'), '')::int, nullif(isletme.metin(q, 'ilk_saat'), '')::int,
        coalesce(nullif(v_kaynak, ''), 'elle'), q ->> 'onayli' is distinct from 'Hayır', q ->> 'aktif' is distinct from 'Hayır')
      on conflict (ciftlik_id, plan_id) do update set bakim_adi = excluded.bakim_adi, aralik_saat = excluded.aralik_saat, aralik_dekar = excluded.aralik_dekar,
        aralik_ay = excluded.aralik_ay, ilk_saat = excluded.ilk_saat, kaynak = excluded.kaynak, onayli = excluded.onayli, aktif = excluded.aktif;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, v_id, case when v_yeni then 'plan_ekle' else 'plan_guncelle' end, '', '', v_ad);
    return jsonb_build_object('ok', true, 'plan_id', v_id);
  end $$;

-- Kayittaki saat, son okumadan yeni tarihli ve buyukse okumaya donusur. Sicrama onayi her sey yazilmadan once istenir.
create function isletme.e_bakim_kaydi_ekle(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare m record; s record; v_gun date := isletme.gun_coz(isletme.metin(p, 'tarih')); v_saat numeric; v_planlar text[] := '{}'; v_yapilan text := isletme.metin(p, 'yapilanlar');
    v_yapan text := coalesce(nullif(isletme.metin(p, 'yapan'), ''), 'Servis'); v_an timestamptz; v_hata text; v_id text;
  begin
    select * into m from isletme.makineler where ciftlik_id = p_c and makine_id = p ->> 'makine_id';
    if m.makine_id is null then return isletme.hata('makine_bulunamadi'); end if;
    if v_gun is null or v_gun > isletme.bugun() then return isletme.hata('tarih_gecersiz'); end if;
    if isletme.metin(p, 'saat') <> '' then
      v_saat := isletme.saat_coz(p ->> 'saat');
      if v_saat is null or m.sayac <> 'saat' then return isletme.hata('saat_gecersiz'); end if;
    end if;
    if jsonb_typeof(p -> 'plan_idler') = 'array' then v_planlar := array(select x from jsonb_array_elements_text(p -> 'plan_idler') with ordinality e (x, n) order by n); end if;
    if exists (select 1 from unnest(v_planlar) x where not exists (select 1 from isletme.bakim_planlari b where b.ciftlik_id = p_c and b.makine_id = m.makine_id and b.onayli and b.plan_id = x)) then
      return isletme.hata('plan_gecersiz');
    end if;
    if length(v_yapilan) > 500 or length(isletme.metin(p, 'not')) > 500 then return isletme.hata('metin_uzun'); end if;
    if cardinality(v_planlar) = 0 and v_yapilan = '' then return isletme.hata('icerik_gerekli'); end if;
    if v_yapan not in ('Servis', 'Kendimiz') then return isletme.hata('yapan_gecersiz'); end if;
    if v_saat is not null then
      select * into s from isletme.son_okumalar(p_c) where makine_id = m.makine_id;
      if s.zaman is null or (v_saat > s.saat and v_gun >= (s.zaman at time zone 'Europe/Istanbul')::date) then
        v_an := greatest(least((v_gun + time '12:00') at time zone 'Europe/Istanbul', now()), s.zaman);
        v_hata := isletme.saat_kontrol(v_saat, s.saat, s.zaman, v_an, p -> 'emin' = 'true');
        if v_hata is not null then return isletme.hata(v_hata); end if;
      end if;
    end if;
    v_id := isletme.no_yaz('B', isletme.sonraki_no('B', array(select kayit_id from isletme.bakim_kayitlari where ciftlik_id = p_c), 4), 4);
    insert into isletme.bakim_kayitlari (ciftlik_id, kayit_id, sira, makine_id, tarih, saat, plan_idler, yapilanlar, yapan, giren, not_metni)
      values (p_c, v_id, (select coalesce(max(sira), -1) + 1 from isletme.bakim_kayitlari where ciftlik_id = p_c), m.makine_id, v_gun, v_saat, v_planlar, v_yapilan, v_yapan, p_ad, isletme.metin(p, 'not'));
    if v_an is not null then perform isletme.okuma_ekle(p_c, m.makine_id, v_saat, p_ad, 'bakim', v_an, v_id); end if;
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, m.makine_id, 'bakim_kaydi_ekle', '', '', v_id);
    return jsonb_build_object('ok', true, 'kayit_id', v_id);
  end $$;
create function isletme.e_bakim_kaydi_gecersiz(p_c uuid, p_kisi uuid, p_rol text, p_ad text, p jsonb) returns jsonb
  language plpgsql set search_path = isletme, pg_temp
  as $$
  declare v_m text;
  begin
    update isletme.bakim_kayitlari set gecersiz = true where ciftlik_id = p_c and kayit_id = p ->> 'kayit_id' returning makine_id into v_m;
    if v_m is null then return isletme.hata('kayit_bulunamadi'); end if;
    update isletme.saat_okumalari set gecersiz = true where ciftlik_id = p_c and kayit_id = p ->> 'kayit_id';
    perform isletme.kaydet(p_c, p_kisi, p_ad, p, v_m, 'bakim_kaydi_gecersiz', '', '', p ->> 'kayit_id');
    return '{"ok": true}';
  end $$;

revoke all on function isletme.saat_coz(text), isletme.saat_kontrol(numeric, float8, timestamptz, timestamptz, boolean),
  isletme.okuma_ekle(uuid, text, numeric, text, text, timestamptz, text), isletme.telefon_gecerli(text), isletme.foto_gecerli(jsonb),
  isletme.e_is_makine(uuid, uuid, text, text, jsonb), isletme.e_saat_gir(uuid, uuid, text, text, jsonb), isletme.e_makine_kaydet(uuid, uuid, text, text, jsonb),
  isletme.e_makine_foto(uuid, uuid, text, text, jsonb), isletme.e_makine_ruhsat(uuid, uuid, text, text, jsonb), isletme.e_makine_kilavuz(uuid, uuid, text, text, jsonb),
  isletme.e_servis_kaydet(uuid, uuid, text, text, jsonb), isletme.e_saat_ekle(uuid, uuid, text, text, jsonb), isletme.e_saat_gecersiz(uuid, uuid, text, text, jsonb),
  isletme.e_bakim_plani_kaydet(uuid, uuid, text, text, jsonb), isletme.e_bakim_kaydi_ekle(uuid, uuid, text, text, jsonb), isletme.e_bakim_kaydi_gecersiz(uuid, uuid, text, text, jsonb)
  from public, anon, authenticated;
