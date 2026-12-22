-- Fieldmate finans, gocu 033: sayim tarihi stok hareketlerinden once olamaz (sessiz hicbir-sey-yapmayan sayim hatasi).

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
  v_son_hareket date;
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
  -- Sayim, stok hareketlerinden (alim/kullanim) once tarihliyse beklenen stok yanlis hesaplanir ve sayim sessizce
  -- hicbir sey yapmaz (ornegin 15.000 kg alimdan once "0" saymak stogu sifirlamaz). Acikca reddet.
  select max(tarih) into v_son_hareket from stok_hareketleri where girdi_id = p_girdi_id and not iptal and tarih > p_tarih;
  if v_son_hareket is not null then
    raise exception 'Bu girdide % tarihli stok hareketi var; sayım tarihi ondan önce olamaz.', to_char(v_son_hareket, 'DD.MM.YYYY');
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
