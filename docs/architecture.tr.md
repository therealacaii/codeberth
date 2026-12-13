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

[Build, test and contribute (EN)](build.md#english) · [Русский](build.md)

Çalışma ağacı, Bun çalışma alanlarını kullanan bir TypeScript monoreposudur. Temel Bun sürümü 1.4.4’tür. Vite, SolidJS arayüzünü; electron-vite, masaüstü uygulamasının parçalarını derler. electron-builder ise macOS paketini ve DMG imajını oluşturur. CLI, masaüstü dağıtımına dahildir. Kullanıcının CLI’ı ayrıca derlemesi gerekmez.

<a name="compare-with-opencode"></a>

## OpenCode ile farklar nasıl incelenir?

Temel alınan sürüm OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), fork anlık görüntüsü ise `3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e` commit’idir. Codeberth’ün herkese açık geçmişi kendi commit’iyle başladığından iki ağaç karşılaştırılır:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

[CLI](../packages/cli/script/build.ts) · [Desktop](../packages/desktop/electron-builder.config.ts) · [Quota GUI](../script/quota-gui-staging/README.md) · [Tests](build.md#tests)

[Codeberth’e genel bakış](readme/README.tr.md)
