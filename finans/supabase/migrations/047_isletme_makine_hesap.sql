-- Fieldmate, goc 047: tahmini motor saati, saat sorusu ve bakim durumu (docs/features/12-machinery.md 12.3-12.5).
-- Kurallar apps-script/makineler/{BakimDurumu,IsMakine}.gs ile ayni. Hicbir sonuc saklanmaz, her okumada hesaplanir.
-- Bu dosyadaki fonksiyonlar hicbir oturuma acik degildir; izin denetleyen kapilar sonraki goclerde.

-- Number(ayar) || varsayilan
create function isletme.ayar_sayi(p_c uuid, p_anahtar text, p_varsayilan float8) returns float8
  language sql stable set search_path = isletme, pg_temp
  as $$ select coalesce(nullif((select isletme.js_sayi(to_jsonb(a.deger)) from isletme.ayarlar a where a.ciftlik_id = p_c and a.anahtar = p_anahtar), 0), p_varsayilan) $$;

-- Ayin sonunu asarsa o ayin son gunune iner.
create function isletme.ay_ekle(p_gun date, p_ay int) returns date
  language sql immutable set search_path = pg_catalog, pg_temp
  as $$ select (p_gun + make_interval(months => p_ay))::date $$;

-- Makinenin gecerli en yeni okumasi; esit zamanda sonra girilen.
create function isletme.son_okumalar(p_c uuid) returns table (makine_id text, saat float8, zaman timestamptz)
  language sql stable set search_path = isletme, pg_temp
  as $$
    select distinct on (o.makine_id) o.makine_id, o.saat::float8, o.zaman from isletme.saat_okumalari o
     where o.ciftlik_id = p_c and not o.gecersiz order by o.makine_id, o.zaman desc, o.sira desc
  $$;

-- Tamamlanan isin alani, o iste makine secen soforlere esit bolunur; her birinin traktorune ve ekipmanina yazilir.
create function isletme.dekar_kayitlari(p_c uuid)
  returns table (sira bigint, makine_id text, gun date, zaman timestamptz, alan float8, is_turu text, alt_tur text)
  language sql stable set search_path = isletme, pg_temp
  as $$
    select row_number() over (order by k.is_sira, k.sira, m.n), m.id, (k.zaman at time zone 'Europe/Istanbul')::date, k.zaman, k.pay, k.is_turu, k.alt_tur
      from (select i.sira as is_sira, s.sira, i.tamamlanma_zamani as zaman, i.is_turu, i.alt_tur, s.traktor_id, s.ekipman_id,
                   i.alan_da::float8 / count(*) over (partition by i.is_id) as pay
              from isletme.is_emirleri i join isletme.is_makineleri s on s.ciftlik_id = i.ciftlik_id and s.is_id = i.is_id
             where i.ciftlik_id = p_c and i.durum = 'Tamamlandı' and i.tamamlanma_zamani is not null) k
      cross join lateral (values (1, k.traktor_id), (2, k.ekipman_id)) m (n, id)
     where m.id is not null
  $$;

-- Son okumadan sonra tamamlanan islerin tahmini saati (dekar / is hizi). Hizi bilinmeyen is sayilmaz.
create function isletme.tahmini_saatler(p_c uuid) returns table (makine_id text, saat float8)
  language sql stable set search_path = isletme, pg_temp
  as $$
    with hiz as (select isletme.ad_anahtari(h.is_turu) as tur, isletme.ad_anahtari(h.alt_tur) as alt, max(h.dekar_saat)::float8 as hiz
                   from isletme.is_hizlari h where h.ciftlik_id = p_c group by 1, 2)
    select x.makine_id, isletme.yuvarla1(sum(x.alan / x.hiz order by x.sira)) from (
      select k.sira, k.makine_id, k.alan, coalesce(
               (select h.hiz from hiz h where h.tur = isletme.ad_anahtari(k.is_turu) and h.alt = isletme.ad_anahtari(k.alt_tur)),
               (select h.hiz from hiz h where h.tur = isletme.ad_anahtari(k.is_turu) and h.alt = '')) as hiz
        from isletme.dekar_kayitlari(p_c) k join isletme.son_okumalar(p_c) s on s.makine_id = k.makine_id
       where date_trunc('second', k.zaman) > date_trunc('second', s.zaman)) x
     where x.hiz is not null group by x.makine_id
  $$;

-- Makinelerin saat bilgisi (makineSaatBilgisi_): is yoksa tahmin null.
create function isletme.makine_saatleri(p_c uuid)
  returns table (sira int, makine_id text, son_saat float8, son_saat_tarihi text, tahmini_saat float8)
  language sql stable set search_path = isletme, pg_temp
  as $$
    select m.sira, m.makine_id, s.saat, coalesce(to_char(s.zaman at time zone 'Europe/Istanbul', 'YYYY-MM-DD'), ''),
           isletme.yuvarla1(s.saat + nullif(t.saat, 0))
      from isletme.makineler m
      left join isletme.son_okumalar(p_c) s on s.makine_id = m.makine_id
      left join isletme.tahmini_saatler(p_c) t on t.makine_id = m.makine_id
     where m.ciftlik_id = p_c
  $$;

-- bakimDurumlari_: onayli bakim maddeleri ve muayene/sigorta/garanti, aciliyet sirasiyla.
-- Esik kisa aralikta araligin dortte birine iner. anahtar: ayni bakim donemi icin tek e-posta.
create function isletme.bakim_durumlari(p_c uuid, p_gun date) returns table (sira bigint, makine_id text, makine_ad text, tur text,
    plan_id text, ad text, durum text, kalan_saat float8, kalan_gun int, kalan_dekar float8, oncelik float8, aralik_saat int, aralik_ay int,
    aralik_dekar int, bitis text, anahtar text)
  language sql stable set search_path = isletme, pg_temp
  as $$
    with esik as materialized (select isletme.ayar_sayi(p_c, 'yakin_esik_saat', 30) as saat, isletme.ayar_sayi(p_c, 'yakin_esik_gun', 14) as gun,
        isletme.ayar_sayi(p_c, 'belge_hatirlatma_gun', 30) as belge, isletme.ayar_sayi(p_c, 'yakin_esik_dekar', 50) as dekar),
    m as materialized (select * from isletme.makineler x where x.ciftlik_id = p_c and x.aktif and x.durum <> 'Satıldı'),
    okuma as materialized (select o.makine_id, o.saat::float8 as saat, (o.zaman at time zone 'Europe/Istanbul')::date as gun,
          row_number() over (partition by o.makine_id order by date_trunc('second', o.zaman), o.sira) as n
        from isletme.saat_okumalari o where o.ciftlik_id = p_c and not o.gecersiz),
    dekar as materialized (select * from isletme.dekar_kayitlari(p_c)),
    plan as (
      select m.sira as m_sira, m.makine_id, m.ad as makine_ad, p.sira as p_sira, p.plan_id, p.bakim_adi, nullif(p.aralik_saat, 0) as a_saat,
             nullif(p.aralik_ay, 0) as a_ay, nullif(p.aralik_dekar, 0) as a_dekar, coalesce(p.ilk_saat, 0) as ilk_bakim,
             son.kayit_id, son.tarih, son.saat as son_saat, ilk.saat as ilk_saat, ilk.gun as ilk_gun, simdi.saat as simdi_saat
        from isletme.bakim_planlari p join m on m.makine_id = p.makine_id
        left join lateral (select k.kayit_id, k.tarih, k.saat::float8 as saat from isletme.bakim_kayitlari k where k.ciftlik_id = p_c
            and k.makine_id = p.makine_id and not k.gecersiz and p.plan_id = any (k.plan_idler) order by k.tarih desc, k.sira desc limit 1) son on true
        left join lateral (select o.saat, o.gun from okuma o where o.makine_id = p.makine_id order by o.n limit 1) ilk on true
        left join lateral (select o.saat from okuma o where o.makine_id = p.makine_id order by o.n desc limit 1) simdi on true
       where p.ciftlik_id = p_c and p.onayli and p.aktif),
    kalan as (
      select p.*,
        case when p.a_saat is not null then isletme.yuvarla1(case
          when p.kayit_id is not null then coalesce(p.son_saat, (select o.saat from okuma o where o.makine_id = p.makine_id and o.gun <= p.tarih order by o.n desc limit 1)) + p.a_saat
          -- Takibe basladiginda ilk bakim saati coktan gecmisse o bakim yapilmis sayilir.
          when p.ilk_bakim > p.ilk_saat then p.ilk_bakim else p.ilk_saat + p.a_saat end - p.simdi_saat) end as k_saat,
        case when p.a_ay is not null then isletme.ay_ekle(coalesce(p.tarih, p.ilk_gun), p.a_ay) - p_gun end as k_gun,
        case when p.a_dekar is not null then isletme.yuvarla1(p.a_dekar - coalesce((select sum(d.alan order by d.sira) from dekar d
          where d.makine_id = p.makine_id and (p.tarih is null or d.gun > p.tarih)), 0)) end as k_dekar
        from plan p where coalesce(p.a_saat, p.a_ay, p.a_dekar) is not null),
    satir as (
      select k.m_sira, 0 as grup, k.p_sira, k.makine_id, k.makine_ad, 'bakim' as tur, k.plan_id, k.bakim_adi as ad, k.k_saat, k.k_gun, k.k_dekar,
             k.a_saat, k.a_ay, k.a_dekar, '' as bitis, coalesce(k.kayit_id, 'ilk') as dongu,
             least(e.saat, k.a_saat / 4.0::float8) as e_saat, least(e.gun, k.a_ay * 30 / 4.0::float8) as e_gun, least(e.dekar, k.a_dekar / 4.0::float8) as e_dekar
        from kalan k cross join esik e
      union all
      select m.sira, b.n, 0, m.makine_id, m.ad, b.tur, '', b.ad, null, b.gun - p_gun, null, null, null, null, b.gun::text, b.gun::text, null, e.belge, null
        from m cross join esik e cross join lateral (values (1, 'muayene', 'Muayene', m.muayene_bitis), (2, 'sigorta', 'Sigorta', m.sigorta_bitis),
          (3, 'garanti', 'Garanti', m.garanti_bitis)) b (n, tur, ad, gun)
       where b.gun is not null and not (b.tur = 'garanti' and b.gun < p_gun)),  -- biten garanti icin yapilacak is yok
    olcu as (
      select s.*, least(s.k_saat / s.e_saat, s.k_gun / s.e_gun, s.k_dekar / s.e_dekar) as onc,
        coalesce((select min(case when x.k <= 0 then 0 when x.k <= x.e then 1 else 2 end)
          from (values (s.k_saat, s.e_saat), (s.k_gun::float8, s.e_gun), (s.k_dekar, s.e_dekar)) x (k, e) where x.k is not null), 3) as rutbe from satir s)
    select row_number() over (order by o.rutbe, coalesce(o.onc, 0), o.m_sira, o.grup, o.p_sira), o.makine_id, o.makine_ad, o.tur, o.plan_id, o.ad, d.durum,
           o.k_saat, o.k_gun, o.k_dekar, coalesce(o.onc, 0), o.a_saat, o.a_ay, o.a_dekar, o.bitis, concat_ws('|', o.tur, o.makine_id, o.plan_id, o.dongu, d.durum)
      from olcu o cross join lateral (select (array['geldi', 'yaklasiyor', 'sonra', 'bilinmiyor'])[o.rutbe + 1] as durum) d
  $$;

-- saatSorulari_: soforden saati istenecek traktorler. Kisa aralikli (100 saatten az) bakim icin sorulmaz.
create function isletme.saat_sorulari(p_c uuid, p_gun date)
  returns table (sira int, makine_id text, son_saat float8, son_saat_tarihi text, bakima_kalan_saat float8)
  language sql stable set search_path = isletme, pg_temp
  as $$
    with t as materialized (select m.sira, m.makine_id from isletme.makineler m where m.ciftlik_id = p_c and m.aktif and m.durum <> 'Satıldı'
        and m.tur = 'Traktör' and m.sayac = 'saat'),
    tahmin as materialized (select * from isletme.tahmini_saatler(p_c)),
    yakin as (select b.makine_id, min(b.kalan) as kalan from (
        select d.makine_id, isletme.yuvarla1(d.kalan_saat - coalesce(h.saat, 0)) as kalan from isletme.bakim_durumlari(p_c, p_gun) d
          left join tahmin h on h.makine_id = d.makine_id
         where d.tur = 'bakim' and d.kalan_saat is not null and d.aralik_saat >= 100) b
       where b.kalan <= isletme.ayar_sayi(p_c, 'yakin_sor_saat', 20) group by b.makine_id)
    select t.sira, t.makine_id, s.saat, coalesce(to_char(s.zaman at time zone 'Europe/Istanbul', 'YYYY-MM-DD'), ''), y.kalan
      from t left join isletme.son_okumalar(p_c) s on s.makine_id = t.makine_id
      left join tahmin h on h.makine_id = t.makine_id left join yakin y on y.makine_id = t.makine_id
      cross join lateral (select p_gun - (s.zaman at time zone 'Europe/Istanbul')::date as gecen) g
     where s.makine_id is null or coalesce(h.saat, 0) >= isletme.ayar_sayi(p_c, 'saat_sor_saat', 50)
        or g.gecen >= isletme.ayar_sayi(p_c, 'saat_sor_gun', 60)
        or (y.makine_id is not null and g.gecen >= isletme.ayar_sayi(p_c, 'yakin_sor_gun', 7))
  $$;

revoke all on function isletme.ayar_sayi(uuid, text, float8), isletme.ay_ekle(date, int), isletme.son_okumalar(uuid), isletme.dekar_kayitlari(uuid),
  isletme.tahmini_saatler(uuid), isletme.makine_saatleri(uuid), isletme.bakim_durumlari(uuid, date), isletme.saat_sorulari(uuid, date)
  from public, anon, authenticated;
