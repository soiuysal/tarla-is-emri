-- 054: is formu — is basina 6 girdiye kadar, `Diger` is turu ve zorunlu aciklamasi.

alter table isletme.is_girdileri drop constraint is_girdileri_sira_check;
alter table isletme.is_girdileri add constraint is_girdileri_sira_check check (sira between 1 and 6);

do $$
declare v_eski text; v_yeni text;
begin
  v_eski := pg_get_functiondef('isletme.girdiler_coz(jsonb,jsonb,text[])'::regprocedure);
  v_yeni := replace(v_eski, 'if jsonb_array_length(v) > 3 then', 'if jsonb_array_length(v) > 6 then');
  if v_yeni = v_eski then raise exception 'girdi siniri bulunamadi'; end if;
  execute v_yeni;

  v_eski := pg_get_functiondef('isletme.durum_isleri(uuid,text,text,boolean,text,text,text)'::regprocedure);
  v_yeni := replace(v_eski, $a$(3, isletme.hucre(e.v, 'girdi_3'), isletme.hucre(e.v, 'doz_3'))) g (n, ad, doz)$a$,
    $b$(3, isletme.hucre(e.v, 'girdi_3'), isletme.hucre(e.v, 'doz_3')),
                         (4, isletme.hucre(e.v, 'girdi_4'), isletme.hucre(e.v, 'doz_4')),
                         (5, isletme.hucre(e.v, 'girdi_5'), isletme.hucre(e.v, 'doz_5')),
                         (6, isletme.hucre(e.v, 'girdi_6'), isletme.hucre(e.v, 'doz_6'))) g (n, ad, doz)$b$);
  if v_yeni = v_eski then raise exception 'girdi listesi bulunamadi'; end if;
  execute v_yeni;

  v_eski := pg_get_functiondef('isletme.e_is_olustur(uuid,uuid,text,text,jsonb)'::regprocedure);
  v_yeni := replace(v_eski, $a$    v_su := isletme.olcu_coz(p -> 'su_lt_da');$a$,
    $b$    if v_tur = 'Diğer' and isletme.metin(p, 'alt_tur') = '' then return isletme.hata('alt_tur_gerekli'); end if;
    v_su := isletme.olcu_coz(p -> 'su_lt_da');$b$);
  if v_yeni = v_eski then raise exception 'is_olustur denetimi bulunamadi'; end if;
  execute v_yeni;
end $$;

insert into isletme.is_turleri (ciftlik_id, is_turu, sira, girdi_gerekir, kisaltma)
  select c.ciftlik_id, 'Diğer', coalesce((select max(t.sira) + 1 from isletme.is_turleri t where t.ciftlik_id = c.ciftlik_id), 0), false, 'Dİ'
    from isletme.ciftlikler c
  on conflict do nothing;
-- /diger
