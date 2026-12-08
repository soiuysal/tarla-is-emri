-- Fieldmate, gocu 008: tarla detayi (mahsul gecmisi/plani ve kadastro). Yalniz yonetici.
-- yil hasat yilidir; gelecek yillar ekim planidir. Yonetim sekli tarlalar.yonetim_turu'nda,
-- kira sahibi ve sozlesme kira_sozlesmeleri/muhataplar'da durur (burada tekrarlanmaz).

create table tarla_mahsul_gecmisi (
  id bigint generated always as identity primary key,
  tarla_id bigint not null references tarlalar (id),
  yil integer not null check (yil between 1990 and 2100),
  mahsul text not null check (btrim(mahsul) <> ''),
  cins text,
  notlar text,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp(),
  unique (tarla_id, yil)
);

create table tarla_kadastro (
  id bigint generated always as identity primary key,
  tarla_id bigint not null unique references tarlalar (id),
  ada text,
  parsel text,
  pafta text,
  tapu_cinsi text,
  belge_baglantisi text,
  notlar text,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);

create trigger tarla_mahsul_gecmisi_zaman before update on tarla_mahsul_gecmisi for each row execute function zaman_damgasi();
create trigger tarla_kadastro_zaman before update on tarla_kadastro for each row execute function zaman_damgasi();

alter table tarla_mahsul_gecmisi enable row level security;
alter table tarla_kadastro enable row level security;
create policy yonetici_hepsi on tarla_mahsul_gecmisi for all to authenticated using (yonetici_mi()) with check (yonetici_mi());
create policy yonetici_hepsi on tarla_kadastro for all to authenticated using (yonetici_mi()) with check (yonetici_mi());
revoke all on tarla_mahsul_gecmisi, tarla_kadastro from public, anon, authenticated;
grant select, insert, update on tarla_mahsul_gecmisi, tarla_kadastro to authenticated, service_role;
-- Yanlis girilen bir yil silinebilsin (mali kayit degildir).
grant delete on tarla_mahsul_gecmisi to authenticated;
grant usage, select on all sequences in schema public to service_role;
