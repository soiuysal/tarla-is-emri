-- Fieldmate isletme okuma kopyasi, gocu 036: yonetici okumalari api.makine_listesi, api.bakim_ozet, api.is_secenekleri,
-- api.tarla_isleri. Kaynak kurallar Apps Script'te: makineler/EylemMakineOku.gs, makineler/BakimDurumu.gs,
-- isler/EylemIsOlustur.gs, isler/EylemTarlaIsleri.gs. Ayni veride ayni yaniti vermeli (esitlik testi).
-- Hepsi security invoker (RLS gecerli) ve yalniz yonetici; digerleri 'yetkisiz' alir. kopya_guncel yalniz okunan sekmelere bakar.

-- Yonetici okuma anahtari (Ayarlar; yoksa ya da bossa 'sheet').
create function isletme.yonetici_kaynagi(p_c uuid) returns jsonb
  language sql stable set search_path = isletme, pg_temp
  as $$
    select case when isletme.js_dogru(isletme.ayar(p_c, 'yonetici_okuma_kaynagi'))
                then isletme.ayar(p_c, 'yonetici_okuma_kaynagi') else '"sheet"' end
  $$;

-- Aktif sofor adlari, Sheet sirasiyla (aktifSoforAdlari_). security definer: yonetici baskalarinin kisiler satirini
-- RLS yuzunden goremez. Is planlayamayan oturuma bos liste.
create function isletme.aktif_sofor_adlari(p_ciftlik uuid) returns jsonb
  language sql stable security definer set search_path = isletme, pg_temp
  as $$
    select case when isletme.izin_kapsami(p_ciftlik, 'isler.plan', 'okur') = 'hepsi' then
      (select coalesce(jsonb_agg(k.ad order by u.sira nulls last, k.ad collate "C"), '[]')
         from isletme.uyelikler u join isletme.kisiler k on k.kisi_id = u.kisi_id
        where u.ciftlik_id = p_ciftlik and u.rol = 'sofor' and u.aktif and k.ad <> '')
      else '[]' end
  $$;

-- eylemMakineListesi_ (foto haric: fotograf kopyaya girmez).
create function api.makine_listesi(p_ciftlik uuid default null) returns jsonb
  language plpgsql stable security invoker set search_path = isletme, pg_temp
  as $$
  declare
    k record; v_makineler jsonb; v_servisler jsonb; v_yaklasanlar jsonb; v_yeni_turler jsonb;
    -- EKIPMAN_TURU_ONERILERI (apps-script/veri/Sabitler.gs) ile ayni.
    v_turler constant jsonb := '["Pulluk", "Diskaro", "Kültivatör", "Mibzer", "İlaçlama makinesi", "Gübre serpme", "Tırmık", "Balya makinesi"]';
  begin
    select * into k from isletme.cagiran(p_ciftlik);
    if k.o_hata is not null then return jsonb_build_object('ok', false, 'hata', k.o_hata); end if;
    if k.o_rol <> 'yonetici' then return jsonb_build_object('ok', false, 'hata', 'yetkisiz'); end if;

    select coalesce(jsonb_agg(jsonb_build_object(
             'makine_id', m.veri -> 'makine_id', 'ad', isletme.hucre(m.veri, 'ad'), 'tur', isletme.hucre(m.veri, 'tur'),
             'ekipman_turu', isletme.hucre(m.veri, 'ekipman_turu'), 'marka', isletme.hucre(m.veri, 'marka'),
             'model', isletme.hucre(m.veri, 'model'), 'durum', isletme.hucre(m.veri, 'durum'), 'sayac', isletme.hucre(m.veri, 'sayac'),
             'son_saat', s.veri -> 'son_saat', 'son_saat_tarihi', isletme.hucre(s.veri, 'son_saat_tarihi'),
             'tahmini_saat', s.veri -> 'tahmini_saat', 'aktif', isletme.hucre(m.veri, 'aktif'))
             order by isletme.ayna_sira(m.veri) nulls last, m.anahtar), '[]')
      into v_makineler
      from isletme.ayna_makineler m
      left join isletme.ayna_makine_saatleri s on s.ciftlik_id = m.ciftlik_id and s.anahtar = m.anahtar
     where m.ciftlik_id = k.o_ciftlik and isletme.js_dogru(m.veri -> 'makine_id');

    -- Onerilerde olmayan turler, ilk gorulduklari makine sirasiyla ve birer kez.
    select coalesce(jsonb_agg(t.tur order by t.ilk), '[]') into v_yeni_turler from (
      select e.m -> 'ekipman_turu' as tur, min(e.n) as ilk
        from jsonb_array_elements(v_makineler) with ordinality e (m, n)
       where isletme.js_dogru(e.m -> 'ekipman_turu') and not v_turler @> jsonb_build_array(e.m -> 'ekipman_turu')
       group by 1) t;

    select coalesce(jsonb_agg(jsonb_build_object(
             'servis_id', s.veri -> 'servis_id', 'ad', isletme.hucre(s.veri, 'ad'), 'tur', isletme.hucre(s.veri, 'tur'),
             'telefon', isletme.hucre(s.veri, 'telefon'), 'sofor_gorebilir', isletme.hucre(s.veri, 'sofor_gorebilir'),
             'not', isletme.hucre(s.veri, 'not'), 'kisiler', coalesce(s.veri -> 'kisiler', '[]'))
             order by isletme.ayna_sira(s.veri) nulls last, s.anahtar), '[]')
      into v_servisler from isletme.ayna_servisler s
     where s.ciftlik_id = k.o_ciftlik and isletme.js_dogru(s.veri -> 'servis_id');

    select coalesce(jsonb_agg(jsonb_build_object(
             'anlatim', isletme.js_dogru(b.veri -> 'anlatim'), 'makine_id', b.veri -> 'makine_id', 'tur', b.veri -> 'tur',
             'plan_id', isletme.hucre(b.veri, 'plan_id'), 'ad', isletme.hucre(b.veri, 'ad'), 'durum', b.veri -> 'durum',
             'kalan_saat', b.veri -> 'kalan_saat', 'kalan_gun', b.veri -> 'kalan_gun', 'kalan_dekar', b.veri -> 'kalan_dekar',
             'aralik_saat', isletme.hucre(b.veri, 'aralik_saat'), 'aralik_ay', isletme.hucre(b.veri, 'aralik_ay'),
             'aralik_dekar', isletme.hucre(b.veri, 'aralik_dekar'), 'bitis', isletme.hucre(b.veri, 'bitis'))
             order by isletme.ayna_sira(b.veri) nulls last, b.anahtar), '[]')
      into v_yaklasanlar from isletme.ayna_bakim_durumlari b where b.ciftlik_id = k.o_ciftlik;

    return jsonb_build_object('ok', true, 'makineler', v_makineler, 'servisler', v_servisler,
      'ekipman_turleri', v_turler || v_yeni_turler, 'yaklasanlar', v_yaklasanlar,
      'yonetici_okuma_kaynagi', isletme.yonetici_kaynagi(k.o_ciftlik),
      'kopya_guncel', isletme.sekmeler_guncel(k.o_ciftlik, '{Makineler,Makine_Saatleri,Bakim_Durumlari,Servisler,Ayarlar}')
                      and isletme.bakim_bugun(k.o_ciftlik));
  end $$;

-- eylemBakimOzet_: zamani gelen ve yaklasan bakim sayisi.
create function api.bakim_ozet(p_ciftlik uuid default null) returns jsonb
  language plpgsql stable security invoker set search_path = isletme, pg_temp
  as $$
  declare k record;
  begin
    select * into k from isletme.cagiran(p_ciftlik);
    if k.o_hata is not null then return jsonb_build_object('ok', false, 'hata', k.o_hata); end if;
    if k.o_rol <> 'yonetici' then return jsonb_build_object('ok', false, 'hata', 'yetkisiz'); end if;
    return jsonb_build_object('ok', true,
      'sayi', (select count(*) from isletme.ayna_bakim_durumlari b
                where b.ciftlik_id = k.o_ciftlik and b.veri ->> 'durum' in ('geldi', 'yaklasiyor')),
      'yonetici_okuma_kaynagi', isletme.yonetici_kaynagi(k.o_ciftlik),
      'kopya_guncel', isletme.sekmeler_guncel(k.o_ciftlik, '{Bakim_Durumlari,Ayarlar}') and isletme.bakim_bugun(k.o_ciftlik));
  end $$;

-- eylemIsSecenekleri_. Tekrar eden is turu / girdi kopyada zaten son satirdir (AYNA_SON_KAZANIR), aktif suzgeci ondan sonra.
create function api.is_secenekleri(p_ciftlik uuid default null) returns jsonb
  language plpgsql stable security invoker set search_path = isletme, pg_temp
  as $$
  declare k record; v_turler jsonb; v_girdiler jsonb; v_makineler jsonb;
  begin
    select * into k from isletme.cagiran(p_ciftlik);
    if k.o_hata is not null then return jsonb_build_object('ok', false, 'hata', k.o_hata); end if;
    if k.o_rol <> 'yonetici' then return jsonb_build_object('ok', false, 'hata', 'yetkisiz'); end if;

    select coalesce(jsonb_agg(jsonb_build_object('is_turu', t.veri -> 'is_turu',
             'girdi_gerekir', isletme.hucre(t.veri, 'girdi_gerekir') <> '"Hayır"')
             order by isletme.ayna_sira(t.veri) nulls last, t.anahtar), '[]')
      into v_turler from isletme.ayna_is_turleri t
     where t.ciftlik_id = k.o_ciftlik and isletme.js_dogru(t.veri -> 'is_turu');

    select coalesce(jsonb_agg(jsonb_build_object('ad', g.veri -> 'girdi_adi', 'kategori', isletme.hucre(g.veri, 'kategori'),
             'birim', isletme.hucre(g.veri, 'birim'), 'doz_bugday', isletme.hucre(g.veri, 'doz_bugday'),
             'doz_aycicegi', isletme.hucre(g.veri, 'doz_aycicegi'), 'doz_kanola', isletme.hucre(g.veri, 'doz_kanola'))
             order by isletme.ayna_sira(g.veri) nulls last, g.anahtar), '[]')
      into v_girdiler from isletme.ayna_girdiler g
     where g.ciftlik_id = k.o_ciftlik and isletme.js_dogru(g.veri -> 'girdi_adi')
       and isletme.hucre(g.veri, 'aktif') <> '"Hayır"';

    -- secilebilirMakine_
    select coalesce(jsonb_agg(jsonb_build_object('makine_id', m.veri -> 'makine_id', 'ad', isletme.hucre(m.veri, 'ad'),
             'tur', isletme.hucre(m.veri, 'tur'), 'durum', isletme.hucre(m.veri, 'durum'))
             order by isletme.ayna_sira(m.veri) nulls last, m.anahtar), '[]')
      into v_makineler from isletme.ayna_makineler m
     where m.ciftlik_id = k.o_ciftlik and isletme.js_dogru(m.veri -> 'makine_id')
       and isletme.hucre(m.veri, 'aktif') <> '"Hayır"' and isletme.hucre(m.veri, 'durum') <> '"Satıldı"';

    return jsonb_build_object('ok', true, 'is_turleri', v_turler, 'girdiler', v_girdiler,
      'soforler', isletme.aktif_sofor_adlari(k.o_ciftlik), 'makineler', v_makineler,
      'yonetici_okuma_kaynagi', isletme.yonetici_kaynagi(k.o_ciftlik),
      'kopya_guncel', isletme.sekmeler_guncel(k.o_ciftlik, '{Is_Turleri,Girdiler,Soforler,Makineler,Ayarlar}'));
  end $$;

-- eylemTarlaIsleri_: tarlanin tum isleri (yoneticinin genis aralikli durum'u) ve Sheet'teki ada/parsel.
create function api.tarla_isleri(p_tarla_id text, p_ciftlik uuid default null) returns jsonb
  language plpgsql stable security invoker set search_path = isletme, pg_temp
  as $$
  declare k record; v_id text := btrim(coalesce(p_tarla_id, ''), E' \t\n\r\f\v'); v_isler jsonb; v_kadastro jsonb;
  begin
    select * into k from isletme.cagiran(p_ciftlik);
    if k.o_hata is not null then return jsonb_build_object('ok', false, 'hata', k.o_hata); end if;
    if k.o_rol <> 'yonetici' then return jsonb_build_object('ok', false, 'hata', 'yetkisiz'); end if;
    if v_id = '' then return jsonb_build_object('ok', false, 'hata', 'tarla_gerekli'); end if;

    select coalesce(jsonb_agg(e.i order by (e.i ->> 'planlanan_tarih') collate "C" desc, (e.i ->> 'is_id') collate "C" desc, e.n), '[]')
      into v_isler
      from jsonb_array_elements(isletme.durum_isleri(k.o_ciftlik, 'yonetici', k.o_ad, false, '1900-01-01', '2999-12-31',
             to_char(now() at time zone 'Europe/Istanbul', 'YYYY-MM-DD'))) with ordinality e (i, n)
     where e.i -> 'tarla_id' = to_jsonb(v_id);

    -- Satir yoksa null (bilinmeyen tarla); satir varsa bos ada/parsel '' kalir.
    select jsonb_build_object('ada', isletme.hucre(t.veri, 'ada'), 'parsel', isletme.hucre(t.veri, 'parsel'))
      into v_kadastro from isletme.ayna_tarla_kadastro t where t.ciftlik_id = k.o_ciftlik and t.anahtar = v_id;

    return jsonb_build_object('ok', true, 'isler', v_isler, 'kadastro', v_kadastro,
      'yonetici_okuma_kaynagi', isletme.yonetici_kaynagi(k.o_ciftlik),
      'kopya_guncel', isletme.sekmeler_guncel(k.o_ciftlik,
        '{Is_Emirleri,Is_Makineleri,Is_Turleri,Girdiler,Makineler,Tarlalar,Tarla_Kadastro,Ayarlar}'));
  end $$;

-- Yetkiler: yeni fonksiyonlar PUBLIC'e acik dogar, once kapatilir.
revoke all on function isletme.yonetici_kaynagi(uuid), isletme.aktif_sofor_adlari(uuid), api.makine_listesi(uuid),
  api.bakim_ozet(uuid), api.is_secenekleri(uuid), api.tarla_isleri(text, uuid) from public, anon, authenticated;
grant execute on function isletme.yonetici_kaynagi(uuid), isletme.aktif_sofor_adlari(uuid), api.makine_listesi(uuid),
  api.bakim_ozet(uuid), api.is_secenekleri(uuid), api.tarla_isleri(text, uuid) to authenticated;
