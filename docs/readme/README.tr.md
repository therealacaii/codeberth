<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

Codeberth, OpenCode Desktop’ın bağımsız bir sürümüdür. Yapay zekâyla iki ayrı sohbette çalışın, taslakları koruyun ve işi durdurmadan yan tarafta soru sorun.

Kota biterse uyumlu bir model devam edebilir. Ne zaman geçiş yapılacağını, bekleme süresini ve sıfırlama kartlarını kullanma iznini siz belirleyin.

**[İndir · macOS · Apple Silicon (arm64) · DMG](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg)** · [Codeberth 2.5.0 (21)](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.21) · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/SHA256SUMS) · **[Kurulum ve ilk çalıştırma](#start)**

[Русский](../../README.md) · [English](README.en.md) · Türkçe · [Tüm diller](README.md)

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/split.gif">
  <img src="../images/split.png" alt="Aynı pencerede farklı alıcıları ve taslakları olan iki bağımsız Codeberth oturumu">
</picture>

[Abonelikler ve sınırlar](#limits) · [Sohbet klasörleri](#folders) · [Özellikler](#features) · [Kurulum ve ilk çalıştırma](#start) · [Belgeler](#docs)

Bir oturumda arama özelliğini değiştirirken diğerinde rotaları kontrol edin: oturumları yan yana açın, her birinde ayrı bir taslak bırakın ve mevcut oturumdan çıkmadan diğer görevin PR’ına bakın.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/side-chat.gif">
  <img src="../images/side-chat.png" alt="“Atlas” projesinde ana görevin yanında boş arama sorgusuna ilişkin bir yan sohbet">
</picture>

`/btw` · `+` / `⌘U` · 20 MB — Dosya ekleyin, ağ hatasından sonra yeniden deneyin veya ayrı sohbette devam edin. Taslak yan panelde kalır.

<a name="limits"></a>

## Abonelikler ve sınırlar

Yalnızca yanıt başlamadan önceki kota reddinde. Bekleme için süre bilinmelidir (varsayılan en çok 15 dk). Kartlar sadece Codex ve GLM için, hesap başına 24 saatte bir. Kart kullanımı yalnızca simülasyonda denendi.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/subscription-strategies.gif">
  <img width="545" src="../images/subscription-strategies.png" alt="Tüm projelerde dengeli strateji seçili ve sıfırlamalar kapalı. Kullanılamayan veya izin verilmeyen işlemler atlanır.">
</picture>

- **Ekonomik**: Ücretsiz model → Abonelik → Bekleme → Sıfırlama
- **Dengeli**: Abonelik → Ücretsiz model → Sıfırlama → Bekleme
- **Kesintisiz**: Sıfırlama → Abonelik → Ücretsiz model → Bekleme
- **Elle**: Ücretsiz model / Abonelik / Bekleme / Sıfırlama
- **Özel**: ↕ Bekleme → Abonelik → Ücretsiz model → Sıfırlama

Varsayılan strateji Dengeli’dir. Kartlar her stratejide başlangıçta kapalıdır. Seçim yapabilir veya iptal edebilirsiniz. Otomatik mod bir kartı saklar. Geçiş bağlamı iletir ve ücretli olabilir. API tahmini fatura değildir.

Uygulama, proje, klasör veya sohbet için strateji seçin. Klasör otomatik sıfırlamaya izin vermez. Geçişten sonraki yeni istek ana modele döner.

[Quota GUI · English](../subscriptions.en.md#providers) · [Русский](../subscriptions.md#providers)

<a name="quota"></a>

### Kota ve kullanım örneği

Codex’in beş saatlik kotasının %0’ı, haftalık kotasının %58’i kaldı.

<img width="455" src="../images/quota-limits.png" alt="Codex’in beş saatlik kotasının %0’ı, haftalık kotasının %58’i kaldı.">

Yedi günlük token kullanımı. Sarı çizgi önbellek isabet oranını gösterir.

![Yedi günlük token kullanımı. Sarı çizgi önbellek isabet oranını gösterir.](../images/quota-usage.png)

<details>
<summary>OpenAI ve Anthropic için kalan kotalar.</summary>

![OpenAI ve Anthropic için kalan kotalar.](../images/quota-overview.png)

Sağlayıcıya göre kullanım ve sarı çizgiyle gösterilen API tarifesine göre tahmini maliyet.

![Sağlayıcıya göre kullanım ve sarı çizgiyle gösterilen API tarifesine göre tahmini maliyet.](../images/quota-models.png)

</details>

Atlas’ın iki sıfırlama hakkı var. Onaylamadan kapatırsanız iki hak da korunur.

<img width="510" src="../images/quota-reset.png" alt="Atlas’ın iki sıfırlama hakkı var. Onaylamadan kapatırsanız iki hak da korunur.">

<a name="folders"></a>

## Sohbet klasörleri

Dosyaları taşımadan ve geçmişleri birleştirmeden sohbetleri gruplayın. İsterseniz talimatları, hedefi, notları ve bağlantıları paylaşın. Model ve ajan yeni sohbetler içindir. Strateji sohbet içinde değişebilir.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/chat-folders.gif" width="760">
  <img width="295" src="../images/chat-folders.png" alt="Belgeler klasörünü oluşturun, arama kılavuzu sohbetini Arayüz klasöründen taşıyın ve yeni klasör için tasarruf stratejisini seçin.">
</picture>

[English](../guide.en.md#folders) · [Русский](../guide.md#folders)

## Codeberth 2.5.0 (21)

Sağlayıcının bildirdiği kullanım sınırlarını ve yenilenme zamanlarını görün. Her sohbetin kendi tarayıcısı vardır. Ekran görüntülerini sohbet içinde büyütün. Arayüz 14 dili destekler.

`/btw` · Sohbet klasörleri · Abonelikler ve sınırlar · Quota GUI

Pencere geri yükleme iyileştirildi, Rusça ve İngilizce metinler düzenlendi. [Sürümler](https://github.com/therealacaii/codeberth/releases)

<a name="start"></a>

## Kurulum ve ilk çalıştırma

Apple Developer ID imzası ve noter onayı yoktur. Bulut hizmeti hesap, anahtar ve ödeme isteyebilir. GitHub gerekmez. Geçmiş yerelde tutulur. Bulut hizmeti isteği ve bağlamı alır. Erişim kuralları onay gerektirebilir.

Disk imajını açın ve Codeberth’ü “Uygulamalar” klasörüne sürükleyin. Disk imajını çıkarın ve uygulamayı “Uygulamalar” klasöründen başlatın. Proje klasörünü açın, kullanılabilir bir sağlayıcı ve model seçin. Boş bir sohbetle başlayabilir veya mevcut konuşmalarınızı aktarabilirsiniz.

> Bu klasörün içeriğini ve hangi dosyadan başlamam gerektiğini açıkla. Hiçbir şeyi değiştirme.

[Kurulum ve ilk çalıştırma](../guide.tr.md)

## OpenCode’a göre neler değişti? [v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0)

| Ne zaman işe yarar? | Codeberth ne ekliyor? |
|---|---|
| İki görev paralel ilerliyorsa | Tam oturumlar yan yana açılır. Her birinin kendi düzenleyicisi, alıcısı ve yan sekmeleri vardır; panel genişlikleri ve taslaklar korunur. |
| Yanıttaki bir ayrıntıyı sormak istiyorsanız ama ana sorunuzu zaten yazdıysanız | Seçtiğiniz alıntı üzerinden bir yan sohbet açabilirsiniz. Tüm yazışmayı taşımadan yalnızca istediğiniz parçayı ana taslağa aktarabilirsiniz. |
| Diğer görevin pull request’i hazırsa | PR kartı doğrudan oturum satırında görünür: etkin sohbeti değiştirmeden durumu ve bağlantıyı görebilirsiniz. |
| Başka bir araçtan geçiş yapıyorsanız | Aktarım sihirbazı, birden çok kaynaktan seçtiğiniz sohbetleri tek projede toplar. Kurallar ve notlar önizleme üzerinden ayrı ayrı aktarılır. |
| Birden fazla modelin proje kurallarını bilmesi gerekiyorsa | Talimat dosyası düzenleyicisi ve kişisel ya da proje kapsamına göre yönetilebilen bellek. Nelerin kaydedileceğini ve modellere iletileceğini siz seçersiniz. |
| Bir iOS uygulamasını ajanla birlikte test ediyorsanız | Deneysel simülatör paneli, canlı cihaz ekranını sohbetin yanında açar. Kontrolü ajana devretmek ayrı bir işlemdir. |

Model seçimini, araçların çalıştırılmasını, izinleri ve MCP desteğini OpenCode sağlar. Bu çatal, ortak yerel geçmişle uyumluluğu korur; başlıca değişiklikler çalışma penceresi, veri aktarımı ve bağlam yönetimindedir.

PR durumu, GitHub otomatik kontrollerinin başarılı olup olmadığını göstermez.

Kişisel bellek ve proje belleği için gereken deneysel seçenek: `personal_memory` ([English](../guide.en.md#import) · [Русский](../guide.md#перенос-данных))

<a name="docs"></a>

## Belgeler

| Ne yapmak istiyorsunuz? | Nereye bakmalı? |
|---|---|
| Başlamak, uygulamayı kurmak veya güncellemek | [Kurulum ve ilk çalıştırma](../guide.tr.md) |
| Çalışma penceresindeki araçları tanımak | [Özellikler](#features) · [Galeri](#gallery) |
| Yazışmaları, kuralları ve notları aktarmak | [İçe aktarma ve bellek](../guide.tr.md#import) |
| Geçmişin, ayarların ve araçların nerede tutulduğunu anlamak | [Mimari, teknoloji yığını ve proje yapısı](../architecture.tr.md) |

[GitHub Issues · Codeberth](https://github.com/therealacaii/codeberth/issues/new/choose) · [Build (EN)](../build.md#english) · [Сборка (RU)](../build.md)

## Kod incelemesi için

CLI, aynı çatalın kaynak kodundan derlenir ve uygulamanın içinde dağıtılır. Herkese açık depoda Codeberth için GitHub Actions iş akışı yoktur; linter’lar, tür denetimi ve seçili testler yerel olarak çalıştırılır. Test kapsamı yüzdesi yayımlanmamıştır.

[Değişiklik haritası, karşılaştırma komutları ve test bağlantıları](../architecture.tr.md#compare-with-opencode)

<a name="features"></a>

## Özellikler

### Projeler ve paralel görevler

- Aramayla bir oturum bulun, yakın zamanda kullanılan bir oturumu açın veya bir projeyi sabitleyin. “Devam edenler” bölümü, etkin görevleri ve henüz görüntülenmemiş sonuçları bir araya getirir; “Yanıt bekleyenler” filtresi karar bekleyen istekleri bulmanıza yardımcı olur.
- Bir oturumu mevcut oturumun yanında açın. Her panelin kendi sohbeti, giriş alanı, taslağı ve yan sekmeleri vardır. Panel genişliklerini ayırıcıyı sürükleyerek değiştirebilirsiniz. Pencere daraldığında açık paneller arasında geçiş yapabilir, pencereyi genişlettiğinizde önceki düzene dönebilirsiniz.
- Mesajın alıcısını düzenleyicinin yanından kontrol edin. Dal ve çalışma kopyası, aynı depodaki iki görevi ayırt etmenize yardımcı olur. Bir sohbeti yan yana açmak tek başına yeni bir Git çalışma kopyası oluşturmaz.

### Yazışmalar, hedefler ve ek sorular

- Ajanla ana sohbeti sürdürün, modeli seçin ve bağlam ekleyin. Bir görevi hedef olarak belirlemek için göndermeden önce ilgili anahtarı açın. Hedefi duraklatabilir, sürdürebilir veya temizleyebilirsiniz.
- Yanıttan bir metin seçip alıntı hakkında soru sorun ya da `/btw` komutuyla bir yan sohbet açın. Yan sohbetlerin geçmişi ve taslakları ayrıdır. Yanıtın istediğiniz bölümünü ana taslağa aktarabilirsiniz: yazdığınız metin korunur, gönderip göndermemek size kalır.
- Yanıttan sonra bir sonraki mesaj için sunulan öneriyi kabul edebilirsiniz. Bağlantı kesilirse “Devam et” seçeneği, aynı metni yeniden göndermeden isteğinize dönmenizi sağlar.
- Ara yorumlar da dahil olmak üzere çalışmanın ilerleyişini akıştan izleyin. Plan, görevler, bağlam ve çalışma çıktıları gerektiğinde açılır; düzenleyicinin yanında sürekli yer kaplamaz.

### Dosyalar, kontroller ve GitHub

- Sonuç özetinden çalışma kopyasındaki değişikliklere geçin. İnceleme görünümünde dal, karşılaştırmanın dayandığı referans, dosya listesi ve eklenen ya da silinen satırlar görünür. Bir satıra bırakılan yorum, ilgili dosya ve diff ile bağlantısını korur.
- Yanıtın yanındaki kontrol özeti, komutları ve sonuçlarını gösterir. Gerçekten çalıştırılan kontrolleri, ajanın yalnızca çalıştırmayı önerdiği kontrollerden ayırt etmenize yardımcı olur.
- Pull request bağlantıları **oturumlara göre** gruplanır. Diğer görevin PR’ına doğrudan gezinme menüsünden bakabilirsiniz. Aynı bağlantı birden fazla kez gösterilmez; meta veriler varsa PR’ın açık mı, kapalı mı, yoksa birleştirilmiş mi olduğu görünür.
- Yerel dosyalarda kaynağa gitme ve Finder işlemleri kullanılabilir. Yan panelde dosya, terminal veya tarayıcı açabilirsiniz. GitHub Releases’taki dosyalara verilen bağlantılardan dosya indirilebilir.

### Talimatlar, bellek ve başka araçlardan geçiş

- Proje düzenleyicisinde mevcut `AGENTS.md` dosyasını açabilir, desteklenen `CLAUDE.md` alternatifini kullanabilir veya yeni kurallar oluşturabilirsiniz. Dosya dışarıdan değiştirilirse düzenleyici çakışmayı bildirir.
- Bellek notları kişisel olabilir veya bir projeye ait olabilir. Kayıtların modele iletilmesini kapatabilirsiniz. Sohbetten gelen bir öneriyi düzenleyebilir, kabul edebilir veya reddedebilirsiniz; öneri tek başına belleğe hiçbir şey yazmaz.
- Aktarım sihirbazı Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor ve Antigravity geçmişlerini, ayrıca desteklenen taşınabilir JSON dosyalarını kabul eder. Bellek ve talimatlar önizlemede ayrı ayrı seçilir. [Aktarım nasıl çalışır? →](../guide.tr.md#import)

**Sohbet aktarım sihirbazı.** “Atlas” projesi için Claude Code ve Codex’ten iki sohbet seçildi. Cursor’daki sohbet içe aktarılmayacak.

![Sohbet aktarım sihirbazı: hedef klasör, üç kaynak ve işaretlenmiş iki sohbet](../images/chat-import.png)

**Proje belleği.** “Atlas” önizlemesinde bir genel not ve iki proje notu görünüyor. “İsteğe eklenecek” işareti, modele hangi kayıtların iletileceğini gösteriyor.

![“Atlas” projesinin seçili olduğu ve not kapsamlarının göründüğü bellek ayarları](../images/project-memory.png)

### Geliştirici araçları ve iOS simülatörü

- İstemci; model sağlayıcıları, ajanlar, araçlar, izinler, eklentiler ve MCP sunucuları için OpenCode’un sunduğu özellikleri kullanır. Belirli bir entegrasyonun kullanılabilirliği hizmet ayarlarına bağlıdır.
- Deneysel iOS Simulator paneli cihazı sohbetin yanında gösterir: cihazı ve iOS sürümünü seçebilir, canlı ekranı izleyebilir, ekrana dokunabilir ve kaydırabilirsiniz. macOS, Xcode ve simülatör çalışma zamanı gerekir. Ajanın cihazı kontrol etmesi için seçilen cihazda bu özellik ayrıca açılmalı ve entegrasyon yapılandırılmış olmalıdır.

**Sohbetin yanında simülatör.** Solda “Atlas” projesinde dokunma ve kaydırma hareketlerinin nasıl test edileceği konuşuluyor; sağda test uygulamasının çalıştığı bir iPhone 17 var. Cihaz ekranının üstünde “Kontrolü ajana devret” düğmesi görünüyor.

![“Gül Kurusu” temasıyla Codeberth: dokunma testi sohbeti ve yan panelde iOS 27.2 çalıştıran iPhone 17 simülatörünün ekranı](../images/ios-simulator.png)

<a name="gallery"></a>

## Galeri

Ekran görüntüleri, kurgusal “Atlas” projesinde Codeberth’in varsayılan “Gül Kurusu” temasıyla alındı. Ana oturumda katalogda arama, yan oturumda ise rotalar konuşuluyor. README’nin ilk görüntüsünde iki düzenleyici de görünüyor; yukarıdaki görüntüde ise kendi giriş alanı olan bir yan sohbet var.

**Diğer görevin PR’ı.** “Katalog rotaları” oturumunun PR kartı açıkken aramayla ilgili soru taslağı mevcut oturumda kalıyor.

![Oturum listesinden diğer sohbetin pull request’ini görüntüleme](../images/pull-requests.png)

**Ana oturum.** Ajanın yanıtı, çalışmanın sonucu ve taslaktaki bir sonraki soru.

![Değişiklik planı ve gönderilmemiş bir mesajın yer aldığı “Katalogda arama” sohbeti](../images/session.png)

**Çalışma kopyası incelemesi.** Yanıt solda kalıyor; sağda dal, karşılaştırmanın dayandığı referans ve değiştirilen dosya gösteriliyor.

![Görev sohbetinin yanında src/catalog/search.ts dosyasına ait Git değişiklikleri paneli](../images/review.png)

## Teknolojiler

| Bileşen | Uygulama |
|---|---|
| Masaüstü uygulaması | Electron, electron-vite, electron-builder |
| Arayüz | TypeScript, SolidJS, Vite, ortak OpenCode bileşenleri |
| Hizmet ve araçlar | Bun, Effect, Codeberth değişikliklerini içeren OpenCode CLI |
| Yerel veriler | SQLite, Drizzle ORM; arayüz ayarları uygulama profilinde |
| Kontroller | Bun Test, Playwright, yalıtılmış Chromium ve Electron senaryoları |
| Dağıtım | Apple Silicon için DMG disk görüntüsü; Codeberth sürüm kanalı GitHub Releases |

[Uygulama katmanları ve kontroller hakkında daha fazla bilgi →](../architecture.tr.md)

## Köken ve lisans

Çatalın geliştiricisi [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). Temel alınan sürüm OpenCode; sonraki düzeltmeler ayrı ayrı aktarılır. Özgün proje ve katkıda bulunanlar: [anomalyco/opencode](https://github.com/anomalyco/opencode). [MIT Lisansı](../../LICENSE).
