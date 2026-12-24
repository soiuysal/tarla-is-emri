-- Fieldmate, goc 045: isletme kayitlarinin asil tablolari (tarlalar, isler, makineler, kisiler, konum, kayitlar, listeler).
-- Plan: docs/superpowers/plans/2026-12-24-tek-gecis.md. `ciftlikler.kayit_yeri` 'sheet' oldukca bu tablolari kimse okumaz.
-- Yazma yalniz api fonksiyonlariyla (security definer); oturumlar yalniz listelenen sutunlari RLS altinda okur.

alter table isletme.ciftlikler add column kayit_yeri text not null default 'sheet' check (kayit_yeri in ('sheet', 'vt'));

-- Ad karsilastirmasi (tarlaAdiAnahtari_): bosluklar teke iner, Turkce kucuk harf.
create function isletme.ad_anahtari(p text) returns text
  language sql immutable set search_path = pg_catalog, pg_temp
  as $$ select lower(translate(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')), 'Iİ', 'ıi')) $$;

create table isletme.tarlalar (
  ciftlik_id uuid not null references isletme.ciftlikler, tarla_id text not null check (tarla_id <> ''),
  sira int not null, ad text not null check (btrim(ad) <> ''), koy text not null default '', mahsul text not null default '',
  alan_da numeric not null default 0 check (alan_da >= 0), merkez_enlem float8, merkez_boylam float8,
  yol_tarifi_url text not null default '', geometri jsonb, aktif boolean not null default true,
  ic_not text not null default '', kaynak text not null default '' check (kaynak in ('', 'xfarm', 'uygulama', 'sinir')),
  kaynak_ad text not null default '', primary key (ciftlik_id, tarla_id));
create unique index tarlalar_ad on isletme.tarlalar (ciftlik_id, isletme.ad_anahtari(ad));

create table isletme.is_turleri (
  ciftlik_id uuid not null references isletme.ciftlikler, is_turu text not null check (is_turu <> ''),
  sira int not null, girdi_gerekir boolean not null default true, kisaltma text not null default '',
  primary key (ciftlik_id, is_turu));
create table isletme.is_hizlari (
  ciftlik_id uuid not null references isletme.ciftlikler, is_turu text not null check (is_turu <> ''),
  alt_tur text not null default '', dekar_saat numeric not null check (dekar_saat > 0),
  primary key (ciftlik_id, is_turu, alt_tur));

-- tarla_adi: isin tasidigi ad. grup_id ve kaynaklar kayitlar'dan turetilir (isletme.is_izi_tazele).
create table isletme.is_emirleri (
  ciftlik_id uuid not null references isletme.ciftlikler, is_id text not null check (is_id <> ''), sira int not null,
  planlanan_tarih date, bitis_tarihi date, tarla_id text, tarla_adi text not null default '',
  is_turu text not null default '', alt_tur text not null default '', alan_da numeric not null default 0,
  plan_notu text not null default '',
  durum text not null default 'Yapılacak' check (durum in ('Yapılacak', 'Başlandı', 'Yarım kaldı', 'Tamamlandı', 'İptal')),
  ilerleme_yuzde int check (ilerleme_yuzde between 0 and 100), baslayanlar text[] not null default '{}',
  baslama_zamani timestamptz, tamamlayan text not null default '', tamamlanma_zamani timestamptz,
  sofor_notu text not null default '', su_lt_da numeric check (su_lt_da >= 0), planli_makineler text[] not null default '{}',
  hava jsonb, hava_bekliyor boolean not null default false, grup_id text not null default '',
  baslama_kaynagi text not null default '' check (baslama_kaynagi in ('', 'sofor', 'yonetici')),
  tamamlama_kaynagi text not null default '' check (tamamlama_kaynagi in ('', 'sofor', 'yonetici')),
  son_guncelleme timestamptz not null default now(),
  primary key (ciftlik_id, is_id), foreign key (ciftlik_id, tarla_id) references isletme.tarlalar);
create index is_emirleri_tarla on isletme.is_emirleri (ciftlik_id, tarla_id);
create table isletme.is_girdileri (
  ciftlik_id uuid not null, is_id text not null, sira int not null check (sira between 1 and 3),
  girdi_adi text not null check (girdi_adi <> ''), doz numeric check (doz >= 0),
  primary key (ciftlik_id, is_id, sira), foreign key (ciftlik_id, is_id) references isletme.is_emirleri on delete cascade);

-- konu_id: is_id ya da makine/servis/plan kimligi. Yalniz eklenir. sofor: adina yazilan kisi (yonetici isaretlerinde sofor).
create table isletme.kayitlar (
  ciftlik_id uuid not null references isletme.ciftlikler, kayit_no bigint generated always as identity,
  zaman timestamptz not null default clock_timestamp(), konu_id text not null default '', kisi_id uuid references isletme.kisiler,
  sofor text not null default '', eylem text not null check (eylem <> ''), onceki_durum text not null default '',
  yeni_durum text not null default '', deger text not null default '', islem_id text not null default '',
  primary key (ciftlik_id, kayit_no));
create index kayitlar_konu on isletme.kayitlar (ciftlik_id, konu_id, kayit_no);
-- Islenmis istemci_islem_id'ler ve ilk yanitlari: tekrar gelen istek ikinci kez yazmaz.
create table isletme.islemler (
  ciftlik_id uuid not null references isletme.ciftlikler, islem_id text not null check (islem_id <> ''),
  eylem text not null, yanit jsonb not null, zaman timestamptz not null default now(), primary key (ciftlik_id, islem_id));

-- Kisi basina tek satir, uzerine yazilir: konum gecmisi tutulmaz.
create table isletme.konumlar (
  ciftlik_id uuid not null references isletme.ciftlikler, kisi_id uuid not null references isletme.kisiler, sofor text not null,
  enlem float8 not null check (enlem between -90 and 90), boylam float8 not null check (boylam between -180 and 180),
  dogruluk_m numeric, zaman timestamptz not null, primary key (ciftlik_id, kisi_id));

create table isletme.servisler (
  ciftlik_id uuid not null references isletme.ciftlikler, servis_id text not null check (servis_id <> ''), sira int not null,
  ad text not null, tur text not null default '', telefon text not null default '', sofor_gorebilir boolean not null default false,
  not_metni text not null default '', kisiler jsonb not null default '[]', primary key (ciftlik_id, servis_id));
create table isletme.makineler (
  ciftlik_id uuid not null references isletme.ciftlikler, makine_id text not null check (makine_id <> ''), sira int not null,
  ad text not null, tur text not null check (tur in ('Traktör', 'Römork', 'Ekipman')), ekipman_turu text not null default '',
  marka text not null default '', model text not null default '', model_yili int, satin_alma_yili int,
  seri_no text not null default '', plaka text not null default '', sayac text not null check (sayac in ('saat', 'dekar', 'yok')),
  durum text not null default 'Çalışıyor' check (durum in ('Çalışıyor', 'Arızalı', 'Serviste', 'Satıldı')),
  servis_id text, parca_kodlari text not null default '', sigorta_bitis date, garanti_bitis date, muayene_bitis date,
  kitapcik_dosya_id text not null default '', ic_not text not null default '', aktif boolean not null default true,
  foto text not null default '', ruhsat_dosya_id text not null default '',
  primary key (ciftlik_id, makine_id), foreign key (ciftlik_id, servis_id) references isletme.servisler);
create table isletme.bakim_planlari (
  ciftlik_id uuid not null, plan_id text not null check (plan_id <> ''), sira int not null, makine_id text not null,
  bakim_adi text not null, aralik_saat int, aralik_dekar int, aralik_ay int, ilk_saat int, kaynak text not null default '',
  onayli boolean not null default true, aktif boolean not null default true,
  primary key (ciftlik_id, plan_id), foreign key (ciftlik_id, makine_id) references isletme.makineler);
create table isletme.bakim_kayitlari (
  ciftlik_id uuid not null, kayit_id text not null check (kayit_id <> ''), sira int not null, makine_id text not null,
  tarih date not null, saat numeric, plan_idler text[] not null default '{}', yapilanlar text not null default '',
  yapan text not null default '', giren text not null default '', not_metni text not null default '',
  gecersiz boolean not null default false,
  primary key (ciftlik_id, kayit_id), foreign key (ciftlik_id, makine_id) references isletme.makineler);
create table isletme.saat_okumalari (
  ciftlik_id uuid not null, okuma_id text not null check (okuma_id <> ''), sira int not null, zaman timestamptz not null,
  makine_id text not null, saat numeric not null check (saat >= 0), giren text not null default '', kaynak text not null default '',
  gecersiz boolean not null default false, kayit_id text,
  primary key (ciftlik_id, okuma_id), foreign key (ciftlik_id, makine_id) references isletme.makineler,
  foreign key (ciftlik_id, kayit_id) references isletme.bakim_kayitlari);
create table isletme.bakim_anlatimlari (
  ciftlik_id uuid not null, plan_id text not null, gerekenler text not null default '', adimlar text not null default '',
  dikkat text not null default '', sayfalar text not null default '', resimler text not null default '',
  primary key (ciftlik_id, plan_id), foreign key (ciftlik_id, plan_id) references isletme.bakim_planlari);
create table isletme.makine_belgeleri (
  ciftlik_id uuid not null, belge_id text not null check (belge_id <> ''), sira int not null, makine_id text not null, ad text not null,
  dosya_id text not null, zaman timestamptz not null default now(), aktif boolean not null default true,
  primary key (ciftlik_id, belge_id), foreign key (ciftlik_id, makine_id) references isletme.makineler);
create table isletme.is_makineleri (
  ciftlik_id uuid not null, is_id text not null, sofor text not null check (sofor <> ''), sira int not null,
  traktor_id text, ekipman_id text, zaman timestamptz not null default now(),
  primary key (ciftlik_id, is_id, sofor), foreign key (ciftlik_id, is_id) references isletme.is_emirleri on delete cascade,
  foreign key (ciftlik_id, traktor_id) references isletme.makineler, foreign key (ciftlik_id, ekipman_id) references isletme.makineler);

create table isletme.ayarlar (
  ciftlik_id uuid not null references isletme.ciftlikler, anahtar text not null check (anahtar <> ''), deger text not null default '',
  primary key (ciftlik_id, anahtar));

-- Kisisel bilgiler ve giris. Kod ve cihaz anahtari yalniz ozet olarak durur; hicbir oturum bu iki tabloyu okuyamaz.
create table isletme.sofor_bilgileri (
  ciftlik_id uuid not null references isletme.ciftlikler, kisi_id uuid not null references isletme.kisiler,
  telefon text not null default '', foto text not null default '', not_metni text not null default '',
  kod_tuz text not null default '', kod_ozet text not null default '',
  yanlis_sayisi int not null default 0, yanlis_zamani timestamptz, kilit_bitis timestamptz,
  gun date, gunluk_yanlis int not null default 0, primary key (ciftlik_id, kisi_id));
create table isletme.cihaz_oturumlari (
  token_ozet text primary key check (token_ozet ~ '^[0-9a-f]{64}$'), ciftlik_id uuid not null references isletme.ciftlikler,
  kisi_id uuid not null references isletme.kisiler, olusturma timestamptz not null default now());
create index cihaz_oturumlari_kisi on isletme.cihaz_oturumlari (ciftlik_id, kisi_id);

-- ---- RLS ve okuma yetkileri: listede olmayan tablo ve sutun oturumlara kapali ----
do $$
declare t text;
begin
  foreach t in array array['tarlalar', 'is_turleri', 'is_hizlari', 'is_emirleri', 'is_girdileri', 'kayitlar', 'islemler', 'konumlar',
      'servisler', 'makineler', 'bakim_planlari', 'bakim_kayitlari', 'saat_okumalari', 'bakim_anlatimlari', 'makine_belgeleri',
      'is_makineleri', 'ayarlar', 'sofor_bilgileri', 'cihaz_oturumlari'] loop
    execute format('alter table isletme.%I enable row level security', t);
    execute format('revoke all on isletme.%I from public, anon, authenticated', t);
  end loop;
end $$;

grant select (ciftlik_id, tarla_id, sira, ad, koy, mahsul, alan_da, merkez_enlem, merkez_boylam, yol_tarifi_url, geometri, aktif)
  on isletme.tarlalar to authenticated;
grant select on isletme.is_turleri, isletme.is_emirleri, isletme.is_girdileri, isletme.is_makineleri, isletme.ayarlar,
  isletme.servisler to authenticated;
grant select (ciftlik_id, sofor, enlem, boylam, zaman) on isletme.konumlar to authenticated;
grant select (ciftlik_id, makine_id, sira, ad, tur, ekipman_turu, marka, model, sayac, durum, aktif) on isletme.makineler to authenticated;

-- Cagiranin bu kapiyi okuyabildigi ciftlikler. Politikalarda alt sorgu olarak durur: satir basina degil, sorgu basina bir kez calisir.
create function isletme.izinli_ciftlikler(p_kapi text, p_hepsi boolean default false) returns uuid[]
  language sql stable security definer set search_path = isletme, pg_temp
  as $$ select coalesce(array_agg(u.ciftlik_id), '{}') from isletme.uyelikler u join isletme.kisiler k using (kisi_id)
          where k.auth_kullanici_id = auth.uid() and u.aktif
            and case when p_hepsi then isletme.izin_kapsami(u.ciftlik_id, p_kapi, 'okur') = 'hepsi' else isletme.izin_kapsami(u.ciftlik_id, p_kapi, 'okur') is not null end $$;
revoke all on function isletme.izinli_ciftlikler(text, boolean) from public, anon, authenticated;
grant execute on function isletme.izinli_ciftlikler(text, boolean) to authenticated;

create policy oku on isletme.tarlalar for select to authenticated using (ciftlik_id = any ((select isletme.izinli_ciftlikler('tarlalar'))::uuid[]));
create policy oku on isletme.is_turleri for select to authenticated using (ciftlik_id = any ((select isletme.izinli_ciftlikler('isler.havuz'))::uuid[]));
create policy oku on isletme.is_emirleri for select to authenticated using (ciftlik_id = any ((select isletme.izinli_ciftlikler('isler.havuz'))::uuid[]));
create policy oku on isletme.is_girdileri for select to authenticated using (ciftlik_id = any ((select isletme.izinli_ciftlikler('isler.havuz'))::uuid[]));
create policy oku on isletme.konumlar for select to authenticated using (ciftlik_id = any ((select isletme.izinli_ciftlikler('konum'))::uuid[]));
create policy oku on isletme.makineler for select to authenticated using (ciftlik_id = any ((select isletme.izinli_ciftlikler('makineler.sofor'))::uuid[])
  or ciftlik_id = any ((select isletme.izinli_ciftlikler('makineler'))::uuid[]));
create policy oku on isletme.is_makineleri for select to authenticated using (ciftlik_id = any ((select isletme.izinli_ciftlikler('makineler.sofor'))::uuid[])
  or ciftlik_id = any ((select isletme.izinli_ciftlikler('makineler'))::uuid[]));
create policy oku on isletme.servisler for select to authenticated using (ciftlik_id = any ((select isletme.izinli_ciftlikler('makineler'))::uuid[])
  and ciftlik_id = any ((select isletme.izinli_ciftlikler('hassas.telefon', true))::uuid[]));
create policy oku on isletme.ayarlar for select to authenticated using (
  (anahtar in ('yenileme_saniye', 'konum_saniye', 'saat_dilimi', 'okuma_kaynagi', 'yonetici_okuma_kaynagi')
    and ciftlik_id = any ((select isletme.izinli_ciftlikler('tarlalar'))::uuid[]))
  or ciftlik_id = any ((select isletme.izinli_ciftlikler('yetki'))::uuid[]));

-- ---- Degisiklik numaralari: cumle basina bir artis ----
create function isletme.kapi_arttir(p_ciftlik uuid, p_kapi text) returns void
  language sql set search_path = isletme, pg_temp
  as $$ insert into isletme.degisiklikler as d (ciftlik_id, kapi, no) values (p_ciftlik, p_kapi, 1)
        on conflict (ciftlik_id, kapi) do update set no = d.no + 1 $$;
create function isletme.kapi_tetik() returns trigger
  language plpgsql security definer set search_path = isletme, pg_temp
  as $$
  declare v_c uuid; v_kapi text;
  begin
    for v_c in select distinct ciftlik_id from satirlar loop
      foreach v_kapi in array tg_argv loop perform isletme.kapi_arttir(v_c, v_kapi); end loop;
    end loop;
    return null;
  end $$;
do $$
declare r record; o record;
begin
  -- Is emri ve is hizi, saat tahmini ile bakim durumunu da degistirir.
  for r in select * from (values ('tarlalar', '''tarlalar'''), ('is_turleri', '''isler'''), ('is_emirleri', '''isler'', ''makineler'''),
      ('is_girdileri', '''isler'''), ('is_makineleri', '''makineler'''), ('is_hizlari', '''makineler'''), ('makineler', '''makineler'''),
      ('servisler', '''makineler'''), ('saat_okumalari', '''makineler'''), ('bakim_planlari', '''makineler'''),
      ('bakim_kayitlari', '''makineler'''), ('bakim_anlatimlari', '''makineler'''), ('konumlar', '''konum'''),
      ('ayarlar', '''ayarlar''')) x (tablo, kapilar) loop
    for o in select * from (values ('insert', 'new'), ('update', 'new'), ('delete', 'old')) y (olay, hangi) loop
      execute format('create trigger kapi_%2$s after %2$s on isletme.%1$I referencing %3$s table as satirlar
        for each statement execute function isletme.kapi_tetik(%4$s)', r.tablo, o.olay, o.hangi, r.kapilar);
    end loop;
  end loop;
end $$;

-- ---- Gunluk yedek: yeni asil tablolar. Kod ozeti yedege girmez; cihaz_oturumlari ve islemler hic okunmaz. ----
create or replace function api.yedek_oku(p_tablo text) returns jsonb
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare v_satirlar jsonb;
  begin
    if p_tablo is null or p_tablo <> all (array['ciftlikler', 'kisiler', 'uyelikler', 'rol_izinleri', 'tarlalar', 'is_turleri',
        'is_hizlari', 'is_emirleri', 'is_girdileri', 'kayitlar', 'konumlar', 'servisler', 'makineler', 'bakim_planlari',
        'bakim_kayitlari', 'saat_okumalari', 'bakim_anlatimlari', 'makine_belgeleri', 'is_makineleri', 'ayarlar', 'sofor_bilgileri']) then
      return jsonb_build_object('ok', false, 'hata', 'bilinmeyen_tablo');
    end if;
    execute format('select coalesce(jsonb_agg(to_jsonb(t) - array[''kod_tuz'', ''kod_ozet'']), ''[]''::jsonb) from isletme.%I t', p_tablo)
      into v_satirlar;
    return jsonb_build_object('ok', true, 'satirlar', v_satirlar);
  end $$;

revoke all on function isletme.ad_anahtari(text), isletme.kapi_arttir(uuid, text), isletme.kapi_tetik() from public, anon, authenticated;
