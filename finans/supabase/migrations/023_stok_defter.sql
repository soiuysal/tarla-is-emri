-- stok alt kapisi: alim odemelerine islem_no, odeme/iptal/pesin harcama fonksiyonlari, stok_defteri gorunumu.
-- Tum fonksiyonlar invoker (security definer degil); erisimi tablo politikalari belirler.

alter table odemeler add column islem_no uuid;
create index odemeler_islem on odemeler (islem_no);

create function alim_odemesi_ekle(p_alim_id bigint, p_tarih date, p_tutar numeric, p_yontem text,
                                  p_not text, p_islem_no uuid) returns bigint
  language plpgsql as $$
declare v_id bigint;
begin
  insert into odemeler (alim_id, tarih, tutar, yontem, notlar, islem_no)
  values (p_alim_id, p_tarih, p_tutar, p_yontem, p_not, coalesce(p_islem_no, gen_random_uuid()))
  returning id into v_id;
  return v_id;
end $$;

-- Ayni islem_no'lu odemeleri iptal eder; kac satir iptal edildigini dondurur.
create function alim_islem_iptal(p_islem_no uuid) returns integer
  language plpgsql as $$
declare v_n integer;
begin
  update odemeler set iptal = true where islem_no = p_islem_no and not iptal;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Pesin harcama: nakit alim + tek kalem + tam odeme, tek islemde. alim_id dondurur.
create function pesin_harcama_kaydet(p_taslak jsonb) returns bigint
  language plpgsql as $$
declare
  v_tutar numeric := nullif(p_taslak->>'tutar', '')::numeric;
  v_yontem text := p_taslak->>'yontem';
  v_tarih date := (p_taslak->>'tarih')::date;
  v_kategori bigint := nullif(p_taslak->>'kategori_id', '')::bigint;
  v_personel bigint := nullif(p_taslak->>'personel_id', '')::bigint;
  v_alim_id bigint;
begin
  if v_tutar is null or v_tutar <= 0 then
    raise exception 'Tutar sıfırdan büyük olmalı.';
  end if;
  if v_yontem is null or v_yontem not in ('nakit', 'havale', 'kart', 'cek') then
    raise exception 'Ödeme şekli geçersiz.';
  end if;
  if v_tarih is null then
    raise exception 'Tarih gerekli.';
  end if;
  if v_kategori is null then
    raise exception 'Kategori seçilmeli.';
  end if;
  if v_personel is null and exists (select 1 from gider_kategorileri where id = v_kategori and personel_mi) then
    raise exception 'Personel seçilmeli.';
  end if;
  v_alim_id := alim_kaydet(jsonb_build_object(
    'tarih', v_tarih, 'muhatap_id', p_taslak->'muhatap_id', 'odeme_sekli', 'nakit', 'not', p_taslak->'not',
    'kalemler', jsonb_build_array(jsonb_build_object(
      'kategori_id', v_kategori, 'personel_id', v_personel, 'mahsul', p_taslak->'mahsul',
      'aciklama', p_taslak->'aciklama', 'tutar', v_tutar))));
  perform alim_odemesi_ekle(v_alim_id, v_tarih, v_tutar, v_yontem, null, gen_random_uuid());
  return v_alim_id;
end $$;

-- Defter satirlari (18 sutun, plan "Ledger row shape"). Iptal edilmis alim ve odemeleri yok.
create view stok_defteri with (security_invoker = true) as
select finans_ciftlik() as ciftlik_id, 'alim'::text as kaynak, a.id::bigint as kaynak_id,
       ('alim:' || a.id)::text as yukumluluk, 'beklenen'::text as durum, 'cikis'::text as yon,
       (case a.odeme_sekli when 'vadeli' then a.vade_tarihi when 'nakit' then a.tarih end)::date as tarih,
       a.sezon_id::bigint as sezon_id, a.muhatap_id::bigint as muhatap_id, 'alim'::text as ne,
       null::text as mahsul, null::bigint as tarla_id, 'TL'::text as birim,
       alim_odenecek_toplam(a.id)::numeric as miktar, alim_odenecek_toplam(a.id)::numeric as tl_karsilik,
       null::text as yontem, null::uuid as islem_no,
       coalesce((select string_agg(coalesce(nullif(k.aciklama, ''), g.ad), ', ' order by k.id)
                   from alim_kalemleri k left join girdiler g on g.id = k.girdi_id
                  where k.alim_id = a.id and coalesce(nullif(k.aciklama, ''), g.ad) is not null), 'Alım')::text as aciklama
  from alimlar a where not a.iptal and a.odeme_sekli <> 'urunle'
union all
select finans_ciftlik(), 'alim', a.id, 'alim:' || a.id, 'beklenen', 'cikis',
       null::date, a.sezon_id, a.muhatap_id, 'alim', a.urun_borcu_adi, null::bigint, 'kg',
       a.urun_borcu_kg::numeric, null::numeric, null, null,
       coalesce((select string_agg(coalesce(nullif(k.aciklama, ''), g.ad), ', ' order by k.id)
                   from alim_kalemleri k left join girdiler g on g.id = k.girdi_id
                  where k.alim_id = a.id and coalesce(nullif(k.aciklama, ''), g.ad) is not null), 'Alım')
  from alimlar a where not a.iptal and a.odeme_sekli = 'urunle' and a.urun_borcu_kg is not null
union all
select finans_ciftlik(), 'alim_odeme', o.id, 'alim:' || o.alim_id, 'gerceklesen', 'cikis',
       o.tarih, a.sezon_id, a.muhatap_id, 'alim', null, null, 'TL',
       o.tutar::numeric, o.tutar::numeric, o.yontem, o.islem_no, o.notlar
  from odemeler o join alimlar a on a.id = o.alim_id
 where not o.iptal and not a.iptal;

revoke all on function alim_odemesi_ekle(bigint, date, numeric, text, text, uuid) from public, anon;
revoke all on function alim_islem_iptal(uuid) from public, anon;
revoke all on function pesin_harcama_kaydet(jsonb) from public, anon;
grant execute on function alim_odemesi_ekle(bigint, date, numeric, text, text, uuid) to authenticated, service_role;
grant execute on function alim_islem_iptal(uuid) to authenticated, service_role;
grant execute on function pesin_harcama_kaydet(jsonb) to authenticated, service_role;
revoke all on stok_defteri from public, anon, authenticated;
grant select on stok_defteri to authenticated, service_role;
