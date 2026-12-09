# Kết nối ERP không có source code

Đã chuẩn bị kết nối SQL Server riêng, mặc định tắt. Chưa có cấu hình ERP thật, chưa nhập/đồng bộ dữ liệu vào database Mini App.

Database Mini App đã tách sang `minh_an_miniapp`, xem [DATABASE_SEPARATION.md](DATABASE_SEPARATION.md). Giữ nguyên ERP `chamcong`; tài khoản SQL runtime mới không có quyền truy cập ERP.

## Thông tin cần xác định

- SQL Server đang chạy hay file backup `.bak`; nếu là backup cần restore vào một database riêng trước.
- Host, port, tên database và tài khoản SELECT riêng do DBA cấp. Giữ mật khẩu ở `.env` máy chủ, không gửi lên trình duyệt hay commit.
- Bảng/view nào là nguồn bệnh nhân, bác sĩ, lịch, kết quả, viện phí; ID nguồn, thời gian, trạng thái và quy tắc công bố.
- Database Mini App phải tách khỏi database ERP. Không dùng lệnh migrate/seed của dự án lên database ERP.

## Cấu hình máy chủ

Thêm vào `.env` của API (các giá trị dưới đây chỉ là mẫu):

```dotenv
ERP_ENABLED=false
ERP_DATABASE_URL="sqlserver://ERP_HOST:1433;database=ERP_DATABASE;user=ERP_READONLY_USER;password=REPLACE_LOCALLY;encrypt=true;trustServerCertificate=false;connectTimeout=5;socketTimeout=10"
```

Chuỗi ERP độc lập hoàn toàn với `DATABASE_URL` đang dùng cho Mini App. Tài khoản ERP chỉ cần quyền đọc các đối tượng được duyệt; không cấp quyền ghi hoặc quyền quản trị. Đặt `ERP_ENABLED=true` sau khi có cấu hình hợp lệ.

Admin → **Kết nối ERP** → **Kiểm tra kết nối & xem cấu trúc** để xem tên bảng, view, cột và kiểu dữ liệu. Không hiển thị chuỗi kết nối hoặc dữ liệu trong bảng. SQL Server chỉ trả metadata của các đối tượng mà tài khoản được phép thấy; danh sách trống không đồng nghĩa database không có bảng.

Có thể chạy `npm run erp:inspect` để xuất metadata ra terminal; lệnh không dùng database Mini App và không chạy migration.

## Ánh xạ bệnh nhân sau khảo sát

DBA xác định một view chỉ đọc được duyệt, một dòng mỗi bệnh nhân, ID nguồn duy nhất/không NULL và các cột cần thiết. Không có SQL tạo view sẵn vì chưa biết schema ERP thật. Tên cấu hình hỗ trợ chữ ASCII, số, dấu gạch dưới; nếu ERP dùng tên khác, DBA có thể cung cấp view với alias phù hợp.

```dotenv
ERP_PATIENT_VIEW_SCHEMA=approved_schema
ERP_PATIENT_VIEW=approved_patient_view
ERP_PATIENT_ID_COLUMN=external_id
ERP_PATIENT_CODE_COLUMN=patient_code
ERP_PATIENT_NAME_COLUMN=full_name
```

Các tên trên là ví dụ cấu hình, không giả định có sẵn trong ERP. Khi ánh xạ đúng, ADMIN xem được **Bệnh nhân từ ERP**: ID ERP, mã và tên; phân trang và tìm kiếm. API không cho truyền SQL, tên bảng hoặc tên cột từ trình duyệt. Kết quả đọc chưa tạo bệnh nhân nội bộ và chưa cấp quyền hồ sơ cho tài khoản Zalo.

## API đã bổ sung

- `GET /api/v1/admin/erp/status`: trạng thái cấu hình, không xác nhận kết nối thành công.
- `GET /api/v1/admin/erp/schema`: đọc metadata; ghi audit ở Mini App.
- `GET /api/v1/admin/erp/patients?page=1&limit=20&search=...`: đọc view bệnh nhân đã cấu hình; ghi audit ở Mini App.

Tất cả chỉ cho ADMIN. Lỗi kết nối trả mã lỗi tổng quát; không trả chi tiết driver/SQL/credentials.

## Phần còn phụ thuộc ERP thực tế

Chưa có đồng bộ, ánh xạ external ID vào UUID nội bộ, đọc hồ sơ/kết quả/viện phí ERP hoặc ghi lịch khám về ERP. Cần khảo sát schema và nghiệp vụ rồi mới triển khai. Không suy đoán quan hệ hoặc tự liên kết bệnh nhân theo tên/điện thoại.

Tham khảo: [SQL Server metadata visibility](https://learn.microsoft.com/en-us/sql/relational-databases/security/metadata-visibility-configuration?view=sql-server-ver16), [Prisma 6 raw queries](https://www.prisma.io/docs/orm/v6/prisma-client/using-raw-sql/raw-queries).
