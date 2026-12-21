-- rapor kapisi: Durum / Nakit / Cari rakamlari yalniz defter_hareketleri ve yukumlulukler'den okunur.
-- Tum fonksiyonlar invoker (security definer degil); erisimi tablo politikalari belirler.
-- 006 borc_yaslandirma rapor_yaslandirma ile degisir (silinmez, goclar yalniz eklenir).

-- 12 sezon ayi: gerceklesen TL nakit + acik TL yukumluluklerin beklenen akisi.
-- Beklenen: vadesi belli, acik kalan; gecikmis olan bugunun ayina duser; vadesiz olanlar hicbir aya girmez.
create function rapor_nakit_aylik(p_sezon_id bigint, p_bugun date default null)
  returns table (ay date, gelen numeric, giden numeric, beklenen_gelen numeric, beklenen_giden numeric,
                 net numeric, kumulatif numeric)
  language sql stable as $$
  with p as (select coalesce(p_bugun, bugun()) as bugun),
  aylar as (
    select (date_trunc('month', z.baslangic) + make_interval(months => n))::date as ay
      from sezonlar z, generate_series(0, 11) n where z.id = p_sezon_id),
  gercek as (
    select date_trunc('month', h.tarih)::date as ay,
           sum(h.miktar) filter (where h.yon = 'giris') as gelen,
           sum(h.miktar) filter (where h.yon = 'cikis') as giden
      from defter_hareketleri h
     where h.durum = 'gerceklesen' and h.birim = 'TL' and coalesce(h.yontem, '') not in ('urunle', 'mahsup')
     group by 1),
  bekleyen as (
    select date_trunc('month', greatest(y.vade_tarihi, p.bugun))::date as ay,
           sum(y.kalan) filter (where y.yon = 'alacak') as gelen,
           sum(y.kalan) filter (where y.yon = 'borc') as giden
      from yukumlulukler y, p
     where y.birim = 'TL' and y.kalan > 0 and y.vade_tarihi is not null
     group by 1),
  t as (
    select a.ay, coalesce(g.gelen, 0) as gelen, coalesce(g.giden, 0) as giden,
           coalesce(b.gelen, 0) as bg, coalesce(b.giden, 0) as bb
      from aylar a left join gercek g on g.ay = a.ay left join bekleyen b on b.ay = a.ay)
  select t.ay, t.gelen::numeric, t.giden::numeric, t.bg::numeric, t.bb::numeric,
         (t.gelen + t.bg - t.giden - t.bb)::numeric,
         (sum(t.gelen + t.bg - t.giden - t.bb) over (order by t.ay))::numeric
    from t order by t.ay
$$;

-- Acik yukumlulukler: kisi x birim x mahsul (mahsul yalniz kg satirlarinda; TL icin null). Kisi yoksa 'Kişi seçilmemiş'.
create function rapor_cari(p_bugun date default null)
  returns table (muhatap_id bigint, muhatap_ad text, birim text, mahsul text, borc numeric, alacak numeric,
                 gecikmis_borc numeric, gecikmis_alacak numeric, en_yakin_vade date)
  language sql stable as $$
  with p as (select coalesce(p_bugun, bugun()) as bugun)
  select y.muhatap_id, coalesce(max(y.muhatap_ad), 'Kişi seçilmemiş')::text, y.birim,
         case when y.birim = 'kg' then y.mahsul end,
         coalesce(sum(y.kalan) filter (where y.yon = 'borc'), 0)::numeric,
         coalesce(sum(y.kalan) filter (where y.yon = 'alacak'), 0)::numeric,
         coalesce(sum(y.kalan) filter (where y.yon = 'borc' and y.vade_tarihi < p.bugun), 0)::numeric,
         coalesce(sum(y.kalan) filter (where y.yon = 'alacak' and y.vade_tarihi < p.bugun), 0)::numeric,
         min(y.vade_tarihi)
    from yukumlulukler y, p
   where y.kalan > 0
   group by y.muhatap_id, y.birim, case when y.birim = 'kg' then y.mahsul end
   order by coalesce(max(y.muhatap_ad), 'Kişi seçilmemiş'), case y.birim when 'TL' then 0 else 1 end,
            case when y.birim = 'kg' then y.mahsul end
$$;

-- Yaslandirma: yalniz TL, her zaman bes kova (006 borc_yaslandirma ile ayni kurallar, tum kaynaklar icin).
create function rapor_yaslandirma(p_yon text, p_bugun date default null)
  returns table (kova text, adet integer, tutar numeric)
  language sql stable as $$
  with b as (
    select y.kalan,
           case when y.vade_tarihi is null then 'vadesiz'
                when y.vade_tarihi < coalesce(p_bugun, bugun()) then 'gecikmis'
                when y.vade_tarihi - coalesce(p_bugun, bugun()) <= 14 then '0-14 gun'
                when y.vade_tarihi - coalesce(p_bugun, bugun()) <= 60 then '15-60 gun'
                else '60+ gun' end as kova
      from yukumlulukler y where y.birim = 'TL' and y.kalan > 0 and y.yon = p_yon)
  select kv.kova, count(b.kova)::integer, coalesce(sum(b.kalan), 0)::numeric
    from (values ('vadesiz', 1), ('gecikmis', 2), ('0-14 gun', 3), ('15-60 gun', 4), ('60+ gun', 5)) kv (kova, sira)
    left join b on b.kova = kv.kova
   group by kv.kova, kv.sira order by kv.sira
$$;

-- Panel satirlari: acik yukumlulukler kaynak x birim x mahsul. mahsul TL icin null.
create function rapor_panel_ozeti(p_bugun date default null)
  returns table (kaynak text, birim text, mahsul text, adet integer, kalan numeric,
                 gecikmis_adet integer, en_yakin_vade date)
  language sql stable as $$
  with p as (select coalesce(p_bugun, bugun()) as bugun)
  select y.kaynak, y.birim, case when y.birim = 'kg' then y.mahsul end, count(*)::integer, sum(y.kalan)::numeric,
         (count(*) filter (where y.vade_tarihi < p.bugun))::integer, min(y.vade_tarihi)
    from yukumlulukler y, p
   where y.kalan > 0
   group by y.kaynak, y.birim, case when y.birim = 'kg' then y.mahsul end
   order by y.kaynak, case y.birim when 'TL' then 0 else 1 end, case when y.birim = 'kg' then y.mahsul end
$$;

revoke all on function rapor_nakit_aylik(bigint, date) from public, anon;
revoke all on function rapor_cari(date) from public, anon;
revoke all on function rapor_yaslandirma(text, date) from public, anon;
revoke all on function rapor_panel_ozeti(date) from public, anon;
grant execute on function rapor_nakit_aylik(bigint, date) to authenticated, service_role;
grant execute on function rapor_cari(date) to authenticated, service_role;
grant execute on function rapor_yaslandirma(text, date) to authenticated, service_role;
grant execute on function rapor_panel_ozeti(date) to authenticated, service_role;
