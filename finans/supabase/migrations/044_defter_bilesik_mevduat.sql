-- defter: paranin maliyetinde mevduat kismi bilesik isler (owner, 2026-12-24).
-- Para harcanmasaydi 32 gunluk hesapta durur, her vadede stopaj kesilir ve faiziyle yeniden yatardi.
-- Kredi kismi basit kalir: kredi faizi de uygulamada gun sayisiyla basit hesaplanir (krediler).

-- TCMB'nin orani yillik BILESIK yayimlanir (Haftalik Akim Mevduat Faiz metaverisi). Once 32 gunluk getiriye iner,
-- stopaj duser, sonra yeniden yillik bilesige cikar.
create function mevduat_net_yillik(p_brut numeric, p_stopaj numeric) returns numeric
  language sql immutable as $$
  select (power(1 + (power(1 + p_brut / 100, 32 / 365.0) - 1) * (1 - p_stopaj / 100), 365 / 32.0) - 1) * 100
$$;

-- p_tarih'teki oran ve bilesenleri. Mevduat verisi hic yoksa satir donmez.
create or replace function para_maliyeti(p_tarih date)
  returns table (yillik_yuzde numeric, kredi_payi_yuzde numeric, kredi_yuzde numeric, kredi_tutari numeric,
                 odenen_tutar numeric, mevduat_net_yuzde numeric, mevduat_brut_yuzde numeric, stopaj_yuzde numeric,
                 mevduat_haftasi date)
  language sql stable as $$
  with sz as (select s.baslangic, s.bitis from sezonlar s where p_tarih between s.baslangic and s.bitis limit 1),
  -- odeme gununde bilinen son hafta; veri daha sonra basliyorsa en eski hafta
  mv as (
    select m.hafta, m.brut_yuzde, m.stopaj_yuzde, mevduat_net_yillik(m.brut_yuzde, m.stopaj_yuzde) as net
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

-- tutar x (kredi payi x kredi faizi x gun/365 + mevduat payi x bilesik getiri). 365 gunde para_maliyeti.yillik_yuzde'ye esittir.
-- Pencere yoksa 0 (oran aranmaz). Mevduat verisi hic yoksa eski elle oran basit isler (finansman_orani; o da yoksa hata).
create or replace function firsat_hesapla(p_tutar numeric, p_odeme_tarihi date, p_bitis date) returns numeric
  language plpgsql stable as $$
declare
  m record;
  v_yil numeric;
begin
  if p_bitis is null or p_bitis <= p_odeme_tarihi then
    return 0;
  end if;
  v_yil := (p_bitis - p_odeme_tarihi) / 365.0;
  select * into m from para_maliyeti(p_odeme_tarihi);
  if not found then
    return round(p_tutar * finansman_orani(p_odeme_tarihi) / 100 * v_yil, 2);
  end if;
  return round(p_tutar * (m.kredi_payi_yuzde / 100 * coalesce(m.kredi_yuzde, 0) / 100 * v_yil
                          + (1 - m.kredi_payi_yuzde / 100) * (power(1 + m.mevduat_net_yuzde / 100, v_yil) - 1)), 2);
end $$;

revoke all on function mevduat_net_yillik(numeric, numeric) from public, anon;
grant execute on function mevduat_net_yillik(numeric, numeric) to authenticated, service_role;
