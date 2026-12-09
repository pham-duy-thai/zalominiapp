# Trạng thái triển khai ngày 11/11/2026

## Đã cài trên Ubuntu

- Máy chủ: `192.168.99.162`, Ubuntu 24.04, hostname `MailCow-Server`.
- Node.js `22.23.4` cài riêng dưới `/opt/hospital-api/runtime`; tệp tải từ nodejs.org và đã kiểm SHA256.
- Backend: `/opt/hospital-api/releases/20261111-075814`.
- Dịch vụ systemd: `hospital-api.service`, tài khoản hệ thống `hospital-api`, không đăng nhập tương tác.
- `systemctl is-active`: active; `systemctl is-enabled`: enabled.
- Chỉ lắng nghe `127.0.0.1:3080`; `/health` trả HTTP 200.
- Giới hạn RAM 384MB, CPUQuota 50%; không sửa container, cổng 80/443 hoặc OpenSSL chung của MailCow.
- Cấu hình database và JWT riêng đặt trên server, không đưa vào tài liệu/gói phát hành.

## Chưa hoàn tất

1. Database readiness: `/ready` trả HTTP 503 do lỗi bắt tay TLS. TCP từ Ubuntu tới SQL Server `192.168.8.16:1433` đã thông. Đã xác minh SQL Server 2014 SP1 Enterprise, build `12.0.4100.1`. Theo Microsoft, TLS 1.2 có trong nhánh SQL 2014 SP1 CU từ `12.0.4439.1` (CU5), nhánh SP1 GDR từ `12.0.4219.0`, hoặc SP2/SP3. Cần quản trị viên chọn bản cập nhật phù hợp, kiểm tra Windows/Schannel và các ứng dụng dùng chung, sao lưu và xác nhận thời gian bảo trì trước khi cài. Người dùng đã chọn cập nhật SQL/TLS 1.2, không dùng cấu hình TLS cũ trên Ubuntu.
2. HTTPS công khai: chưa cấu hình DNS/proxy/chứng chỉ; người dùng hiện chưa có quyền quản lý DNS. Cổng 80/443 đang thuộc nginx MailCow. Không cài Caddy chiếm hai cổng này.
3. Chưa đổi URL API production frontend sang domain mới, chưa deploy bản thử Zalo hoặc gửi xét duyệt.

Nguồn: [Microsoft — TLS 1.2 support for SQL Server](https://learn.microsoft.com/en-us/troubleshoot/sql/database-engine/connect/tls-1-2-support-microsoft-sql-server).

## Kiểm tra trên Ubuntu sau khi cập nhật SQL

```bash
sudo systemctl status hospital-api --no-pager
curl -fsS http://127.0.0.1:3080/health
curl -fsS http://127.0.0.1:3080/ready
```

`/ready` phải trả success trước khi nối proxy công khai hoặc dùng dữ liệu thật trên Zalo. Sau đó xác nhận miền API và cách tích hợp proxy với quản trị viên mail/DNS; chạy lệnh `deploy:check` với URL HTTPS thực tế.
