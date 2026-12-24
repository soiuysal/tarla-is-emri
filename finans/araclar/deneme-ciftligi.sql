-- Deneme ciftligi: uydurma kisi, tarla ve makineler. Kurar; yeniden calistirilirsa sifirlar. Yalniz kodu 'deneme' olan
-- ciftligin satirlarina dokunur (test: finans/test/isletme/deneme-ciftligi.test.mjs). Urun listesi ortaktir (ad, birim, doz).
-- Tek parca calistirilir (tek islem: yarida kalmaz). Son sorgu sofor kodlarini verir: her calistirmada yeni ve rastgeledir, baska yerde duz metin durmaz.
insert into isletme.ciftlikler (kod, ad, kayit_yeri) values ('deneme', 'Deneme ciftligi', 'vt') on conflict (kod) do update set kayit_yeri = 'vt';

do $$
declare v_c uuid := (select ciftlik_id from isletme.ciftlikler where kod = 'deneme'); t text;
begin
  foreach t in array array['cihaz_oturumlari', 'sofor_bilgileri', 'konumlar', 'islemler', 'kayitlar', 'is_makineleri', 'is_girdileri', 'is_emirleri',
      'makine_belgeleri', 'bakim_anlatimlari', 'saat_okumalari', 'bakim_kayitlari', 'bakim_planlari', 'makineler', 'servisler', 'is_hizlari', 'is_turleri', 'ayarlar', 'tarlalar', 'uyelikler'] loop
    execute format('delete from isletme.%I where ciftlik_id = $1', t) using v_c;
  end loop;
end $$;

insert into isletme.kisiler (kisi_id, ad) values ('dddddddd-0000-4000-8000-000000000001', 'Deneme Yönetici'),
  ('dddddddd-0000-4000-8000-000000000002', 'Deneme Bir'), ('dddddddd-0000-4000-8000-000000000003', 'Deneme İki')
  on conflict (kisi_id) do update set ad = excluded.ad;
insert into isletme.uyelikler (ciftlik_id, kisi_id, rol, aktif, sira)
  select c.ciftlik_id, v.kisi::uuid, v.rol, true, v.sira from isletme.ciftlikler c, (values
    ('dddddddd-0000-4000-8000-000000000001', 'yonetici', null::int), ('dddddddd-0000-4000-8000-000000000002', 'sofor', 0), ('dddddddd-0000-4000-8000-000000000003', 'sofor', 1)) v (kisi, rol, sira)
   where c.kod = 'deneme';

-- Bes kare tarla (yaklasik 200 x 200 m), hepsi uydurma.
insert into isletme.tarlalar (ciftlik_id, tarla_id, sira, ad, koy, mahsul, alan_da, merkez_enlem, merkez_boylam, yol_tarifi_url, geometri, ic_not, kaynak)
  select c.ciftlik_id, 'T00' || n, n - 1, (array['Çınarlı', 'Uzun tarla', 'Taşlık', 'Göl kenarı', 'Tepe'])[n], 'Deneme köyü',
    (array['Buğday', 'Ayçiçeği', 'Buğday', 'Kanola', ''])[n], 37.7, 40.601 + n * 0.004, 26.901,
    'https://www.google.com/maps/dir/?api=1&destination=' || (40.601 + n * 0.004) || ',26.901',
    jsonb_build_object('type', 'Polygon', 'coordinates', jsonb_build_array(jsonb_build_array(
      jsonb_build_array(26.9, 40.6 + n * 0.004), jsonb_build_array(26.902, 40.6 + n * 0.004), jsonb_build_array(26.902, 40.602 + n * 0.004),
      jsonb_build_array(26.9, 40.602 + n * 0.004), jsonb_build_array(26.9, 40.6 + n * 0.004)))), case when n = 1 then 'Deneme notu' else '' end, 'uygulama'
    from isletme.ciftlikler c, generate_series(1, 5) n where c.kod = 'deneme';

insert into isletme.is_turleri (ciftlik_id, is_turu, sira, girdi_gerekir, kisaltma)
  select c.ciftlik_id, v.* from isletme.ciftlikler c, (values ('İlaçlama', 0, true, 'İL'), ('Gübreleme', 1, true, 'GÜ'), ('Toprak işleme', 2, false, 'Tİ'), ('Ekim', 3, true, 'EK'), ('Hasat', 4, false, 'HS')) v where c.kod = 'deneme';
insert into isletme.is_hizlari (ciftlik_id, is_turu, dekar_saat) select ciftlik_id, 'İlaçlama', 60 from isletme.ciftlikler where kod = 'deneme';
-- E-posta bos: deneme ciftliginden hicbir ileti gitmez.
insert into isletme.ayarlar (ciftlik_id, anahtar, deger)
  select c.ciftlik_id, v.* from isletme.ciftlikler c, (values ('yenileme_saniye', '20'), ('gun_sonu_raporu', 'Hayır'), ('eposta_bildirimi', 'Hayır'), ('yonetici_eposta', '')) v where c.kod = 'deneme';

insert into isletme.makineler (ciftlik_id, makine_id, sira, ad, tur, ekipman_turu, marka, model, sayac)
  select c.ciftlik_id, v.* from isletme.ciftlikler c, (values ('M001', 0, 'Deneme traktörü', 'Traktör', '', 'Marka A', '100', 'saat'), ('M002', 1, 'Deneme ilaç makinesi', 'Ekipman', 'İlaçlama makinesi', '', '', 'dekar'),
    ('M003', 2, 'Deneme römorku', 'Römork', '', '', '', 'yok')) v where c.kod = 'deneme';
insert into isletme.bakim_planlari (ciftlik_id, plan_id, sira, makine_id, bakim_adi, aralik_saat) select ciftlik_id, 'P0001', 0, 'M001', 'Motor yağı', 250 from isletme.ciftlikler where kod = 'deneme';
insert into isletme.saat_okumalari (ciftlik_id, okuma_id, sira, zaman, makine_id, saat, giren, kaynak) select ciftlik_id, 'O0001', 0, now(), 'M001', 1200, 'Yonetici', 'yonetici' from isletme.ciftlikler where kod = 'deneme';

insert into isletme.is_emirleri (ciftlik_id, is_id, sira, planlanan_tarih, tarla_id, tarla_adi, is_turu, alan_da, plan_notu)
  select c.ciftlik_id, 'IE-000' || n, n - 1, (now() at time zone 'Europe/Istanbul')::date + n / 3, 'T00' || n, t.ad, (array['Toprak işleme', 'Ekim', 'İlaçlama'])[n], t.alan_da, 'Deneme işi'
    from isletme.ciftlikler c, generate_series(1, 3) n join isletme.tarlalar t on t.tarla_id = 'T00' || n where c.kod = 'deneme' and t.ciftlik_id = c.ciftlik_id;

create temp table deneme_kodlari on commit drop as
  select u.kisi_id, lpad((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 7))::bit(28)::int % 10000)::text, 4, '0') as kod, replace(gen_random_uuid()::text, '-', '') as tuz
    from isletme.uyelikler u join isletme.ciftlikler c using (ciftlik_id) where c.kod = 'deneme' and u.rol = 'sofor';
insert into isletme.sofor_bilgileri (ciftlik_id, kisi_id, kod_tuz, kod_ozet)
  select c.ciftlik_id, d.kisi_id, d.tuz, encode(sha256(convert_to(d.tuz || d.kod, 'UTF8')), 'hex') from deneme_kodlari d, isletme.ciftlikler c where c.kod = 'deneme';
select u.rol, k.ad, k.kisi_id, d.kod from isletme.uyelikler u join isletme.ciftlikler c using (ciftlik_id) join isletme.kisiler k using (kisi_id) left join deneme_kodlari d using (kisi_id)
 where c.kod = 'deneme' order by u.rol, k.ad;
