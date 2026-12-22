# finans — Supabase şeması ve testleri

Fieldmate finans modülünün veritabanı katmanı. Şoför uygulamasından bağımsızdır; yalnız yönetici kullanır (bkz. `CLAUDE.md` bölüm 16).

```
supabase/migrations/   001…012 — Postgres şeması, hesap fonksiyonları, satır düzeyi güvenlik (RLS), krediler, satışlar
test/                  PGlite ile yerel SQL testleri + alım taslağı ve gizlilik testleri
seed/                  Gerçek veri (Excel iskeleti) buraya konur; git tarafından YOK SAYILIR, asla repoya girmez
```

## Testler

```bash
cd finans && npm install && npm test
```

`test/auth_stub.sql` yalnız yerel testlerde `auth.uid()` ve rolleri taklit eder; **Supabase'e uygulanmaz**.

## Supabase kurulumu (bir kez, Iso yapar)

1. https://supabase.com adresinde proje aç: ad `fieldmate-finans`, bölge **Frankfurt (eu-central-1)**, ücretsiz plan. Veritabanı parolasını bir parola yöneticisine kaydet.
2. **SQL Editor**'de `supabase/migrations/001_cekirdek.sql` … `007_rls.sql` dosyalarını, ardından `008`, `009`, `010`, `011`, `012` dosyalarını **sırayla** çalıştır (`auth_stub.sql` hariç; sonradan eklenen bir göç, kurulu projede tek başına çalıştırılabilir). Her biri "Success" vermeli.
3. **Authentication → Providers → Email**: "Allow new users to sign up" (kayıt) **kapalı** olsun. **Authentication → URL Configuration**: Site URL ve Redirect URL olarak finans sayfasının GitHub Pages adresini (`https://<kullanici>.github.io/<repo>/finans.html`) ekle.
4. **Authentication → Users → Invite user** ile kendi e-postanı davet et; gelen e-postadaki bağlantıyla hesabı onayla.
5. **SQL Editor**'de kendini yönetici yap (e-postanı yaz):

   ```sql
   insert into yoneticiler (kullanici_id, eposta)
   select id, email from auth.users where email = 'SENIN_EPOSTAN';
   ```
6. **Project Settings → API**: `Project URL` ve **anon public** anahtarı `web/js/finans/ayar.js` içine yaz. **service_role anahtarını hiçbir yere (repoya, sohbete, ayar.js'e) yazma.**
7. Kontrol: giriş yapmadan şu istek **boş liste ya da hata** dönmeli (veri dönmemeli):

   ```bash
   curl -s "$SUPABASE_URL/rest/v1/alimlar?select=*" -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY"
   ```

## Haftalık yedek

`apps-script/YedekFinans.gs` (kuruldu; mahsul eşitlemesi `MahsulYenile.gs` de aynı `SUPABASE_URL` ve anahtarı kullanır): Script Properties'e `SUPABASE_SERVICE_KEY` ve `YEDEK_SHEET_ID` Iso tarafından elle girilir. Son yedek zamanı `ayarlar.son_yedek_zamani` olarak yazılır ve finans Durum ekranı 8 günden eskiyse uyarır (yedek haftalık: pazar 03:00).

## Canlıya alma sırası (tek defter, dilim 1)

`017`–`019` canlıdadır (020'den önce canlı olmaları şart). Ardından `supabase/migrations/020` … `032` dosyaları SQL Editor'de **numara sırasıyla** çalıştırılır. `028`–`032` yeni Ana sayfa ve Harcama gir ekranlarıyla (v2-a) **birlikte** canlıya alınır; eski ekranlarla tek başına çalıştırılmaz. Sonra `033` (sayım tarih koruması) ve `034` (Yaprak gübresi kategorisi), ardından `035` ve `036` (yönetici okumalarının kopyası) ve `037` (tarla başına birden çok parsel) gelir; `035`–`037` 2026-12-22'den beri canlıdadır. `035` ve `036`, yeni Apps Script kodunun `clasp push`'undan **önce** canlı olmalı; yoksa şoförlerin hızlı okuması durur (sıra: `docs/features/13-copy.md` 13.2). Göçlerden sonra Apps Script yedek listesi (`YEDEK_TABLOLARI_`) için `clasp push` yapılır ve **aynı dağıtım** (mevcut deployment kimliği) güncellenir.
