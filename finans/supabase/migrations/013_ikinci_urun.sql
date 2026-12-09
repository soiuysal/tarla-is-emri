-- Bir tarlada ayni yil art arda birden fazla urun yetistirilebilir:
-- sira 1 = ilk (ana) urun, 2 = ondan sonra ekilen. Eski kayitlar sira 1 olur.
alter table tarla_mahsul_gecmisi
  add column sira smallint not null default 1 check (sira between 1 and 3);

alter table tarla_mahsul_gecmisi drop constraint tarla_mahsul_gecmisi_tarla_id_yil_key;

alter table tarla_mahsul_gecmisi
  add constraint tarla_mahsul_gecmisi_tarla_yil_sira unique (tarla_id, yil, sira);
