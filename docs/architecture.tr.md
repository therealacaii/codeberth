# Codeberth nasıl çalışır?

Uygulama penceresi ile görevlerin yürütülmesi birbirinden ayrıdır. Arayüz oturumları gösterir ve komutları gönderir; yerel hizmet geçmişi saklar, modelleri ve araçları çağırır. Bu sayede açık iki panel, ayrı taslakları koruyarak aynı hizmetle çalışabilir.

| Katman | Sorumluluğu | Çalışma ağacındaki konumu |
|---|---|---|
| Masaüstü kabuğu | Electron pencereleri, macOS ve Finder entegrasyonu, hizmeti başlatma ve hizmete bağlanma, uygulamayı paketleme | `packages/desktop` |
| Arayüz | Projeler, gezinme, mesaj düzenleyicisi, çoklu oturum yerleşimi, ayarlar ve yerelleştirme | `packages/app` |
| Akış ve bileşenler | Mesajlar, araç çıktıları, denetimler ve tema | `packages/session-ui`, `packages/ui` |
| Pencere araçları | Yan sohbet, tarayıcı, dosyalar, terminal, Git incelemesi, bağlam, hedef, simülatör ve güncellemeler | `packages/gui-plugins` |
| İstemci ve API | Şemalar, protokol, HTTP API, istemci istekleri ve arayüzü güncelleyen olaylar | `packages/schema`, `packages/protocol`, `packages/server`, `packages/client` |
| Yürütme | Oturumlar, modeller, izinler, MCP, araçlar, mesaj kuyruğu ve SQLite geçişleri | `packages/core`, `packages/ai`, `packages/codemode` |
| CLI | Uygulamayla birlikte dağıtılan ve hizmeti başlatmaya yarayan yürütülebilir dosya | `packages/cli` |

## Mesajdan sonuca

1. Kullanıcı bir model seçer ve belirli bir panelden mesaj gönderir. Diğer panellerdeki taslaklar olduğu gibi kalır.
2. İstemci, isteği oturum kimliğiyle birlikte hizmete iletir. Hizmet isteği kuyruğa alır ve durumu kaydeder.
3. Çekirdek, modeli, talimatları ve görev için izin verilen araçları belirler. Elle eklenen bellek kayıtları ayarlara göre dikkate alınır.
4. Hizmetin ürettiği olaylar akışı günceller. Sonuçtan dosyaya, kontrollere veya çalışma kopyasının genel görünümüne geçebilir, bir alıntıyla ilgili sorunuzu ise yan sohbette ayrıca sorabilirsiniz.

## Veriler nerede saklanır?

Oturumlar ve yönetilen bellek hizmete aittir. Ekler, veritabanındaki kayıtlarla ve dosya deposuyla ilişkilendirilir. Proje kuralları doğrudan deponun içinde saklanır. Codeberth kabuğunun kendi arayüz profili vardır; kullanıcı uyumlu bir paylaşılan OpenCode hizmetine bağlandığında o hizmetin geçmişini görebilir. Geçmişin yerel olarak saklanması, yanıtların çevrimdışı üretildiği anlamına gelmez: İsteklerin işlenmesi seçilen model sağlayıcısına bağlıdır.

## Derleme ve kontroller

Çalışma ağacı, Bun çalışma alanlarını kullanan bir TypeScript monoreposudur. Temel Bun sürümü 1.4.4’tür. Vite, SolidJS arayüzünü; electron-vite, masaüstü uygulamasının parçalarını derler. electron-builder ise macOS paketini ve DMG imajını oluşturur. CLI, masaüstü dağıtımına dahildir. Kullanıcının CLI’ı ayrıca derlemesi gerekmez.

<a name="compare-with-opencode"></a>

## OpenCode ile farklar nasıl incelenir?

Temel alınan sürüm OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), fork anlık görüntüsü ise `1d3c5c7a5883dcb66238f23be636a6bc8253f95a` commit’idir. Codeberth’ün herkese açık geçmişi kendi commit’iyle başladığından iki ağaç karşılaştırılır:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=1d3c5c7a5883dcb66238f23be636a6bc8253f95a # или HEAD для текущего среза
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

| Alan | Dosya sayısı | İncelemeye nereden başlanmalı? |
|---|---:|---|
| `packages/app` | 149 | Gezinme, oturum yerleşimi, düzenleyici ve ayarlar |
| `packages/gui-plugins` | 60 | Yan sohbet, Git incelemesi, simülatör ve bildirimler |
| `packages/desktop` | 44 | İçe aktarma, uygulama profili, hizmeti başlatma ve paketleme |
| `packages/core` | 23 | Bellek, talimatlar, oturumlar ve sağlayıcılar |
| `packages/client`, `packages/protocol`, `packages/schema`, `packages/server` | 22 | HTTP sözleşmeleri, istek işleyicileri, hata şeması ve otomatik üretilen istemci |
| `packages/session-ui`, `packages/ui` | 20 | Akış, bileşenler ve tema |
| `packages/cli`, `packages/plugin`, `packages/util` | 3 | Simülatör yardımcısı, eklenti sözleşmesi ve sürüm biçimi |
| `packages/` dışı | 87 | Belgeler, görseller, derleme ayarları ve kaldırılan üst kaynak iş akışları |

**CLI.** Codeberth, OpenCode monoreposunun bir fork’udur. [CLI derleme betiği](../packages/cli/script/build.ts), ikili dosyayı uygulamayla aynı ağaçtan derler. Electron, `opencode-cli` ve `opencode-cli.version` dosyalarını [uygulama kaynaklarına](../packages/desktop/electron-builder.config.ts) dahil eder. Bu anlık görüntüde `packages/cli/src` üst kaynakla aynıdır. `packages/cli` içindeki tek fark [simülatör için yardımcı eklentidir](../packages/cli/script/preview-simulator-agent/index.ts). Derlenen hizmet, çekirdek ve sunucudaki değişiklikleri içerir; dağıtım için hazır ikili dosyayı yamamak veya kurulu OpenCode’u bir sarmalayıcıyla çalıştırmak gerekmez.

**Testler.** Karşılaştırmada `*.test.*` / `*.spec.*` desenlerine uyan dosyalardan 10’u eklenmiş, 42’si değiştirilmiş ve 1’i silinmiştir. Bu sayılar dosyalara ilişkindir; test kapsamı yüzdesi yayımlanmamıştır. Örnekler: [yan yana sohbetler ve taslakları geri yükleme](../packages/app/e2e/regression/new-navigation.spec.ts), [yan soruların yalıtılması](../packages/app/e2e/regression/btw-sidebar.spec.ts), [sağlayıcı hatasından sonra devam etme](../packages/app/e2e/regression/timeline-stream.spec.ts), [ayırıcı bileşen testi](../packages/app/component-tests/resize-handle.spec.ts), [proje belleği](../packages/core/test/personal-memory.test.ts), [sohbetleri içe aktarma](../packages/desktop/src/main/files/chat-import.test.ts) ve [güncellemeleri denetleme](../packages/gui-plugins/src/updater/codeberth.test.ts).

**Linter’lar, tür denetimi ve CI.** Kök dizinden önce `bun install --frozen-lockfile`, ardından `bun run check` (Oxlint, ast-grep ve Turbo üzerinden paketlerin tür denetimini içerir) ve değişen GUI TypeScript dosyaları için `bun run lint:changed "$base"` komutlarını çalıştırın. Birim testleri paket dizinlerinden çalıştırılır; örneğin `cd packages/core && bun test test/personal-memory.test.ts`. Herkese açık depoda yapılandırılmış GitHub Actions iş akışı yoktur. Husky kuruluysa [pre-push kancası](../.husky/pre-push), değişen dosyalar için linter’ı ve genel denetimi çalıştırır. Sürüm yerel olarak derlenir ve DMG’den kurulan uygulamanın ayrı bir profilde açıldığı yine yerel olarak doğrulanır. Üst kaynaktaki tüm testlerin eksiksiz çalıştırılmasına ilişkin sonuçlar yayımlanmamıştır.

[Codeberth’e genel bakış](readme/README.tr.md)
