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

[Build, test and contribute (EN)](build.md#english) · [Русский](build.md)

Cây mã nguồn là một monorepo TypeScript sử dụng các workspace của Bun. Phiên bản Bun cơ sở là 1.4.4. Vite biên dịch giao diện SolidJS, electron-vite biên dịch các phần của ứng dụng máy tính, còn electron-builder tạo gói macOS và ảnh đĩa DMG. CLI được đóng gói cùng ứng dụng máy tính. Người dùng không cần tự biên dịch CLI riêng.

<a name="compare-with-opencode"></a>

## Cách kiểm tra khác biệt so với OpenCode

Mốc cơ sở là OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), còn mốc của bản fork là `3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e`. Lịch sử công khai của Codeberth bắt đầu bằng một commit riêng, vì vậy phép so sánh được thực hiện trên hai cây mã nguồn:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

[CLI](../packages/cli/script/build.ts) · [Desktop](../packages/desktop/electron-builder.config.ts) · [Quota GUI](../script/quota-gui-staging/README.md) · [Tests](build.md#tests)

[Về trang tổng quan Codeberth](readme/README.vi.md)
