# Tách database Mini App khỏi ERP

Hoàn tất cấu hình cục bộ ngày 14/11/2026 trên SQL Server `192.168.8.16:1433`.

| Database            | Vai trò                                                                     |
| ------------------- | --------------------------------------------------------------------------- |
| `chamcong`          | ERP hiện có, giữ nguyên; không chạy migration/seed hoặc tạo user/view ở đây |
| `minh_an_miniapp`   | Database ứng dụng riêng, schema `hospital`, đã áp dụng 3 migration          |
| `hospital_app_test` | Database kiểm thử riêng, giữ nguyên                                         |

## Đã thực hiện

- Tạo database `minh_an_miniapp` và login SQL riêng `minh_an_miniapp_app`.
- Login ứng dụng chỉ là `db_datareader`/`db_datawriter` trong database mới; không phải `sysadmin`/`db_owner` và kiểm tra `HAS_DBACCESS('chamcong')` không cho truy cập ERP.
- Tạo một tài khoản ADMIN `admin@minhan.local`; không seed bệnh nhân/bác sĩ/dữ liệu demo, không sao chép dữ liệu từ ERP.
- `.env` cục bộ đã đổi `DATABASE_URL`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`; cấu hình test giữ nguyên. ERP vẫn tắt vì chưa có tài khoản chỉ đọc và ánh xạ nguồn được xác minh.
- Mật khẩu admin lưu tại `.local/admin-access.txt`. Bản `.env` trước khi chuyển lưu ở `.local/env-before-db-separation.backup`; đây là tệp nhạy cảm, không chia sẻ/commit. Trạng thái setup ở `.local/app-db-setup.json`.
- Không di chuyển, xóa hoặc sửa các bảng `hospital` đang có trong `chamcong`.

## Chạy ứng dụng

Khởi động lại các tiến trình API đang chạy để chúng đọc `.env` mới:

```powershell
npm.cmd run dev
npm.cmd run admin:dev
```

Admin: `http://127.0.0.1:3002/admin.html`. Đăng nhập bằng thông tin trong tệp riêng. Database mới chưa có thông tin liên hệ bệnh viện; ADMIN nhập trong mục Thông tin bệnh viện.

Phiên bản/cấu hình trên Ubuntu chưa được cập nhật trong thao tác này. Không mặc định rằng dịch vụ đã triển khai cũng đã chuyển database; cần cập nhật cấu hình riêng khi triển khai. Không dùng lại tài khoản ERP có quyền cao cho runtime.

## Chặn ghi nhầm và migration về sau

Khởi động backend, script migrate/Prisma DB và seed đều kiểm tra tên database: chỉ cho `minh_an_miniapp` hoặc tên database test kết thúc `_test`, schema `hospital`. `chamcong` bị từ chối.

Tài khoản runtime không có quyền DDL. Khi cập nhật cấu trúc, DBA cung cấp `MIGRATION_DATABASE_URL` tạm thời trỏ đúng `minh_an_miniapp`, dùng tài khoản có quyền migration trong database này, rồi chạy `npm.cmd run db:migrate`. Không lưu tài khoản migration quyền cao vào cấu hình runtime; không trỏ biến này vào ERP. Guard vẫn kiểm tra mục tiêu migration.

`node scripts/setup-app-db.cjs` là công cụ thiết lập ban đầu; đã hoàn tất thì chạy lại không thay đổi gì. Không xóa trạng thái setup để tạo lại trên database đang dùng.

## Kiểm chứng đã đạt

- Đọc đúng DB_NAME, kiểm tra vai trò SQL và cách ly ERP.
- `/ready`, đăng nhập admin thật, `/auth/me`, tổng quan, danh sách tài khoản, báo cáo hài lòng, ERP đang tắt.
- Logout phiên kiểm chứng sau khi hoàn tất; không ghi token/mật khẩu vào log.

Chạy lại: `node scripts/verify-app-db.cjs` (tạo/thu hồi phiên đăng nhập và ghi audit chỉ trong database Mini App).
