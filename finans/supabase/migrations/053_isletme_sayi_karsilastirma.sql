-- Fieldmate, goc 053: gecis karsilastirmasinda yalniz yazim yuvarlamasindan gelen sayi farki fark sayilmaz.
-- Canli veritabani float8 degeri 15 haneyle yazar (extra_float_digits = 0); telefonun konumu 17 hanelidir.
-- Hosgoru sayinin 10^-12 katidir: koordinatta milimetrenin cok altinda, her gercek degisiklik yine gorulur.
create or replace function isletme.hucre_ayni(p_alan text, p_kopya jsonb, p_yeni jsonb) returns boolean
  language plpgsql immutable set search_path = isletme, pg_temp
  as $$
  declare a text := isletme.h_metin(p_kopya); b text := isletme.h_metin(p_yeni); x numeric; y numeric;
  begin
    if jsonb_typeof(p_kopya) in ('object', 'array') or jsonb_typeof(p_yeni) in ('object', 'array') then
      return coalesce(p_kopya, 'null') = coalesce(p_yeni, 'null');
    end if;
    a := coalesce(a, ''); b := coalesce(b, '');
    if a = b or replace(a, ' ', '') = replace(b, ' ', '') then return true; end if;
    if a = '' then return (p_alan in ('aktif', 'girdi_gerekir') and b = 'Evet') or (p_alan = 'sofor_gorebilir' and b = 'Hayır')
      or (p_alan = 'alan_da' and b = '0') or (p_alan = 'durum' and b = 'Yapılacak'); end if;
    if replace(a, ',', '.') ~ '^-?[0-9]+(\.[0-9]+)?$' and b ~ '^-?[0-9]+(\.[0-9]+)?$' then
      x := replace(a, ',', '.')::numeric; y := b::numeric;
      return x = y or (jsonb_typeof(p_kopya) = 'number' and jsonb_typeof(p_yeni) = 'number' and abs(x - y) <= abs(x) * 1e-12);
    end if;
    return false;
  end $$;
