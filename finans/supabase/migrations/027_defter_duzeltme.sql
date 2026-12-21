-- defter duzeltmeleri (dilim 1 son inceleme):
-- 1) Eski sekmelerin ve gocten onceki odemelerin islem_no'su bos; Cari'den iptal edilemiyorlardi.
--    Varsayilan gen_random_uuid() + bos olanlari doldur.
-- 2) Pesin harcama iptali yalniz odemeyi iptal ediyordu; alim gecikmis borc olarak geri geliyordu.
--    Alim da ayni islem_no'yu tasir ve alim_islem_iptal onu da iptal eder.
-- Tum fonksiyonlar invoker (security definer degil); erisimi tablo politikalari belirler.

alter table odemeler alter column islem_no set default gen_random_uuid();
alter table kira_odemeleri alter column islem_no set default gen_random_uuid();

-- Dogrulama tetikleyicileri her UPDATE'te tutari / alimin iptalini yeniden denetler; tarihsel satirlar
-- (ornek: alimi sonradan iptal edilmis odeme) doldurmada hata vermesin diye kapatilip acilir.
alter table odemeler disable trigger odemeler_dogrula;
update odemeler set islem_no = gen_random_uuid() where islem_no is null;
alter table odemeler enable trigger odemeler_dogrula;

alter table kira_odemeleri disable trigger kira_odemeleri_dogrula;
update kira_odemeleri set islem_no = gen_random_uuid() where islem_no is null;
alter table kira_odemeleri enable trigger kira_odemeleri_dogrula;

alter table alimlar add column islem_no uuid;
create index alimlar_islem on alimlar (islem_no);

-- 023 ile ayni davranis ve hata metinleri; tek islem_no hem alima hem odemesine yazilir.
create or replace function pesin_harcama_kaydet(p_taslak jsonb) returns bigint
  language plpgsql as $$
declare
  v_tutar numeric := nullif(p_taslak->>'tutar', '')::numeric;
  v_yontem text := p_taslak->>'yontem';
  v_tarih date := (p_taslak->>'tarih')::date;
  v_kategori bigint := nullif(p_taslak->>'kategori_id', '')::bigint;
  v_personel bigint := nullif(p_taslak->>'personel_id', '')::bigint;
  v_islem uuid := gen_random_uuid();
  v_alim_id bigint;
begin
  if v_tutar is null or v_tutar <= 0 then
    raise exception 'Tutar sıfırdan büyük olmalı.';
  end if;
  if v_yontem is null or v_yontem not in ('nakit', 'havale', 'kart', 'cek') then
    raise exception 'Ödeme şekli geçersiz.';
  end if;
  if v_tarih is null then
    raise exception 'Tarih gerekli.';
  end if;
  if v_kategori is null then
    raise exception 'Kategori seçilmeli.';
  end if;
  if v_personel is null and exists (select 1 from gider_kategorileri where id = v_kategori and personel_mi) then
    raise exception 'Personel seçilmeli.';
  end if;
  v_alim_id := alim_kaydet(jsonb_build_object(
    'tarih', v_tarih, 'muhatap_id', p_taslak->'muhatap_id', 'odeme_sekli', 'nakit', 'not', p_taslak->'not',
    'kalemler', jsonb_build_array(jsonb_build_object(
      'kategori_id', v_kategori, 'personel_id', v_personel, 'mahsul', p_taslak->'mahsul',
      'aciklama', p_taslak->'aciklama', 'tutar', v_tutar))));
  update alimlar set islem_no = v_islem where id = v_alim_id;
  perform alim_odemesi_ekle(v_alim_id, v_tarih, v_tutar, v_yontem, null, v_islem);
  return v_alim_id;
end $$;

-- Ayni islem_no'lu odemeleri, sonra alimlari (pesin harcama) iptal eder; toplam iptal sayisini dondurur.
-- Sira: once odeme (odeme_dogrula iptal satirinda erken doner), sonra alim (alim_dogrula yalniz vade denetler).
create or replace function alim_islem_iptal(p_islem_no uuid) returns integer
  language plpgsql as $$
declare v_n integer; v_a integer;
begin
  update odemeler set iptal = true where islem_no = p_islem_no and not iptal;
  get diagnostics v_n = row_count;
  update alimlar set iptal = true where islem_no = p_islem_no and not iptal;
  get diagnostics v_a = row_count;
  return v_n + v_a;
end $$;

revoke all on function pesin_harcama_kaydet(jsonb) from public, anon;
revoke all on function alim_islem_iptal(uuid) from public, anon;
grant execute on function pesin_harcama_kaydet(jsonb) to authenticated, service_role;
grant execute on function alim_islem_iptal(uuid) to authenticated, service_role;
