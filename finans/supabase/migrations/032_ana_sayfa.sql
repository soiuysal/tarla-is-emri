-- 032 ana sayfa: ana sayfanin tek cagrilik raporu.
-- Harcama = sezonun alim kalemleri (ana kalemine gore), vade faizi, kira sozlesmeleri, kredi maliyeti; harcama gunune gore, odenmis ya da degil.
-- Yatirim toplama ve halkaya girmez, ayri doner. Yaklasanlar: tum sezonlarin acik TL kayitlari, bugun + 30 gune kadar.
create or replace function rapor_ana_sayfa(p_sezon_id bigint, p_bugun date default null) returns jsonb
  language sql stable as $$
  with p as (
    select coalesce(p_bugun, bugun()) as bugun
  ),
  -- Sezonun iptal edilmemis alimlari: kalem toplami, odenen ve yatirim disi pay.
  a as (
    select al.id, al.odeme_sekli = 'urunle' as urunle,
           alim_kalem_toplami(al.id) as kalemler,
           alim_odenecek_toplam(al.id) - alim_kalem_toplami(al.id) as faiz,
           coalesce((select sum(o.tutar) from odemeler o where o.alim_id = al.id and not o.iptal), 0) as odenen
      from alimlar al
     where al.sezon_id = p_sezon_id and not al.iptal
  ),
  -- Her alimda taban = kalemler + faiz. Faiz, kalem tutari oraninda kalemlere bolunur: yatirim kaleminin faizi yatirima,
  -- digerleri "Faiz ve banka"ya yazilir. Odenen tutar her satira satir tutari / taban oraninda dagilir (tam odenen alim 0 kalir).
  satir as (
    select coalesce(gk.ana_kalem, 'Genel') as ana_kalem, k.tutar,
           coalesce(a.odenen * k.tutar / nullif(a.kalemler + a.faiz, 0), 0) as odenen, a.urunle
      from a
      join alim_kalemleri k on k.alim_id = a.id
      join gider_kategorileri gk on gk.id = k.kategori_id
    union all
    select case when gk.ana_kalem = 'Yatırım' then 'Yatırım' else 'Faiz ve banka' end,
           a.faiz * k.tutar / a.kalemler,
           coalesce(a.odenen * (a.faiz * k.tutar / a.kalemler) / nullif(a.kalemler + a.faiz, 0), 0), a.urunle
      from a
      join alim_kalemleri k on k.alim_id = a.id
      join gider_kategorileri gk on gk.id = k.kategori_id
     where a.faiz > 0 and a.kalemler > 0
    union all
    select 'Kira', ks.anlasilan_tutar,
           least(ks.anlasilan_tutar, coalesce((select sum(ko.tutar) from kira_odemeleri ko where ko.kira_id = ks.id and not ko.iptal), 0)), false
      from kira_sozlesmeleri ks
     where ks.sezon_id = p_sezon_id and not ks.iptal and ks.anlasilan_tutar > 0
    union all
    select 'Faiz ve banka', m.maliyet,
           greatest(0, least(m.maliyet, coalesce((select sum(ko.tutar) from kredi_odemeleri ko where ko.kredi_id = kr.id and not ko.iptal), 0) - kr.tutar)), false
      from krediler kr
      join sezonlar s on s.id = p_sezon_id and kr.kullanim_tarihi between s.baslangic and s.bitis
      cross join lateral (select kredi_borcu(kr.id) - kr.tutar + kr.masraf_tutari as maliyet) m
     where not kr.iptal and m.maliyet > 0
  ),
  grup as (
    -- odenecek: urunle (kg ile odenen) alimlar disinda; onlar toplamda sayilir ama TL borc olarak gorunmez (V2, 9.14).
    select ana_kalem, sum(tutar) as tutar, sum(odenen) as odenen, sum(tutar - odenen) filter (where not urunle) as odenecek
      from satir group by ana_kalem
  ),
  harcama as (
    select coalesce(sum(tutar) filter (where ana_kalem <> 'Yatırım'), 0) as toplam,
           coalesce(sum(odenen) filter (where ana_kalem <> 'Yatırım'), 0) as odenen,
           coalesce(sum(odenecek) filter (where ana_kalem <> 'Yatırım'), 0) as odenecek,
           coalesce(sum(tutar) filter (where ana_kalem = 'Yatırım'), 0) as yatirim,
           coalesce(jsonb_agg(jsonb_build_object('ana_kalem', ana_kalem, 'tutar', tutar) order by tutar desc, ana_kalem)
                    filter (where ana_kalem <> 'Yatırım' and tutar > 0), '[]'::jsonb) as kalemler
      from grup
  ),
  acik as (
    select y.*, p.bugun
      from yukumlulukler y, p
     where y.birim = 'TL' and y.kalan > 0
  ),
  yakin as (
    select * from acik where vade_tarihi is not null and vade_tarihi <= bugun + 30
  ),
  liste as (
    select y.yon,
           coalesce(jsonb_agg(jsonb_build_object(
             'kod', y.kod, 'kaynak', y.kaynak, 'muhatap_id', y.muhatap_id, 'muhatap_ad', y.muhatap_ad,
             'aciklama', y.aciklama, 'vade_tarihi', y.vade_tarihi, 'kalan', y.kalan,
             'gecikti', y.vade_tarihi < y.bugun) order by y.vade_tarihi, y.kod), '[]'::jsonb) as satirlar
      from yakin y group by y.yon
  )
  select jsonb_build_object(
    'harcama', jsonb_build_object('toplam', h.toplam, 'odenen', h.odenen, 'odenecek', h.odenecek,
                                  'yatirim', h.yatirim, 'kalemler', h.kalemler),
    'odemeler', coalesce((select satirlar from liste where yon = 'borc'), '[]'::jsonb),
    'alacaklar', coalesce((select satirlar from liste where yon = 'alacak'), '[]'::jsonb),
    'tarihsiz', jsonb_build_object(
      'borc', (select count(*) from acik where yon = 'borc' and vade_tarihi is null),
      'alacak', (select count(*) from acik where yon = 'alacak' and vade_tarihi is null)),
    'son_yedek', (select deger from ayarlar where anahtar = 'son_yedek_zamani'))
  from harcama h
$$;

revoke all on function rapor_ana_sayfa(bigint, date) from public, anon;
grant execute on function rapor_ana_sayfa(bigint, date) to authenticated, service_role;
