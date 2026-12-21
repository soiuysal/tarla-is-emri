-- Fieldmate finans: "Yaprak gübresi" gider kategorisi (yeni kalem formunda secilebilsin).
-- Ana kalem Gübre: maliyet dokumunde gubrenin icinde kalir. Tek basina calistirilabilir.
insert into gider_kategorileri (ad, ust_kategori, personel_mi, ana_kalem)
select 'Yaprak gübresi', 'Girdi', false, 'Gübre'
 where not exists (select 1 from gider_kategorileri where ad = 'Yaprak gübresi');

-- Mevcut yaprak gubresi kalemleri (Genta ZnP ve Enzyma).
update girdiler set kategori = 'Yaprak gübresi'
 where ad in ('Znp (Genta)', 'Enzyma (Genta)') and kategori = 'Gübre';
