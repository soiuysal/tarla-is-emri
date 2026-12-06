-- Fieldmate finans modulu, gocu 004: envanter, agirlikli ortalama maliyet, kullanim dagitimi.
-- Stoklu girdi maliyete KULLANILDIGINDA girer; kullanilan miktar sayimdan hesaplanir (beklenen - sayilan).

create table sayimlar (
  id bigint generated always as identity primary key,
  girdi_id bigint not null references girdiler (id),
  tarih date not null,
  sayilan_miktar numeric(14, 3) not null check (sayilan_miktar >= 0),
  acilis boolean not null default false,
  birim_maliyet numeric,
  iptal boolean not null default false,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);

create table stok_hareketleri (
  id bigint generated always as identity primary key,
  girdi_id bigint not null references girdiler (id),
  tarih date not null,
  tur text not null check (tur in ('giris', 'acilis', 'kullanim', 'duzeltme', 'fire')),
  miktar numeric(14, 3) not null,
  birim_maliyet numeric,            -- tam hassasiyet: ortalama maliyet bolme sonucu yuvarlanmaz
  kaynak_kalem_id bigint references alim_kalemleri (id),
  kaynak_sayim_id bigint references sayimlar (id),
  iptal boolean not null default false,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);
create index stok_hareketleri_girdi_idx on stok_hareketleri (girdi_id, tarih, id);

create table kullanim_dagitimlari (
  id bigint generated always as identity primary key,
  hareket_id bigint not null references stok_hareketleri (id),
  sezon_id bigint not null references sezonlar (id),
  mahsul text not null,
  miktar numeric(14, 3) not null,
  tutar numeric(14, 2) not null,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);
create index kullanim_dagitimlari_hareket_idx on kullanim_dagitimlari (hareket_id);

create trigger sayimlar_zaman before update on sayimlar for each row execute function zaman_damgasi();
create trigger stok_hareketleri_zaman before update on stok_hareketleri for each row execute function zaman_damgasi();
create trigger kullanim_dagitimlari_zaman before update on kullanim_dagitimlari for each row execute function zaman_damgasi();

-- Stoklu girdili alim kalemi eklenince otomatik giris (mahsup alimlarinda yok).
create or replace function stok_girisi_olustur() returns trigger
  language plpgsql as $$
declare
  v_stoklu boolean;
  v_son_sayim date;
  a alimlar%rowtype;
begin
  if new.girdi_id is null then return new; end if;
  select stoklu into v_stoklu from girdiler where id = new.girdi_id;
  if not coalesce(v_stoklu, false) then return new; end if;
  select * into a from alimlar where id = new.alim_id;
  if a.odeme_sekli = 'mahsup' then return new; end if;
  -- Gecmise donuk alim, mevcut sayimlarin kullanim hesabini bozar: sayim gununden once tarihli alim girilemez.
  select max(tarih) into v_son_sayim from sayimlar where girdi_id = new.girdi_id and not iptal;
  if v_son_sayim is not null and a.tarih < v_son_sayim then
    raise exception 'Bu girdi için % tarihli sayım var; daha eski tarihli alım girilemez.', to_char(v_son_sayim, 'DD.MM.YYYY');
  end if;
  insert into stok_hareketleri (girdi_id, tarih, tur, miktar, birim_maliyet, kaynak_kalem_id, iptal)
  values (new.girdi_id, a.tarih, 'giris', new.taban_miktar, new.tutar / new.taban_miktar, new.id, a.iptal);
  return new;
end $$;
create trigger alim_kalemleri_stok after insert on alim_kalemleri
  for each row execute function stok_girisi_olustur();

-- Alim iptal edilince / geri alinince giris hareketleri de uyar.
create or replace function stok_alim_iptali() returns trigger
  language plpgsql as $$
begin
  if new.iptal is distinct from old.iptal then
    -- Sayimdan sonra iptal, o sayimin kullanim hesabini ve mahsul maliyetini sessizce bozar.
    if new.iptal and exists (
         select 1 from alim_kalemleri k join sayimlar s on s.girdi_id = k.girdi_id and not s.iptal and s.tarih >= new.tarih
          where k.alim_id = new.id and k.girdi_id is not null
            and exists (select 1 from stok_hareketleri h where h.kaynak_kalem_id = k.id)) then
      raise exception 'Bu alımın girdisi için sonradan sayım yapılmış; alım iptal edilemez.';
    end if;
    update stok_hareketleri set iptal = new.iptal
     where kaynak_kalem_id in (select id from alim_kalemleri where alim_id = new.id);
  end if;
  return new;
end $$;
create trigger alimlar_stok_iptal after update on alimlar
  for each row execute function stok_alim_iptali();

create or replace function stok_miktari(p_girdi_id bigint, p_tarih date) returns numeric
  language sql stable as $$
  select coalesce(sum(miktar), 0) from stok_hareketleri
   where girdi_id = p_girdi_id and tarih <= p_tarih and not iptal
$$;

-- Agirlikli ortalama: giris/acilis (maliyetli) ortalamayi gunceller; kullanim, fire ve duzeltme degistirmez.
create or replace function ortalama_maliyet(p_girdi_id bigint, p_tarih date) returns numeric
  language plpgsql stable as $$
declare
  h record;
  v_stok numeric := 0;
  v_ort numeric := 0;
begin
  for h in select tur, miktar, birim_maliyet from stok_hareketleri
            where girdi_id = p_girdi_id and tarih <= p_tarih and not iptal
            order by tarih, id
  loop
    if h.tur in ('giris', 'acilis') and h.miktar > 0 and h.birim_maliyet is not null then
      if v_stok + h.miktar > 0 and v_stok > 0 then
        v_ort := (v_stok * v_ort + h.miktar * h.birim_maliyet) / (v_stok + h.miktar);
      else
        v_ort := h.birim_maliyet; -- stok sifir/negatifken yeni giris ortalamayi sifirlar
      end if;
    end if;
    v_stok := v_stok + h.miktar;
  end loop;
  return v_ort;
end $$;

-- Kullanilan miktari mahsullere dagitir: normal girdide doz x alan, mazotta litre/da x gecis x alan.
-- Agirlik yoksa tek satir 'Genel'. Yuvarlama farki son satira.
create or replace function kullanimi_dagit(p_hareket_id bigint) returns void
  language plpgsql as $$
declare
  h stok_hareketleri%rowtype;
  v_mazot boolean;
  v_miktar numeric;
  v_tutar numeric;
  v_sezon bigint;
  v_toplam_agirlik numeric;
  r record;
  v_kalan_m numeric;
  v_kalan_t numeric;
  v_m numeric;
  v_t numeric;
  v_n integer;
  v_i integer := 0;
begin
  select * into h from stok_hareketleri where id = p_hareket_id;
  if h.tur <> 'kullanim' then
    raise exception 'Yalnızca kullanım hareketi dağıtılabilir.';
  end if;
  select lower(coalesce(kategori, '')) = 'mazot' into v_mazot from girdiler where id = h.girdi_id;
  v_miktar := abs(h.miktar);
  v_tutar := round(v_miktar * h.birim_maliyet, 2);
  v_sezon := sezon_garanti(h.tarih);
  delete from kullanim_dagitimlari where hareket_id = h.id;

  create temporary table if not exists _agirliklar (mahsul text, agirlik numeric) on commit drop;
  truncate _agirliklar;
  if v_mazot then
    insert into _agirliklar
    select m.mahsul, sum(m.litre_da * m.gecis_sayisi) * al.alan
      from mazot_katsayilari m
      join (select mahsul, sum(alan_da) as alan from tarlalar where aktif and mahsul is not null group by mahsul) al
        on al.mahsul = m.mahsul
     group by m.mahsul, al.alan having sum(m.litre_da * m.gecis_sayisi) * al.alan > 0;
  else
    insert into _agirliklar
    select d.mahsul, d.doz_da * al.alan
      from girdi_dozlari d
      join (select mahsul, sum(alan_da) as alan from tarlalar where aktif and mahsul is not null group by mahsul) al
        on al.mahsul = d.mahsul
     where d.girdi_id = h.girdi_id and d.doz_da * al.alan > 0;
  end if;
  select coalesce(sum(agirlik), 0), count(*) into v_toplam_agirlik, v_n from _agirliklar;

  if v_toplam_agirlik <= 0 then
    insert into kullanim_dagitimlari (hareket_id, sezon_id, mahsul, miktar, tutar)
    values (h.id, v_sezon, 'Genel', v_miktar, v_tutar);
    return;
  end if;

  v_kalan_m := v_miktar;
  v_kalan_t := v_tutar;
  for r in select mahsul, agirlik from _agirliklar order by mahsul loop
    v_i := v_i + 1;
    if v_i = v_n then
      v_m := v_kalan_m; v_t := v_kalan_t;
    else
      v_m := round(v_miktar * r.agirlik / v_toplam_agirlik, 3);
      v_t := round(v_tutar * r.agirlik / v_toplam_agirlik, 2);
    end if;
    insert into kullanim_dagitimlari (hareket_id, sezon_id, mahsul, miktar, tutar)
    values (h.id, v_sezon, r.mahsul, v_m, v_t);
    v_kalan_m := v_kalan_m - v_m;
    v_kalan_t := v_kalan_t - v_t;
  end loop;
end $$;

-- Sayim: acilis ya da periyodik. Kullanim = beklenen - sayilan.
create or replace function sayim_kaydet(p_girdi_id bigint, p_tarih date, p_sayilan numeric,
                                        p_acilis boolean default false, p_birim_maliyet numeric default null)
  returns bigint
  language plpgsql as $$
declare
  v_sayim_id bigint;
  v_beklenen numeric;
  v_fark numeric;
  v_ort numeric;
  v_hareket bigint;
begin
  if p_acilis then
    if p_birim_maliyet is null then
      raise exception 'Açılış sayımında birim maliyet gerekli.';
    end if;
    if exists (select 1 from stok_hareketleri where girdi_id = p_girdi_id and not iptal)
       or exists (select 1 from sayimlar where girdi_id = p_girdi_id and not iptal) then
      raise exception 'Açılış sayımı yalnızca ilk sayım olabilir.';
    end if;
    insert into sayimlar (girdi_id, tarih, sayilan_miktar, acilis, birim_maliyet)
    values (p_girdi_id, p_tarih, p_sayilan, true, p_birim_maliyet) returning id into v_sayim_id;
    insert into stok_hareketleri (girdi_id, tarih, tur, miktar, birim_maliyet, kaynak_sayim_id)
    values (p_girdi_id, p_tarih, 'acilis', p_sayilan, p_birim_maliyet, v_sayim_id);
    return v_sayim_id;
  end if;

  if exists (select 1 from sayimlar where girdi_id = p_girdi_id and not iptal and tarih > p_tarih) then
    raise exception 'Sayım tarihi son sayımdan önce olamaz.';
  end if;
  insert into sayimlar (girdi_id, tarih, sayilan_miktar) values (p_girdi_id, p_tarih, p_sayilan)
  returning id into v_sayim_id;
  v_beklenen := stok_miktari(p_girdi_id, p_tarih);
  v_fark := v_beklenen - p_sayilan;
  v_ort := ortalama_maliyet(p_girdi_id, p_tarih);
  if v_fark > 0 then
    insert into stok_hareketleri (girdi_id, tarih, tur, miktar, birim_maliyet, kaynak_sayim_id)
    values (p_girdi_id, p_tarih, 'kullanim', -v_fark, v_ort, v_sayim_id) returning id into v_hareket;
    perform kullanimi_dagit(v_hareket);
  elsif v_fark < 0 then
    insert into stok_hareketleri (girdi_id, tarih, tur, miktar, birim_maliyet, kaynak_sayim_id)
    values (p_girdi_id, p_tarih, 'duzeltme', -v_fark, v_ort, v_sayim_id);
  end if;
  return v_sayim_id;
end $$;

create view stok_ozeti with (security_invoker = true) as
select g.id as girdi_id, g.ad, g.birim,
       stok_miktari(g.id, bugun()) as miktar,
       ortalama_maliyet(g.id, bugun()) as ortalama_maliyet,
       stok_miktari(g.id, bugun()) * ortalama_maliyet(g.id, bugun()) as deger
from girdiler g
where g.stoklu and g.aktif;
