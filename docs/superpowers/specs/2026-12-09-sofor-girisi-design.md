# Şoför girişi: Netflix tarzı profil + kod ekranı — Tasarım

## Amaç ve neden

Şu an her şoförün kendine özel, gizli bir token taşıyan bir linki var
(`?s=<token>`, `apps-script/Soforler.gs`'teki `yeniSoforTokenUret`'in
ürettiği, `apps-script/Auth.gs`'teki `tokenDogrula_` ile doğrulanan).
Güvenlik tamamen bu linkin gizli kalmasına dayanıyor: linki kim açarsa,
sistem onu o şoför sanıyor. Aynı anda 2-3 şoförün çalıştığı, linklerin
WhatsApp'ta dolaştığı bir ortamda bu, kimin gerçekte hangi işi
tamamladığını ve kimin nerede olduğunu güvenilir şekilde ayırt etmeyi
zorlaştırıyor.

İstenen: tek, paylaşılabilir bir şoför linki; açılışta Netflix tarzı bir
"Kimsin?" ekranı (gerçek şoförlerin — Gemini ile üretilmiş, gerçekçi ama
hafif oyunlaştırılmış, kurumsal duran — avatarlarıyla), profil
seçildikten sonra 4 haneli bir kod. Kimlik artık linkin gizliliğinden
değil, isim + kod ikilisinden gelir.

Bu, Iso'nun Münih'ten uzaktan yönetirken "Ahmet'in konumu", "bu işi kim
tamamladı" gibi soruların cevabına güvenebilmesi için önemli
([[project_pilot_durumu]] — Hakkı şu an kişisel linkiyle test ediyor).

## Kapsam

Bu doküman **yalnızca şoför girişini** kapsar. Aynı konuşmada ele alınan
yönetici/ofis tarafının tek hesap sistemi ve tarımsal chatbot ayrı,
bağımsız tasarım konularıdır ve ayrı dokümanlarda ele alınacaktır.

## Hedefler

- Tek paylaşılan şoför linki; kişiye özel gizli link olmadan da kimlik
  doğru tespit edilsin.
- Profil seçimi + 4 haneli kod ile giriş, büyük dokunma alanlarıyla
  (CLAUDE.md bölüm 8'deki mobil-öncelik ilkesiyle uyumlu).
- Aynı cihazda birden fazla şoför sırayla oturum açabilsin (paylaşımlı
  telefon/tablet senaryosu).
- Giriş bir kez yapılsın, cihazda hatırlansın; aşırı deneme (kaba kuvvet)
  engellensin.
- Mevcut `Kayıtlar`, `Konumlar`, `baslayanlar`/`tamamlayan` mantığı hiç
  değişmesin — sadece token'ın nasıl elde edildiği değişiyor.

## Hedef olmayanlar

- Yönetici tarafının girişini değiştirmek (ayrı doküman).
- Şoförlerin kendi kodunu kendi değiştirmesi (v1'de yalnız Iso atar).
- Konum geçmişi ya da ek bir kullanıcı veritabanı (mevcut `Soforler`
  sekmesi yeterli).

## Anti-hedefler

- Kod ekranının karmaşıklaşıp şoförlerin kullanmaktan vazgeçmesi
  (CLAUDE.md: "kullanıcı geliştirici değil" ilkesi burada da geçerli —
  hedef kitle teknik olmayan, güneşte/eldivenle telefon kullanan kişiler).
- Gizlilik kurallarını (CLAUDE.md bölüm 3) ihlal eden yeni bir alan
  sızdırmak (örn. profil listesinde telefon ya da kod dönmesi).

## Kısıtlar

- Mevcut mimari: Apps Script API (`apps-script/Api.gs`, `Auth.gs`,
  `Soforler.gs`), GitHub Pages statik frontend (`web/`), tek dosya
  `index.html` + modüler JS.
- Token doğrulama akışı (`tokenDogrula_`) hâlâ geçerli olmalı: yeni akış,
  var olan token mekanizmasının **üzerine** bir giriş katmanı ekliyor,
  onu değiştirmiyor.
- `ic_not`, `ada`, `parsel`, telefon gibi alanlar hâlâ şoföre hiç
  gönderilmemeli (bölüm 7.3 beyaz listesi bu yeni eylemler için de
  geçerli).
- Pilot sürüyor (Aşama 3-6 tamamlanmadı); bu değişiklik pilotu
  durdurmamalı, Hakkı'nın devam eden testiyle çakışmamalı.

## Değerlendirilen yaklaşımlar

1. **Kişiye özel linki koru, üzerine isim+kod ekranı ekle (ikinci
   katman).** Daha az değişiklik ama linkleri WhatsApp'ta dağıtmaya
   devam etmek gerekir — asıl çözülmek istenen "link kimde olursa olsun"
   sorununu tam çözmez.
2. **Tek paylaşılan link + isim/kod ekranı, kişiye özel linkler
   tamamen bırakılır.** (Seçildi.) Dağıtım basitleşir (tek link, tek
   WhatsApp mesajı), kimlik tamamen isim+kod'a dayanır.
3. **Her şoföre gerçek e-posta/parola hesabı açmak** (yönetici tarafına
   benzer). Reddedildi — şoförler için gereksiz sürtünme, e-posta
   yönetmek istemiyorlar; 4 haneli kod + görsel profil seçimi bu kitle
   için daha uygun.

**Karar: Yaklaşım 2.**

## Tasarım

### Sheet değişikliği (`Tarım Operasyon` → `Soforler` sekmesi)

`BASLIKLAR.Soforler` dizisine `kod` eklenir:
`['ad', 'telefon', 'token', 'aktif', 'link', 'kod']`

- `kod`: 4 haneli, metin olarak saklanır (başında sıfır olabilir, örn.
  "0427"), Iso tarafından atanır.
- `token` kolonu **kalır** — artık kullanıcıya hiç gösterilmez, sadece
  başarılı isim+kod girişinden sonra istemciye dönülen, oturumu temsil
  eden gizli değer olarak kullanılmaya devam eder. Mevcut
  `tokenDogrula_` değişmeden çalışır.
- `link` kolonu artık kişiye özel değil; tüm aktif şoförler için aynı,
  sabit paylaşılan linki gösterir (örn.
  `https://soiuysal.github.io/tarla-is-emri/?s=sofor`). Bilgi amaçlı
  kalabilir ya da kaldırılabilir — **benim kararım:** kalsın, Iso ilk
  kurulumda şoförlere tek seferlik bu linki WhatsApp'tan gönderir.

### Yeni API eylemleri (`apps-script/Api.gs`, `Soforler.gs`, `Auth.gs`)

İki yeni eylem **token gerektirmeden** çalışır (zaten token'ı elde etmek
için var):

| Eylem | Yöntem | Parametre | Açıklama |
|---|---|---|---|
| `sofor_profilleri` | GET | — | Aktif şoförlerin sadece `ad` listesini döner. Telefon, token, kod **hiç** dönmez. |
| `sofor_girisi` | POST | `ad`, `kod` | Doğruysa `{ok:true, token:"..."}` döner (istemci bunu normal şoför token'ı gibi saklar). Yanlışsa `{ok:false, hata:'kod_yanlis'}`. Üst üste 5 yanlıştan sonra `{ok:false, hata:'kilitli', kalan_saniye:N}`. |

`istekIsle_` fonksiyonunda (`Api.gs`), bu iki eylem `tokenDogrula_`
çağrısından **önce** özel olarak ele alınır (çünkü henüz token yok).
Diğer tüm eylemler bugünkü gibi `token` zorunlu kalmaya devam eder.

**Kaba kuvvet koruması:** `CacheService.getScriptCache()` üzerinde
`giris_deneme_<ad>` anahtarıyla bir sayaç tutulur (TTL 60 saniye). 5
yanlış denemeden sonra 60 saniye boyunca o isim için giriş kilitlenir.
Kod denemeleri ve kodun kendisi **loglanmaz** (CLAUDE.md bölüm 12 ile
tutarlı).

### Menü değişikliği (`Soforler.gs`, `Menu.gs`)

Mevcut "Yeni şoför token'ı üret" akışı, isim sorduktan sonra hem token
(görünmez, otomatik) hem de rastgele 4 haneli bir kod üretecek şekilde
genişler; kod, Iso'ya bir kerelik alert ile gösterilir (şoföre sözlü ya
da WhatsApp'tan iletilir). Var olan bir şoförün kodunu sıfırlamak için
ayrı bir menü öğesi: **"Şoför kodunu yenile"** (isim seçilir, yeni kod
üretilir ve gösterilir).

### Frontend akışı (`web/`)

- `js/oturum.js`: `?s=` artık **salt bir mod bayrağıdır**, içindeki
  değer (örn. `?s=sofor` ya da eski bir kişisel token) bir daha hiç
  token olarak okunmaz/denenmez. Davranış sadece localStorage'a bakar:
  - localStorage'da geçerli bir şoför oturumu (önceki başarılı giriş)
    varsa, direkt mevcut akışa devam edilir — **her açılışta yeniden
    kod istenmez.**
  - Yoksa (ilk açılış, önbellek temizlenmiş, yeni cihaz), mod
    `'sofor_giris_bekliyor'` olur ve profil+kod ekranı gösterilir.
  Bu, "URL'deki eski token'ı önce bir dene, olmazsa koda düş" gibi bir
  ikinci doğrulama yolunu **bilerek eklemiyor**: kimlik artık tek bir
  yoldan (profil+kod) kurulur, kod tarafında iki ayrı giriş yolunun
  bakımı gerekmez. (Bkz. aşağıda "Geçiş" — bunun Hakkı'nın pilotunu
  etkileyip etkilemediği netleştirilmesi gereken bir nokta.)
- Yeni iki ekran (mevcut `#yetkisiz-ekran` gibi, `index.html`'e eklenir,
  `arayuz.js` ve `app.js` içinde yönetilir):
  1. **Profil seçimi:** `sofor_profilleri` ile aktif isimler çekilir
     (çevrimdışı önbellek de tutulur, `Depo.js` ile). Her isim, varsa
     `img/soforler/<ad-slug>.webp` avatarıyla, yoksa baş harf + sabit
     renkli bir daire ile gösterilir.
  2. **Kod girişi:** seçilen isim üstte ("Merhaba Hüsnü"), büyük sayı
     tuş takımı (sistem klavyesi değil), 4 haneli kod. Doğrulanınca
     `sofor_girisi` çağrılır, dönen token `Oturum` tarafından bugünkü
     gibi localStorage'a yazılır, uygulama normal şekilde `baslat()`
     eder.
  3. Ana ekranda küçük bir "Ben <ad> değilim" bağlantısı (örn. üst
     sekme barının yanında): localStorage'daki oturumu temizler, profil
     seçimine döner.
- `sw.js`: `img/soforler/*.webp` dosyaları `ONBELLEK_DOSYALARI`
  listesine eklenir (çevrimdışı da profil ekranı çalışsın diye).
  Paylaşılan link artık token içermediği için eski "her kullanıcıya
  farklı URL" varsayımı kalkıyor — zaten `sw.js` URL'ye göre
  önbellekleme yapmıyor, bu yüzden ek bir değişiklik gerekmez.

### Geçiş (Hakkı'nın mevcut linki) — **karar verildi**

Basit yol onaylandı: `?s=` salt mod bayrağıdır, URL'deki token değeri
client tarafından bir daha hiç okunmaz. Hakkı'nın telefonunda zaten
localStorage'da kayıtlı bir oturum olduğu sürece (aktif test ettiği
için şu an öyle), hiçbir şey değişmeden devam eder. Önbelleğini
temizlerse ya da yeni bir cihaza geçerse, artık herkes gibi profil+kod
ekranından (kendi adı + kendi kodu ile) girer — alttaki gerçek token
aynı kalır, sadece eski linkteki token değeri client tarafından bir
daha okunmaz. İki ayrı giriş yolunun (URL-token + kod) kalıcı bakımı
gerekmez.

Geçiş operasyonel kalır: Iso yeni ortak linki ve Hakkı'nın kodunu
WhatsApp'tan gönderir, birkaç gün geçiş süresi tanır, sonra isterse
eski token'ı `aktif = Hayır` yaparak ya da yenileyerek kapatır.

### Offline kuyruk ve kimlik (builder-check'te bulundu, çözüldü)

Paylaşılan cihaz senaryosunda bir risk var: Şoför A çevrimdışıyken
"Tamamlandı" basar (`Kuyruk`'a eklenir), gönderilmeden önce cihazı
Şoför B'ye devreder ("Ben A değilim" ile çıkış, B'nin profiliyle
giriş). Kuyruk, bağlantı gelince boşaltılırken o anki `Oturum.token()`
okunursa (bugünkü `api.js`/`kuyruk.js` davranışı budur), işlem B'nin
kimliğiyle gönderilir — yanlış kişiye atfedilir. Bu, bu özelliğin tam
çözmeye çalıştığı sorunu geri getirir.

**Karar (benim kararım, builder'a aktarılacak):** `Kuyruk.ekle()`
işlemi, o anki `Oturum.token()` değerini de kuyruğa eklenen öğenin
içine gömer (`{eylem, params, token}`); `Kuyruk.gonder()` gönderirken
`Oturum.token()`'ı yeniden okumak yerine kuyruktaki gömülü token'ı
kullanır. Böylece kimlik, işlemin **yapıldığı an**a kilitlenir, hangi
profilin o anda ekranda olduğundan etkilenmez. Zorla senkronizasyon
("Ben ... değilim" öncesi kuyruğu boşalt) ya da çevrimdışıyken çıkışı
engellemek gibi alternatifler çevrimdışı dayanıklılık hedefiyle
(bölüm 11) çelişeceği için seçilmedi.

### Avatarlar

Gemini ile üretilen görseller `web/img/soforler/<ad-slug>.webp` olarak
eklenir (örn. `husnu.webp`). İsim → dosya eşlemesi, ad küçük harfe
çevrilip Türkçe karakterler sadeleştirilerek yapılır (ü→u gibi).
Görsel yoksa baş harfli renkli daireye düşülür (bu yüzden görsellerin
eksik olması akışı bozmaz).

## Yapılacaklar (builder'a bırakılan)

- `Soforler.gs`, `Auth.gs`, `Api.gs`, `Sabitler.gs` içindeki tam kod
  değişiklikleri.
- `index.html`, `arayuz.js`, `app.js`, `oturum.js`, `css/` içindeki tam
  ekran/akış değişiklikleri.
- Mevcut testlerin (`apps-script/test/duman.test.js` vb.) güncellenmesi
  ve yeni eylemler için test eklenmesi.
- Slug fonksiyonunun (Türkçe karakter sadeleştirme) tam implementasyonu.
