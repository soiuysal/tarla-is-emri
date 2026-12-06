-- Fieldmate finans modulu, gocu 001: cekirdek tablolar (yalnizca yonetici tarafi).
-- Kimlik/rol ayarlari ve satir duzeyi guvenlik 007_rls.sql icindedir.

-- Her guncellemede guncelleme_zamani'ni yeniler (clock_timestamp: ayni islemde de degisir).
create or replace function zaman_damgasi() returns trigger
  language plpgsql as $$
begin
  new.guncelleme_zamani := clock_timestamp();
  return new;
end $$;

create table sezonlar (
  id bigint generated always as identity primary key,
  ad text not null unique,
  baslangic date not null,
  bitis date not null,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp(),
  check (bitis > baslangic)
);

-- Sezon: 1 Eylul - 31 Agustos. Tarihe ait sezonu bulur, yoksa olusturur.
create or replace function sezon_garanti(p_tarih date) returns bigint
  language plpgsql as $$
declare
  v_yil integer := case when extract(month from p_tarih) >= 9
                        then extract(year from p_tarih)::integer
                        else extract(year from p_tarih)::integer - 1 end;
  v_ad text := v_yil || '-' || (v_yil + 1);
  v_id bigint;
begin
  select id into v_id from sezonlar where ad = v_ad;
  if v_id is null then
    insert into sezonlar (ad, baslangic, bitis)
    values (v_ad, make_date(v_yil, 9, 1), make_date(v_yil + 1, 8, 31))
    on conflict (ad) do nothing;
    select id into v_id from sezonlar where ad = v_ad;
  end if;
  return v_id;
end $$;

create table muhataplar (
  id bigint generated always as identity primary key,
  ad text not null,
  tur text not null check (tur in ('tedarikci', 'mal_sahibi', 'sofor', 'isci', 'kurum', 'diger')),
  telefon text,
  notlar text,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);

-- Sheet'ten tek yonlu yansitilir (Faz A). tarla_id Operasyon Sheet'indeki T001... degeridir.
create table tarlalar (
  id bigint generated always as identity primary key,
  tarla_id text not null unique,
  ad text not null,
  koy text,
  mahsul text,
  alan_da numeric(10, 2) not null default 0 check (alan_da >= 0),
  aktif boolean not null default true,
  yonetim_turu text check (yonetim_turu in ('kendi_yeri', 'icar', 'musterek')),
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);

-- Girdi katalogu. stoklu: depoda tutulan (gubre/ilac/tohum/mazot) girdiler maliyete KULLANILDIGINDA girer;
-- stoklu olmayanlar ALINDIGINDA girer. Fiyat burada tutulmaz: alim_kalemleri'nden turetilir.
create table girdiler (
  id bigint generated always as identity primary key,
  ad text not null unique,
  kategori text,
  birim text not null,
  ambalaj_miktari numeric(12, 3),
  ambalaj_birimi text,
  analiz text,
  stoklu boolean not null default true,
  aktif boolean not null default true,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);

-- Dekar basina varsayilan doz (girdinin biriminde), mahsul bazli.
create table girdi_dozlari (
  girdi_id bigint not null references girdiler (id),
  mahsul text not null,
  doz_da numeric(12, 4) not null check (doz_da >= 0),
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp(),
  primary key (girdi_id, mahsul)
);

create table mazot_katsayilari (
  id bigint generated always as identity primary key,
  mahsul text not null,
  islem text not null,
  litre_da numeric(8, 3) not null check (litre_da >= 0),
  gecis_sayisi numeric(6, 2) not null default 1 check (gecis_sayisi >= 0),
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp(),
  unique (mahsul, islem)
);

create table gider_kategorileri (
  id bigint generated always as identity primary key,
  ad text not null unique,
  ust_kategori text not null,
  personel_mi boolean not null default false,
  -- false: mahsul dekar maliyetine girmez (yatirim, kredi faizi, kira: ayri hesaplanir/gosterilir)
  maliyete_girer boolean not null default true,
  aktif boolean not null default true,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);

insert into gider_kategorileri (ad, ust_kategori, personel_mi) values
  ('Tohum', 'Girdi', false),
  ('Gübre', 'Girdi', false),
  ('İlaç', 'Girdi', false),
  ('Mazot', 'Girdi', false),
  ('İşçilik - şoför/operatör', 'Personel', true),
  ('İşçilik - yevmiyeli', 'Personel', true),
  ('Yemek ve iaşe', 'Personel', false),
  ('Makine bakım-onarım ve yedek parça', 'Makine', false),
  ('Biçerdöver ve hizmet alımı', 'Hizmet', false),
  ('Nakliye', 'Hizmet', false),
  ('TARSİM ve sigorta', 'Genel', false),
  ('Kredi faizi ve banka masrafı', 'Finans', false),
  ('Elektrik/su/telefon', 'Genel', false),
  ('Vergi/harç/aidat', 'Genel', false),
  ('Makine ve ekipman yatırımı', 'Yatırım', false),
  ('Kira', 'Kira', false),
  ('Diğer', 'Genel', false);
update gider_kategorileri set maliyete_girer = false
 where ad in ('Makine ve ekipman yatırımı', 'Kredi faizi ve banka masrafı', 'Kira');

-- Anahtar/deger ayarlari (son_yedek_zamani gibi).
create table ayarlar (
  anahtar text primary key,
  deger text,
  guncelleme_zamani timestamptz not null default clock_timestamp()
);

-- Paranin yillik maliyeti, tarihceli: odeme gunundeki oran kullanilir.
create table finansman_oranlari (
  gecerli_tarih date primary key,
  yillik_yuzde numeric(7, 3) not null check (yillik_yuzde >= 0),
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);

-- Urun parasinin eline gectigi tarih: firsat maliyetinin bitis noktasi.
create table mahsul_satis_tarihleri (
  id bigint generated always as identity primary key,
  sezon_id bigint not null references sezonlar (id),
  mahsul text not null,
  satis_tarihi date not null,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp(),
  unique (sezon_id, mahsul)
);

create table yoneticiler (
  kullanici_id uuid primary key,
  eposta text not null unique,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);

-- guncelleme_zamani tetikleyicileri
do $$
declare t text;
begin
  foreach t in array array['sezonlar', 'muhataplar', 'tarlalar', 'girdiler', 'girdi_dozlari',
    'mazot_katsayilari', 'gider_kategorileri', 'ayarlar', 'finansman_oranlari',
    'mahsul_satis_tarihleri', 'yoneticiler']
  loop
    execute format('create trigger %I before update on %I for each row execute function zaman_damgasi()',
                   t || '_zaman', t);
  end loop;
end $$;
