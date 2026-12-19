-- defter kapisi: dort alt kapinin defter gorunumlerinin birlesimi, yukumlulukler ve tek odeme / cok yukumluluk.
-- Tum fonksiyonlar invoker (security definer degil); erisimi tablo politikalari belirler.

create view defter_hareketleri with (security_invoker = true) as
select * from stok_defteri
union all select * from kira_defteri
union all select * from kredi_defteri
union all select * from urun_defteri;

-- Bir borc ya da alacak = bir 'beklenen' defter satiri; kapanan = ayni kodlu 'gerceklesen' satirlarin toplami.
create view yukumlulukler with (security_invoker = true) as
select t.kod, t.kaynak, t.kaynak_id,
       case t.yon when 'cikis' then 'borc' else 'alacak' end::text as yon,
       t.muhatap_id, m.ad::text as muhatap_ad, t.birim, t.mahsul, t.vade_tarihi, t.sezon_id, t.aciklama,
       t.toplam, t.kapanan, t.toplam - t.kapanan as kalan,
       (case
          when t.toplam - t.kapanan <= 0 then 'kapandi'
          when t.vade_tarihi is null then 'vadesiz'
          when t.vade_tarihi < bugun() then 'gecikti'
          when t.vade_tarihi - bugun() <= 14 then 'yaklasiyor'
          else 'bekliyor'
        end)::text as vade_durumu
  from (select b.yukumluluk as kod, b.kaynak, b.kaynak_id, b.yon, b.muhatap_id, b.birim, b.mahsul,
               b.tarih as vade_tarihi, b.sezon_id, b.aciklama, b.miktar as toplam,
               coalesce((select sum(g.miktar) from defter_hareketleri g
                          where g.durum = 'gerceklesen' and g.yukumluluk = b.yukumluluk), 0)::numeric as kapanan
          from defter_hareketleri b where b.durum = 'beklenen') t
  left join muhataplar m on m.id = t.muhatap_id;

-- Tek odeme, birden cok yukumluluk. Once her sey yukumlulukler'e karsi dogrulanir, sonra yazilir.
-- p_taslak: {yon: cikis|giris, tarih, yontem, not, muhatap_id?, kapatmalar: [{kod, tutar}]}
create function odeme_kaydet(p_taslak jsonb) returns uuid
  language plpgsql as $$
declare
  v_yon text := p_taslak->>'yon';
  v_tarih date := nullif(p_taslak->>'tarih', '')::date;
  v_yontem text := p_taslak->>'yontem';
  v_not text := nullif(p_taslak->>'not', '');
  v_muhatap bigint := nullif(p_taslak->>'muhatap_id', '')::bigint;
  v_liste jsonb := coalesce(p_taslak->'kapatmalar', '[]'::jsonb);
  v_islem uuid := gen_random_uuid();
  v_kalem jsonb;
  v_kod text;
  v_tutar numeric;
  v_y yukumlulukler%rowtype;
  v_kodlar text[] := '{}';
begin
  if jsonb_typeof(v_liste) <> 'array' or jsonb_array_length(v_liste) = 0 then
    raise exception 'En az bir borç ya da alacak seçilmeli.';
  end if;
  if v_yon is null or v_yon not in ('cikis', 'giris') then
    raise exception 'Yön geçersiz.';
  end if;
  for v_kalem in select * from jsonb_array_elements(v_liste) loop
    v_kod := v_kalem->>'kod';
    if v_kod = any (v_kodlar) then
      raise exception 'Aynı kayıt iki kez seçildi.';
    end if;
    v_kodlar := v_kodlar || v_kod;
  end loop;
  for v_kalem in select * from jsonb_array_elements(v_liste) loop
    v_kod := v_kalem->>'kod';
    v_tutar := nullif(v_kalem->>'tutar', '')::numeric;
    select * into v_y from yukumlulukler where kod = v_kod;
    if not found or v_y.kalan <= 0 then
      raise exception 'Kayıt bulunamadı ya da kapanmış.';
    end if;
    if v_y.birim = 'kg' then
      raise exception 'Ürün borcu parayla kapatılamaz.';
    end if;
    if v_yon = 'cikis' and v_y.yon <> 'borc' then
      raise exception 'Para çıktı yalnız borç kapatır.';
    end if;
    if v_yon = 'giris' and v_y.yon <> 'alacak' then
      raise exception 'Para girdi yalnız alacak kapatır.';
    end if;
    if v_muhatap is not null and v_y.muhatap_id is distinct from v_muhatap then
      raise exception 'Seçilen kayıtlar başka bir kişiye ait.';
    end if;
    if v_tutar is null or v_tutar <= 0 then
      raise exception 'Tutar sıfırdan büyük olmalı.';
    end if;
    if v_tutar > v_y.kalan then
      raise exception 'Tutar, kalan tutarı aşıyor.';
    end if;
  end loop;
  for v_kalem in select * from jsonb_array_elements(v_liste) loop
    v_kod := v_kalem->>'kod';
    v_tutar := (v_kalem->>'tutar')::numeric;
    case split_part(v_kod, ':', 1)
      when 'alim' then
        perform alim_odemesi_ekle(split_part(v_kod, ':', 2)::bigint, v_tarih, v_tutar, v_yontem, v_not, v_islem);
      when 'kira' then
        perform kira_odemesi_ekle(split_part(v_kod, ':', 2)::bigint, v_tarih, v_tutar, v_yontem, v_not, v_islem);
      when 'kredi' then
        perform kredi_odemesi_ekle(split_part(v_kod, ':', 2)::bigint, v_tarih, v_tutar, v_yontem, v_not, v_islem);
      when 'satis' then
        perform satis_tahsilati_ekle(split_part(v_kod, ':', 2)::bigint, v_tarih, v_tutar, v_yontem, v_not, v_islem);
      else
        raise exception 'Kayıt bulunamadı ya da kapanmış.';
    end case;
  end loop;
  return v_islem;
end $$;

-- Bir islemin tum odemelerini (hangi alt kapida olursa olsun) iptal eder; iptal edilen satir sayisini dondurur.
create function islem_iptal(p_islem_no uuid) returns integer
  language plpgsql as $$
declare v_n integer;
begin
  v_n := alim_islem_iptal(p_islem_no) + kira_islem_iptal(p_islem_no)
       + kredi_islem_iptal(p_islem_no) + satis_islem_iptal(p_islem_no);
  if v_n = 0 then
    raise exception 'İşlem bulunamadı.';
  end if;
  return v_n;
end $$;

revoke all on function odeme_kaydet(jsonb) from public, anon;
revoke all on function islem_iptal(uuid) from public, anon;
grant execute on function odeme_kaydet(jsonb) to authenticated, service_role;
grant execute on function islem_iptal(uuid) to authenticated, service_role;
revoke all on defter_hareketleri, yukumlulukler from public, anon, authenticated;
grant select on defter_hareketleri, yukumlulukler to authenticated, service_role;
