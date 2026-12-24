-- Fieldmate, goc 041: gunluk yedek icin `isletme` semasindaki asil tablolarin okunmasi (docs/features/09-finance.md 9.5).
-- `isletme` PostgREST'e acik degildir; ayna_* tablolari Sheet'in kopyasi oldugundan yedeklenmez.
-- Tek basina calistirilabilir; hicbir satiri degistirmez.

create function api.yedek_oku(p_tablo text) returns jsonb
  language plpgsql stable security definer set search_path = isletme, pg_temp
  as $$
  declare v_satirlar jsonb;
  begin
    if p_tablo is null or p_tablo <> all (array['ciftlikler', 'kisiler', 'uyelikler', 'rol_izinleri']) then
      return jsonb_build_object('ok', false, 'hata', 'bilinmeyen_tablo');
    end if;
    execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]''::jsonb) from isletme.%I t', p_tablo) into v_satirlar;
    return jsonb_build_object('ok', true, 'satirlar', v_satirlar);
  end $$;

revoke all on function api.yedek_oku(text) from public, anon, authenticated;
grant execute on function api.yedek_oku(text) to service_role;
