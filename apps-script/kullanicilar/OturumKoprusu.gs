// Oturum koprusu (docs/features/01-platform-api.md 1.9): giris yapmis cihaza ayni kisi icin
// Supabase oturumu. Kisi her zaman istegin tokeninden bulunur, istemcinin kisi_id'si yok sayilir.
// Sifre, erisim ve yenileme degerleri saklanmaz, loglanmaz; hata cevabi sabittir.

var OTURUM_E_POSTA_ALANI = 'kisi.fieldmate.invalid';

function oturumHatasi_() { return { ok: false, hata: 'oturum_kurulamadi' }; }

function yoneticiKisiKimligi_() {
  var o = PropertiesService.getScriptProperties();
  var id = o.getProperty('YONETICI_KISI_ID');
  if (!id) {
    id = Utilities.getUuid();
    o.setProperty('YONETICI_KISI_ID', id);
  }
  return id;
}

// Soforun kalici kisi_id'si; bossa uretir ve Soforler'i bir kez Supabase'e iter (kilit tutulurken cagrilmaz).
function soforKisiKimligi_(token) {
  var oku = function () {
    var satir = soforSatiriBul_(token);
    return satir ? String(satir.veri[BASLIKLAR.Soforler.indexOf('kisi_id')] || '').trim() : null;
  };
  var id = oku();
  if (id === null) return null;
  if (!id) {
    kisiKimligiGarantile_();
    aynaIt_(['Soforler']);
    id = oku();
  }
  return id || null;
}

// Tek kullanimlik sifre: Utilities.getUuid() (kriptografik rastgele) iki kez, tireler atilir (64 karakter).
function oturumSifresi_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

function oturumKoprusuIsle_(params, kimlik) {
  try {
    if (!supabaseAyarliMi_()) return oturumHatasi_();
    var ad, rol, kisiId;
    if (kimlik.rol === 'yonetici') {
      kisiId = yoneticiKisiKimligi_(); ad = 'Yonetici'; rol = 'yonetici';
    } else {
      kisiId = soforKisiKimligi_(params.token);
      if (!kisiId) return oturumHatasi_();
    }
    return oturumAc_(CIFTLIK_KODU, kisiId, ad, rol, !ad);
  } catch (e) {
    return oturumHatasi_(); // ayrinti (mesaj, deger) yok
  }
}

// ad ve rol verilirse kisi (yonetici) kaydedilir. pasifseIt: sofor kopyaya henuz gitmemis olabilir.
function oturumAc_(ciftlikKodu, kisiId, ad, rol, pasifseIt) {
  try {
    var govde = { p_ciftlik_kod: ciftlikKodu, p_kisi_id: kisiId, p_auth_id: null };
    if (ad) { govde.p_ad = ad; govde.p_rol = rol; }
    var kayit = supabaseServisRpc_('kisi_auth', govde);
    if (kayit && kayit.ok === false && kayit.hata === 'kisi_pasif' && pasifseIt) {
      aynaIt_(['Soforler']); // bir kez it, bir kez daha dene
      kayit = supabaseServisRpc_('kisi_auth', govde);
    }
    if (kayit && kayit.ok === false && kayit.hata === 'kisi_pasif') return { ok: false, hata: 'kisi_pasif' };
    if (!kayit || kayit.ok !== true) return oturumHatasi_();

    var eposta = kisiId + '@' + OTURUM_E_POSTA_ALANI;
    // Auth kullanici kimligi = kisi_id. Her cagri varligi yeniden dogrular: yoksa olusturur, olusmazsa baglamaz;
    // baglama yalniz kullanici var oldugu bilindikten sonra olur (kisi_auth auth.users'a bakmaz).
    var authId = kisiId;
    var mevcut = supabaseAuthAdmin_('admin/users/' + authId, 'GET');
    if (!mevcut || mevcut.ok === false || !mevcut.id) {
      var yeni = supabaseAuthAdmin_('admin/users', 'POST', { id: kisiId, email: eposta, email_confirm: true, password: oturumSifresi_() });
      if (!yeni || yeni.ok === false || !yeni.id) return oturumHatasi_();
    }
    if (kayit.auth_kullanici_id !== authId) {
      var baglama = { p_ciftlik_kod: ciftlikKodu, p_kisi_id: kisiId, p_auth_id: authId };
      if (ad) { baglama.p_ad = ad; baglama.p_rol = rol; }
      var bagli = supabaseServisRpc_('kisi_auth', baglama);
      if (!bagli || bagli.ok !== true) return oturumHatasi_();
    }

    var sifre = oturumSifresi_();
    var guncel = supabaseAuthAdmin_('admin/users/' + authId, 'PUT', { password: sifre });
    if (!guncel || guncel.ok === false) return oturumHatasi_();
    var t = supabaseAuthAdmin_('token?grant_type=password', 'POST', { email: eposta, password: sifre });
    if (!t || !t.access_token || !t.refresh_token) return oturumHatasi_();
    var bitisSn = Number(t.expires_at) || (Math.floor(Date.now() / 1000) + (Number(t.expires_in) || 0));
    return { ok: true, erisim: t.access_token, yenileme: t.refresh_token, bitis_ms: bitisSn * 1000, ciftlik_kodu: ciftlikKodu };
  } catch (e) {
    return oturumHatasi_(); // ayrinti (mesaj, deger) yok
  }
}
