-- Fieldmate, goc 052: kalan okumalar. Uygulama (her iki rol) ve Apps Script'in arka plan isleri (servis anahtari).
-- Yanit anahtarlari Apps Script ile ayni: isler/EylemGecmis.gs, makineler/{EylemMakineOku,EylemSoforMakine}.gs, kullanicilar/SoforAyarlar.gs.
-- Sofora giden alanlar tek tek yazilidir: ic_not, alim yili, ruhsat, kitapcik, kayit notu ve gizli servis gitmez.

create function isletme.bos(v anyelement) returns jsonb -- bos hucre: ''
  language sql immutable set search_path = pg_catalog, pg_temp as $$ select coalesce(to_jsonb(v), '""') $$;
create function isletme.satirlar(p text) returns jsonb -- satirlaraBol_
  language sql immutable set search_path = pg_catalog, pg_temp
  as $$ select coalesce(jsonb_agg(btrim(s) order by n), '[]') from regexp_split_to_table(coalesce(p, ''), E'\n') with ordinality x (s, n) where btrim(s) <> '' $$;
-- Rolu uymayan ya da kimligi olmayan cagri: o_hata dolu.
create function isletme.rol_kimlik(p_rol text, out o_c uuid, out o_kisi uuid, out o_hata jsonb)
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare k record;
  begin
    select * into k from isletme.cagiran(null);
    if k.o_hata is not null then o_hata := isletme.hata(k.o_hata); return; end if;
    if p_rol is not null and k.o_rol <> p_rol then o_hata := isletme.hata('yetkisiz'); return; end if;
    if not isletme.vt_mi(k.o_ciftlik) then o_hata := isletme.hata('kayit_yeri'); return; end if;
    o_c := k.o_ciftlik; o_kisi := k.o_kisi;
  end $$;

create function api.gecmis(p_is_id text) returns jsonb
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare k record;
  begin
    select * into k from isletme.rol_kimlik('yonetici');
    if k.o_hata is not null then return k.o_hata; end if;
    if coalesce(p_is_id, '') = '' then return isletme.hata('parametre_eksik'); end if;
    return jsonb_build_object('ok', true, 'is_id', p_is_id, 'kayitlar', (select coalesce(jsonb_agg(jsonb_build_object('zaman', z_an(x.zaman), 'sofor', x.sofor, 'eylem', x.eylem,
        'onceki_durum', x.onceki_durum, 'yeni_durum', x.yeni_durum, 'deger', x.deger) order by date_trunc('second', x.zaman), x.kayit_no), '[]')
      from isletme.kayitlar x where x.ciftlik_id = k.o_c and x.konu_id = p_is_id));
  end $$;

create function api.sofor_makineler() returns jsonb
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare k record;
  begin
    select * into k from isletme.rol_kimlik('sofor');
    if k.o_hata is not null then return k.o_hata; end if;
    return (with bakim as materialized (select * from isletme.bakim_durumlari(k.o_c, isletme.bugun()) where tur <> 'garanti'),
      son as materialized (select * from isletme.son_okumalar(k.o_c))
      select jsonb_build_object('ok', true, 'makineler', coalesce(jsonb_agg(jsonb_build_object('makine_id', m.makine_id, 'ad', m.ad, 'tur', m.tur, 'ekipman_turu', m.ekipman_turu,
        'marka', m.marka, 'model', m.model, 'model_yili', isletme.bos(m.model_yili), 'seri_no', m.seri_no, 'plaka', m.plaka, 'durum', m.durum, 'sayac', m.sayac,
        'son_saat', s.saat, 'son_saat_tarihi', z_gun((s.zaman at time zone 'Europe/Istanbul')::date), 'muayene_bitis', z_gun(m.muayene_bitis), 'sigorta_bitis', z_gun(m.sigorta_bitis),
        'parca_kodlari', m.parca_kodlari, 'foto', m.foto,
        'servis', (select jsonb_build_object('ad', v.ad, 'tur', v.tur, 'telefon', v.telefon) from isletme.servisler v where v.ciftlik_id = k.o_c and v.servis_id = m.servis_id and v.sofor_gorebilir),
        'yapilacaklar', (select coalesce(jsonb_agg(jsonb_build_object('tur', b.tur, 'plan_id', b.plan_id, 'ad', b.ad, 'durum', b.durum, 'kalan_saat', b.kalan_saat, 'kalan_gun', b.kalan_gun,
            'kalan_dekar', b.kalan_dekar, 'bitis', b.bitis) order by b.sira), '[]') from bakim b where b.makine_id = m.makine_id),
        'planlar', (select coalesce(jsonb_agg(jsonb_build_object('plan_id', p.plan_id, 'bakim_adi', p.bakim_adi, 'aralik_saat', isletme.bos(p.aralik_saat), 'aralik_dekar', isletme.bos(p.aralik_dekar),
            'aralik_ay', isletme.bos(p.aralik_ay), 'ilk_saat', isletme.bos(p.ilk_saat), 'anlatim', exists (select 1 from isletme.bakim_anlatimlari a where a.ciftlik_id = k.o_c and a.plan_id = p.plan_id)) order by p.sira), '[]')
          from isletme.bakim_planlari p where p.ciftlik_id = k.o_c and p.makine_id = m.makine_id and p.onayli and p.aktif),
        'kayitlar', (select coalesce(jsonb_agg(jsonb_build_object('tarih', z_gun(y.tarih), 'saat', isletme.bos(y.saat), 'yapilanlar', y.yapilanlar, 'yapan', y.yapan, 'giren', y.giren,
            'bakimlar', (select coalesce(jsonb_agg(p.bakim_adi order by u.n), '[]') from unnest(y.plan_idler) with ordinality u (id, n)
              join isletme.bakim_planlari p on p.ciftlik_id = k.o_c and p.plan_id = u.id and p.bakim_adi <> '')) order by y.tarih desc, y.sira), '[]')
          from (select * from isletme.bakim_kayitlari z where z.ciftlik_id = k.o_c and z.makine_id = m.makine_id and not z.gecersiz order by z.tarih desc, z.sira limit 10) y)
        ) order by m.sira), '[]'))
      from isletme.makineler m left join son s on s.makine_id = m.makine_id where m.ciftlik_id = k.o_c and m.aktif and m.durum <> 'Satıldı');
  end $$;

create function api.makine_detay(p_makine_id text) returns jsonb
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare k record; m isletme.makineler;
  begin
    select * into k from isletme.rol_kimlik('yonetici');
    if k.o_hata is not null then return k.o_hata; end if;
    select * into m from isletme.makineler where ciftlik_id = k.o_c and makine_id = p_makine_id;
    if m.makine_id is null then return isletme.hata('makine_bulunamadi'); end if;
    return jsonb_build_object('ok', true,
      'makine', to_jsonb(m) - array['ciftlik_id', 'sira'] || jsonb_build_object('aktif', z_evet(m.aktif), 'model_yili', isletme.bos(m.model_yili), 'satin_alma_yili', isletme.bos(m.satin_alma_yili),
        'servis_id', coalesce(m.servis_id, ''), 'sigorta_bitis', z_gun(m.sigorta_bitis), 'garanti_bitis', z_gun(m.garanti_bitis), 'muayene_bitis', z_gun(m.muayene_bitis)),
      'okumalar', (select coalesce(jsonb_agg(jsonb_build_object('okuma_id', o.okuma_id, 'zaman', z_an(o.zaman), 'saat', o.saat, 'giren', o.giren, 'kaynak', o.kaynak, 'gecersiz', o.gecersiz)
          order by date_trunc('second', o.zaman) desc, o.sira), '[]') from isletme.saat_okumalari o where o.ciftlik_id = k.o_c and o.makine_id = m.makine_id),
      'planlar', (select coalesce(jsonb_agg(jsonb_build_object('anlatim', exists (select 1 from isletme.bakim_anlatimlari a where a.ciftlik_id = k.o_c and a.plan_id = p.plan_id), 'plan_id', p.plan_id,
          'bakim_adi', p.bakim_adi, 'aralik_saat', isletme.bos(p.aralik_saat), 'aralik_dekar', isletme.bos(p.aralik_dekar), 'aralik_ay', isletme.bos(p.aralik_ay), 'ilk_saat', isletme.bos(p.ilk_saat),
          'kaynak', p.kaynak, 'onayli', p.onayli, 'aktif', p.aktif) order by p.sira), '[]') from isletme.bakim_planlari p where p.ciftlik_id = k.o_c and p.makine_id = m.makine_id),
      'kayitlar', (select coalesce(jsonb_agg(jsonb_build_object('kayit_id', y.kayit_id, 'tarih', z_gun(y.tarih), 'saat', isletme.bos(y.saat), 'plan_idler', to_jsonb(y.plan_idler), 'yapilanlar', y.yapilanlar,
          'yapan', y.yapan, 'giren', y.giren, 'not', y.not_metni, 'gecersiz', y.gecersiz) order by y.tarih desc, y.sira), '[]') from isletme.bakim_kayitlari y where y.ciftlik_id = k.o_c and y.makine_id = m.makine_id),
      'tahmini_saat', (select s.tahmini_saat from isletme.makine_saatleri(k.o_c) s where s.makine_id = m.makine_id),
      'kilavuzlar', (select coalesce(jsonb_agg(jsonb_build_object('belge_id', b.belge_id, 'ad', b.ad, 'dosya_id', b.dosya_id) order by b.sira), '[]') from isletme.makine_belgeleri b
        where b.ciftlik_id = k.o_c and b.makine_id = m.makine_id and b.aktif));
  end $$;
create function api.makine_fotolari() returns jsonb
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare k record;
  begin
    select * into k from isletme.rol_kimlik('yonetici');
    if k.o_hata is not null then return k.o_hata; end if;
    return jsonb_build_object('ok', true, 'fotolar', (select coalesce(jsonb_object_agg(makine_id, foto), '{}') from isletme.makineler where ciftlik_id = k.o_c and foto <> ''));
  end $$;
create function api.bakim_anlatim(p_plan_id text) returns jsonb
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare k record; a isletme.bakim_anlatimlari;
  begin
    select * into k from isletme.rol_kimlik(null);
    if k.o_hata is not null then return k.o_hata; end if;
    select * into a from isletme.bakim_anlatimlari where ciftlik_id = k.o_c and plan_id = p_plan_id;
    if a.plan_id is null then return isletme.hata('anlatim_yok'); end if;
    -- Resmin yalniz basligi gider; dosya kimligi Apps Script'te kalir.
    return jsonb_build_object('ok', true, 'bakim_adi', (select bakim_adi from isletme.bakim_planlari where ciftlik_id = k.o_c and plan_id = p_plan_id), 'gerekenler', isletme.satirlar(a.gerekenler),
      'adimlar', isletme.satirlar(a.adimlar), 'dikkat', isletme.satirlar(a.dikkat), 'sayfalar', a.sayfalar,
      'resimler', (select coalesce(jsonb_agg(case when strpos(s, '|') > 0 then btrim(substr(s, strpos(s, '|') + 1)) else '' end order by n), '[]') from jsonb_array_elements_text(isletme.satirlar(a.resimler)) with ordinality x (s, n)));
  end $$;

create function api.ayarlarim() returns jsonb
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare k record;
  begin
    select * into k from isletme.rol_kimlik('sofor');
    if k.o_hata is not null then return k.o_hata; end if;
    return (select jsonb_build_object('ok', true, 'ad', p.ad, 'telefon', coalesce(b.telefon, ''), 'foto', case when isletme.foto_gecerli(to_jsonb(b.foto)) then b.foto else '' end)
      from isletme.kisiler p left join isletme.sofor_bilgileri b on b.ciftlik_id = k.o_c and b.kisi_id = p.kisi_id where p.kisi_id = k.o_kisi);
  end $$;
create function api.sofor_listesi() returns jsonb
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare k record;
  begin
    select * into k from isletme.rol_kimlik('yonetici');
    if k.o_hata is not null then return k.o_hata; end if;
    return (select jsonb_build_object('ok', true, 'soforler', coalesce(jsonb_agg(jsonb_build_object('ad', p.ad, 'telefon', coalesce(b.telefon, ''),
        'foto', case when isletme.foto_gecerli(to_jsonb(b.foto)) then b.foto else '' end, 'not', coalesce(b.not_metni, '')) order by u.sira nulls last, p.ad) filter (where u.aktif), '[]'),
        'pasifler', coalesce(jsonb_agg(p.ad order by p.ad) filter (where not u.aktif), '[]'))
      from isletme.uyelikler u join isletme.kisiler p on p.kisi_id = u.kisi_id left join isletme.sofor_bilgileri b on b.ciftlik_id = u.ciftlik_id and b.kisi_id = u.kisi_id
      where u.ciftlik_id = k.o_c and u.rol = 'sofor');
  end $$;
-- "Ayarlar ve listeler" ekrani: Sheet'te elle duzenlenenlerin tamami.
create function api.listeler() returns jsonb
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare k record;
  begin
    select * into k from isletme.rol_kimlik('yonetici');
    if k.o_hata is not null then return k.o_hata; end if;
    return jsonb_build_object('ok', true,
      'is_turleri', (select coalesce(jsonb_agg(jsonb_build_object('is_turu', t.is_turu, 'girdi_gerekir', z_evet(t.girdi_gerekir), 'kisaltma', t.kisaltma,
          'kullanimda', exists (select 1 from isletme.is_emirleri i where i.ciftlik_id = k.o_c and i.is_turu = t.is_turu)) order by t.sira), '[]') from isletme.is_turleri t where t.ciftlik_id = k.o_c),
      'is_hizlari', (select coalesce(jsonb_agg(jsonb_build_object('is_turu', is_turu, 'alt_tur', alt_tur, 'dekar_saat', dekar_saat) order by is_turu, alt_tur), '[]') from isletme.is_hizlari where ciftlik_id = k.o_c),
      'ayarlar', (select coalesce(jsonb_object_agg(anahtar, deger), '{}') from isletme.ayarlar where ciftlik_id = k.o_c and anahtar in ('yonetici_eposta', 'gun_sonu_raporu', 'eposta_bildirimi', 'yenileme_saniye',
          'yakin_esik_saat', 'yakin_esik_gun', 'yakin_esik_dekar', 'belge_hatirlatma_gun', 'saat_sor_saat', 'saat_sor_gun', 'yakin_sor_saat', 'yakin_sor_gun')),
      'tarla_ekleri', (select coalesce(jsonb_agg(jsonb_build_object('tarla_id', tarla_id, 'ad', ad, 'aktif', z_evet(aktif), 'ic_not', ic_not) order by sira), '[]') from isletme.tarlalar
        where ciftlik_id = k.o_c and (not aktif or ic_not <> '')));
  end $$;

-- Gecidin okumalari. bakim_resim ve oturum_koprusu yalniz burada: yanitlarini (Drive dosya kimligi, kisi_id) Apps Script kullanir, uygulamaya gitmez.
create or replace function isletme.oku(p_eylem text, p jsonb) returns jsonb
  language plpgsql stable set search_path = isletme, pg_temp
  as $$
  declare k record; v_id text;
  begin
    if p_eylem = 'oturum_koprusu' then -- oturumu Apps Script acar; buradan yalniz kisinin kimligi doner
      select * into k from isletme.rol_kimlik(null);
      return coalesce(k.o_hata, jsonb_build_object('ok', true, 'kisi_id', k.o_kisi));
    end if;
    if p_eylem = 'bakim_resim' then
      select * into k from isletme.rol_kimlik(null);
      if k.o_hata is not null then return k.o_hata; end if;
      if coalesce(p ->> 'no', '') ~ '^\d{1,2}$' then
        select btrim(split_part(isletme.satirlar(resimler) ->> (p ->> 'no')::int, '|', 1)) into v_id from isletme.bakim_anlatimlari where ciftlik_id = k.o_c and plan_id = p ->> 'plan_id';
      end if;
      return case when coalesce(v_id, '') = '' then isletme.hata('resim_yok') else jsonb_build_object('ok', true, 'dosya_id', v_id) end;
    end if;
    return case p_eylem
      when 'durum' then api.durum(p_tumu => coalesce(p ->> 'tumu', '') <> '', p_baslangic => p ->> 'baslangic', p_bitis => p ->> 'bitis')
      when 'tarlalar' then api.tarlalar() when 'makine_listesi' then api.makine_listesi() when 'bakim_ozet' then api.bakim_ozet()
      when 'is_secenekleri' then api.is_secenekleri() when 'tarla_isleri' then api.tarla_isleri(p ->> 'tarla_id') when 'gecmis' then api.gecmis(p ->> 'is_id')
      when 'sofor_makineler' then api.sofor_makineler() when 'makine_detay' then api.makine_detay(p ->> 'makine_id') when 'makine_fotolari' then api.makine_fotolari()
      when 'bakim_anlatim' then api.bakim_anlatim(p ->> 'plan_id') when 'ayarlarim' then api.ayarlarim() when 'sofor_listesi' then api.sofor_listesi()
      when 'listeler' then api.listeler() end;
  end $$;

-- ---- arka plan isleri (servis anahtari) ----
create function isletme.ayar_haritasi(p_c uuid) returns jsonb
  language sql stable set search_path = isletme, pg_temp as $$ select coalesce(jsonb_object_agg(anahtar, deger), '{}') from isletme.ayarlar where ciftlik_id = p_c $$;
-- Gun sonu e-postasinin verisi, Apps Script'in bekledigi satir bicimiyle (gunSonuVeriOku_).
create function api.gun_sonu_verisi(p_ciftlik_kod text, p_onceki text) returns jsonb
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare v_c uuid := (select ciftlik_id from isletme.ciftlikler where kod = p_ciftlik_kod);
  begin
    if v_c is null then return isletme.hata('ciftlik_yok'); end if;
    return jsonb_build_object('ok', true, 'ayarlar', isletme.ayar_haritasi(v_c),
      'birimler', (select coalesce(jsonb_object_agg(g.anahtar, g.veri -> 'birim'), '{}') from isletme.girdi_satirlari() g),
      'tarlalar', (select coalesce(jsonb_agg(jsonb_build_object('tarla_id', t.tarla_id, 'ad', t.ad, 'geometri', coalesce(t.geometri::text, ''), 'merkez_enlem', t.merkez_enlem, 'merkez_boylam', t.merkez_boylam) order by t.sira), '[]')
        from isletme.tarlalar t where t.ciftlik_id = v_c),
      'isler', (select coalesce(jsonb_agg(e || jsonb_build_object('tamamlanma', e ->> 'tamamlanma_zamani', 'planlanan', e ->> 'planlanan_tarih') order by n), '[]')
        from jsonb_array_elements(api.arsiv_oku(p_ciftlik_kod, 'Is_Emirleri') -> 'satirlar') with ordinality x (e, n)),
      'kayitlar', (select coalesce(jsonb_agg(jsonb_build_object('zaman', z_an(x.zaman), 'is_id', x.konu_id, 'eylem', x.eylem) order by x.kayit_no), '[]')
        from isletme.kayitlar x where x.ciftlik_id = v_c and z_an(x.zaman) > coalesce(p_onceki, '')));
  end $$;
create function api.bakim_acil(p_ciftlik_kod text) returns jsonb
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare v_c uuid := (select ciftlik_id from isletme.ciftlikler where kod = p_ciftlik_kod);
  begin
    if v_c is null then return isletme.hata('ciftlik_yok'); end if;
    return jsonb_build_object('ok', true, 'ayarlar', isletme.ayar_haritasi(v_c), 'maddeler', (select coalesce(jsonb_agg(jsonb_build_object('makine_ad', b.makine_ad, 'ad', b.ad, 'durum', b.durum,
        'kalan_saat', b.kalan_saat, 'kalan_dekar', b.kalan_dekar, 'kalan_gun', b.kalan_gun, 'anahtar', b.anahtar) order by b.sira), '[]')
      from isletme.bakim_durumlari(v_c, isletme.bugun()) b where b.durum in ('geldi', 'yaklasiyor')));
  end $$;
-- Tamamlanan islerin havasi: 24 saatte alinamazsa vazgecilir.
create function api.hava_bekleyenler(p_ciftlik_kod text) returns jsonb
  language plpgsql security definer set search_path = isletme, pg_temp
  as $$
  declare v_c uuid := (select ciftlik_id from isletme.ciftlikler where kod = p_ciftlik_kod and kayit_yeri = 'vt');
  begin
    update isletme.is_emirleri set hava_bekliyor = false where ciftlik_id = v_c and hava_bekliyor and (durum <> 'Tamamlandı' or son_guncelleme < now() - interval '24 hours');
    return jsonb_build_object('ok', true, 'isler', (select coalesce(jsonb_agg(jsonb_build_object('is_id', i.is_id, 'tamamlanma_ms', floor(extract(epoch from i.tamamlanma_zamani) * 1000)) order by i.sira), '[]')
      from (select * from isletme.is_emirleri where ciftlik_id = v_c and hava_bekliyor and tamamlanma_zamani is not null order by sira limit 50) i));
  end $$;
-- Bu arada geri alinan ya da yeniden tamamlanan isin havasi yazilmaz.
create function api.hava_yaz(p_ciftlik_kod text, p_is_id text, p_tamamlanma_ms bigint, p_hava jsonb) returns jsonb
  language plpgsql security definer set search_path = isletme, pg_temp
  as $$
  begin
    update isletme.is_emirleri i set hava = jsonb_strip_nulls(jsonb_build_object('durum', p_hava -> 'durum', 'sicaklik_c', p_hava -> 'sicaklik_c', 'ruzgar_kmh', p_hava -> 'ruzgar_kmh',
        'ruzgar_yonu', p_hava -> 'ruzgar_yonu', 'hamle_kmh', p_hava -> 'hamle_kmh', 'yagis_mm', p_hava -> 'yagis_mm', 'nem_yuzde', p_hava -> 'nem_yuzde')), hava_bekliyor = false
      from isletme.ciftlikler c where c.kod = p_ciftlik_kod and c.kayit_yeri = 'vt' and i.ciftlik_id = c.ciftlik_id and i.is_id = p_is_id and i.hava_bekliyor and i.durum = 'Tamamlandı'
       and floor(extract(epoch from i.tamamlanma_zamani) * 1000) = p_tamamlanma_ms and p_hava ->> 'durum' <> '';
    return jsonb_build_object('ok', true, 'yazildi', found);
  end $$;

revoke all on function isletme.bos(anyelement), isletme.satirlar(text), isletme.rol_kimlik(text), isletme.ayar_haritasi(uuid), isletme.oku(text, jsonb),
  api.gecmis(text), api.sofor_makineler(), api.makine_detay(text), api.makine_fotolari(), api.bakim_anlatim(text), api.ayarlarim(), api.sofor_listesi(), api.listeler(),
  api.gun_sonu_verisi(text, text), api.bakim_acil(text), api.hava_bekleyenler(text), api.hava_yaz(text, text, bigint, jsonb) from public, anon, authenticated;
grant execute on function api.gecmis(text), api.sofor_makineler(), api.makine_detay(text), api.makine_fotolari(), api.bakim_anlatim(text), api.ayarlarim(), api.sofor_listesi(), api.listeler() to authenticated;
grant execute on function api.gun_sonu_verisi(text, text), api.bakim_acil(text), api.hava_bekleyenler(text), api.hava_yaz(text, text, bigint, jsonb) to service_role;
