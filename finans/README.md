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

## Günlük yedek

`apps-script/finans/YedekFinans.gs` her gece 02:00'de çalışır (mahsul eşitlemesi `MahsulYenile.gs` de aynı `SUPABASE_URL` ve anahtarı kullanır). Script Properties'e `SUPABASE_SERVICE_KEY` ve `YEDEK_SHEET_ID` Iso tarafından elle girilir; tetikleyici Sheet menüsünden kurulur: Operasyon > Gunluk yedegi kur. İki çıktı vardır:

- **`Tarım Yedek <tarih>.json`** ("Tarım Yedek" Sheet'inin klasöründe): geri yüklenebilen asıl yedek. Son 14 gün ve son 12 ayın ilk dosyası tutulur.
- **"Tarım Yedek" Sheet'i:** aynı verinin göz atılabilen son hâli.

Son yedek zamanı `ayarlar.son_yedek_zamani` olarak yazılır; finans ana sayfası 48 saatten eskiyse uyarır. Yedekte **olmayanlar:** T.C. kimlik numaraları, giriş hesapları, Drive'daki fotoğraf ve belgeler, giriş kodları. İş, tarla ve makine kayıtları kayıt yeri veritabanı olunca (dok. 15) yedeğe kendiliğinden girer; o zamana kadar asılları Sheet'tedir.

"Yedek DURDURULDU" hatası, bir tablonun beklenmedik biçimde boşaldığını söyler ve eski yedeğe dokunmaz. Tablo bilerek boşaltıldıysa "Tarım Yedek" Sheet'indeki `Durum` sekmesinin son satırında o tablonun sayısı 0 yapılır (`alimlar: 22` → `alimlar: 0`) ve yedek yeniden alınır. Toplam satır sayısı yarıdan fazla düştüyse (başka bir "DURDURULDU" iletisi) aynı satırın 3. sütunundaki toplam da yeni sayıya indirilir.

### Yedekten geri dönme

1. JSON dosyasını Drive'dan repo **dışında** bir klasöre indir.
2. Dene (canlıya dokunmaz, yalnız tablo adları ve satır sayıları basar, eksik tabloyu da söyler): `node finans/araclar/yedek-dene.mjs <dosya>`
3. Canlıya yükleme hazır bir komut değildir: `araclar/yedek-yukle.mjs` içindeki aynı adımlar canlı bağlantıyla, Iso'nun onayıyla ve önce o anki hâlin yedeği alınarak yapılır. Yüklenen tabloların mevcut satırları silinir.
4. İndirilen dosyayı sil.

Yedekte giriş kodları ve cihaz anahtarları yoktur (özetleri bile). Yedekten dönüldükten sonra yönetici her şoföre "Şoförler" ekranından yeni kod verir, şoförler yeniden giriş yapar.

## Canlıya alma sırası (tek defter, dilim 1)

`017`–`019` canlıdadır (020'den önce canlı olmaları şart). Ardından `supabase/migrations/020` … `032` dosyaları SQL Editor'de **numara sırasıyla** çalıştırılır. `028`–`032` yeni Ana sayfa ve Harcama gir ekranlarıyla (v2-a) **birlikte** canlıya alınır; eski ekranlarla tek başına çalıştırılmaz. Sonra `033` (sayım tarih koruması) ve `034` (Yaprak gübresi kategorisi), ardından `035` ve `036` (yönetici okumalarının kopyası) ve `037` (tarla başına birden çok parsel) gelir; `035`–`037` 2026-12-22'den beri canlıdadır. `041` (yedek okuması) ve `042` (ürün listesi) hiçbir satırı değiştirmez ve yeni Apps Script kodunun `clasp push`'undan **önce** canlıya alınır; yoksa günlük yedek hata verip durur. `035` ve `036`, yeni Apps Script kodunun `clasp push`'undan **önce** canlı olmalı; yoksa şoförlerin hızlı okuması durur (sıra: `docs/features/13-copy.md` 13.2). Göçlerden sonra Apps Script yedek listesi (`YEDEK_TABLOLARI_`) için `clasp push` yapılır ve **aynı dağıtım** (mevcut deployment kimliği) güncellenir.
