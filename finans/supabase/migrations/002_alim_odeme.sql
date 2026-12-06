-- Fieldmate finans modulu, gocu 002: alim, kalem, odeme, fiyat gecmisi.

-- Europe/Istanbul bugunu (tum "bugun" hesaplari bununla yapilir).
create or replace function bugun() returns date
  language sql stable
  as $$ select (now() at time zone 'Europe/Istanbul')::date $$;

create table alimlar (
  id bigint generated always as identity primary key,
  tarih date not null,
  sezon_id bigint not null references sezonlar (id),
  muhatap_id bigint references muhataplar (id),
  odeme_sekli text not null default 'nakit' check (odeme_sekli in ('nakit', 'vadeli', 'urunle', 'mahsup')),
  vade_tarihi date,
  faiz_yillik_yuzde numeric(7, 3) not null default 0 check (faiz_yillik_yuzde >= 0),
  fatura_no text,
  belge_baglantisi text,
  notlar text,
  urun_borcu_adi text,
  urun_borcu_kg numeric(14, 3),
  iptal boolean not null default false,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);
create index alimlar_sezon_idx on alimlar (sezon_id);

create or replace function alim_dogrula() returns trigger
  language plpgsql as $$
begin
  if new.odeme_sekli = 'vadeli' then
    if new.vade_tarihi is null then
      raise exception 'Vade tarihi gerekli.';
    end if;
    if new.vade_tarihi < new.tarih then
      raise exception 'Vade tarihi alım tarihinden önce olamaz.';
    end if;
  end if;
  new.sezon_id := sezon_garanti(new.tarih);
  return new;
end $$;
create trigger alimlar_dogrula before insert or update on alimlar
  for each row execute function alim_dogrula();
create trigger alimlar_zaman before update on alimlar
  for each row execute function zaman_damgasi();

create table alim_kalemleri (
  id bigint generated always as identity primary key,
  alim_id bigint not null references alimlar (id),
  girdi_id bigint references girdiler (id),
  kategori_id bigint not null references gider_kategorileri (id),
  personel_id bigint references muhataplar (id),
  aciklama text,
  miktar numeric(14, 3),
  birim text,
  taban_miktar numeric(14, 3),
  birim_fiyat numeric(14, 4),
  tutar numeric(14, 2) not null check (tutar >= 0),
  mahsul text,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);
create index alim_kalemleri_alim_idx on alim_kalemleri (alim_id);
create index alim_kalemleri_girdi_idx on alim_kalemleri (girdi_id);

create or replace function alim_kalemi_dogrula() returns trigger
  language plpgsql as $$
declare
  v_personel_mi boolean;
  v_stoklu boolean;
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
    select stoklu into v_stoklu from girdiler where id = new.girdi_id;
    if coalesce(v_stoklu, false) and coalesce(new.taban_miktar, 0) <= 0 then
      raise exception 'Stoklu girdide taban miktar gerekli.';
    end if;
  end if;
  return new;
end $$;
create trigger alim_kalemleri_dogrula before insert or update on alim_kalemleri
  for each row execute function alim_kalemi_dogrula();
create trigger alim_kalemleri_zaman before update on alim_kalemleri
  for each row execute function zaman_damgasi();

-- Alim kalem toplami.
create or replace function alim_kalem_toplami(p_alim_id bigint) returns numeric
  language sql stable
  as $$ select coalesce(sum(tutar), 0) from alim_kalemleri where alim_id = p_alim_id $$;

-- Vade faizi (Task 3 gercek hesabi create or replace ile getirir; burada 0).
create or replace function vade_faizi(p_alim_id bigint) returns numeric
  language sql stable
  as $$ select 0::numeric $$;

-- Odenecek toplam = kalem toplami + vade faizi.
create or replace function alim_odenecek_toplam(p_alim_id bigint) returns numeric
  language sql stable
  as $$ select alim_kalem_toplami(p_alim_id) + vade_faizi(p_alim_id) $$;

create table odemeler (
  id bigint generated always as identity primary key,
  alim_id bigint not null references alimlar (id),
  tarih date not null,
  tutar numeric(14, 2) not null check (tutar > 0),
  yontem text not null check (yontem in ('nakit', 'havale', 'kart', 'cek', 'mahsup')),
  notlar text,
  iptal boolean not null default false,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);
create index odemeler_alim_idx on odemeler (alim_id);

create or replace function odeme_dogrula() returns trigger
  language plpgsql as $$
declare
  v_alim alimlar%rowtype;
  v_odenen numeric;
begin
  if new.iptal then
    return new;
  end if;
  select * into v_alim from alimlar where id = new.alim_id for update;
  if v_alim.iptal then
    raise exception 'İptal edilmiş alıma ödeme girilemez.';
  end if;
  if v_alim.odeme_sekli = 'urunle' then
    raise exception 'Ürünle alıma nakit ödeme girilemez.';
  end if;
  select coalesce(sum(tutar), 0) into v_odenen
    from odemeler where alim_id = new.alim_id and not iptal
      and (tg_op = 'INSERT' or id <> new.id);
  if v_odenen + new.tutar > alim_odenecek_toplam(new.alim_id) then
    raise exception 'Ödeme, kalan borcu aşıyor.';
  end if;
  return new;
end $$;
create trigger odemeler_dogrula before insert or update on odemeler
  for each row execute function odeme_dogrula();
create trigger odemeler_zaman before update on odemeler
  for each row execute function zaman_damgasi();

-- Alim taslagini (tek JSON) atomik kaydeder. Sohbet de ayni yoldan yazacak.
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
                                taban_miktar, birim_fiyat, tutar, mahsul)
    values (v_alim_id,
            nullif(k->>'girdi_id', '')::bigint,
            nullif(k->>'kategori_id', '')::bigint,
            nullif(k->>'personel_id', '')::bigint,
            k->>'aciklama',
            nullif(k->>'miktar', '')::numeric, k->>'birim',
            nullif(k->>'taban_miktar', '')::numeric,
            nullif(k->>'birim_fiyat', '')::numeric,
            (k->>'tutar')::numeric, k->>'mahsul');
  end loop;
  return v_alim_id;
end $$;

-- Gorunumler (security_invoker: RLS cagiranin yetkisiyle islesin).
create view alim_ozeti with (security_invoker = true) as
select a.id as alim_id, a.tarih, a.sezon_id, a.muhatap_id, a.odeme_sekli, a.vade_tarihi,
       alim_kalem_toplami(a.id) as kalem_toplami,
       vade_faizi(a.id) as vade_faizi,
       alim_odenecek_toplam(a.id) as odenecek_toplam,
       coalesce(o.odenen, 0) as odenen,
       case when a.odeme_sekli = 'urunle' then 0
            else greatest(alim_odenecek_toplam(a.id) - coalesce(o.odenen, 0), 0) end as borc,
       a.urun_borcu_kg,
       case
         when a.odeme_sekli <> 'urunle'
              and alim_odenecek_toplam(a.id) - coalesce(o.odenen, 0) <= 0 then 'odendi'
         when a.vade_tarihi is null then 'vadesiz'
         when a.vade_tarihi < bugun() then 'gecikti'
         when a.vade_tarihi - bugun() <= 14 then 'yaklasiyor'
         else 'bekliyor'
       end as vade_durumu
from alimlar a
left join lateral (select sum(tutar) as odenen from odemeler where alim_id = a.id and not iptal) o on true
where not a.iptal;

create view girdi_fiyat_gecmisi with (security_invoker = true) as
select k.girdi_id, a.id as alim_id, a.tarih, a.muhatap_id,
       round(k.tutar / k.taban_miktar, 4) as birim_fiyat
from alim_kalemleri k
join alimlar a on a.id = k.alim_id
where not a.iptal and k.girdi_id is not null and coalesce(k.taban_miktar, 0) > 0;

create view guncel_fiyat with (security_invoker = true) as
select distinct on (girdi_id) girdi_id, birim_fiyat, tarih
from girdi_fiyat_gecmisi
order by girdi_id, tarih desc, alim_id desc;
