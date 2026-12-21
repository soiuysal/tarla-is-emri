-- urun alt kapisi: satis tahsilatlari, satislar.tahsil_tarihi tahsilattan turer, urun_defteri gorunumu.
-- Tum fonksiyonlar invoker (security definer degil); erisimi tablo politikalari belirler.

create table satis_tahsilatlari (
  id bigint generated always as identity primary key,
  ciftlik_id uuid not null default finans_ciftlik() references isletme.ciftlikler (ciftlik_id),
  satis_id bigint not null references satislar (id),
  tarih date not null,
  tutar numeric(14, 2) not null check (tutar > 0),
  yontem text not null check (yontem in ('nakit', 'havale', 'kart', 'cek')),
  islem_no uuid not null default gen_random_uuid(),
  notlar text,
  iptal boolean not null default false,
  olusturma_zamani timestamptz not null default clock_timestamp(),
  guncelleme_zamani timestamptz not null default clock_timestamp()
);
create trigger satis_tahsilatlari_zaman before update on satis_tahsilatlari for each row execute function zaman_damgasi();
create index satis_tahsilatlari_satis on satis_tahsilatlari (satis_id);
create index satis_tahsilatlari_islem on satis_tahsilatlari (islem_no);

create function satis_tahsilati_dogrula() returns trigger language plpgsql as $$
declare
  v_satis satislar%rowtype;
  v_diger numeric;
begin
  if new.iptal then return new; end if;
  select * into v_satis from satislar where id = new.satis_id for update;
  if v_satis.iptal then raise exception 'İptal edilmiş satışa tahsilat girilemez.'; end if;
  if new.tarih < v_satis.tarih then
    raise exception 'Tahsilat tarihi satış tarihinden önce olamaz.';
  end if;
  select coalesce(sum(tutar), 0) into v_diger from satis_tahsilatlari
   where satis_id = new.satis_id and not iptal and id is distinct from new.id;
  if v_diger + new.tutar > v_satis.net_tutar then
    raise exception 'Tahsilat, kalan alacağı aşıyor.';
  end if;
  return new;
end $$;
create trigger satis_tahsilatlari_dogrula before insert or update on satis_tahsilatlari
  for each row execute function satis_tahsilati_dogrula();

alter table satis_tahsilatlari enable row level security;
create policy kapi_hepsi on satis_tahsilatlari for all to authenticated
  using (yonetici_mi() and finans_kapisi(ciftlik_id, 'finans.urun'))
  with check (yonetici_mi() and finans_kapisi(ciftlik_id, 'finans.urun'));
revoke all on satis_tahsilatlari from public, anon, authenticated;
grant select, insert, update on satis_tahsilatlari to authenticated, service_role;
grant usage, select on all sequences in schema public to service_role;

-- Eski tahsil_tarihi degerleri tek tahsilat olarak tasinir (tahsil_tarihi degismez; iptal satislar atlanir).
insert into satis_tahsilatlari (satis_id, tarih, tutar, yontem, notlar)
select id, tahsil_tarihi, net_tutar, 'havale', 'Eski tahsil tarihinden aktarıldı'
  from satislar where tahsil_tarihi is not null and not iptal and net_tutar > 0;

-- tahsil_tarihi: tahsilatlar net tutari karsiliyorsa en son tahsilat tarihi, degilse bos.
create function satis_tahsil_tarihi_yenile(p_satis_id bigint) returns void language plpgsql as $$
declare v_yeni date;
begin
  select case when coalesce(sum(t.tutar), 0) >= s.net_tutar and count(t.id) > 0 then max(t.tarih) end
    into v_yeni
    from satislar s left join satis_tahsilatlari t on t.satis_id = s.id and not t.iptal
   where s.id = p_satis_id group by s.id, s.net_tutar;
  perform set_config('finans.tahsil_yenile', 'evet', true);
  update satislar set tahsil_tarihi = v_yeni where id = p_satis_id and tahsil_tarihi is distinct from v_yeni;
  perform set_config('finans.tahsil_yenile', '', true);
end $$;

create function satis_tahsilati_sonrasi() returns trigger language plpgsql as $$
begin
  perform satis_tahsil_tarihi_yenile(new.satis_id);
  return null;
end $$;
create trigger satis_tahsilatlari_yenile after insert or update on satis_tahsilatlari
  for each row execute function satis_tahsilati_sonrasi();

create function satis_tahsil_tarihi_koru() returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('finans.tahsil_yenile', true), '') = 'evet' then return new; end if;
  if tg_op = 'INSERT' and new.tahsil_tarihi is null then return new; end if;
  if tg_op = 'UPDATE' and new.tahsil_tarihi is not distinct from old.tahsil_tarihi then return new; end if;
  raise exception 'Tahsilat, tahsilat kaydıyla girilir.';
end $$;
create trigger satislar_tahsil_koru before insert or update of tahsil_tarihi on satislar
  for each row execute function satis_tahsil_tarihi_koru();

create function satis_tahsilati_ekle(p_satis_id bigint, p_tarih date, p_tutar numeric, p_yontem text,
                                     p_not text, p_islem_no uuid) returns bigint
  language plpgsql as $$
declare v_id bigint;
begin
  insert into satis_tahsilatlari (satis_id, tarih, tutar, yontem, notlar, islem_no)
  values (p_satis_id, p_tarih, p_tutar, p_yontem, p_not, coalesce(p_islem_no, gen_random_uuid()))
  returning id into v_id;
  return v_id;
end $$;

-- Ayni islem_no'lu tahsilatlari iptal eder; kac satir iptal edildigini dondurur.
create function satis_islem_iptal(p_islem_no uuid) returns integer
  language plpgsql as $$
declare v_n integer;
begin
  update satis_tahsilatlari set iptal = true where islem_no = p_islem_no and not iptal;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Eski Satislar sekmesi icin: tarih verilirse kalan alacak o gun havale ile tahsil edilir; null ise satisin tum tahsilatlari iptal edilir.
create function satis_tahsil_et(p_satis_id bigint, p_tarih date) returns void
  language plpgsql as $$
declare v_kalan numeric;
begin
  if p_tarih is null then
    update satis_tahsilatlari set iptal = true where satis_id = p_satis_id and not iptal;
    return;
  end if;
  select s.net_tutar - coalesce((select sum(t.tutar) from satis_tahsilatlari t where t.satis_id = s.id and not t.iptal), 0)
    into v_kalan from satislar s where s.id = p_satis_id for update;
  if v_kalan > 0 then
    insert into satis_tahsilatlari (satis_id, tarih, tutar, yontem) values (p_satis_id, p_tarih, v_kalan, 'havale');
  end if;
end $$;

-- Defter satirlari (18 sutun, plan "Ledger row shape"). Iptal edilmis satis ve tahsilatlar yok.
create view urun_defteri with (security_invoker = true) as
select finans_ciftlik() as ciftlik_id, 'satis'::text as kaynak, s.id::bigint as kaynak_id,
       ('satis:' || s.id)::text as yukumluluk, 'beklenen'::text as durum, 'giris'::text as yon,
       s.beklenen_tahsilat::date as tarih, s.sezon_id::bigint as sezon_id,
       s.alici_id::bigint as muhatap_id, 'satis'::text as ne, s.mahsul::text as mahsul, null::bigint as tarla_id,
       'TL'::text as birim, s.net_tutar::numeric as miktar, s.net_tutar::numeric as tl_karsilik,
       null::text as yontem, null::uuid as islem_no, (s.mahsul || ' satışı')::text as aciklama
  from satislar s where not s.iptal
union all
select t.ciftlik_id, 'satis_tahsilat', t.id, 'satis:' || t.satis_id, 'gerceklesen', 'giris',
       t.tarih, (select z.id from sezonlar z where t.tarih between z.baslangic and z.bitis),
       s.alici_id, 'satis', s.mahsul, null,
       'TL', t.tutar::numeric, t.tutar::numeric, t.yontem, t.islem_no, t.notlar
  from satis_tahsilatlari t join satislar s on s.id = t.satis_id
 where not t.iptal and not s.iptal;

revoke all on function satis_tahsilati_dogrula() from public, anon;
revoke all on function satis_tahsil_tarihi_yenile(bigint) from public, anon;
revoke all on function satis_tahsilati_sonrasi() from public, anon;
revoke all on function satis_tahsil_tarihi_koru() from public, anon;
revoke all on function satis_tahsilati_ekle(bigint, date, numeric, text, text, uuid) from public, anon;
revoke all on function satis_islem_iptal(uuid) from public, anon;
revoke all on function satis_tahsil_et(bigint, date) from public, anon;
grant execute on function satis_tahsilati_dogrula() to authenticated, service_role;
grant execute on function satis_tahsil_tarihi_yenile(bigint) to authenticated, service_role;
grant execute on function satis_tahsilati_sonrasi() to authenticated, service_role;
grant execute on function satis_tahsil_tarihi_koru() to authenticated, service_role;
grant execute on function satis_tahsilati_ekle(bigint, date, numeric, text, text, uuid) to authenticated, service_role;
grant execute on function satis_islem_iptal(uuid) to authenticated, service_role;
grant execute on function satis_tahsil_et(bigint, date) to authenticated, service_role;
revoke all on urun_defteri from public, anon, authenticated;
grant select on urun_defteri to authenticated, service_role;
