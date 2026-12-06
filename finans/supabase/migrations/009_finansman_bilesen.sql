-- Fieldmate finans modulu, gocu 009: paranin maliyeti bilesenleri.
-- Tarimsal kredi ile karsilanan pay icin kredi faizi, kalan icin mevduat faizi uygulanir:
--   yillik_yuzde = kredi_payi/100 x kredi_yuzde + (1 - kredi_payi/100) x mevduat_yuzde
-- Bilesenler bos birakilirsa yillik_yuzde elle girilen tek oran olarak kalir (eski davranis).
alter table finansman_oranlari
  add column kredi_yuzde numeric(7, 3) check (kredi_yuzde >= 0),
  add column mevduat_yuzde numeric(7, 3) check (mevduat_yuzde >= 0),
  add column kredi_payi_yuzde numeric(6, 3) check (kredi_payi_yuzde >= 0 and kredi_payi_yuzde <= 100),
  add constraint finansman_oranlari_bilesen_ck check (
    (kredi_yuzde is null and mevduat_yuzde is null and kredi_payi_yuzde is null)
    or (kredi_yuzde is not null and mevduat_yuzde is not null and kredi_payi_yuzde is not null));

create or replace function finansman_orani_hesapla() returns trigger
  language plpgsql as $$
begin
  if new.kredi_yuzde is not null and new.mevduat_yuzde is not null and new.kredi_payi_yuzde is not null then
    new.yillik_yuzde := round(new.kredi_payi_yuzde / 100 * new.kredi_yuzde
                              + (1 - new.kredi_payi_yuzde / 100) * new.mevduat_yuzde, 3);
  end if;
  return new;
end $$;

create trigger finansman_oranlari_hesapla before insert or update on finansman_oranlari
  for each row execute function finansman_orani_hesapla();
