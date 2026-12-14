<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

Codeberth là phiên bản độc lập của OpenCode Desktop. Làm việc với AI trong hai cuộc trò chuyện có bản nháp riêng và hỏi thêm ở bên cạnh mà không ngắt công việc.

Khi hết hạn mức, một mô hình tương thích có thể tiếp tục. Bạn chọn lúc chuyển, thời gian chờ và có cho dùng thẻ đặt lại hạn mức hay không.

**[Tải xuống · macOS · Apple Silicon (arm64) · DMG](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg)** · [Codeberth 2.5.0 (21)](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.21) · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/SHA256SUMS) · **[Cài đặt và khởi chạy lần đầu](#start)**

[Русский](../../README.md) · [English](README.en.md) · Tiếng Việt · [Tất cả ngôn ngữ](README.md)

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/split.gif">
  <img src="../images/split.png" alt="Hai phiên Codeberth độc lập với người nhận và bản nháp riêng trong cùng một cửa sổ">
</picture>

[Gói đăng ký và hạn mức](#limits) · [Thư mục trò chuyện](#folders) · [Tính năng](#features) · [Cài đặt và khởi chạy lần đầu](#start) · [Tài liệu](#docs)

Một phiên chỉnh sửa chức năng tìm kiếm, phiên kia kiểm tra định tuyến: hãy mở hai phiên cạnh nhau, giữ bản nháp riêng cho từng phiên và xem PR của tác vụ bên cạnh mà không cần rời phiên hiện tại.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/side-chat.gif">
  <img src="../images/side-chat.png" alt="Cuộc trò chuyện phụ về truy vấn tìm kiếm trống bên cạnh tác vụ chính trong dự án “Атлас”">
</picture>

`/btw` · `+` / `⌘U` · 20 MB — Đính kèm tệp, thử lại sau lỗi mạng hoặc tiếp tục trong cuộc trò chuyện riêng. Bản nháp vẫn ở bên cạnh.

<a name="limits"></a>

## Gói đăng ký và hạn mức

Chỉ áp dụng khi bị từ chối do hạn mức trước khi bắt đầu trả lời. Phải biết thời gian chờ (mặc định tối đa 15 phút). Thẻ chỉ dành cho Codex và GLM, mỗi tài khoản một thẻ trong 24 giờ. Việc dùng thẻ chỉ được thử trên mô phỏng.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/subscription-strategies.gif">
  <img width="545" src="../images/subscription-strategies.png" alt="Chiến lược cân bằng cho mọi dự án, đã tắt đặt lại hạn mức. Các thao tác không khả dụng hoặc không được phép sẽ bị bỏ qua.">
</picture>

- **Tiết kiệm**: Mô hình miễn phí → Gói đăng ký → Chờ → Đặt lại
- **Cân bằng**: Gói đăng ký → Mô hình miễn phí → Đặt lại → Chờ
- **Liên tục**: Đặt lại → Gói đăng ký → Mô hình miễn phí → Chờ
- **Thủ công**: Mô hình miễn phí / Gói đăng ký / Chờ / Đặt lại
- **Tùy chỉnh**: ↕ Chờ → Gói đăng ký → Mô hình miễn phí → Đặt lại

Mặc định là Cân bằng. Từng chiến lược đều tắt sử dụng thẻ lúc đầu. Bạn có thể chọn hoặc hủy. Chế độ tự động giữ lại một thẻ. Chuyển mô hình sẽ gửi ngữ cảnh và có thể tốn phí. Ước tính theo giá API không phải hóa đơn.

Chọn chiến lược cho ứng dụng, dự án, thư mục hoặc cuộc trò chuyện. Thư mục không cấp quyền đặt lại tự động. Yêu cầu tiếp theo trở về mô hình chính.

[Quota GUI · English](../subscriptions.en.md#providers) · [Русский](../subscriptions.md#providers)

<a name="quota"></a>

### Ví dụ về hạn mức và mức sử dụng

Codex còn 0% hạn mức năm giờ và 58% hạn mức tuần.

<img width="455" src="../images/quota-limits.png" alt="Codex còn 0% hạn mức năm giờ và 58% hạn mức tuần.">

Số token dùng mỗi ngày trong bảy ngày. Đường màu vàng thể hiện tỷ lệ trúng bộ nhớ đệm.

![Số token dùng mỗi ngày trong bảy ngày. Đường màu vàng thể hiện tỷ lệ trúng bộ nhớ đệm.](../images/quota-usage.png)

<details>
<summary>Hạn mức còn lại của OpenAI và Anthropic.</summary>

![Hạn mức còn lại của OpenAI và Anthropic.](../images/quota-overview.png)

Mức sử dụng theo nhà cung cấp và chi phí ước tính theo giá API màu vàng.

![Mức sử dụng theo nhà cung cấp và chi phí ước tính theo giá API màu vàng.](../images/quota-models.png)

</details>

Atlas có hai lượt đặt lại. Đóng cửa sổ mà không xác nhận để giữ cả hai lượt.

<img width="510" src="../images/quota-reset.png" alt="Atlas có hai lượt đặt lại. Đóng cửa sổ mà không xác nhận để giữ cả hai lượt.">

<a name="folders"></a>

## Thư mục trò chuyện

Nhóm các cuộc trò chuyện mà không di chuyển tệp hay gộp lịch sử. Tùy chọn chia sẻ hướng dẫn, mục tiêu, ghi chú và liên kết. Mô hình và tác nhân chỉ áp dụng cho cuộc trò chuyện mới. Có thể đổi chiến lược cho từng cuộc trò chuyện.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/chat-folders.gif" width="760">
  <img width="295" src="../images/chat-folders.png" alt="Tạo thư mục Tài liệu, chuyển cuộc trò chuyện về hướng dẫn tìm kiếm từ Giao diện và chọn chiến lược tiết kiệm cho thư mục mới.">
</picture>

[English](../guide.en.md#folders) · [Русский](../guide.md#folders)

## Codeberth 2.5.0 (21)

Xem hạn mức và thời điểm đặt lại nếu nhà cung cấp công bố. Mỗi cuộc trò chuyện có trình duyệt riêng. Phóng to ảnh chụp màn hình ngay trong cuộc trò chuyện. Giao diện hỗ trợ 14 ngôn ngữ.

`/btw` · Thư mục trò chuyện · Gói đăng ký và hạn mức · Quota GUI

Cải thiện khôi phục cửa sổ và hiệu đính nội dung tiếng Nga và tiếng Anh. [Bản phát hành](https://github.com/therealacaii/codeberth/releases)

<a name="start"></a>

## Cài đặt và khởi chạy lần đầu

Không có chữ ký Developer ID hay chứng thực của Apple. Dịch vụ đám mây có thể yêu cầu tài khoản, khóa và phí. Không cần GitHub. Lịch sử lưu trên máy. Dịch vụ đám mây nhận yêu cầu và ngữ cảnh. Quy tắc truy cập có thể yêu cầu xác nhận.

Mở ảnh đĩa rồi kéo Codeberth vào thư mục «Ứng dụng». Tháo ảnh đĩa và khởi chạy ứng dụng từ thư mục «Ứng dụng». Mở thư mục dự án, chọn một nhà cung cấp khả dụng và một mô hình. Bạn có thể bắt đầu với một cuộc trò chuyện trống hoặc chuyển các cuộc trò chuyện hiện có sang.

> Giải thích nội dung thư mục này và nên bắt đầu từ tệp nào. Đừng thay đổi gì.

[Cài đặt và khởi chạy lần đầu](../guide.vi.md)

## Có gì thay đổi so với OpenCode [v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0)

| Khi nào cần | Codeberth bổ sung gì |
|---|---|
| Hai tác vụ chạy song song | Mở hai phiên đầy đủ cạnh nhau. Mỗi phiên có trình soạn thảo, người nhận và các thẻ bên riêng; độ rộng của các khung và nội dung bản nháp đều được lưu. |
| Cần hỏi thêm về một chi tiết trong câu trả lời nhưng đã soạn câu hỏi chính | Mở cuộc trò chuyện bên cạnh từ đoạn trích đã chọn. Bạn có thể đưa đúng một đoạn từ đó về bản nháp chính mà không cần chuyển cả cuộc trò chuyện. |
| Tác vụ bên cạnh đã có pull request | Thẻ PR hiển thị ngay trên dòng của phiên, cho phép xem trạng thái và liên kết mà không cần đổi cuộc trò chuyện đang mở. |
| Chuyển từ công cụ khác sang | Trình hướng dẫn gom các cuộc trò chuyện đã chọn từ nhiều nguồn vào một dự án. Bạn có thể xem trước rồi chuyển riêng các quy tắc và ghi chú. |
| Nhiều mô hình cần biết quy tắc của dự án | Có trình chỉnh sửa tệp hướng dẫn và bộ nhớ có thể quản lý theo phạm vi cá nhân hoặc dự án. Bạn chọn nội dung cần lưu và nội dung sẽ gửi cho các mô hình. |
| Kiểm thử ứng dụng iOS cùng tác tử | Khung trình mô phỏng thử nghiệm hiển thị màn hình theo thời gian thực ngay cạnh cuộc thảo luận. Việc trao quyền điều khiển cho tác tử là một thao tác riêng. |

OpenCode cung cấp tính năng chọn mô hình, chạy công cụ, quản lý quyền và MCP. Bản fork vẫn tương thích với lịch sử cục bộ dùng chung; những thay đổi chính tập trung vào cửa sổ làm việc, chuyển dữ liệu và quản lý ngữ cảnh.

Trạng thái PR không cho biết các kiểm tra tự động trên GitHub có thành công hay không.

Bộ nhớ cá nhân và dự án cần tùy chọn thử nghiệm `personal_memory` ([English](../guide.en.md#import) · [Русский](../guide.md#перенос-данных))

<a name="docs"></a>

## Tài liệu

| Việc cần làm | Xem ở đâu |
|---|---|
| Bắt đầu sử dụng, cài đặt hoặc cập nhật ứng dụng | [Cài đặt và khởi chạy lần đầu](../guide.vi.md) |
| Tìm hiểu các công cụ trong cửa sổ làm việc | [Tính năng](#features) · [Thư viện ảnh](#gallery) |
| Chuyển cuộc trò chuyện, quy tắc và ghi chú | [Nhập dữ liệu và bộ nhớ](../guide.vi.md#import) |
| Tìm hiểu lịch sử, cài đặt và công cụ nằm ở đâu | [Kiến trúc, bộ công nghệ và cấu trúc dự án](../architecture.vi.md) |

[GitHub Issues · Codeberth](https://github.com/therealacaii/codeberth/issues/new/choose) · [Build (EN)](../build.md#english) · [Сборка (RU)](../build.md)

## Dành cho việc rà soát mã

CLI được dựng từ mã nguồn của chính bản fork này và đóng gói cùng ứng dụng. Kho mã công khai không có GitHub Actions dành cho Codeberth; các công cụ lint, bước kiểm tra kiểu và một số bài kiểm thử được chạy cục bộ. Tỷ lệ bao phủ kiểm thử chưa được công bố.

[Tổng quan các thay đổi, lệnh so sánh và liên kết đến các bài kiểm thử](../architecture.vi.md#compare-with-opencode)

<a name="features"></a>

## Tính năng

### Dự án và tác vụ song song

- Tìm phiên bằng ô tìm kiếm, mở một phiên gần đây hoặc ghim dự án. Mục “Đang thực hiện” tập hợp các tác vụ đang chạy và kết quả chưa xem; bộ lọc “Cần phản hồi” giúp tìm những yêu cầu đang chờ bạn quyết định.
- Mở một phiên bên cạnh phiên hiện tại. Mỗi khung có cuộc trò chuyện, ô nhập, bản nháp và các thẻ bên riêng. Bạn có thể kéo thanh phân cách để đổi độ rộng. Khi cửa sổ hẹp, bạn vẫn có thể chuyển qua lại giữa các khung đang mở; khi mở rộng cửa sổ, bố cục được khôi phục.
- Kiểm tra người nhận tin nhắn ngay cạnh trình soạn thảo. Thông tin về nhánh và bản sao làm việc giúp phân biệt hai tác vụ trong cùng một kho mã. Chỉ mở cuộc trò chuyện ở khung bên cạnh không tạo thêm bản sao làm việc Git.

### Trò chuyện, mục tiêu và câu hỏi bổ sung

- Trao đổi với tác tử trong cuộc trò chuyện chính, chọn mô hình và đính kèm ngữ cảnh. Để đặt tác vụ làm mục tiêu, hãy bật công tắc trước khi gửi. Bạn có thể tạm dừng, tiếp tục hoặc xóa mục tiêu.
- Chọn một đoạn trong câu trả lời rồi đặt câu hỏi về đoạn trích đó, hoặc mở cuộc trò chuyện phụ bằng lệnh `/btw`. Cuộc trò chuyện phụ có lịch sử và bản nháp riêng. Bạn có thể đưa đoạn trả lời cần dùng vào bản nháp chính: nội dung đã nhập vẫn được giữ nguyên và bạn vẫn là người quyết định gửi.
- Sau khi nhận câu trả lời, bạn có thể dùng tin nhắn tiếp theo được gợi ý. Nếu kết nối mạng bị gián đoạn, thao tác “Tiếp tục” cho phép quay lại yêu cầu mà không cần gửi lại cùng một nội dung.
- Theo dõi tiến độ trong luồng trò chuyện, kể cả các nhận xét trong quá trình thực hiện. Kế hoạch, tác vụ, ngữ cảnh và sản phẩm đầu ra chỉ mở khi bạn cần, nên không chiếm chỗ thường trực bên cạnh trình soạn thảo.

### Tệp, kiểm tra và GitHub

- Từ bản tóm tắt kết quả, bạn có thể mở phần thay đổi trong bản sao làm việc. Màn hình tổng quan hiển thị nhánh, mốc so sánh, danh sách tệp và các dòng được thêm hoặc xóa. Nhận xét gắn với một dòng vẫn giữ liên kết tới tệp gốc và phần diff.
- Bản tóm tắt kiểm tra bên cạnh câu trả lời hiển thị các lệnh và kết quả tương ứng. Nhờ đó, bạn có thể phân biệt những kiểm tra đã thực sự chạy với những kiểm tra mà tác tử mới chỉ đề xuất chạy.
- Các liên kết đến pull request được nhóm **theo phiên**. Bạn có thể xem PR của tác vụ bên cạnh ngay trong thanh điều hướng. Các liên kết trùng lặp chỉ hiển thị một lần; nếu có siêu dữ liệu, bạn sẽ thấy PR đang mở, đã đóng hay đã được hợp nhất.
- Với tệp cục bộ, bạn có thể chuyển đến vị trí nguồn và dùng các thao tác của Finder. Khung bên có thể mở tệp, thiết bị đầu cuối hoặc trình duyệt; các liên kết đến tệp trên GitHub Releases hỗ trợ tải xuống.

### Hướng dẫn, bộ nhớ và chuyển dữ liệu từ công cụ khác

- Trình chỉnh sửa của dự án cho phép mở `AGENTS.md` hiện có, dùng `CLAUDE.md` làm tệp thay thế được hỗ trợ hoặc tạo quy tắc mới. Nếu tệp bị sửa từ bên ngoài, trình chỉnh sửa sẽ báo xung đột.
- Ghi chú bộ nhớ có thể thuộc phạm vi cá nhân hoặc dự án. Bạn có thể tắt việc gửi các ghi chú này cho mô hình. Với đề xuất tạo ghi chú từ cuộc trò chuyện, bạn có thể chỉnh sửa, chấp nhận hoặc từ chối; bản thân đề xuất không tự ghi gì vào bộ nhớ.
- Trình hướng dẫn chuyển dữ liệu hỗ trợ lịch sử từ Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor, Antigravity và định dạng JSON di động được hỗ trợ. Bạn chọn riêng bộ nhớ và hướng dẫn ở bước xem trước. [Cách chuyển dữ liệu →](../guide.vi.md#import)

**Trình hướng dẫn chuyển cuộc trò chuyện.** Hai cuộc trò chuyện được chọn cho dự án “Атлас”: một từ Claude Code và một từ Codex. Cuộc trò chuyện từ Cursor sẽ không được nhập.

![Trình hướng dẫn chuyển cuộc trò chuyện: thư mục đích, ba nguồn và hai cuộc trò chuyện được chọn](../images/chat-import.png)

**Bộ nhớ dự án.** Bản xem trước của “Атлас” hiển thị một ghi chú chung và hai ghi chú dự án. Dấu “Sẽ đưa vào yêu cầu” cho biết mô hình sẽ nhận được những ghi chú nào.

![Cài đặt bộ nhớ với dự án “Атлас” được chọn và phạm vi áp dụng của các ghi chú](../images/project-memory.png)

### Công cụ dành cho nhà phát triển và trình mô phỏng iOS

- Ứng dụng khách sử dụng các tính năng của OpenCode: nhà cung cấp mô hình, tác tử, công cụ, quyền, plugin và máy chủ MCP. Việc có dùng được từng tích hợp hay không phụ thuộc vào cấu hình dịch vụ.
- Khung iOS Simulator thử nghiệm hiển thị thiết bị bên cạnh cuộc trò chuyện: bạn có thể chọn thiết bị và phiên bản iOS, xem màn hình theo thời gian thực, chạm và vuốt. Tính năng này cần macOS, Xcode và môi trường chạy của trình mô phỏng. Quyền điều khiển của tác tử phải được bật riêng cho thiết bị đã chọn và chỉ hoạt động khi đã cấu hình tích hợp.

**Trình mô phỏng bên cạnh cuộc trò chuyện.** Bên trái là phần thảo luận về việc kiểm tra thao tác cử chỉ trong dự án “Атлас”; bên phải là iPhone 17 đang chạy ứng dụng thử nghiệm. Phía trên màn hình thiết bị có nút “Trao quyền điều khiển cho tác tử”.

![Codeberth với giao diện “Hồng bụi”: cuộc trò chuyện về kiểm tra thao tác chạm và màn hình mô phỏng iPhone 17 chạy iOS 27.2 ở khung bên cạnh](../images/ios-simulator.png)

<a name="gallery"></a>

## Thư viện ảnh

Ảnh chụp được thực hiện với giao diện mặc định “Hồng bụi” của Codeberth trên dự án giả định “Атлас”. Phiên chính thảo luận về tìm kiếm trong danh mục, còn phiên bên cạnh thảo luận về định tuyến. Ảnh đầu tiên trong README cho thấy cả hai trình soạn thảo; ảnh phía trên cho thấy một cuộc trò chuyện phụ có ô nhập riêng.

**PR của tác vụ bên cạnh.** Thẻ PR của phiên “Định tuyến danh mục” đang mở, còn câu hỏi nháp về tìm kiếm vẫn nằm trong phiên hiện tại.

![Xem pull request của cuộc trò chuyện bên cạnh từ danh sách phiên](../images/pull-requests.png)

**Phiên chính.** Câu trả lời của tác tử, kết quả thực hiện và câu hỏi tiếp theo đang nằm trong bản nháp.

![Cuộc trò chuyện “Tìm kiếm trong danh mục” với kế hoạch thay đổi và tin nhắn chưa gửi](../images/session.png)

**Rà soát bản sao làm việc.** Câu trả lời vẫn ở bên trái; bên phải hiển thị nhánh, mốc so sánh và tệp đã sửa.

![Khung thay đổi Git của src/catalog/search.ts bên cạnh cuộc thảo luận về tác vụ](../images/review.png)

## Công nghệ

| Thành phần | Triển khai |
|---|---|
| Ứng dụng máy tính | Electron, electron-vite, electron-builder |
| Giao diện | TypeScript, SolidJS, Vite, các thành phần dùng chung của OpenCode |
| Dịch vụ và công cụ | Bun, Effect, CLI OpenCode với các thay đổi của Codeberth |
| Dữ liệu cục bộ | SQLite, Drizzle ORM; cài đặt giao diện nằm trong hồ sơ ứng dụng |
| Kiểm tra | Bun Test, Playwright, các kịch bản chạy cô lập trên Chromium và Electron |
| Phân phối | Tệp ảnh đĩa DMG cho Apple Silicon; kênh phát hành của Codeberth là GitHub Releases |

[Tìm hiểu thêm về các lớp của ứng dụng và quy trình kiểm tra →](../architecture.vi.md)

## Nguồn gốc và giấy phép

Tác giả bản fork là [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). Mã nguồn ban đầu dựa trên OpenCode; các bản sửa lỗi về sau được chuyển sang riêng. Dự án gốc và những người đóng góp: [anomalyco/opencode](https://github.com/anomalyco/opencode). [Giấy phép MIT](../../LICENSE).
