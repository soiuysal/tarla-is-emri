-- Fieldmate finans modulu, gocu 003: vade faizi, paranin firsat maliyeti, vade kiyasi.
-- Uc katman, cifte sayim yok: (1) mal bedeli, (2) vade faizi (alimdan odemeye, tedarikci finanse eder),
-- (3) firsat maliyeti (odemeden satisa, isletme finanse eder).

-- Tarihceli oran: p_tarih'te gecerli en yeni satir.
create or replace function finansman_orani(p_tarih date) returns numeric
  language plpgsql stable as $$
declare v numeric;
begin
  select yillik_yuzde into v from finansman_oranlari
   where gecerli_tarih <= p_tarih order by gecerli_tarih desc limit 1;
  if v is null then
    raise exception 'Finansman oranı tanımlı değil.';
  end if;
  return v;
end $$;

-- Vade faizi: alim toplami x faiz x (vade - alim tarihi) / 365. Sabit sozlesme tutari (odemeler etkilemez).
create or replace function vade_faizi(p_alim_id bigint) returns numeric
  language sql stable as $$
  select case when a.odeme_sekli = 'vadeli'
              then round(alim_kalem_toplami(a.id) * a.faiz_yillik_yuzde / 100
                         * (a.vade_tarihi - a.tarih) / 365.0, 2)
              else 0 end
    from alimlar a where a.id = p_alim_id
$$;

-- tutar x oran(odeme gunu) x max(0, bitis - odeme gunu) / 365. Pencere yoksa 0 (oran aranmaz).
create or replace function firsat_hesapla(p_tutar numeric, p_odeme_tarihi date, p_bitis date) returns numeric
  language plpgsql stable as $$
begin
  if p_bitis is null or p_bitis <= p_odeme_tarihi then
    return 0;
  end if;
  return round(p_tutar * finansman_orani(p_odeme_tarihi) / 100 * (p_bitis - p_odeme_tarihi) / 365.0, 2);
end $$;

-- Sezon + mahsul icin satis tarihi; tanimsizsa hata.
create or replace function satis_tarihi_al(p_sezon_id bigint, p_mahsul text) returns date
  language plpgsql stable as $$
declare v date;
begin
  select satis_tarihi into v from mahsul_satis_tarihleri where sezon_id = p_sezon_id and mahsul = p_mahsul;
  if v is null then
    raise exception 'Mahsul için satış tarihi tanımlı değil.';
  end if;
  return v;
end $$;

-- Odemenin STOKSUZ kalem paylarinin mahsul bazli firsat maliyeti.
-- p_bugun null: satisa kadar tahmini; dolu: bugune kadar isleyen (pencere sonu = min(bugun, satis)).
-- Stoklu girdi kalemleri 006'da (kullanim dagitimina gore) ele alinir.
create or replace function firsat_maliyeti_stoksuz(p_odeme_id bigint, p_bugun date default null)
  returns table (mahsul text, firsat_tl numeric)
  language plpgsql stable as $$
declare
  o odemeler%rowtype;
  a alimlar%rowtype;
  v_toplam numeric;
begin
  select * into o from odemeler where id = p_odeme_id;
  select * into a from alimlar where id = o.alim_id;
  if o.iptal or a.iptal or a.odeme_sekli in ('urunle', 'mahsup') or o.yontem = 'mahsup' then
    return;
  end if;
  v_toplam := alim_kalem_toplami(a.id);
  if v_toplam <= 0 then
    return;
  end if;
  return query
  with paylar as (
    -- kalem payi: odeme tutari x kalem tutari / kalem toplami
    select k.mahsul as etiket, o.tutar * k.tutar / v_toplam as pay
      from alim_kalemleri k
      left join girdiler g on g.id = k.girdi_id
      join gider_kategorileri gk on gk.id = k.kategori_id
     where k.alim_id = a.id and (k.girdi_id is null or not g.stoklu) and gk.maliyete_girer
  ),
  alanlar as (
    select t.mahsul as m, sum(t.alan_da) as alan
      from tarlalar t where t.aktif and t.mahsul is not null and t.alan_da > 0 group by t.mahsul
  ),
  dagilim as (
    select p.etiket as m, p.pay as pay from paylar p
     where p.etiket is not null and p.etiket <> 'Genel'
    union all
    select al.m, p.pay * al.alan / (select sum(alan) from alanlar)
      from paylar p cross join alanlar al
     where p.etiket is null or p.etiket = 'Genel'
  )
  select d.m,
         round(sum(firsat_hesapla(
           d.pay, o.tarih,
           case when p_bugun is null then satis_tarihi_al(a.sezon_id, d.m)
                else least(p_bugun, satis_tarihi_al(a.sezon_id, d.m)) end)), 2)
    from dagilim d group by d.m;
end $$;

-- Vade kiyasi: ayni alimin vadeli mi pesin mi daha pahali oldugu.
create or replace function vade_kiyasi(p_alim_id bigint)
  returns table (vadeli_ek_maliyet numeric, pesin_ek_maliyet numeric, fark numeric)
  language plpgsql stable as $$
declare
  a alimlar%rowtype;
  v_mahsul text;
  v_satis date;
  v_faiz numeric;
  v_vadeli numeric;
  v_pesin numeric;
begin
  select * into a from alimlar where id = p_alim_id;
  if a.odeme_sekli is distinct from 'vadeli' then
    raise exception 'Vade kıyası yalnızca vadeli alımlarda yapılır.';
  end if;
  -- baskin mahsul: etiketli kalemlerde tutari en buyuk, yoksa alani en buyuk mahsul
  select k.mahsul into v_mahsul from alim_kalemleri k
   where k.alim_id = a.id and k.mahsul is not null and k.mahsul <> 'Genel'
   group by k.mahsul order by sum(k.tutar) desc limit 1;
  if v_mahsul is null then
    select t.mahsul into v_mahsul from tarlalar t
     where t.aktif and t.mahsul is not null group by t.mahsul order by sum(t.alan_da) desc limit 1;
  end if;
  v_satis := satis_tarihi_al(a.sezon_id, v_mahsul);
  v_faiz := vade_faizi(a.id);
  v_vadeli := v_faiz + firsat_hesapla(alim_odenecek_toplam(a.id), a.vade_tarihi, v_satis);
  v_pesin := firsat_hesapla(alim_kalem_toplami(a.id), a.tarih, v_satis);
  return query select v_vadeli, v_pesin, v_vadeli - v_pesin;
end $$;
