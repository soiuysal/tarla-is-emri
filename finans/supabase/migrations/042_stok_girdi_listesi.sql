-- Fieldmate, goc 042: urun listesinin asli veritabanidir (girdiler + girdi_dozlari). Apps Script, Sheet "Girdiler"
-- sekmesini api.girdi_listesi'nden doldurur; sekme oradan her zamanki gibi kopyaya gider (docs/features/13-copy.md).
-- Listeye yalniz is emrinde kullanilan yedi kategori ve yedi alan girer: fiyat, alim, stok, not yok.
-- 'İlaç': Harcama gir'de eklenen ilaclarin kategorisi; Herbisit/Fungisit/İnsektisit ilk aktarimdan gelir.
-- Tek basina calistirilabilir; hicbir urun satirini degistirmez. Eski Apps Script kodu yeni nabiz alanini yok sayar.

-- Is emirleri urunu adiyla tutar: ad degisince eski isler birimini kaybetmesin diye eski adlar saklanir.
alter table girdiler add column eski_adlar text[] not null default '{}';

create function girdi_eski_ad_sakla() returns trigger
  language plpgsql set search_path = public, pg_temp
  as $$
  begin
    new.eski_adlar := array_append(array_remove(array_remove(new.eski_adlar, old.ad), new.ad), old.ad);
    return new;
  end $$;
create trigger girdiler_eski_ad before update of ad on girdiler
  for each row when (old.ad is distinct from new.ad) execute function girdi_eski_ad_sakla();

-- Hazir dozu olmayan mahsul null gider (Sheet'te bos hucre): 0 yazilsa is formu onu gercek doz sayardi.
create function isletme.girdi_listesi() returns jsonb
  language sql stable security definer set search_path = isletme, public, pg_temp
  as $$
    with sirali (kategori, k_sira) as (
      select * from unnest(array['Tohum', 'Gübre', 'Yaprak gübresi', 'İlaç', 'Herbisit', 'Fungisit', 'İnsektisit']) with ordinality
    ), urun as (
      select g.ad, g.kategori, g.birim, g.aktif, g.eski_adlar, s.k_sira,
             nullif(max(d.doz_da) filter (where d.mahsul = 'Buğday'), 0) as bugday,
             nullif(max(d.doz_da) filter (where d.mahsul = 'Ayçiçeği'), 0) as aycicegi,
             nullif(max(d.doz_da) filter (where d.mahsul = 'Kanola'), 0) as kanola
        from public.girdiler g join sirali s on s.kategori = g.kategori
        left join public.girdi_dozlari d on d.girdi_id = g.id
       group by g.id, s.k_sira
    ), eski as (
      select distinct on (e.ad) e.ad, u.kategori, u.birim, u.bugday, u.aycicegi, u.kanola
        from urun u cross join lateral unnest(u.eski_adlar) e (ad)
       where not exists (select 1 from urun x where x.ad = e.ad)
       order by e.ad, u.ad
    ), hepsi as (
      select ad, kategori, birim, bugday, aycicegi, kanola, aktif, k_sira from urun
      union all
      select ad, kategori, birim, bugday, aycicegi, kanola, false, 99 from eski
    )
    select coalesce(jsonb_agg(jsonb_build_object('girdi_adi', ad, 'kategori', kategori, 'birim', birim,
             'doz_bugday', bugday, 'doz_aycicegi', aycicegi, 'doz_kanola', kanola,
             'aktif', case when aktif then 'Evet' else 'Hayır' end) order by k_sira, ad), '[]'::jsonb)
      from hepsi
  $$;

create function api.girdi_listesi(p_ciftlik_kod text) returns jsonb
  language plpgsql stable security definer set search_path = isletme, api, pg_temp
  as $$
  declare v jsonb;
  begin
    if not exists (select 1 from isletme.ciftlikler where kod = p_ciftlik_kod) then
      return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok');
    end if;
    v := isletme.girdi_listesi();
    return jsonb_build_object('ok', true, 'ozet', md5(v::text), 'satirlar', v);
  end $$;

-- 035'teki islevin aynisi; yanitinda bir alan fazla: girdi_ozet. Apps Script listeyi yalniz bu iz degisince ister.
create or replace function api.ayna_nabiz(p_ciftlik_kod text, p_kirli text[]) returns jsonb
  language plpgsql security definer set search_path = isletme, api, pg_temp
  as $$
  declare v_c uuid;
  begin
    select ciftlik_id into v_c from isletme.ciftlikler where kod = p_ciftlik_kod;
    if v_c is null then return jsonb_build_object('ok', false, 'hata', 'ciftlik_yok'); end if;
    if exists (select 1 from unnest(coalesce(p_kirli, '{}')) s where s not in (select t.sekme from isletme.ayna_sekmeleri() t)) then
      return jsonb_build_object('ok', false, 'hata', 'bilinmeyen_sekme');
    end if;
    insert into isletme.nabiz (ciftlik_id, son_kontrol) values (v_c, now())
      on conflict (ciftlik_id) do update set son_kontrol = now();
    insert into isletme.ayna_durumu (ciftlik_id, sekme, kirli)
      select v_c, s, true from unnest(coalesce(p_kirli, '{}')) s
      on conflict (ciftlik_id, sekme) do update set kirli = true;
    return jsonb_build_object('ok', true, 'girdi_ozet', md5(isletme.girdi_listesi()::text));
  end $$;

-- 004'teki gorunum; tek fark: kullanimdan cikan kalem, depoda kaldigi surece envanterden ve stok degerinden dusmez.
create or replace view stok_ozeti with (security_invoker = true) as
select g.id as girdi_id, g.ad, g.birim,
       stok_miktari(g.id, bugun()) as miktar,
       ortalama_maliyet(g.id, bugun()) as ortalama_maliyet,
       stok_miktari(g.id, bugun()) * ortalama_maliyet(g.id, bugun()) as deger
from girdiler g
where g.stoklu and (g.aktif or stok_miktari(g.id, bugun()) <> 0);

revoke all on function isletme.girdi_listesi(), api.girdi_listesi(text) from public, anon, authenticated;
grant execute on function api.girdi_listesi(text) to service_role;
