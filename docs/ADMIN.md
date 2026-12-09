# Web quản trị Zalo Mini App

Web admin riêng dùng chung API và SQL Server với Mini App; không phụ thuộc ERP.

Database ứng dụng đã tách sang `minh_an_miniapp`; tài khoản ADMIN và hướng dẫn vận hành tại [DATABASE_SEPARATION.md](DATABASE_SEPARATION.md). Không chạy migration vào `chamcong`.

Gói production phục vụ admin qua backend tại `/admin/`, cùng origin API. Hướng dẫn gói triển khai ở [DEPLOY_READY.md](../deploy/DEPLOY_READY.md).

## Chạy tại máy phát triển

1. Áp dụng migration bằng `npm run db:migrate` trên cơ sở dữ liệu đã cấu hình (bao gồm bảng đánh giá hài lòng).
2. Chạy API: `npm run dev`.
3. Chạy admin: `npm run admin:dev`.
4. Mở `http://127.0.0.1:3002/admin.html` và đăng nhập tài khoản ADMIN hoặc STAFF đã được cấp.

Build: `npm run admin:build`. Kết quả ở `frontend/admin-dist`; file vào là `admin.html`. Host thư mục này bằng HTTPS, cấu hình reverse proxy `/api` đến backend. Có thể đặt `VITE_API_BASE_URL` khi build nếu API ở domain khác; bổ sung origin admin vào `CORS_ORIGINS` của API.

## Phân quyền và phiên

- ADMIN: tài khoản, nhật ký, cấu hình bệnh viện, danh mục và các nghiệp vụ nhân viên.
- STAFF: bệnh nhân, cấp/thu hồi liên kết, xác nhận/hủy lịch, cấp số, thêm lịch bác sĩ, hồ sơ, kết quả, viện phí, báo cáo và thông báo.
- PATIENT và DOCTOR không truy cập web admin này. Backend tiếp tục kiểm tra quyền ở từng API.
- Token chỉ lưu trong bộ nhớ; tải lại trang sẽ cần đăng nhập. Có refresh token tự động khi đang mở trang. Đăng xuất gọi API thu hồi tất cả phiên của tài khoản theo hành vi backend hiện tại.
- Admin luôn gọi API thật, kể cả URL có `preview=1`.

## Chức năng

- Tổng quan số bệnh nhân, lịch hẹn chờ, hóa đơn chưa thanh toán, đánh giá.
- Bệnh nhân: tìm kiếm, tạo hồ sơ, xem liên kết, cấp mã dùng một lần sau xác minh, thu hồi liên kết.
- Lịch hẹn: danh sách, tìm theo tên, xác nhận, hủy, cấp số thứ tự trong ngày.
- Bác sĩ/chuyên khoa: danh sách, tạo danh mục (ADMIN), thêm lịch làm việc.
- Hồ sơ/xét nghiệm: danh sách, tạo bản nháp và công bố có xác nhận.
- Viện phí: danh sách và tạo hóa đơn một dòng thu. Thanh toán vẫn theo luồng thanh toán hiện có.
- Hài lòng: tổng hợp, lọc ngày Việt Nam và mức độ; 4–5 sao hài lòng, 3 bình thường, 1–2 không hài lòng.
- Thông báo: gửi thông báo trong Mini App đến các tài khoản đang liên kết bệnh nhân; không phải tin nhắn Zalo OA.
- Tài khoản: tạo và khóa/mở khóa; nhật ký thao tác; sửa thông tin bệnh viện.

Chưa bao gồm quản lý phát hành ứng dụng trên nền tảng Zalo, gửi ZNS/OA, tích hợp HIS/ERP thực tế hoặc quản lý nội dung quảng bá. Các chức năng này cần cấu hình/tích hợp riêng.
