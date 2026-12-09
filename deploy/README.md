# Triển khai Hospital API

Hướng dẫn cho gói backend + admin + Mini App hiện tại ở [DEPLOY_READY.md](DEPLOY_READY.md). Gói release đã kèm admin tại `/admin/`; database ứng dụng dùng `minh_an_miniapp`. Các ghi chú dưới đây mô tả các phương án máy chủ tổng quát.

## Đầu vào cần xác nhận

Máy chủ Windows/Linux, quyền truy cập để cài dịch vụ, tên miền API và nơi quản lý DNS. Máy chủ phải kết nối được SQL Server `192.168.8.16:1433`. Nếu là VPS ngoài bệnh viện, cần VPN/đường mạng riêng; không mở SQL Server trực tiếp ra Internet. Chưa có thay đổi DNS hoặc triển khai remote trong gói này.

## Gói triển khai

Chạy từ mã nguồn trên máy phát triển:

```powershell
npm.cmd run release:prepare
```

Gói `.local/releases/hospital-api-<timestamp>.tar.gz` chứa backend và admin đã biên dịch, package lock, schema/migration, scripts và các mẫu cấu hình. Gói `*-zalo.tar.gz` chứa build Mini App. Manifest liệt kê SHA256 các tệp. Không cần chạy build trong gói backend đã giải nén; nếu muốn sửa/build thì dùng checkout mã nguồn đầy đủ.

## Cài trên máy chủ

1. Cài Node.js LTS từ 22.12 trở lên. Giải nén gói vào thư mục phiên bản riêng.
2. Chạy `npm ci --include=dev`, sau đó `npm run db:generate`. Giữ Prisma CLI để thực hiện migration; gói không chứa engine Prisma tạo trên máy Windows.
3. Sao chép `deploy/.env.production.example` thành `.env` ở thư mục chạy backend. Điền mật khẩu DB, tài khoản SQL riêng có quyền trên schema `hospital` và hai JWT secrets khác nhau dài ít nhất 32 ký tự. Tạo mỗi secret bằng `crypto.randomBytes(48).toString('base64url')`, lưu riêng trong `.env`, không gửi vào chat. Không thay hoặc sao chép database.
4. `CORS_ORIGINS` phải khớp chính xác Origin của Mini App trên điện thoại; lấy từ kiểm thử Device/Network. Mẫu `https://h5.zdn.vn` cần đối chiếu môi trường thực tế. Không dùng `*` để xử lý lỗi CORS.
5. Chạy `npm run db:check`. Sao lưu database trước lần migration production. Dùng tài khoản migration có quyền CREATE SCHEMA/TABLE nếu tài khoản runtime không có quyền này. Chạy `npm run db:migrate` một lần cho mỗi phiên bản có migration. Không seed/reset/db push database production.
6. Thử `npm start` và kiểm tra `http://127.0.0.1:3000/health`, `/ready`. API chỉ lắng nghe loopback; đặt reverse proxy HTTPS trên cùng máy.

Trên Windows, dùng `npm.cmd` thay cho `npm` nếu PowerShell chặn script. Cài backend dưới Windows Service hoặc Scheduled Task bằng tài khoản dịch vụ riêng sau khi đã xác nhận máy chủ và đường dẫn; không dùng `tsx watch` hay terminal tương tác làm dịch vụ production. Gói chưa tự tạo task/service hoặc sửa firewall.

Trên Linux, mẫu `hospital-api.service.example` dùng user/group `hospital-api`, đường dẫn `/opt/hospital-api/current` và `/usr/bin/node`. Tạo tài khoản dịch vụ, cấp quyền đọc thư mục và đặt `.env` chỉ cho tài khoản dịch vụ đọc. Điều chỉnh đường dẫn Node theo máy thực tế trước khi cài unit. Đường dẫn `current` chỉ chuyển sang phiên bản mới sau khi cài dependencies, generate và migrate thành công. Dùng `systemctl enable --now hospital-api` sau khi unit đã được quản trị viên cài.

## HTTPS và tên miền

`Caddyfile.example` dùng domain production `thaipham.vannv.online`. DNS cần trỏ tới máy chủ/proxy, cổng 80/443 được định tuyến tới Caddy. Caddy lấy chứng chỉ HTTPS tự động khi domain và kết nối đáp ứng điều kiện.

Backend cấu hình `TRUST_PROXY=loopback` chỉ tin reverse proxy từ localhost để rate limit nhận đúng IP. Không cấu hình trust proxy toàn bộ. Caddy mặc định không tin X-Forwarded-For từ Internet; nếu có CDN/proxy khác phía trước phải cấu hình chuỗi proxy riêng trước khi đưa vào vận hành.

Nếu máy nội bộ chưa có public IP/NAT hoặc domain đang chạy trên hosting khác, phải xác nhận kiến trúc mạng trước; chép gói lên máy nội bộ không tự tạo được HTTPS truy cập công khai.

## Kiểm tra sau cài

```powershell
npm.cmd run deploy:check -- https://thaipham.vannv.online
```

Lệnh xác nhận `/health`, `/ready`, `/api/v1/hospital` đúng API JSON và dữ liệu bệnh nhân yêu cầu xác thực. Không in token, credentials hoặc dữ liệu bệnh nhân.

Sau khi kiểm tra thành công, giữ `VITE_API_BASE_URL=https://thaipham.vannv.online/api/v1` trong `frontend/.env.production`. Chạy `npm.cmd run web:check-api`, `npm.cmd run web:build:zalo`; cấu hình miền trong Mini App Center và deploy bản Development/Testing. Kiểm tra đăng nhập Zalo thật, liên kết/thu hồi hồ sơ, đặt/hủy lịch, kết quả và CORS trên điện thoại trước khi gửi duyệt.

## Vận hành

Theo dõi process/service logs, sao lưu SQL, kiểm tra readiness và giới hạn quyền tài khoản. Không ghi token hoặc nội dung y tế vào access log; Caddyfile mẫu chưa bật request logging. Rollback binary bằng phiên bản trước chỉ khi schema tương thích; migration database không tự rollback và cần kế hoạch riêng. Thanh toán và gửi thông báo Zalo thật vẫn cần tích hợp riêng.

Tài liệu tham chiếu: [Caddy reverse proxy](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy), [HTTPS của Caddy](https://caddyserver.com/docs/quick-starts/reverse-proxy), [Express phía sau proxy](https://expressjs.com/en/guide/behind-proxies.html).
