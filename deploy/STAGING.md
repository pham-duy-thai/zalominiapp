# Kiểm tra Zalo Mini App trên điện thoại

Dùng database SQL Server riêng có hậu tố `_test`, schema `hospital`. Gói staging này trỏ tới tên miền dự kiến `miniapp-test.benhvienminhan.com`. DNS và chứng chỉ cần được cấu hình cho tên miền được chọn trước khi thử trên điện thoại.

## Chuẩn bị Backend

1. Giải nén gói Backend vào thư mục phiên bản riêng dưới `/opt/hospital-api-staging`. Dùng Node theo đường dẫn trong mẫu service và chạy `npm ci --include=dev`, sau đó chạy `npm run db:generate`.
2. Tạo `.env` cho staging từ `.env.production.example` với database riêng, JWT secrets riêng và CORS chứa origin Zalo đã cấu hình cùng origin staging. Giữ `ERP_ENABLED=false`.
3. Với tài khoản migration của staging, chạy `node scripts/check-staging-db.cjs && npm run db:migrate`. Sau đó chuyển về kết nối runtime của staging. Dùng `hospital-api-staging.service.example` cho service staging trên cổng 3081 và `nginx-staging-location.example` trong virtual host HTTPS riêng. Mở `/ready` từ điện thoại qua 4G để kiểm tra HTTP 200.
4. Trong trang quản trị staging, nhập thông tin bệnh viện và tạo hồ sơ, bác sĩ, lịch khám, xét nghiệm, hóa đơn dùng riêng cho lần thử.

## Tạo QR

Tải bản Testing từ gói Zalo đã build. Nếu địa chỉ HTTPS khác, tạo lại cả hai gói với địa chỉ thực:

```powershell
$env:VITE_API_BASE_URL = 'https://miniapp-test.benhvienminhan.com/api/v1'
npm.cmd run release:prepare
npm.cmd run web:check-api
Remove-Item Env:VITE_API_BASE_URL
```

Thêm miền API trong cấu hình Mini App. Quét QR bằng Zalo có quyền thử. Dùng hồ sơ staging đã liên kết để kiểm tra việc đặt lịch và tra cứu.
