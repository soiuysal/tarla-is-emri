# Finans: Krediler, Satışlar ve ay bazlı vade — kısa tasarım (2026-12-07)

Iso'nun isteği (sohbetten): finansa **Krediler** ve **Satışlar** sekmeleri eklensin; alımda vade "1 ay, 2 ay … 12 ay" olarak seçilsin (tam tarih ayrıca yazılabilsin); faiz oranları Krediler'de dursun, Özet'teki "Paranın maliyeti" bölümü kalksın; arayüz sade kalsın. **Planlama sekmesi (Excel "Nakit Akışı" gibi, plan ve gerçekleşen yan yana) sonraya bırakıldı**; finans tarafı yönetici ekranı bitene kadar park edilir.

## Yaklaşımlar
- **A (seçildi): küçük ekler.** İki yeni tablo (`krediler`, `satislar`), iki yeni ekran, mevcut oran formu Özet'ten Krediler'e taşınır. Maliyet modeli ve `finansman_oranlari` değişmez.
- B: oran modelini krediler tablosundan otomatik türetmek (ağırlıklı ortalama kredi faizi, hesaplanan kredi payı). Daha akıllı ama kredi payı tanımı belirsiz; ilk kullanımdan sonra bakılır.
- C: planlamayı da şimdi yapmak. Iso erteledi.

## Kararlar
- **Krediler** (`010_krediler.sql`): `banka`, `tutar`, `faiz_yillik_yuzde`, `kullanim_tarihi`, `vade_tarihi` (boş olabilir), `masraf_tutari` (dosya/sigorta vb. toplamı), `kullanim_amaci` (serbest metin: nereye kullanıldı), `notlar`, `iptal`. Ekranda tahmini faiz ve toplam maliyet gösterilir. Altında "Paranın maliyeti oranı" formu (eski Özet bölümü): kredi faizi, mevduat faizi, kredi payı, geçerli tarih; kredilerin ağırlıklı ortalama faizi ipucu olarak yazılır.
- **Satışlar** (`011_satislar.sql`): mahsul, tarih, alıcı (muhatap, yeni tür `alici`), ton, ton fiyatı, stopaj % (brüt üzerinden), diğer kesinti, brüt/stopaj/net (veritabanında hesaplı sütun), beklenen tahsilat tarihi (satıştan itibaren peşin / 15 gün / 1 ay / 2 ay / elle tarih), tahsil edildi mi ve tarihi. Tahmini satış tarihleri formu (eski Özet bölümü) bu ekrana taşınır.
- **Vade seçimi:** alım formunda açılır liste: 1, 2, 3, 6, 12 ay ve "Belirli tarih…"; tarih = alım tarihi + ay (ay sonuna sıkıştırılır: 31 Ocak + 1 ay = 28 Şubat). Alım tarihi değişince yeniden hesaplanır.
- **Özet:** "Paranın maliyeti" bölümü kalkar. Maliyet ekranındaki ve vade kıyasındaki uyarılar yeni yeri (Krediler/Satışlar) gösterir.
- **Varsayım (Iso düzeltebilir):** stopaj brüt tutarın yüzdesi olarak girilir. "Ton başı TL" ise alan değiştirilir.

## Kapsam dışı / ertelendi
- Satışta gerçek tahsilat tarihinin fırsat maliyetinin bitiş tarihi olması (Iso'nun daha önceki isteği): satışlar kaydedilir ama maliyet hesabı şimdilik tahmini satış tarihini kullanır.
- Kredi geri ödeme takvimi / kalan kredi borcu.
- Planlama sekmesi.
