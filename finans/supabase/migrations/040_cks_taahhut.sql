-- 040: Taahhutname (EK-5) ve kira belgeleri (docs/features/14-cks.md 14.5).
-- Belge tarihleri parselde kalir (tarla_kadastro.tasarruf_sekli, sozlesme_baslangic/bitis).
-- Liste, sezonun beyanindaki Taahhutname/Kira parsellerini hissedar ve kira alicilariyla verir.
-- Islevler security invoker: tablolarin RLS kurallari (yonetici, kira kapisi) aynen gecerli.

-- Taahhut eden ciftci: kisi kartindan ad ve TC (TC yalniz veritabaninda tutulur).
alter table cks_ayarlari add column ciftci_muhatap_id bigint references muhataplar (id) on delete set null;

create or replace function cks_taahhut_satirlari(p_yil integer)
returns table (
  kadastro_id bigint, koy text, mahalle text, ada text, parsel text,
  tapu_alani_m2 numeric, kullanilan_m2 numeric, tarla_id bigint, tarla_ad text, parsel_sayisi integer,
  tasarruf_sekli text, sozlesme_baslangic date, sozlesme_bitis date, hissedarlar jsonb, alicilar jsonb
)
language sql stable security invoker set search_path = public as $$
  select k.id, h.koy, h.mahalle, h.ada, h.parsel, k.tapu_alani_m2, h.kullanilan_m2, h.tarla_id, h.tarla_ad,
         (select count(*)::integer from tarla_kadastro x
           where x.tarla_id = h.tarla_id and coalesce(cks_metin(x.tapu_cinsi), '') not like '%mera%'),
         h.tasarruf_sekli, h.sozlesme_baslangic, h.sozlesme_bitis,
         coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'ad', m.ad, 'tc', m.tc_no, 'hisse', th.hisse, 'hisse_m2', th.hisse_m2)
                                    order by m.ad collate "C", m.id)
                     from tarla_hissedarlari th join muhataplar m on m.id = th.muhatap_id
                    where th.tarla_id = h.tarla_id), '[]'::jsonb),
         coalesce((select jsonb_agg(m.ad order by m.ad collate "C", m.id)
                     from tarla_kira_alicilari a join muhataplar m on m.id = a.muhatap_id
                    where a.tarla_id = h.tarla_id and a.aktif), '[]'::jsonb)
    from cks_hazirla(p_yil) h
    join tarla_kadastro k on k.tarla_id = h.tarla_id
                         and cks_anahtar(k.koy, k.mahalle, k.ada, k.parsel) = cks_anahtar(h.koy, h.mahalle, h.ada, h.parsel)
   where h.durum in ('beyan', 'ekle')
     and h.tasarruf_sekli in ('Taahhütname', 'Kira')
$$;

-- Isaretli parsellerin belge turunu ve tarihlerini yazar; donen deger degisen parsel sayisi.
create or replace function cks_belge_yenile(p_ids bigint[], p_tur text, p_baslangic date, p_bitis date)
returns integer
language plpgsql security invoker set search_path = public as $$
declare
  n integer;
  istenen integer := (select count(distinct x) from unnest(coalesce(p_ids, '{}')) x);
begin
  if istenen = 0 then raise exception 'Yenilenecek parsel seçilmedi.'; end if;
  if p_tur is null or p_tur not in ('Taahhütname', 'Kira') then raise exception 'Belge türü Taahhütname ya da Kira olmalı.'; end if;
  if p_baslangic is null or p_bitis is null or p_bitis <= p_baslangic then raise exception 'Bitiş tarihi başlangıçtan sonra olmalı.'; end if;
  if p_tur = 'Taahhütname' and p_bitis > p_baslangic + interval '5 years' - interval '1 day' then
    raise exception 'Taahhütname en fazla 5 yıl olabilir.';
  end if;
  update tarla_kadastro
     set tasarruf_sekli = p_tur, sozlesme_baslangic = p_baslangic, sozlesme_bitis = p_bitis
   where id = any (p_ids);
  get diagnostics n = row_count;
  if n <> istenen then raise exception 'Bazı parseller bulunamadı.'; end if;
  return n;
end;
$$;

revoke all on function cks_taahhut_satirlari(integer) from public, anon;
revoke all on function cks_belge_yenile(bigint[], text, date, date) from public, anon;
grant execute on function cks_taahhut_satirlari(integer) to authenticated, service_role;
grant execute on function cks_belge_yenile(bigint[], text, date, date) to authenticated, service_role;
