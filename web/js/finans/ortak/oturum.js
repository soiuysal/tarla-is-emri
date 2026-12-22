// Supabase Auth: parolasiz e-posta baglantisi (kayit kapali, yalniz davetli yonetici).
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../ayar.js';

export const MOCK = ['localhost', '127.0.0.1'].includes(location.hostname)
  && new URLSearchParams(location.search).has('mock');

let _istemci = null;
export function istemci() {
  if (_istemci) return _istemci;
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) throw new Error('Supabase ayarı yapılmamış (js/finans/ayar.js).');
  if (typeof supabase === 'undefined') throw new Error('Supabase kütüphanesi yüklenemedi. İnternet bağlantısını kontrol et.');
  _istemci = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, detectSessionInUrl: true } });
  return _istemci;
}

export async function girisBaglantisiGonder(eposta) {
  if (MOCK) return;
  const { error } = await istemci().auth.signInWithOtp({
    email: eposta,
    options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: false },
  });
  if (error) throw new Error('Giriş bağlantısı gönderilemedi: ' + error.message);
}

export async function oturumuAl() {
  if (MOCK) return { eposta: 'ornek@localhost' };
  const { data, error } = await istemci().auth.getSession();
  if (error) throw new Error(error.message);
  const kullanici = data.session?.user;
  return kullanici ? { eposta: kullanici.email, id: kullanici.id } : null;
}

export async function cikis() {
  if (MOCK) { location.reload(); return; }
  await istemci().auth.signOut({ scope: 'local' }); // yalniz bu cihaz (varsayilan 'global' butun cihazlari kapatir)
  location.reload();
}

export async function yoneticiMi() {
  if (MOCK) return true;
  const o = await oturumuAl();
  if (!o) return false;
  const { data, error } = await istemci().from('yoneticiler').select('kullanici_id').eq('kullanici_id', o.id);
  if (error) return false;
  return (data || []).length > 0;
}
