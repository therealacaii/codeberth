# Cài đặt và khởi chạy lần đầu

**[Codeberth 2.5.0 (22) · macOS · Apple Silicon](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.22)** · [SHA256SUMS](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.22/SHA256SUMS)

<a id="mobile"></a>

Codeberth tương thích với ứng dụng OpenCode trên điện thoại. Trên máy Mac, mở phần cài đặt ghép nối thiết bị của Codeberth rồi dùng OpenCode trên điện thoại để quét mã QR.

Không có chữ ký Developer ID hay chứng thực của Apple. Dịch vụ đám mây có thể yêu cầu tài khoản, khóa và phí. Không cần GitHub. Lịch sử lưu trên máy. Dịch vụ đám mây nhận yêu cầu và ngữ cảnh. Quy tắc truy cập có thể yêu cầu xác nhận.

1. Trong bản phát hành đã chọn, tải xuống tệp có dạng `Codeberth-2.5.0-22-arm64.dmg`. Các tệp nén *Source code* không phải là bộ cài.
2. Mở ảnh đĩa rồi kéo Codeberth vào thư mục «Ứng dụng». Tháo ảnh đĩa và khởi chạy ứng dụng từ thư mục «Ứng dụng».
3. Nếu macOS chặn lần khởi chạy đầu tiên, hãy kiểm tra nguồn tải xuống. Bạn có thể cấp quyền cho riêng ứng dụng này trong «Cài đặt hệ thống → Quyền riêng tư và bảo mật».
4. Mở thư mục dự án, chọn một nhà cung cấp khả dụng và một mô hình. Bạn có thể bắt đầu với một cuộc trò chuyện trống hoặc chuyển các cuộc trò chuyện hiện có sang.

## Thiết lập trình mô phỏng iOS

Mở bảng trình mô phỏng bên cạnh cuộc trò chuyện. Nếu chưa có Xcode, nhấn «Cài đặt Xcode từ App Store», sau đó mở Xcode và hoàn tất thiết lập. Nếu mới chỉ chọn Command Line Tools, hãy chọn bản Xcode đầy đủ trong Xcode → Settings → Locations. Trong Codeberth, nhấn «Làm mới danh sách thiết bị» rồi nhấn «Cài đặt công cụ mô phỏng». Nếu cần, hãy tải môi trường chạy iOS ngay trong bảng này rồi chọn thiết bị.

[Google AI Ultra · Quota GUI](subscriptions.en.md#providers) · [Gói đăng ký và hạn mức](readme/README.vi.md#limits)

## Cửa sổ làm việc

[Thư mục trò chuyện](readme/README.vi.md#folders) · `/btw` — Đính kèm tệp, thử lại sau lỗi mạng hoặc tiếp tục trong cuộc trò chuyện riêng. Bản nháp vẫn ở bên cạnh.

Chọn dự án trong thanh điều hướng rồi mô tả nhiệm vụ. Nếu câu hỏi chỉ liên quan đến một đoạn trong câu trả lời, hãy bôi chọn đoạn đó rồi đặt câu hỏi trong khung chat phụ. Để làm song song một nhiệm vụ khác, chọn «Mở bên cạnh» cho phiên tương ứng. Đây là một cuộc trò chuyện riêng, nhưng cả hai nhiệm vụ có thể thao tác trên cùng các tệp: hãy kiểm tra nhánh và thư mục trước khi chỉnh sửa.

Khi tác nhân hoàn thành công việc, hãy mở bản tóm tắt kết quả kiểm tra và chọn «Xem thay đổi». Diff cục bộ phản ánh bản sao làm việc, còn danh sách PR dựa trên các liên kết trong phiên đã chọn. Đây là hai nguồn khác nhau: có PR không có nghĩa là mọi thay đổi cục bộ đều đã được đẩy lên GitHub.

<a name="import"></a>

## Chuyển dữ liệu

Trong trình hướng dẫn khởi chạy lần đầu hoặc qua lệnh chuyển dữ liệu trong bảng lệnh, hãy chọn nguồn và dự án đích. Có thể chuyển lịch sử từ Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor, Antigravity và định dạng JSON có thể chuyển đổi giữa các ứng dụng. Trình hướng dẫn đọc các định dạng cục bộ được hỗ trợ. Khi nhập lại, những cuộc trò chuyện đã được nhận diện sẽ không được thêm lần nữa.

Chuyển cuộc trò chuyện, ghi chú bộ nhớ và quy tắc dự án là các thao tác riêng biệt. Trong bản xem trước ngữ cảnh, hãy đánh dấu các mục cần dùng; bạn có thể chỉnh sửa ghi chú trước khi lưu. Việc nhập ghi chú không tự động bật tính năng gửi chúng cho mô hình.

- **Quy tắc kho mã:** «Cài đặt → Dự án → dự án cần chọn → Chung». Các thay đổi được lưu vào tệp quy tắc của dự án và có thể được đưa vào Git.
- **Bộ nhớ cá nhân và bộ nhớ dự án:** vào mục cá nhân hóa trong phần cài đặt. Hãy kiểm tra phạm vi của từng mục và chỉ bật sử dụng bộ nhớ cho những ghi chú bạn muốn gửi cho mô hình.
- **Lịch sử dùng chung của OpenCode:** khi kết nối với cùng một dịch vụ cục bộ, bạn không cần chuyển các phiên của dịch vụ đó theo cách thủ công. Lịch sử thuộc về dịch vụ, còn Codeberth có hồ sơ giao diện riêng.

## Cập nhật ứng dụng

Nếu bật kiểm tra tự động, bản Codeberth chạy cục bộ sẽ kiểm tra các bản phát hành của chính mình trên GitHub khi khởi động và sau đó cứ 10 phút một lần. Để kiểm tra thủ công: **Cài đặt → Chung → Cập nhật**.

Khi có bản phát hành mới hơn kèm ảnh đĩa phù hợp, hãy chọn **«Tải bản cập nhật»**. Sau khi tải xong, hãy thoát Codeberth rồi thay thế ứng dụng trong thư mục «Ứng dụng». Bản phát hành đầu tiên chưa hỗ trợ tự động cài đặt và khởi động lại. Cập nhật OpenCode gốc cũng không cập nhật Codeberth.app: ứng dụng cần bản phát hành riêng của bản fork.

[Về trang tổng quan Codeberth](readme/README.vi.md)
