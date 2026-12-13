# Kiến trúc của Codeberth

Cửa sổ ứng dụng và phần thực thi nhiệm vụ tách biệt nhau. Giao diện hiển thị các phiên và gửi lệnh; dịch vụ cục bộ lưu lịch sử và gọi các mô hình và công cụ. Nhờ vậy, hai bảng đang mở có thể giữ bản nháp riêng và dùng chung một dịch vụ.

| Lớp | Chức năng | Vị trí trong cây mã nguồn |
|---|---|---|
| Lớp vỏ ứng dụng máy tính | Cửa sổ Electron, tích hợp với macOS và Finder, khởi chạy và kết nối với dịch vụ, đóng gói ứng dụng | `packages/desktop` |
| Giao diện | Dự án, điều hướng, trình soạn tin nhắn, bố cục nhiều phiên, cài đặt và bản địa hóa | `packages/app` |
| Luồng hội thoại và thành phần giao diện | Tin nhắn, kết quả từ công cụ, các nút điều khiển và chủ đề giao diện | `packages/session-ui`, `packages/ui` |
| Công cụ trong cửa sổ | Khung chat phụ, trình duyệt, tệp, thiết bị đầu cuối, rà soát thay đổi Git, ngữ cảnh, mục tiêu, trình mô phỏng và cập nhật | `packages/gui-plugins` |
| Máy khách và API | Lược đồ, giao thức, API HTTP, yêu cầu từ máy khách và sự kiện để cập nhật giao diện | `packages/schema`, `packages/protocol`, `packages/server`, `packages/client` |
| Thực thi | Phiên, mô hình, quyền, MCP, công cụ, hàng đợi tin nhắn và di chuyển lược đồ SQLite | `packages/core`, `packages/ai`, `packages/codemode` |
| CLI | Tệp thực thi đi kèm ứng dụng, dùng để khởi chạy dịch vụ | `packages/cli` |

## Từ tin nhắn đến kết quả

1. Người dùng chọn mô hình và gửi tin nhắn từ một bảng cụ thể. Bản nháp ở các bảng khác vẫn được giữ nguyên.
2. Máy khách gửi yêu cầu kèm mã định danh phiên đến dịch vụ. Dịch vụ đưa yêu cầu vào hàng đợi và lưu trạng thái.
3. Lõi chọn mô hình, chỉ dẫn và các công cụ được phép dùng cho nhiệm vụ. Các mục bộ nhớ được thêm thủ công sẽ được sử dụng tùy theo cài đặt.
4. Các sự kiện từ dịch vụ cập nhật luồng hội thoại. Từ kết quả, bạn có thể mở tệp, xem các mục kiểm tra hoặc xem tổng quan bản sao làm việc. Nếu có câu hỏi về một đoạn trích, bạn có thể hỏi riêng trong khung chat phụ.

## Dữ liệu được lưu ở đâu

Các phiên và bộ nhớ được quản lý thuộc về dịch vụ. Tệp đính kèm được liên kết với các bản ghi trong cơ sở dữ liệu và kho lưu trữ tệp. Quy tắc dự án được lưu ngay trong kho mã. Lớp vỏ Codeberth có hồ sơ giao diện riêng; khi kết nối với một dịch vụ OpenCode dùng chung tương thích, người dùng có thể xem lịch sử của dịch vụ đó. Lưu lịch sử cục bộ không có nghĩa là mô hình có thể sinh nội dung ngoại tuyến: việc xử lý yêu cầu phụ thuộc vào nhà cung cấp mô hình đã chọn.

## Biên dịch và kiểm tra

Cây mã nguồn là một monorepo TypeScript sử dụng các workspace của Bun. Phiên bản Bun cơ sở là 1.4.4. Vite biên dịch giao diện SolidJS, electron-vite biên dịch các phần của ứng dụng máy tính, còn electron-builder tạo gói macOS và ảnh đĩa DMG. CLI được đóng gói cùng ứng dụng máy tính. Người dùng không cần tự biên dịch CLI riêng.

<a name="compare-with-opencode"></a>

## Cách kiểm tra khác biệt so với OpenCode

Mốc cơ sở là OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), còn mốc của bản fork là `1d3c5c7a5883dcb66238f23be636a6bc8253f95a`. Lịch sử công khai của Codeberth bắt đầu bằng một commit riêng, vì vậy phép so sánh được thực hiện trên hai cây mã nguồn:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=1d3c5c7a5883dcb66238f23be636a6bc8253f95a # или HEAD для текущего среза
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

| Phạm vi | Số tệp | Nên bắt đầu rà soát từ đâu |
|---|---:|---|
| `packages/app` | 149 | Điều hướng, bố cục các phiên, trình soạn thảo và cài đặt |
| `packages/gui-plugins` | 60 | Khung chat phụ, rà soát thay đổi Git, trình mô phỏng và thông báo |
| `packages/desktop` | 44 | Nhập dữ liệu, hồ sơ ứng dụng, khởi chạy dịch vụ và đóng gói |
| `packages/core` | 23 | Bộ nhớ, chỉ dẫn, phiên và nhà cung cấp |
| `packages/client`, `packages/protocol`, `packages/schema`, `packages/server` | 22 | Hợp đồng HTTP, trình xử lý, lược đồ lỗi và máy khách được sinh tự động |
| `packages/session-ui`, `packages/ui` | 20 | Luồng hội thoại, thành phần giao diện và chủ đề |
| `packages/cli`, `packages/plugin`, `packages/util` | 3 | Trình trợ giúp mô phỏng, hợp đồng plugin và định dạng phiên bản |
| Ngoài `packages/` | 87 | Tài liệu, hình ảnh, cấu hình biên dịch và các workflow của dự án gốc đã bị xóa |

**CLI.** Codeberth là một bản fork của monorepo OpenCode. [Tập lệnh biên dịch CLI](../packages/cli/script/build.ts) của Codeberth tạo tệp nhị phân từ cùng cây mã nguồn với ứng dụng. Electron đưa `opencode-cli` và `opencode-cli.version` vào [tài nguyên ứng dụng](../packages/desktop/electron-builder.config.ts). Tại mốc này, `packages/cli/src` giống hệt mã nguồn gốc. Điểm khác biệt duy nhất trong `packages/cli` là [plugin hỗ trợ trình mô phỏng](../packages/cli/script/preview-simulator-agent/index.ts). Dịch vụ sau khi biên dịch đã bao gồm các thay đổi ở lõi và máy chủ; khi phân phối, không cần vá tệp nhị phân đã biên dịch hay dùng lớp bọc quanh bản OpenCode đã cài đặt.

**Kiểm thử.** So với mốc cơ sở, có 10 tệp `*.test.*` / `*.spec.*` được thêm, 42 tệp được sửa và 1 tệp bị xóa. Đây là thống kê số tệp; tỷ lệ bao phủ kiểm thử chưa được công bố. Ví dụ: [các cuộc trò chuyện mở cạnh nhau và khôi phục bản nháp](../packages/app/e2e/regression/new-navigation.spec.ts), [tách biệt các câu hỏi trong khung chat phụ](../packages/app/e2e/regression/btw-sidebar.spec.ts), [tiếp tục sau lỗi của nhà cung cấp](../packages/app/e2e/regression/timeline-stream.spec.ts), [kiểm thử thành phần thanh phân cách](../packages/app/component-tests/resize-handle.spec.ts), [bộ nhớ dự án](../packages/core/test/personal-memory.test.ts), [nhập cuộc trò chuyện](../packages/desktop/src/main/files/chat-import.test.ts) và [kiểm tra bản cập nhật](../packages/gui-plugins/src/updater/codeberth.test.ts).

**Lint, kiểm tra kiểu và CI.** Từ thư mục gốc, chạy `bun install --frozen-lockfile`, sau đó chạy `bun run check` (bao gồm Oxlint, ast-grep và kiểm tra kiểu của các gói thông qua Turbo) và `bun run lint:changed "$base"` để kiểm tra các tệp TypeScript của GUI đã thay đổi. Các bài kiểm thử đơn vị được chạy từ thư mục của từng gói, ví dụ `cd packages/core && bun test test/personal-memory.test.ts`. Kho mã công khai chưa cấu hình GitHub Actions. Khi đã cài Husky, [hook pre-push](../.husky/pre-push) sẽ chạy lint trên các tệp đã thay đổi và chạy kiểm tra tổng thể. Việc tạo bản phát hành và kiểm tra khả năng khởi chạy từ DMG trong một hồ sơ riêng được thực hiện cục bộ. Chưa có kết quả công khai cho lần chạy toàn bộ bộ kiểm thử của dự án gốc.

[Về trang tổng quan Codeberth](readme/README.vi.md)
