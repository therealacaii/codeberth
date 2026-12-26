# Kurulum ve ilk çalıştırma

**[Codeberth 2.5.0 (23) · macOS · Apple Silicon](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.23)** · [SHA256SUMS](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.23/SHA256SUMS)

<a id="mobile"></a>

Codeberth, OpenCode mobil uygulamasıyla uyumludur. Mac’inizde Codeberth’in cihaz eşleştirme ayarlarını açın ve telefonunuzdaki OpenCode uygulamasıyla QR kodunu tarayın.

Apple Developer ID imzası ve noter onayı yoktur. Bulut hizmeti hesap, anahtar ve ödeme isteyebilir. GitHub gerekmez. Geçmiş yerelde tutulur. Bulut hizmeti isteği ve bağlamı alır. Erişim kuralları onay gerektirebilir.

1. Seçtiğiniz sürümden `Codeberth-2.5.0-23-arm64.dmg` biçimindeki dosyayı indirin. *Kaynak kodu* arşivleri yükleyici değildir.
2. Disk imajını açın ve Codeberth’ü “Uygulamalar” klasörüne sürükleyin. Disk imajını çıkarın ve uygulamayı “Uygulamalar” klasöründen başlatın.
3. macOS uygulamanın ilk kez açılmasını engellerse indirme kaynağını doğrulayın. Yalnızca bu uygulamaya izin verme seçeneğini “Sistem Ayarları → Gizlilik ve Güvenlik” bölümünde bulabilirsiniz.
4. Proje klasörünü açın, kullanılabilir bir sağlayıcı ve model seçin. Boş bir sohbetle başlayabilir veya mevcut konuşmalarınızı aktarabilirsiniz.

## iOS simülatörünü ayarlama

Sohbetin yanındaki simülatör panelini açın. Xcode henüz kurulu değilse “Xcode’u App Store’dan yükle” seçeneğine tıklayın, ardından Xcode’u başlatıp kurulumu tamamlayın. Yalnızca Command Line Tools seçiliyse Xcode → Settings → Locations bölümünde tam Xcode kurulumunu seçin. Codeberth’te önce “Aygıt listesini yenile”, ardından “Simülatör araçlarını yükle” seçeneğine tıklayın. Gerekirse panelden iOS çalışma ortamını indirin ve bir aygıt seçin.

[Google AI Ultra · Usage](subscriptions.en.md#providers) · [Abonelikler ve sınırlar](readme/README.en.md#limits)

## Çalışma penceresi

[Sohbet klasörleri](readme/README.en.md#folders) · `/btw` — Dosya ekleyin, ağ hatasından sonra yeniden deneyin veya ayrı sohbette devam edin. Taslak yan panelde kalır.

Gezinme bölümünden projeyi seçin ve görevi tanımlayın. Sorunuz yanıtın yalnızca bir bölümüyle ilgiliyse o bölümü seçip yan sohbette sorun. Başka bir görev üzerinde eşzamanlı çalışmak için o görevin oturumunda “Yan yana aç” seçeneğini seçin. Bu ayrı bir konuşmadır ancak iki görev de aynı dosyalar üzerinde çalışabilir: Düzenleme yapmadan önce dalı ve dizini kontrol edin.

Ajan işini bitirdiğinde kontrol özetini açın ve “Değişiklikleri görüntüle” seçeneğini seçin. Yerel diff çalışma kopyasına, PR listesi ise seçili oturumdaki bağlantılara dayanır. Bunlar farklı kaynaklardır: Bir PR’nin olması, tüm yerel değişikliklerin GitHub’a gönderildiği anlamına gelmez.

<a name="import"></a>

## Veri aktarımı

İlk çalıştırma sihirbazında veya komut paletindeki aktarım komutunda kaynağı ve hedef projeyi seçin. Geçmiş aktarımında Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor, Antigravity ve taşınabilir JSON desteklenir. Sihirbaz, desteklenen yerel biçimleri okur. Yeniden içe aktardığınızda, daha önce içe aktarıldığı tespit edilen konuşmalar ikinci kez eklenmez.

Sohbetleri, bellek notlarını ve proje kurallarını aktarmak ayrı işlemlerdir. Bağlam önizlemesinde istediğiniz kayıtları işaretleyin; notu kaydetmeden önce düzenleyebilirsiniz. Notları içe aktarmak, tek başına bu notların modele gönderilmesini etkinleştirmez.

- **Depo kuralları:** “Ayarlar → Projeler → ilgili proje → Temel ayarlar”. Değişiklikler proje kuralları dosyasına kaydedilir ve Git’e dahil edilebilir.
- **Kişisel bellek ve proje belleği:** Ayarlardaki kişiselleştirme bölümü. Kaydın kapsamını kontrol edin ve bellek kullanımını yalnızca modele göndermek istediğiniz notlar için etkinleştirin.
- **Paylaşılan OpenCode geçmişi:** Aynı yerel hizmete bağlanıyorsanız oturumlarını elle aktarmanız gerekmez. Geçmiş hizmete aittir; Codeberth’ün arayüz profili ise ayrıdır.

## Uygulamayı güncelleme

Otomatik denetim etkinse Codeberth’ün yerel uygulaması, başlangıçta ve ardından 10 dakikada bir kendi GitHub Releases sayfasında güncelleme olup olmadığını denetler. Elle denetlemek için: **Ayarlar → Genel → Güncellemeler**.

Uygun bir disk imajı içeren daha yeni bir sürüm yayımlandığında **“Güncellemeyi indir”** seçeneğini seçin. İndirme tamamlanınca Codeberth’ü kapatıp “Uygulamalar” klasöründeki uygulamayı yenisiyle değiştirin. Uygulamayı yeniden başlatarak otomatik kurulum ilk sürümde yer almaz. Orijinal OpenCode’u güncellemek de Codeberth.app’i güncellemez: Uygulama için Codeberth’in ayrı bir sürümü gerekir.

[Codeberth’e genel bakış](readme/README.en.md)
