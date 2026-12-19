-- Fieldmate finans v2-a, gocu 030: "Harcama gir" veritabani tarafi.
-- Ana kalem (halka grafigi), kart / kooperatif ile odeme, cok kalemli pesin harcama, duzeltme ve tek cagrilik form verisi.
-- Tum fonksiyonlar invoker (security definer degil); erisimi tablo politikalari belirler.

-- ---- Ana kalem ----
alter table gider_kategorileri add column ana_kalem text not null default 'Genel';
update gider_kategorileri set ana_kalem = case ad
  when 'Tohum' then 'Tohum'
  when 'Gübre' then 'Gübre'
  when 'İlaç' then 'İlaç'
  when 'Mazot' then 'Mazot'
  when 'İşçilik - şoför/operatör' then 'İşçilik'
  when 'İşçilik - yevmiyeli' then 'İşçilik'
  when 'Yemek ve iaşe' then 'İşçilik'
  when 'Makine bakım-onarım ve yedek parça' then 'Makine ve bakım'
  when 'Biçerdöver ve hizmet alımı' then 'Hizmet ve nakliye'
  when 'Nakliye' then 'Hizmet ve nakliye'
  when 'Kredi faizi ve banka masrafı' then 'Faiz ve banka'
  when 'Makine ve ekipman yatırımı' then 'Yatırım'
  when 'Kira' then 'Kira'
  else 'Genel' end;

-- ---- Kart / kooperatif: borc satici yerine bankaya ya da kooperatife yazilir ----
alter table alimlar
  add column odeme_kanali text check (odeme_kanali in ('kart', 'kooperatif')),
  add column alacakli_id bigint references muhataplar (id),
  add constraint alimlar_kanal_cift check ((odeme_kanali is null) = (alacakli_id is null)),
  add constraint alimlar_kanal_vadeli check (odeme_kanali is null or odeme_sekli = 'vadeli');

-- 023 ile ayni 18 sutun; tek fark: muhatap = alacakli (varsa) yoksa satici.
create or replace view stok_defteri with (security_invoker = true) as
select finans_ciftlik() as ciftlik_id, 'alim'::text as kaynak, a.id::bigint as kaynak_id,
       ('alim:' || a.id)::text as yukumluluk, 'beklenen'::text as durum, 'cikis'::text as yon,
       (case a.odeme_sekli when 'vadeli' then a.vade_tarihi when 'nakit' then a.tarih end)::date as tarih,
       a.sezon_id::bigint as sezon_id, coalesce(a.alacakli_id, a.muhatap_id)::bigint as muhatap_id, 'alim'::text as ne,
       null::text as mahsul, null::bigint as tarla_id, 'TL'::text as birim,
       alim_odenecek_toplam(a.id)::numeric as miktar, alim_odenecek_toplam(a.id)::numeric as tl_karsilik,
       null::text as yontem, null::uuid as islem_no,
       coalesce((select string_agg(coalesce(nullif(k.aciklama, ''), g.ad), ', ' order by k.id)
                   from alim_kalemleri k left join girdiler g on g.id = k.girdi_id
                  where k.alim_id = a.id and coalesce(nullif(k.aciklama, ''), g.ad) is not null), 'Alım')::text as aciklama
  from alimlar a where not a.iptal and a.odeme_sekli <> 'urunle'
union all
select finans_ciftlik(), 'alim', a.id, 'alim:' || a.id, 'beklenen', 'cikis',
       null::date, a.sezon_id, coalesce(a.alacakli_id, a.muhatap_id), 'alim', a.urun_borcu_adi, null::bigint, 'kg',
       a.urun_borcu_kg::numeric, null::numeric, null, null,
       coalesce((select string_agg(coalesce(nullif(k.aciklama, ''), g.ad), ', ' order by k.id)
                   from alim_kalemleri k left join girdiler g on g.id = k.girdi_id
                  where k.alim_id = a.id and coalesce(nullif(k.aciklama, ''), g.ad) is not null), 'Alım')
  from alimlar a where not a.iptal and a.odeme_sekli = 'urunle' and a.urun_borcu_kg is not null
union all
select finans_ciftlik(), 'alim_odeme', o.id, 'alim:' || o.alim_id, 'gerceklesen', 'cikis',
       o.tarih, a.sezon_id, coalesce(a.alacakli_id, a.muhatap_id), 'alim', null, null, 'TL',
       o.tutar::numeric, o.tutar::numeric, o.yontem, o.islem_no, o.notlar
  from odemeler o join alimlar a on a.id = o.alim_id
 where not o.iptal and not a.iptal;

-- ---- Taslak yardimcilari ----

-- Kanal kurallarini duz Turkce iletilerle denetler; kanal varsa vadeli + faizsiz hale getirilmis taslagi dondurur.
create or replace function harcama_kanal_hazirla(p_taslak jsonb) returns jsonb
  language plpgsql stable as $$
declare
  v_kanal text := nullif(p_taslak->>'odeme_kanali', '');
  v_alacakli bigint := nullif(p_taslak->>'alacakli_id', '')::bigint;
begin
  if v_kanal is null and v_alacakli is null then
    return p_taslak;
  end if;
  if v_kanal is not null and v_kanal not in ('kart', 'kooperatif') then
    raise exception 'Ödeme kanalı geçersiz.';
  end if;
  if v_kanal is null or v_alacakli is null then
    raise exception 'Kartın ya da kooperatifin kim olduğunu seç.';
  end if;
  if not exists (select 1 from muhataplar where id = v_alacakli) then
    raise exception 'Kartın ya da kooperatifin kim olduğunu seç.';
  end if;
  if p_taslak ? 'pesin' and jsonb_typeof(p_taslak->'pesin') = 'object' then
    raise exception 'Peşin ödemede kart ya da kooperatif seçilmez.';
  end if;
  if coalesce(p_taslak->>'odeme_sekli', 'vadeli') <> 'vadeli' then
    raise exception 'Kartla ya da kooperatif hesabından yapılan alım vadeli olmalı.';
  end if;
  return p_taslak || jsonb_build_object('odeme_sekli', 'vadeli', 'faiz_yillik_yuzde', 0);
end $$;

-- Pesin istendi mi? {pesin: {yontem}} varsa yontemi dondurur (gecersizse hata), yoksa null.
create or replace function harcama_pesin_yontemi(p_taslak jsonb) returns text
  language plpgsql immutable as $$
declare v_yontem text;
begin
  if jsonb_typeof(p_taslak->'pesin') is distinct from 'object' then
    return null;
  end if;
  v_yontem := p_taslak->'pesin'->>'yontem';
  if v_yontem is null or v_yontem not in ('nakit', 'havale', 'kart', 'cek') then
    raise exception 'Ödeme şekli geçersiz.';
  end if;
  return v_yontem;
end $$;

-- ---- Harcama kaydet ----
create or replace function harcama_kaydet(p_taslak jsonb) returns bigint
  language plpgsql as $$
declare
  v_yontem text := harcama_pesin_yontemi(p_taslak);
  v_taslak jsonb := harcama_kanal_hazirla(p_taslak);
  v_alim_id bigint;
  v_islem uuid;
  v_toplam numeric;
begin
  if v_yontem is not null then
    v_taslak := v_taslak || jsonb_build_object('odeme_sekli', 'nakit', 'faiz_yillik_yuzde', 0);
  end if;
  v_alim_id := alim_kaydet(v_taslak);
  if v_yontem is not null then
    v_islem := gen_random_uuid();
    update alimlar set islem_no = v_islem where id = v_alim_id;
    v_toplam := alim_odenecek_toplam(v_alim_id);
    perform alim_odemesi_ekle(v_alim_id, (v_taslak->>'tarih')::date, v_toplam, v_yontem, null, v_islem);
  elsif nullif(v_taslak->>'odeme_kanali', '') is not null then
    update alimlar set odeme_kanali = v_taslak->>'odeme_kanali', alacakli_id = (v_taslak->>'alacakli_id')::bigint
     where id = v_alim_id;
  end if;
  return v_alim_id;
end $$;

-- ---- Harcama duzelt ----
create or replace function harcama_duzelt(p_alim_id bigint, p_taslak jsonb) returns bigint
  language plpgsql as $$
declare
  v_eski alimlar%rowtype;
  v_yeni bigint;
  v_taslak jsonb;
begin
  select * into v_eski from alimlar where id = p_alim_id for update;
  if not found or v_eski.iptal then
    raise exception 'Alım bulunamadı.';
  end if;
  if v_eski.islem_no is not null then
    -- Peşin kayit: iptal et, yenisini yaz (alim ile odemesi birlikte esit kalmali).
    perform harcama_pesin_yontemi(p_taslak);
    perform harcama_kanal_hazirla(p_taslak);
    perform alim_islem_iptal(v_eski.islem_no);
    v_yeni := harcama_kaydet(p_taslak);
  else
    if jsonb_typeof(p_taslak->'pesin') = 'object' then
      raise exception 'Vadeli alımı peşine çevirmek için kalan borcu "Öde" ile kapat.';
    end if;
    v_taslak := harcama_kanal_hazirla(p_taslak);
    v_yeni := alim_duzelt(p_alim_id, v_taslak);
    if nullif(v_taslak->>'odeme_kanali', '') is not null then
      update alimlar set odeme_kanali = v_taslak->>'odeme_kanali', alacakli_id = (v_taslak->>'alacakli_id')::bigint
       where id = v_yeni;
    end if;
  end if;
  update alimlar set duzeltilen_alim_id = p_alim_id where id = v_yeni;
  return v_yeni;
end $$;

-- ---- Harcama getir (duzenleme formunu doldurur) ----
create or replace function harcama_getir(p_alim_id bigint default null, p_islem_no uuid default null) returns jsonb
  language plpgsql stable as $$
declare
  v_a alimlar%rowtype;
  v_yontem text;
begin
  if p_alim_id is not null then
    select * into v_a from alimlar where id = p_alim_id and not iptal;
  elsif p_islem_no is not null then
    select * into v_a from alimlar where islem_no = p_islem_no and not iptal order by id limit 1;
  end if;
  if v_a.id is null then
    raise exception 'Alım bulunamadı.';
  end if;
  if v_a.islem_no is not null then
    select yontem into v_yontem from odemeler where alim_id = v_a.id and not iptal order by id limit 1;
  end if;
  return jsonb_build_object(
    'alim_id', v_a.id, 'tarih', v_a.tarih, 'muhatap_id', v_a.muhatap_id, 'odeme_sekli', v_a.odeme_sekli,
    'odeme_kanali', v_a.odeme_kanali, 'alacakli_id', v_a.alacakli_id, 'vade_tarihi', v_a.vade_tarihi,
    'faiz_yillik_yuzde', v_a.faiz_yillik_yuzde, 'urun_borcu_adi', v_a.urun_borcu_adi,
    'urun_borcu_kg', v_a.urun_borcu_kg, 'not', v_a.notlar,
    'pesin', case when v_a.islem_no is not null then jsonb_build_object('yontem', v_yontem) end,
    'odenen', (select coalesce(sum(tutar), 0) from odemeler where alim_id = v_a.id and not iptal),
    'kalemler', coalesce((
      select jsonb_agg(jsonb_build_object(
               'girdi_id', k.girdi_id, 'kategori_id', k.kategori_id, 'personel_id', k.personel_id,
               'aciklama', k.aciklama, 'miktar', k.miktar, 'birim', k.birim, 'paket_boyu', k.paket_boyu,
               'birim_fiyat', k.birim_fiyat, 'tutar', k.tutar, 'mahsul', k.mahsul) order by k.id)
        from alim_kalemleri k where k.alim_id = v_a.id), '[]'::jsonb));
end $$;

-- ---- Form verisi: tek cagri ----
create or replace function harcama_formu_verisi() returns jsonb
  language sql stable as $$
  select jsonb_build_object(
    'girdiler', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', g.id, 'ad', g.ad, 'kategori', g.kategori, 'birim', g.birim, 'stoklu', g.stoklu,
               'ambalaj_miktari', g.ambalaj_miktari,
               'alimi_var', exists (select 1 from alim_kalemleri k join alimlar a on a.id = k.alim_id
                                     where k.girdi_id = g.id and not a.iptal),
               'son_fiyatlar', coalesce((
                 select jsonb_agg(jsonb_build_object(
                          'tarih', s.tarih, 'muhatap_id', s.muhatap_id, 'muhatap_ad', s.muhatap_ad,
                          'birim', s.birim, 'paket_boyu', s.paket_boyu, 'birim_fiyat', s.birim_fiyat)
                          order by s.tarih desc, s.alim_id desc, s.kalem_id desc)
                   from (select a.tarih, a.id as alim_id, k.id as kalem_id, a.muhatap_id, m.ad as muhatap_ad,
                                k.birim, k.paket_boyu,
                                coalesce(k.birim_fiyat, round(k.tutar / nullif(k.miktar, 0), 2)) as birim_fiyat
                           from alim_kalemleri k
                           join alimlar a on a.id = k.alim_id and not a.iptal
                           left join muhataplar m on m.id = a.muhatap_id
                          where k.girdi_id = g.id
                            and coalesce(k.birim_fiyat, round(k.tutar / nullif(k.miktar, 0), 2)) is not null
                          order by a.tarih desc, a.id desc, k.id desc limit 3) s), '[]'::jsonb))
             order by g.ad)
        from girdiler g where g.aktif), '[]'::jsonb),
    'kategoriler', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'ad', c.ad, 'ana_kalem', c.ana_kalem,
                                          'personel_mi', c.personel_mi) order by c.id)
        from gider_kategorileri c where c.aktif), '[]'::jsonb),
    'muhataplar', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'ad', m.ad, 'tur', m.tur) order by m.ad)
        from muhataplar m), '[]'::jsonb),
    'mahsuller', coalesce((
      select jsonb_agg(x.mahsul order by x.mahsul)
        from (select distinct mahsul from tarlalar where aktif and mahsul is not null and btrim(mahsul) <> '') x), '[]'::jsonb),
    'son_kosullar', coalesce((
      select jsonb_agg(jsonb_build_object('muhatap_id', t.muhatap_id, 'odeme_sekli', t.odeme_sekli,
                                          'odeme_kanali', t.odeme_kanali, 'alacakli_id', t.alacakli_id)
                       order by t.muhatap_id)
        from (select distinct on (a.muhatap_id) a.muhatap_id, a.odeme_sekli, a.odeme_kanali, a.alacakli_id
                from alimlar a where not a.iptal and a.muhatap_id is not null
               order by a.muhatap_id, a.tarih desc, a.id desc) t), '[]'::jsonb))
$$;

revoke all on function harcama_kanal_hazirla(jsonb) from public, anon;
revoke all on function harcama_pesin_yontemi(jsonb) from public, anon;
revoke all on function harcama_kaydet(jsonb) from public, anon;
revoke all on function harcama_duzelt(bigint, jsonb) from public, anon;
revoke all on function harcama_getir(bigint, uuid) from public, anon;
revoke all on function harcama_formu_verisi() from public, anon;
grant execute on function harcama_kanal_hazirla(jsonb) to authenticated, service_role;
grant execute on function harcama_pesin_yontemi(jsonb) to authenticated, service_role;
grant execute on function harcama_kaydet(jsonb) to authenticated, service_role;
grant execute on function harcama_duzelt(bigint, jsonb) to authenticated, service_role;
grant execute on function harcama_getir(bigint, uuid) to authenticated, service_role;
grant execute on function harcama_formu_verisi() to authenticated, service_role;
