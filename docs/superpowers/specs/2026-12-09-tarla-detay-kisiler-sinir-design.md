# Tarla detayı: kişiler, kadastro, harita, sınır ve isim düzenleme

Durum: Iso onayladı (sohbet, "konuştuklarımızı uygulayalım"). Yalnız yönetici ekranı. Bu dosyada gerçek isim, TC ya da tutar yok.

## Amaç
Tarlayla ilgili her şey tarla detayında görülüp düzeltilsin. Taahhütname için hissedarların TC'si gerekir.

## Kararlar (Iso ile)
- Tarlanın kimliği tarla kodudur (`T###`); ad yalnız etikettir. `Is_Emirleri` kodu da tutar; içe aktarma yeniden adlandırılan tarlayı kaynaktaki eski adından tanır.
- İsim değişince Tarlalar, iş emirleri ve veritabanı birlikte güncellenir.
- Sınır değişince alan, merkez, açık iş emirlerinin alanı ve toplamları, veritabanı alanı güncellenir. Tamamlanan ve iptal işler eski alanla kalır. Kira alanı eski alana eşitse güncellenir. İçe aktarma düzeltilmiş sınırı korur.
- Kadastro: ilçe, köy, mahalle, hisseli mi, tapu alanı (m²), kullanılan alan (m²).
- Tek kişi kartı (ad soyad, TC, telefon, not; finansla ortak `muhataplar`). Tarlaya üç rolde bağlanır: hissedar (isteğe bağlı hisse payı), iletişim kişisi, mal sahibi (bu sezonun kira sözleşmesi, tutar isteğe bağlı).
- TC yalnız veritabanında: Sheet'e, şoför tarafına, repoya ve haftalık yedeğe girmez; ekranda maskeli.

## Yapımcıya kalan (benim kararlarım)
- İsim ve sınır tek eylemle değişir: `tarla_duzenle` (POST, yalnız yönetici, `istemci_islem_id`).
- Yeni Sheet sütunları sona eklenir: `Is_Emirleri.tarla_id`, `Tarlalar.kaynak_ad`. `Tarlalar.kaynak = sinir` düzeltilmiş sınırı işaretler.
- Yol tarifi bağlantısı yalnız otomatik üretilmişse yenilenir (elle girilen giriş noktası korunur).
- Göç `012_kisiler.sql`.

## Hedef olmayanlar
Toprak analizi, şoför ekranında tarla detayı, dosyadan tarla yükleme, tarla silme.
