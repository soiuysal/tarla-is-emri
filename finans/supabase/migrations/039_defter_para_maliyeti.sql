-- defter: paranin maliyeti otomatik hesaplanir (elle oran formu kalkti).
-- oran = kredi payi x kredi faizi + (1 - kredi payi) x net mevduat faizi.
-- Vadeli alimlar kredi payina girmez: faizleri zaten vade faizi katmaninda (cifte sayim olmasin).
-- Tum fonksiyonlar invoker (security definer degil); erisimi tablo politikalari belirler.

insert into ayarlar (anahtar, deger) values ('mevduat_stopaj_yuzde', '17.5') on conflict (anahtar) do nothing;

-- Yeni haftanin stopaji ayardan gelir; kayitli haftalarin stopaji sonradan degismez.
create function mevduat_stopaj_varsayilan() returns numeric
  language sql stable as $$
  select coalesce((select deger::numeric from public.ayarlar where anahtar = 'mevduat_stopaj_yuzde'), 0)
$$;

-- TCMB EVDS TP.TRY.MT02: 3 aya kadar vadeli TL mevduat, haftalik agirlikli ortalama (brut, yillik %).
-- Yazan: Apps Script finans/MevduatFaizi.gs (service_role).
create table mevduat_faizleri (
  ciftlik_id uuid not null default finans_ciftlik() references isletme.ciftlikler (ciftlik_id),
  hafta date not null,
  brut_yuzde numeric(7, 3) not null check (brut_yuzde > 0 and brut_yuzde < 1000),
  stopaj_yuzde numeric(6, 3) not null default mevduat_stopaj_varsayilan() check (stopaj_yuzde >= 0 and stopaj_yuzde < 100),
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp(),
  primary key (ciftlik_id, hafta)
);
create trigger mevduat_faizleri_zaman before update on mevduat_faizleri for each row execute function zaman_damgasi();

alter table mevduat_faizleri enable row level security;
create policy kapi_hepsi on mevduat_faizleri for all to authenticated
  using (yonetici_mi() and finans_kapisi(ciftlik_id, 'finans.defter'))
  with check (yonetici_mi() and finans_kapisi(ciftlik_id, 'finans.defter'));
revoke all on mevduat_faizleri from public, anon, authenticated;
grant select on mevduat_faizleri to authenticated;
grant select, insert, update on mevduat_faizleri to service_role;

-- p_tarih'teki oran ve bilesenleri. Mevduat verisi hic yoksa satir donmez.
create function para_maliyeti(p_tarih date)
  returns table (yillik_yuzde numeric, kredi_payi_yuzde numeric, kredi_yuzde numeric, kredi_tutari numeric,
                 odenen_tutar numeric, mevduat_net_yuzde numeric, mevduat_brut_yuzde numeric, stopaj_yuzde numeric,
                 mevduat_haftasi date)
  language sql stable as $$
  with sz as (select s.baslangic, s.bitis from sezonlar s where p_tarih between s.baslangic and s.bitis limit 1),
  -- odeme gununde bilinen son hafta; veri daha sonra basliyorsa en eski hafta
  mv as (
    select m.hafta, m.brut_yuzde, m.stopaj_yuzde, m.brut_yuzde * (1 - m.stopaj_yuzde / 100) as net
      from mevduat_faizleri m
     order by (m.hafta <= p_tarih) desc, abs(m.hafta - p_tarih) limit 1),
  kr as (
    select coalesce(sum(k.tutar), 0) as tutar,
           sum(k.tutar * k.faiz_yillik_yuzde) / nullif(sum(k.tutar), 0) as faiz
      from krediler k, sz where not k.iptal and k.kullanim_tarihi between sz.baslangic and sz.bitis),
  od as (
    select coalesce((select sum(o.tutar) from odemeler o join alimlar a on a.id = o.alim_id, sz
                      where not o.iptal and not a.iptal and o.yontem <> 'mahsup'
                        and a.odeme_sekli not in ('urunle', 'mahsup')
                        and o.tarih between sz.baslangic and sz.bitis), 0)
         + coalesce((select sum(o.tutar) from kira_odemeleri o join kira_sozlesmeleri s on s.id = o.kira_id, sz
                      where not o.iptal and not s.iptal and o.yontem <> 'urunle'
                        and o.tarih between sz.baslangic and sz.bitis), 0) as tutar),
  p as (
    select case when kr.tutar <= 0 then 0::numeric
                when od.tutar <= 0 then 1::numeric
                else least(1, kr.tutar / od.tutar) end as pay from kr, od)
  select round(p.pay * coalesce(kr.faiz, 0) + (1 - p.pay) * mv.net, 3),
         round(p.pay * 100, 3), round(kr.faiz, 3), kr.tutar, od.tutar,
         round(mv.net, 3), mv.brut_yuzde, mv.stopaj_yuzde, mv.hafta
    from mv, kr, od, p
$$;

-- Maliyet ekranindaki satir: suren sezonda bugunun, biten sezonda son gunun orani.
create function sezon_para_maliyeti(p_sezon_id bigint)
  returns table (yillik_yuzde numeric, kredi_payi_yuzde numeric, kredi_yuzde numeric, kredi_tutari numeric,
                 odenen_tutar numeric, mevduat_net_yuzde numeric, mevduat_brut_yuzde numeric, stopaj_yuzde numeric,
                 mevduat_haftasi date)
  language sql stable as $$
  select p.* from sezonlar s
    cross join lateral para_maliyeti(greatest(s.baslangic, least(s.bitis, bugun()))) p
   where s.id = p_sezon_id
$$;

-- Ayni imza: tum raporlar (firsat_hesapla) yeni orani kullanir. Mevduat verisi gelene kadar eski elle oran gecerli.
create or replace function finansman_orani(p_tarih date) returns numeric
  language plpgsql stable as $$
declare v numeric;
begin
  select p.yillik_yuzde into v from para_maliyeti(p_tarih) p;
  if v is null then
    select o.yillik_yuzde into v from finansman_oranlari o
     where o.gecerli_tarih <= p_tarih order by o.gecerli_tarih desc limit 1;
  end if;
  if v is null then
    raise exception 'Finansman oranı tanımlı değil.';
  end if;
  return v;
end $$;

revoke all on function mevduat_stopaj_varsayilan() from public, anon;
revoke all on function para_maliyeti(date) from public, anon;
revoke all on function sezon_para_maliyeti(bigint) from public, anon;
grant execute on function mevduat_stopaj_varsayilan() to authenticated, service_role;
grant execute on function para_maliyeti(date) to authenticated, service_role;
grant execute on function sezon_para_maliyeti(bigint) to authenticated, service_role;
