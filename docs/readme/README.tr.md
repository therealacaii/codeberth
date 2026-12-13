<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

<p align="center">Codeberth, aynı projede birden fazla görev yürütmek için geliştirilmiş bir <a href="https://github.com/anomalyco/opencode">OpenCode</a> çatalıdır.</p>

<p align="center">
  <a href="https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg">Codeberth · DMG · Apple Silicon</a> ·
  <a href="https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.21">Sürüm ve SHA-256</a>
</p>

[Русский](../../README.md) · [English](README.en.md) · Türkçe · [All languages](README.md)

![Aynı pencerede farklı alıcıları ve taslakları olan iki bağımsız Codeberth oturumu](../images/split.png)

Bir oturumda arama özelliğini değiştirirken diğerinde rotaları kontrol edin: oturumları yan yana açın, her birinde ayrı bir taslak bırakın ve mevcut oturumdan çıkmadan diğer görevin PR’ına bakın.

## Codeberth 2.5.0 (21)

Sağlayıcının bildirdiği kullanım sınırlarını ve yenilenme zamanlarını görün. Proje ve aracı bazında model seçimi kuralları belirleyin. Her sohbetin kendi tarayıcısı vardır. Ekran görüntülerini sohbet içinde büyütün. Arayüz 14 dili destekler.

## OpenCode’a göre neler değişti?

| Ne zaman işe yarar? | Codeberth ne ekliyor? |
|---|---|
| İki görev paralel ilerliyorsa | Tam oturumlar yan yana açılır. Her birinin kendi düzenleyicisi, alıcısı ve yan sekmeleri vardır; panel genişlikleri ve taslaklar korunur. |
| Yanıttaki bir ayrıntıyı sormak istiyorsanız ama ana sorunuzu zaten yazdıysanız | Seçtiğiniz alıntı üzerinden bir yan sohbet açabilirsiniz. Tüm yazışmayı taşımadan yalnızca istediğiniz parçayı ana taslağa aktarabilirsiniz. |
| Diğer görevin pull request’i hazırsa | PR kartı doğrudan oturum satırında görünür: etkin sohbeti değiştirmeden durumu ve bağlantıyı görebilirsiniz. |
| Başka bir araçtan geçiş yapıyorsanız | Aktarım sihirbazı, birden çok kaynaktan seçtiğiniz sohbetleri tek projede toplar. Kurallar ve notlar önizleme üzerinden ayrı ayrı aktarılır. |
| Birden fazla modelin proje kurallarını bilmesi gerekiyorsa | Talimat dosyası düzenleyicisi ve kişisel ya da proje kapsamına göre yönetilebilen bellek. Nelerin kaydedileceğini ve modellere iletileceğini siz seçersiniz. |
| Bir iOS uygulamasını ajanla birlikte test ediyorsanız | Deneysel simülatör paneli, canlı cihaz ekranını sohbetin yanında açar. Kontrolü ajana devretmek ayrı bir işlemdir. |

Model seçimini, araçların çalıştırılmasını, izinleri ve MCP desteğini OpenCode sağlar. Bu çatal, ortak yerel geçmişle uyumluluğu korur; başlıca değişiklikler çalışma penceresi, veri aktarımı ve bağlam yönetimindedir.

![“Atlas” projesinde ana görevin yanında boş arama sorgusuna ilişkin bir yan sohbet](../images/side-chat.png)

## Belgeler

| Ne yapmak istiyorsunuz? | Nereye bakmalı? |
|---|---|
| Başlamak, uygulamayı kurmak veya güncellemek | [Kurulum ve ilk çalıştırma](../guide.tr.md) |
| Çalışma penceresindeki araçları tanımak | [Özellikler](#features) · [Galeri](#gallery) |
| Yazışmaları, kuralları ve notları aktarmak | [İçe aktarma ve bellek](../guide.tr.md#import) |
| Geçmişin, ayarların ve araçların nerede tutulduğunu anlamak | [Mimari, teknoloji yığını ve proje yapısı](../architecture.tr.md) |

## Kod incelemesi için

Çatalın temeli [OpenCode](https://github.com/anomalyco/opencode/tree/v2.5.0) sürümüdür. [`main` dalının incelenen anlık görüntüsünde](https://github.com/therealacaii/codeberth/tree/1d3c5c7a5883dcb66238f23be636a6bc8253f95a) fark **408 dosya, +15 235 / −10 693 satır**. Bu sayılara belgeler, testler, oluşturulan istemci kodu ve kaynak projeden kaldırılan iş akışları dahildir.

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
- Codeberth özellikleri için Rusça ve İngilizce arayüzler, klavyeyle kullanım ve dar pencere düzenleri sunulur.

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
