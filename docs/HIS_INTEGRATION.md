# Tích hợp HIS, Zalo và thanh toán

Lớp đọc ERP SQL Server và công cụ khảo sát metadata đã được bổ sung, xem [ERP_CONNECTION.md](ERP_CONNECTION.md). Mặc định tắt; chưa đồng bộ hoặc thay thế dữ liệu đang dùng của Mini App.

## Nguồn dữ liệu

API `/api/v1` sử dụng UUID nội bộ, timestamp UTC và tiền dạng decimal string. Schema `hospital` trong SQL Server là dữ liệu ứng dụng; database `chamcong` và tài khoản SQL được cấu hình không đồng nghĩa đã tích hợp SSO/HIS. Không truy vấn hoặc suy đoán schema HIS/SSO.

`ClinicalRepository` là ranh giới đọc hồ sơ/xét nghiệm, hiện do `PrismaClinicalRepository` thực hiện. `HisAdapter.fetchChanges(cursor)` là hợp đồng tiếp nhận thay đổi, chưa có implementation thật. Phương án đề xuất: HIS đồng bộ vào local projection để service và API giữ nguyên, ownership vẫn kiểm tra tại truy vấn. Muốn đọc trực tiếp HIS có thể triển khai repository khác rồi inject vào MedicalRecordService/LabResultService; adapter phải đáp ứng cùng quyền và hợp đồng phân trang.

Trước khi triển khai cần tài liệu API/schema, phương thức xác thực, sandbox, chủ sở hữu từng dữ liệu, quy tắc đồng bộ, timezone/đơn vị, bộ mã, cơ chế sửa/xóa và quy định công bố hồ sơ/xét nghiệm. Không bật adapter khi chưa có các thông tin này.

## Ánh xạ và đồng bộ

`external_mappings` có unique `(source, entityType, externalId)` và `(source, entityType, internalId)`. ID ngoài không thay thế ID API và không được tự coi là quyền truy cập. Tạo ánh xạ tài khoản–bệnh nhân qua quy trình xác minh danh tính; không khớp chỉ bằng tên/số điện thoại.

Worker tương lai: lấy delta theo cursor → validate payload theo tài liệu đối tác → chuyển UTC, decimal, mã trạng thái → upsert dữ liệu và mapping trong transaction → ghi audit không chứa payload y tế → commit cursor sau khi dữ liệu thành công. Lưu checkpoint bền vững ở bảng riêng khi có adapter thật; chưa có worker/chạy đồng bộ trong bản này. Dùng retry có backoff, hàng đợi lỗi và khóa theo nguồn/entity; event phải có version/dedupe key để không ghi đè dữ liệu mới bằng dữ liệu cũ. Định nghĩa rõ nguồn chủ cho lịch khám/hóa đơn, không dual-write mù quáng. Hồ sơ bị rút công bố phải được ẩn ngay ở projection.

## Zalo

Frontend gọi [`getAccessToken`](https://miniapp.zaloplatforms.com/docs/api/getAccessToken/?lang=vi), gửi duy nhất `accessToken` trong body tới `POST /auth/zalo`. `ZaloGraphAuthentication` gọi [Social API `/v2.0/me`](https://docs.zaloplatforms.com/docs/Social) qua HTTPS với header `access_token`, fields=id, timeout và chặn redirect. Chỉ ID chuỗi do server Zalo trả về mới tạo/tra cứu `auth_identities` theo provider/app namespace do backend cấu hình; không nhận Zalo ID hoặc role do frontend tự khai. Lỗi hoặc mất kết nối xác minh sẽ không tạo tài khoản/phiên. Không lưu/log Zalo access token. Luồng này dùng user access token, không dùng OA access token, không tự giải mã JWT Zalo chưa xác minh hoặc tự đoán JWKS/issuer.

Sau xác thực, backend phát JWT access/refresh an toàn như cũ và danh sách bệnh nhân đã liên kết. Tài khoản Zalo mới không có email/password và chưa có quyền vào hồ sơ nào. `patient_links` hỗ trợ nhiều hồ sơ; `X-Patient-Id` chọn hồ sơ và mọi truy vấn y tế kiểm tra liên kết hiện hành. `patient_link_invitations` lưu hash mã xác minh một lần do nhân viên cấp sau kiểm tra danh tính/quyền đại diện. Chưa có OTP provider hoặc HIS verifier; không dùng ngày sinh/tên/điện thoại tự nhập để cấp quyền. API thu hồi liên kết có hiệu lực với các request mới ngay cả khi access JWT chưa hết hạn.

SDK/browser/simulator không cấp chứng thực Zalo thật sẽ dừng ở màn hình kết nối. Test tự động mock phản hồi Zalo trong test, không có MOCK auth endpoint/cờ bỏ qua xác minh ở server. Chưa kiểm tra end-to-end bằng token thật từ Zalo mobile. `NotificationSender.send` vẫn chưa cấu hình, trả 501.

Thông báo đặt/hủy lịch hiện chỉ ghi `notifications` cùng transaction. Muốn gửi Zalo thật cần outbox ghi cùng transaction, worker gửi sau commit, retry/deduplication và quản lý consent; không gọi mạng ngoài trong transaction đặt lịch.

## Thanh toán

`PaymentProvider` hiện chỉ cho `MockPaymentProvider`, tạo reference `mock-*`, không có tiền thật. Transaction khóa hóa đơn, kiểm tra tổng dòng bằng Decimal, idempotency key và unique filtered index một SUCCEEDED/invoice. SQL CHECK cũng chỉ cho provider MOCK.

Để bật provider thật cần migration trạng thái PENDING/PROCESSING/FAILED/REFUNDED, bảng payment attempt/outbox, xác thực chữ ký webhook, đối soát, lưu event ID duy nhất và chính sách hoàn tiền. Gửi yêu cầu provider ngoài transaction database với idempotency key bền vững; webhook xác minh/capture mới đánh dấu PAID. Không tái sử dụng trực tiếp quy trình gọi MOCK trong transaction cho thanh toán thật. Không tin trạng thái/amount/callback chỉ do client gửi.

## Kiểm chứng trước khi bật

Chạy contract test với sandbox đối tác, kiểm tra mapping sai, replay, hủy/cập nhật, thu hồi công bố, lỗi mạng, idempotency, quyền sở hữu và phục hồi checkpoint. Chỉ bật qua cấu hình sau khi có đối soát dữ liệu và quy trình vận hành. Không bật HIS, Zalo hoặc payment thật trong seed/demo.
