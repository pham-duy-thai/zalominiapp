# Khảo sát database đang cấu hình

Đã kiểm tra bằng truy vấn chỉ đọc metadata ngày 14/11/2026.

- SQL Server: `192.168.8.16:1433`.
- Database: `chamcong`.
- Kết nối từ máy phát triển: thành công khi có quyền truy cập mạng.
- Schema `hospital` đang tồn tại trong cùng database; hiện chưa tách database vật lý cho Mini App.
- Không chạy migration/seed hoặc sửa dữ liệu trong lần khảo sát này.

## Các nhóm đối tượng quan sát được

- Nhiều bảng chấm công/nhân sự trong `dbo`, ví dụ `CheckInOut`, `UserInfo`, `Misa_Forms`.
- `dbo.appointments`: tên, điện thoại, ngày sinh, chuyên khoa, bác sĩ, ngày/giờ hẹn và trạng thái. Chưa xác minh đây là nguồn lịch hẹn chính của ERP.
- `dbo.Ehc_henxn`: `PatientId`, `PatientCode`, `PatientName`, `Status`, `Note`, thời gian và thông tin xử lý. Chưa xác minh nghiệp vụ và quan hệ dữ liệu.
- Các bảng `dbo.miniapp_demo_*` và schema `hospital` của ứng dụng không được dùng làm bằng chứng đã kết nối HIS/ERP thực tế.
- Chưa xác định được view danh mục bệnh nhân hoặc bảng nguồn báo cáo hài lòng trong ảnh ERP từ metadata đã khảo sát.

Chỉ đọc tên đối tượng/cột/kiểu; không đọc bản ghi bệnh nhân, password hash hoặc token.

## Việc cần xác minh

Tên database/bảng/view thật mà web ERP sử dụng để hiển thị bệnh nhân và báo cáo hài lòng. Không ánh xạ `Ehc_henxn` thành danh mục bệnh nhân khi chưa có xác nhận: một bệnh nhân có thể có nhiều dòng nghiệp vụ.

Chưa bật `ERP_ENABLED`, chưa tự dùng lại tài khoản SQL hiện tại làm tài khoản ERP chỉ đọc vì chưa kiểm chứng phạm vi quyền. Cần tài khoản chỉ đọc và ánh xạ nguồn rõ ràng trước khi bật tích hợp dữ liệu bệnh nhân.

Chạy lại khảo sát metadata: `node scripts/survey-database.cjs`.
