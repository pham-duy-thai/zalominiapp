# PostgreSQL riêng cho Mini App trên Ubuntu

Bản này tạo database trống `minh_an_miniapp` với schema `hospital`. Dữ liệu vận hành cần chuyển sang phải được xác định riêng trước khi chuyển dịch vụ. Kết nối ERP mặc định tắt. Khi bật, `ERP_DATABASE_URL` vẫn trỏ SQL Server bằng tài khoản chỉ có quyền SELECT.

1. Trên Ubuntu, cài và khởi động PostgreSQL với `sudo apt-get install postgresql` và `sudo systemctl enable --now postgresql`. Dùng `sudo ss -ltnp '( sport = :5432 )'` để xác nhận PostgreSQL chỉ lắng nghe trên loopback.
2. Giải nén gói backend vào một thư mục release mới dưới `/opt/hospital-api/releases`. Dùng Node của dịch vụ để chạy `npm ci --include=dev`. Sao chép cấu hình `.env` của bản đang chạy vào thư mục mới, giới hạn quyền đọc. Chạy `bash deploy/provision-postgresql.sh` bằng tài khoản có quyền sudo. Script tạo mật khẩu ngẫu nhiên, chạy migration, kiểm tra tài khoản runtime và cập nhật `.env` của bản mới.
3. Giữ `.postgresql-provisioning.env` ở nơi chỉ người triển khai đọc được. File này có thông tin đăng nhập dùng cho migration sau này. Đảm bảo tài khoản `hospital-api` đọc được `.env` của bản mới.
4. Tạo tài khoản quản trị và nhập thông tin bệnh viện trên database mới trước khi thử Zalo. Giữ cấu hình release trước để quay lại khi cần. Chuyển symlink `/opt/hospital-api/current` sang release mới và khởi động lại `hospital-api`. Kiểm tra `curl -fsS http://127.0.0.1:3000/ready`, sau đó kiểm tra `/ready` qua ngrok.

Với integration test, tạo database PostgreSQL riêng có hậu tố `_test` và cấp quyền tạo schema cho tài khoản test. Đặt `TEST_DATABASE_URL` với `?schema=hospital` rồi chạy `npm run test:integration`.
