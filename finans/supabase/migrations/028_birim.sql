-- Fieldmate finans, gocu 028: birim listesi, paket boyu, stok miktari hesabi.
-- Alim satirinda "stoga girecek miktar" artik miktar x birimden hesaplanir; uyusmazlik reddedilir.

-- Eski serbest metin birimleri tek yazima indirir; bilinmeyen birim oldugu gibi kalir.
create or replace function birim_normal(p text) returns text
  language sql immutable
  as $$
    select case lower(btrim(p))  -- Ç/İ kucuk harfe cevrilmeyebilir; 'ÇUVAL' ayrica yazildi
      when 'lt' then 'L'
      when 'l' then 'L'
      when 'litre' then 'L'
      when 'kilo' then 'kg'
      when 'kg' then 'kg'
      when 'ad' then 'adet'
      when 'adet' then 'adet'
      when 'çuval' then 'çuval'
      when 'ÇUVAL' then 'çuval'
      when 'bidon' then 'bidon'
      when 'kutu' then 'kutu'
      when 'paket' then 'paket'
      else btrim(p)
    end
  $$;

-- 1 alim birimi kac taban birim eder? Cevrilemezse null.
create or replace function birim_carpani(p_birim text, p_taban text, p_paket_boyu numeric) returns numeric
  language sql immutable
  as $$
    select case
      when birim_normal(p_birim) is null or birim_normal(p_taban) is null then null
      when birim_normal(p_birim) = birim_normal(p_taban) then 1::numeric
      when birim_normal(p_birim) = 'ton' and birim_normal(p_taban) = 'kg' then 1000::numeric
      when birim_normal(p_birim) in ('çuval', 'bidon', 'kutu', 'paket')
        then case when p_paket_boyu > 0 then p_paket_boyu end
      else null
    end
  $$;

revoke all on function birim_normal(text) from public, anon;
revoke all on function birim_carpani(text, text, numeric) from public, anon;
grant execute on function birim_normal(text) to authenticated, service_role;
grant execute on function birim_carpani(text, text, numeric) to authenticated, service_role;

-- Mevcut girdi birimlerini bir kez duzeltir (tetikleyici henuz yok).
update girdiler set birim = birim_normal(birim) where birim is distinct from birim_normal(birim);

create or replace function girdi_dogrula() returns trigger
  language plpgsql as $$
begin
  new.birim := birim_normal(new.birim);
  if tg_op = 'INSERT' or new.birim is distinct from old.birim then
    if new.birim is null or new.birim not in ('kg', 'L', 'adet', 'da', 'saat') then
      raise exception 'Birim listeden seçilmeli (kg, L, adet, da, saat).';
    end if;
  end if;
  if new.stoklu and new.birim not in ('kg', 'L', 'adet')
     and (tg_op = 'INSERT' or new.birim is distinct from old.birim or not old.stoklu) then
    raise exception 'Stoklu girdinin birimi kg, L ya da adet olmalı.';
  end if;
  if tg_op = 'UPDATE'
     and (new.birim is distinct from old.birim or new.stoklu is distinct from old.stoklu)
     and (exists (select 1 from alim_kalemleri where girdi_id = new.id)
          or exists (select 1 from stok_hareketleri where girdi_id = new.id)) then
    raise exception 'Bu girdinin alımı var; birimi değiştirilemez.';
  end if;
  return new;
end $$;
create trigger girdiler_dogrula before insert or update on girdiler
  for each row execute function girdi_dogrula();
revoke all on function girdi_dogrula() from public, anon;
grant execute on function girdi_dogrula() to authenticated, service_role;

alter table alim_kalemleri
  add column paket_boyu numeric(12, 3) check (paket_boyu is null or paket_boyu > 0);

create or replace function alim_kalemi_dogrula() returns trigger
  language plpgsql as $$
declare
  v_personel_mi boolean;
  v_stoklu boolean;
  v_taban text;
  v_carpan numeric;
begin
  if new.kategori_id is null then
    raise exception 'Kategori seçilmeli.';
  end if;
  select personel_mi into v_personel_mi from gider_kategorileri where id = new.kategori_id;
  if coalesce(v_personel_mi, false) and new.personel_id is null then
    raise exception 'Personel seçilmeli.';
  end if;
  if new.miktar is not null and new.birim_fiyat is not null
     and abs(new.tutar - new.miktar * new.birim_fiyat) > 0.01 then
    raise exception 'Kalem tutarı miktar × birim fiyata eşit olmalı.';
  end if;
  if new.girdi_id is not null then
    select stoklu, birim into v_stoklu, v_taban from girdiler where id = new.girdi_id;
    if tg_op = 'INSERT' and coalesce(v_stoklu, false) then
      new.birim := birim_normal(new.birim);
      v_carpan := birim_carpani(new.birim, v_taban, new.paket_boyu);
      if new.miktar is not null and v_carpan is null then
        if new.birim in ('çuval', 'bidon', 'kutu', 'paket') then
          raise exception 'Bir % kaç %? Paket boyunu yaz.', new.birim, v_taban;
        end if;
        raise exception 'Bu girdinin stok birimi %; alım birimi buna çevrilemiyor.', v_taban;
      end if;
      if v_carpan is not null and new.taban_miktar is null then
        new.taban_miktar := new.miktar * v_carpan;
      end if;
      if v_carpan is not null and abs(new.taban_miktar - new.miktar * v_carpan) > 0.001 then
        raise exception 'Stoğa girecek miktar (% %) miktar × birimle uyuşmuyor; % % olmalı.',
          new.taban_miktar, v_taban, new.miktar * v_carpan, v_taban;
      end if;
    end if;
    if coalesce(v_stoklu, false) and coalesce(new.taban_miktar, 0) <= 0 then
      raise exception 'Stoklu girdide taban miktar gerekli.';
    end if;
  end if;
  return new;
end $$;

create or replace function alim_kaydet(p_taslak jsonb) returns bigint
  language plpgsql as $$
declare
  v_alim_id bigint;
  k jsonb;
begin
  if jsonb_typeof(p_taslak->'kalemler') is distinct from 'array'
     or jsonb_array_length(p_taslak->'kalemler') = 0 then
    raise exception 'Alımda en az bir kalem olmalı.';
  end if;
  insert into alimlar (tarih, sezon_id, muhatap_id, odeme_sekli, vade_tarihi, faiz_yillik_yuzde,
                       fatura_no, belge_baglantisi, notlar, urun_borcu_adi, urun_borcu_kg)
  values ((p_taslak->>'tarih')::date, 0,
          nullif(p_taslak->>'muhatap_id', '')::bigint,
          coalesce(p_taslak->>'odeme_sekli', 'nakit'),
          nullif(p_taslak->>'vade_tarihi', '')::date,
          coalesce(nullif(p_taslak->>'faiz_yillik_yuzde', '')::numeric, 0),
          p_taslak->>'fatura_no', p_taslak->>'belge_baglantisi', p_taslak->>'not',
          p_taslak->>'urun_borcu_adi', nullif(p_taslak->>'urun_borcu_kg', '')::numeric)
  returning id into v_alim_id;
  for k in select * from jsonb_array_elements(p_taslak->'kalemler') loop
    insert into alim_kalemleri (alim_id, girdi_id, kategori_id, personel_id, aciklama, miktar, birim,
                                paket_boyu, taban_miktar, birim_fiyat, tutar, mahsul)
    values (v_alim_id,
            nullif(k->>'girdi_id', '')::bigint,
            nullif(k->>'kategori_id', '')::bigint,
            nullif(k->>'personel_id', '')::bigint,
            k->>'aciklama',
            nullif(k->>'miktar', '')::numeric, k->>'birim',
            nullif(k->>'paket_boyu', '')::numeric,
            nullif(k->>'taban_miktar', '')::numeric,
            nullif(k->>'birim_fiyat', '')::numeric,
            (k->>'tutar')::numeric, k->>'mahsul');
  end loop;
  return v_alim_id;
end $$;
