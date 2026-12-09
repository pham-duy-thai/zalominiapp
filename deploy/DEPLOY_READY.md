# Bàn giao deploy Mini App Minh An

Địa chỉ API được build là `https://thaipham.vannv.online/api/v1`. Admin được phục vụ bởi backend tại `https://thaipham.vannv.online/admin/`. App ID `3491350673285432173`.

## Các tệp bàn giao

- `.local/releases/latest.json` chỉ tới hai gói mới nhất và SHA256.
- `hospital-api-<timestamp>.tar.gz` chứa backend đã biên dịch, admin đã build, Prisma migrations và cấu hình triển khai.
- `hospital-api-<timestamp>-zalo.tar.gz` chứa `dist` của Mini App và cấu hình Zalo.
- `.local/deploy/backend.env` là cấu hình production riêng tư, có kết nối SQL runtime và JWT secrets. Gửi riêng cho người vận hành backend. Sao chép thành `.env` trên máy chủ, giới hạn quyền đọc cho tài khoản dịch vụ.
- `.local/admin-access.txt` chứa tài khoản đăng nhập admin đã tạo trong database mới. Người vận hành có thể đổi mật khẩu trong admin sau khi đăng nhập.

Hai gói tar không chứa mật khẩu runtime, mã liên kết một lần hoặc dữ liệu trong database. File cấu hình riêng tư ở ngoài gói release.

## 1. Backend và admin trên Ubuntu

Giải nén gói backend vào thư mục phiên bản mới dưới `/opt/hospital-api/releases`. Trong thư mục mới chạy bằng Node.js >=22.12:

```sh
npm ci --include=dev
npm run db:generate
```

Đặt `.env` từ file riêng tư bên trên vào thư mục phiên bản. `.env` trỏ tới database **minh_an_miniapp** trên `192.168.8.16:1433`. Database này đã có 3 migration và tài khoản admin. Khởi động từ thư mục này để dotenv đọc đúng cấu hình.

```sh
npm run db:check
npm start
```

Từ terminal khác trên máy chủ kiểm tra:

```sh
curl -f http://127.0.0.1:3000/health
curl -f http://127.0.0.1:3000/ready
curl -f http://127.0.0.1:3000/admin/
```

`/ready` phải trả HTTP 200. Nếu SQL/TLS thất bại, cần xử lý kết nối và cập nhật TLS phía SQL Server trước khi chuyển dịch vụ. Khảo sát trước ghi nhận SQL Server 2014 SP1 build `12.0.4100.1` và lỗi TLS từ Ubuntu, tình trạng sau cập nhật cần kiểm tra lại trên máy chủ. File private giữ nguyên các tùy chọn SQL kết nối đã kiểm chứng trên Windows, nên kiểm tra Ubuntu là bước bắt buộc.

Cho dịch vụ systemd dùng thư mục phiên bản mới. Mẫu `deploy/hospital-api.ubuntu.service` dùng `/opt/hospital-api/current` và Node riêng đã cài trên Ubuntu. Người vận hành cập nhật symlink `current` sau khi các kiểm tra trên đạt, rồi restart `hospital-api.service`. Kiểm tra `systemctl status` và `/ready` lần nữa.

Nếu một phiên bản sau cần migration, DBA cung cấp `MIGRATION_DATABASE_URL` trỏ đúng `minh_an_miniapp` bằng tài khoản có quyền DDL và chạy `npm run db:migrate`. Runtime login hiện chỉ có quyền dữ liệu. Guard chặn các database ERP. Các bảng `hospital` có sẵn trong ERP `chamcong` được giữ nguyên.

## 2. Gắn HTTPS trên tên miền hiện tại

Người quản trị máy chủ thêm các location trong `deploy/nginx-location.example` vào HTTPS virtual host của `thaipham.vannv.online`. Mẫu chuyển `/api/`, `/admin/`, `/health`, `/ready` tới backend.

Địa chỉ `127.0.0.1:3000` trong mẫu áp dụng khi nginx và backend cùng network namespace. Nếu nginx chạy trong container MailCow hoặc trên máy khác, người quản trị mạng cần điều chỉnh upstream/đường kết nối nội bộ. Kiểm tra cấu hình nginx trước khi reload và giữ các route website/mail đang vận hành.

Chủ tên miền có thể nhờ đơn vị quản trị hosting/web thực hiện bước này. Khi dùng virtual host đang có, thay đổi được thực hiện trên cấu hình web server. Nếu tên miền đi qua một gateway khác, đơn vị quản trị cần cấu hình gateway đó.

## 3. Kiểm tra admin và thông tin bệnh viện

Mở `https://thaipham.vannv.online/admin/`, đăng nhập, vào **Thông tin bệnh viện** và nhập tên, địa chỉ, điện thoại, email, giờ làm việc thật. Database mới chưa có bản ghi thông tin liên hệ mặc định.

Sau đó từ máy phát triển chạy:

```powershell
npm.cmd run deploy:check -- https://thaipham.vannv.online
npm.cmd run web:check-api
```

Các lệnh kiểm tra HTTPS, readiness, thông tin bệnh viện, admin và endpoint yêu cầu đăng nhập. Nếu CORS bị chặn trên điện thoại, lấy Origin thực tế và cập nhật `CORS_ORIGINS`. Mẫu chuẩn bị sẵn `https://h5.zdn.vn` và `https://benhvienminhan.com`.

Trên máy phát triển có thể xác minh gói đã build với `npm.cmd run release:verify`. Lệnh kiểm tra SHA256, tệp cấu hình riêng tư, admin HTML/assets và phân quyền API. `node scripts/verify-app-db.cjs --release` dùng file cấu hình production riêng tư để kiểm tra gói backend với SQL Server từ máy phát triển, đồng thời chỉ thu hồi phiên kiểm chứng do chính lệnh tạo.

## 4. Deploy Mini App lên Zalo

Trong source hiện tại, chọn thư mục `frontend` trong Zalo Mini App Extension, đăng nhập tài khoản có quyền với App ID `3491350673285432173`, vào Deploy và deploy bản Development/Testing.

Hoặc giải nén gói Zalo, dùng CLI `zmp deploy`, chọn **Deploy your existing project** và thư mục build `dist`. File `app-config.json` đã build cùng assets nằm trong `dist`.

Sau khi có QR, mở bằng Zalo trên điện thoại. Tài khoản Zalo dùng thật của người thử nghiệm cần có quyền mở bản Development/Testing theo cấu hình Mini App. Đối chiếu quyền truy cập miền/API trong Mini App Center với tên miền đã chọn.

## 5. Kiểm tra bằng tài khoản Zalo thật

1. Tiếp tục với Zalo và mở màn hình liên kết hồ sơ.
2. Admin → Bệnh nhân & liên kết Zalo → hồ sơ `MA-FEEDBACK-TEST` → Cấp mã. Xác nhận đúng hồ sơ thử và cấp mã còn hạn.
3. Nhập mã trong Mini App rồi chọn hồ sơ thử.
4. Mở Đánh giá hài lòng, chọn 1–5 sao, nhập góp ý và gửi.
5. Admin → Báo cáo hài lòng, tìm tên hồ sơ thử, đối chiếu số sao/nội dung/thời điểm và bộ lọc ngày.

Mã cũ có hiệu lực 60 phút. Có thể cấp lại từ admin bất cứ khi nào cần kiểm tra. Một đánh giá mẫu 5 sao ghi `[KIỂM THỬ]` đã được chuẩn bị trong database mới.

Luồng native trên điện thoại cần được kiểm tra sau khi HTTPS đã nối backend. Hiện hồ sơ/viện phí từ ERP, thanh toán thật và gửi Zalo OA/ZNS chưa được tích hợp. Thông báo admin hiện là thông báo trong Mini App, chức năng thanh toán hiện dùng MOCK.

Tài liệu chính thức cho deploy existing project và cấu hình CORS: https://docs.zaloplatforms.com/docs/MA/intro/getting-started/convert-web-app-to-mini-app
