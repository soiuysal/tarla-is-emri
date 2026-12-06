-- Fieldmate finans modulu, gocu 006: mahsul maliyet raporu, kategori, personel, borc yaslandirma.
-- Hesap kurallari: spec bolum 7 (kural 4-6, 8, 11, 12). Tum yardimcilar language sql (OUT adi/kolon cakismasi yok).

create or replace view mahsul_alanlari with (security_invoker = true) as
select mahsul, sum(alan_da) as alan_da from tarlalar where aktif and mahsul is not null group by mahsul;

-- Bir kalem/dagitim etiketinin mahsullere dagilimi: etiketli ise tek mahsul, 'Genel'/bos ise mahsul alani oraninda.
create or replace function kalem_mahsul_orani(p_etiket text) returns table (mahsul text, oran numeric)
  language sql stable as $$
  select p_etiket, 1::numeric where p_etiket is not null and p_etiket <> 'Genel'
  union all
  select a.mahsul, a.alan_da / (select sum(alan_da) from mahsul_alanlari where alan_da > 0)
    from mahsul_alanlari a
   where (p_etiket is null or p_etiket = 'Genel') and a.alan_da > 0
$$;

-- Dogrudan maliyet: stoksuz kalemler alindiginda, stoklu girdiler kullanildiginda (kullanim dagitimi).
create or replace function rapor_dogrudan(p_sezon_id bigint) returns table (mahsul text, tl numeric)
  language sql stable as $$
  select x.mahsul, sum(x.tl) from (
    select o.mahsul, k.tutar * o.oran as tl
      from alim_kalemleri k
      join alimlar a on a.id = k.alim_id
      join gider_kategorileri gk on gk.id = k.kategori_id
      left join girdiler g on g.id = k.girdi_id
      cross join lateral kalem_mahsul_orani(k.mahsul) o
     where a.sezon_id = p_sezon_id and not a.iptal and gk.maliyete_girer
       and (k.girdi_id is null or not g.stoklu)
    union all
    select o.mahsul, d.tutar * o.oran
      from kullanim_dagitimlari d
      join stok_hareketleri h on h.id = d.hareket_id
      cross join lateral kalem_mahsul_orani(d.mahsul) o
     where d.sezon_id = p_sezon_id and not h.iptal
  ) x group by x.mahsul
$$;

-- Vade faizi kalem paylariyla (Genel alan oraninda); maliyete girmeyen kategorilerin payi dusulur.
create or replace function rapor_vade_faizi(p_sezon_id bigint) returns table (mahsul text, tl numeric)
  language sql stable as $$
  select o.mahsul, sum(vade_faizi(a.id) * k.tutar / alim_kalem_toplami(a.id) * o.oran)
    from alimlar a
    join alim_kalemleri k on k.alim_id = a.id
    join gider_kategorileri gk on gk.id = k.kategori_id
    cross join lateral kalem_mahsul_orani(k.mahsul) o
   where a.sezon_id = p_sezon_id and not a.iptal and a.odeme_sekli = 'vadeli'
     and gk.maliyete_girer and alim_kalem_toplami(a.id) > 0
   group by o.mahsul
$$;

-- Girdinin sezonda kullanilan orani = kullanim tutari / sezon giris tutari (en cok 1).
create or replace function kullanilan_oran(p_girdi_id bigint, p_sezon_id bigint) returns numeric
  language sql stable as $$
  select case when giris.t <= 0 then 0 else least(1, kul.t / giris.t) end
    from (select coalesce(sum(d.tutar), 0) as t
            from kullanim_dagitimlari d join stok_hareketleri h on h.id = d.hareket_id
           where h.girdi_id = p_girdi_id and d.sezon_id = p_sezon_id and not h.iptal) kul,
         (select coalesce(sum(h.miktar * h.birim_maliyet), 0) as t
            from stok_hareketleri h join sezonlar sz on sz.id = p_sezon_id
           where h.girdi_id = p_girdi_id and h.tur = 'giris' and not h.iptal
             and h.tarih between sz.baslangic and sz.bitis) giris
$$;

-- Girdi kullaniminin mahsul paylari (toplami 1): kullanim dagitimi tutarlarindan.
create or replace function girdi_mahsul_paylari(p_girdi_id bigint, p_sezon_id bigint) returns table (mahsul text, pay numeric)
  language sql stable as $$
  with d as (
    select o.mahsul, sum(x.tutar * o.oran) as tl
      from kullanim_dagitimlari x
      join stok_hareketleri h on h.id = x.hareket_id
      cross join lateral kalem_mahsul_orani(x.mahsul) o
     where h.girdi_id = p_girdi_id and x.sezon_id = p_sezon_id and not h.iptal
     group by o.mahsul
  )
  select mahsul, tl / (select sum(tl) from d) from d where (select sum(tl) from d) > 0
$$;

-- Stoklu girdi odeme paylari: (odeme, kalem, odeme tarihi, pay). Mahsup/urunle ve iptaller haric.
create or replace view stoklu_odeme_paylari with (security_invoker = true) as
select o.id as odeme_id, a.sezon_id, k.girdi_id, o.tarih,
       o.tutar * k.tutar / alim_kalem_toplami(a.id) as pay
  from odemeler o
  join alimlar a on a.id = o.alim_id
  join alim_kalemleri k on k.alim_id = a.id
  join girdiler g on g.id = k.girdi_id and g.stoklu
  join gider_kategorileri gk on gk.id = k.kategori_id and gk.maliyete_girer
 where not o.iptal and not a.iptal and o.yontem <> 'mahsup'
   and a.odeme_sekli not in ('urunle', 'mahsup') and alim_kalem_toplami(a.id) > 0;

-- Stoklu girdinin kullanilan kismi: ödeme -> satisa kadar (mahsul bazli); kalan kisim mahsula verilmez.
create or replace function rapor_firsat_stoklu(p_sezon_id bigint, p_bugun date default null)
  returns table (mahsul text, firsat_tl numeric)
  language sql stable as $$
  select s.mahsul,
         sum(firsat_hesapla(p.pay * r.oran * s.pay, p.tarih,
             case when p_bugun is null then satis_tarihi_al(p_sezon_id, s.mahsul)
                  else least(p_bugun, satis_tarihi_al(p_sezon_id, s.mahsul)) end))
    from stoklu_odeme_paylari p
    cross join lateral (select kullanilan_oran(p.girdi_id, p_sezon_id) as oran) r
    cross join lateral girdi_mahsul_paylari(p.girdi_id, p_sezon_id) s
   where p.sezon_id = p_sezon_id and r.oran > 0
   group by s.mahsul
$$;

-- Stokta bekleyen para: kullanilmayan kismin fırsat maliyeti, ödeme -> sezon bitisi (ya da bugun).
create or replace function stokta_bekleyen_para(p_sezon_id bigint, p_bugun date default null) returns numeric
  language sql stable as $$
  select coalesce(round(sum(firsat_hesapla(p.pay * (1 - r.oran), p.tarih,
                                           least(coalesce(p_bugun, sz.bitis), sz.bitis))), 2), 0)
    from stoklu_odeme_paylari p
    join sezonlar sz on sz.id = p_sezon_id
    cross join lateral (select kullanilan_oran(p.girdi_id, p_sezon_id) as oran) r
   where p.sezon_id = p_sezon_id and r.oran < 1
$$;

-- Kira: sozlesme tutari kira alani oraninda tarlalarin mahsulune; icar alani.
create or replace function rapor_kira(p_sezon_id bigint) returns table (mahsul text, kira_tl numeric, alan_icar_da numeric)
  language sql stable as $$
  select t.mahsul,
         sum(coalesce(s.anlasilan_tutar, 0) * kt.kira_alani_da
             / (select sum(x.kira_alani_da) from kira_tarlalari x where x.kira_id = s.id)),
         sum(kt.kira_alani_da)
    from kira_sozlesmeleri s
    join kira_tarlalari kt on kt.kira_id = s.id
    join tarlalar t on t.id = kt.tarla_id
   where s.sezon_id = p_sezon_id and not s.iptal and t.mahsul is not null
     and (select sum(x.kira_alani_da) from kira_tarlalari x where x.kira_id = s.id) > 0
   group by t.mahsul
$$;

create or replace function mahsul_maliyet_raporu(p_sezon_id bigint, p_bugun date default null)
  returns table (mahsul text, alan_da numeric, alan_icar_da numeric, ortak_tl numeric, kira_tl numeric,
                 kira_firsat_tl numeric, vade_faizi_tl numeric, firsat_maliyeti_tl numeric,
                 tl_da_kendi numeric, tl_da_icar numeric)
  language sql stable as $$
  with d as (select * from rapor_dogrudan(p_sezon_id)),
  v as (select * from rapor_vade_faizi(p_sezon_id)),
  fs as (
    select f.mahsul, sum(f.firsat_tl) as tl
      from odemeler o join alimlar a on a.id = o.alim_id
      cross join lateral firsat_maliyeti_stoksuz(o.id, p_bugun) f
     where a.sezon_id = p_sezon_id and not a.iptal and not o.iptal
     group by f.mahsul),
  fst as (select * from rapor_firsat_stoklu(p_sezon_id, p_bugun)),
  kr as (select * from rapor_kira(p_sezon_id)),
  kf as (select * from kira_firsat_maliyeti(p_sezon_id, p_bugun)),
  tum as (
    select m.mahsul from mahsul_alanlari m
    union select mahsul from d union select mahsul from v union select mahsul from fs
    union select mahsul from fst union select mahsul from kr union select mahsul from kf),
  hesap as (
    select t.mahsul,
           coalesce((select a.alan_da from mahsul_alanlari a where a.mahsul = t.mahsul), 0) as alan,
           coalesce((select k.alan_icar_da from kr k where k.mahsul = t.mahsul), 0) as icar,
           coalesce((select x.tl from d x where x.mahsul = t.mahsul), 0) as dogrudan,
           coalesce((select k.kira_tl from kr k where k.mahsul = t.mahsul), 0) as kira,
           coalesce((select k.firsat_tl from kf k where k.mahsul = t.mahsul), 0) as kira_f,
           coalesce((select x.tl from v x where x.mahsul = t.mahsul), 0) as vade,
           coalesce((select x.tl from fs x where x.mahsul = t.mahsul), 0)
             + coalesce((select x.firsat_tl from fst x where x.mahsul = t.mahsul), 0) as firsat
      from tum t)
  select h.mahsul, h.alan, h.icar,
         round(h.dogrudan + h.vade + h.firsat, 2),
         round(h.kira, 2), round(h.kira_f, 2), round(h.vade, 2), round(h.firsat, 2),
         case when h.alan > 0 then round((h.dogrudan + h.vade + h.firsat) / h.alan, 2) end,
         case when h.alan > 0 and h.icar > 0
              then round((h.dogrudan + h.vade + h.firsat) / h.alan + (h.kira + h.kira_f) / h.icar, 2) end
    from hesap h order by h.mahsul
$$;

create or replace function kategori_ozeti(p_sezon_id bigint) returns table (kategori text, ust_kategori text, tutar numeric)
  language sql stable as $$
  select gk.ad, gk.ust_kategori, sum(k.tutar)
    from alim_kalemleri k
    join alimlar a on a.id = k.alim_id
    join gider_kategorileri gk on gk.id = k.kategori_id
   where a.sezon_id = p_sezon_id and not a.iptal
   group by gk.ad, gk.ust_kategori order by gk.ad
$$;

-- odenen = kalem tutari x (alimin odenen / odenecek toplami): vade faizi dahil borcun odenen orani.
create or replace function personel_ozeti(p_sezon_id bigint)
  returns table (personel_id bigint, ad text, kategori text, tutar numeric, odenen numeric)
  language sql stable as $$
  select k.personel_id, m.ad, gk.ad, sum(k.tutar),
         round(sum(k.tutar * case when o.odenecek_toplam > 0 then least(1, o.odenen / o.odenecek_toplam) else 0 end), 2)
    from alim_kalemleri k
    join alimlar a on a.id = k.alim_id
    join gider_kategorileri gk on gk.id = k.kategori_id and gk.personel_mi
    join muhataplar m on m.id = k.personel_id
    join alim_ozeti o on o.alim_id = a.id
   where a.sezon_id = p_sezon_id and not a.iptal
   group by k.personel_id, m.ad, gk.ad order by m.ad, gk.ad
$$;

create or replace function borc_yaslandirma(p_bugun date default null)
  returns table (kova text, alim_sayisi integer, borc numeric)
  language sql stable as $$
  with b as (
    select o.borc,
           case when o.vade_tarihi is null then 'vadesiz'
                when o.vade_tarihi < coalesce(p_bugun, bugun()) then 'gecikmis'
                when o.vade_tarihi - coalesce(p_bugun, bugun()) <= 14 then '0-14 gun'
                when o.vade_tarihi - coalesce(p_bugun, bugun()) <= 60 then '15-60 gun'
                else '60+ gun' end as kova
      from alim_ozeti o where o.borc > 0)
  select kv.kova, count(b.kova)::integer, coalesce(sum(b.borc), 0)
    from (values ('vadesiz', 1), ('gecikmis', 2), ('0-14 gun', 3), ('15-60 gun', 4), ('60+ gun', 5)) kv (kova, sira)
    left join b on b.kova = kv.kova
   group by kv.kova, kv.sira order by kv.sira
$$;
