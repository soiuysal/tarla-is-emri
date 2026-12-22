-- Fieldmate, gocu 035: bir tarlanin birden cok tapusu (parseli) olabilir.
-- Her satir bir parsel; ayni tarla altinda birden cok satir. Yanlis eklenen parsel silinebilir
-- (mali kayit degildir). Pafta ve belge_baglantisi sutunlari kalir, formda gosterilmez.
-- Tek basina calistirilabilir.
alter table tarla_kadastro drop constraint if exists tarla_kadastro_tarla_id_key;
create index if not exists tarla_kadastro_tarla_idx on tarla_kadastro (tarla_id);
grant delete on tarla_kadastro to authenticated;
