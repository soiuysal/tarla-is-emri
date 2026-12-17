// Supabase'e sunucudan sunucuya cagrilar (servis anahtari yalniz Script Properties'te).
// Basliklar, govde, anahtar ve hucre degerleri hicbir yere yazilmaz; hata metni sabittir.

function supabaseAyarliMi_() {
  var o = PropertiesService.getScriptProperties();
  return !!(o.getProperty('SUPABASE_URL') && o.getProperty('SUPABASE_SERVICE_KEY'));
}

// Yeni "sb_secret_..." anahtarlari JWT degildir: yalniz apikey gider; eski service_role JWT'si ikisiyle de gider.
function supabaseServisBasliklari_(anahtar, ek) {
  var b = { apikey: anahtar };
  if (anahtar.indexOf('eyJ') === 0) b.Authorization = 'Bearer ' + anahtar;
  Object.keys(ek || {}).forEach(function (k) { b[k] = ek[k]; });
  return b;
}

function supabaseIstek_(yol, yontem, govde, ekBaslik) {
  var o = PropertiesService.getScriptProperties();
  var url = o.getProperty('SUPABASE_URL');
  var anahtar = o.getProperty('SUPABASE_SERVICE_KEY');
  if (!url || !anahtar) return { ok: false, hata: 'ayar_eksik' };
  try {
    var yanit = UrlFetchApp.fetch(String(url).replace(/\/+$/, '') + yol, {
      method: yontem,
      contentType: 'application/json',
      headers: supabaseServisBasliklari_(anahtar, ekBaslik),
      payload: govde === undefined ? undefined : JSON.stringify(govde),
      muteHttpExceptions: true
    });
    var kod = yanit.getResponseCode();
    if (kod < 200 || kod >= 300) return { ok: false, hata: 'ag_hatasi' };
    var metin = yanit.getContentText('UTF-8');
    return metin ? JSON.parse(metin) : { ok: true };
  } catch (e) {
    return { ok: false, hata: 'ag_hatasi' };
  }
}

// schema api fonksiyonu (execute yalniz service_role'de). Basarida cevap oldugu gibi doner.
function supabaseServisRpc_(ad, govde) {
  return supabaseIstek_('/rest/v1/rpc/' + ad, 'POST', govde || {}, { 'Content-Profile': 'api' });
}

// Auth yonetici API'si: yol /auth/v1/ altinda (ornek 'admin/users').
function supabaseAuthAdmin_(yol, yontem, govde) {
  return supabaseIstek_('/auth/v1/' + String(yol).replace(/^\/+/, ''), yontem || 'GET', govde);
}
