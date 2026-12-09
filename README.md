# Zalo Mini App bệnh viện Minh An

> B?n tri?n khai m?i d?ng PostgreSQL cho Mini App. Xem [h??ng d?n Ubuntu](deploy/POSTGRESQL.md). C?c ph?n SQL Server b?n d??i ghi l?i c?u h?nh tri?n khai tr??c ??y.

Backend Node.js 24 LTS, Express 5, TypeScript, Prisma 6.19, JWT, bcrypt, Zod, Swagger, Vitest, Supertest; frontend React 18, ZaUI và Zalo SDK trong `frontend/`. Database ứng dụng hiện là **Microsoft SQL Server** `192.168.8.16:1433`, database riêng **minh_an_miniapp**, schema **hospital**. Database ERP `chamcong` giữ nguyên; tài khoản runtime Mini App không có quyền truy cập ERP. Xem [kết quả tách database và tài khoản admin](docs/DATABASE_SEPARATION.md). Cấu hình cục bộ đã chuyển; cấu hình dịch vụ Ubuntu cần cập nhật riêng khi triển khai.

## Frontend Zalo Mini App

App ID **3491350673285432173** đã được gắn dưới dạng chuỗi trong `frontend/zmp-cli.json` (không chuyển thành JavaScript number). Giao diện dành cho bệnh nhân, bố cục điện thoại với thanh điều hướng dưới, ZaUI Page/Button/Modal/BottomNavigation, vùng an toàn dưới màn hình; không có bố cục portal desktop.

Các màn hình: xác thực Zalo, chọn/liên kết nhiều hồ sơ, trang chủ, đặt lịch theo chuyên khoa/bác sĩ/ngày/slot, xem/hủy lịch, số khám tự làm mới, hồ sơ và chi tiết lần khám, xét nghiệm đã công bố, hóa đơn/chi tiết/thanh toán MOCK, thông báo/đã đọc, hồ sơ cá nhân/chỉnh sửa, thông tin bệnh viện. Giao diện bệnh nhân không yêu cầu email hoặc mật khẩu riêng.

Chạy backend và frontend trong hai terminal riêng:

```powershell
# Terminal 1 (đã cấu hình .env/database)
npm.cmd run dev
# Terminal 2
npm.cmd --prefix frontend ci
npm.cmd run web:dev
npm run admin:dev
```

Xem `http://127.0.0.1:3001` hoặc `http://localhost:3001`. Dù mở trên desktop, ứng dụng vẫn giữ khung điện thoại. Dev server proxy `/api/v1` về backend port 3000. CORS cục bộ hỗ trợ cả localhost và 127.0.0.1. Khi mở Mini App, frontend gọi SDK `getAccessToken`, gửi token về `/auth/zalo`; backend gọi API HTTPS chính thức của Zalo để lấy ID đã xác minh, tạo/tìm tài khoản và phát JWT. Không lấy `getUserInfo().id` hoặc Zalo ID frontend tự gửi làm bằng chứng đăng nhập. Simulator/browser không cấp token thật sẽ hiển thị trạng thái chưa xác thực; không có chế độ giả lập danh tính trong server.

Token và dữ liệu truy vấn chỉ giữ trong bộ nhớ khi app đang mở, không ghi localStorage/sessionStorage. Khi mở lại app, SDK xác thực lại với Zalo, không nhập mật khẩu. Sau xác thực người dùng chọn hồ sơ; tài khoản chưa có hồ sơ được dẫn tới bước liên kết. Có thể đổi hồ sơ trên thanh “Hồ sơ đang chọn”; app hủy truy vấn cũ/xóa cache trước khi đổi và khóa đổi hồ sơ khi có thao tác ghi đang chạy. Mỗi API y tế gửi `X-Patient-Id`; server kiểm tra liên kết còn hiệu lực tại truy vấn, không tin ID header đơn thuần. Refresh được gộp giữa các request đồng thời; logout ngăn phản hồi refresh cũ khôi phục phiên. Hủy lịch và MOCK payment đều cần xác nhận; request thanh toán lỗi mạng dùng lại idempotency key.

```powershell
npm.cmd run web:typecheck
npm.cmd run web:test
npm.cmd run web:build:zalo
```

Bundle nằm trong `frontend/dist`, có `app-config.json` do plugin chính thức sinh với danh sách JS/CSS. SDK dùng ZMPRouter khi chạy trong host Zalo có `window.APP_ID`, browser preview dùng HashRouter; đã có test đường dẫn `/zapps/3491350673285432173/`. Không có App Secret trong frontend.

### Chạy trong Zalo thật

Mở **thư mục `frontend`** bằng VS Code với [Zalo Mini App Extension chính thức](https://marketplace.visualstudio.com/items?itemName=zalo-mini-app.zalo-mini-app). Chọn Config App ID với ID ở trên, dùng Run để thử; Deploy/Testing cần tài khoản Zalo Developer có quyền với Mini App. Chưa đăng nhập Developer hoặc tải bản build lên Zalo trong phiên này.

`frontend/.env.production` đã đặt `VITE_API_BASE_URL=https://thaipham.vannv.online/api/v1` theo tên miền được cung cấp. **Hiện URL công khai này trả 404 HTML tại `/health` và `/api/v1/hospital`**, nên chưa gọi được backend từ điện thoại. Lệnh build chỉ kiểm tra định dạng cấu hình, không khẳng định máy chủ đã hoạt động. Kiểm tra API thật trước khi tải lên Zalo:

```powershell
npm.cmd run web:check-api
```

Cần triển khai backend HTTPS tại `thaipham.vannv.online`: reverse proxy `/api/v1`, `/health`, `/ready` và `/admin/` về Node port 3000. Template [deploy/Caddyfile.example](deploy/Caddyfile.example) đã dùng domain này. Không mở cổng SQL Server ra Internet. Cấu hình domain API trong Zalo Developer và thêm đúng Origin request Mini App vào `CORS_ORIGINS`; không mở CORS `*` cho dữ liệu y tế.

Đăng nhập bệnh nhân dùng Zalo, không tạo mật khẩu riêng. Tài khoản mới có email/passwordHash NULL và định danh ở `auth_identities`, không tự ghép bệnh nhân qua tên/điện thoại. App ID được cấu hình server-side bằng `ZALO_MINI_APP_ID`; không nhận namespace/role/userId do client khai báo. Chưa gửi Zalo notification hoặc thanh toán thật. Dữ liệu bệnh viện/bệnh nhân hiện là dữ liệu demo và được ghi rõ trên giao diện.

### Liên kết hồ sơ cho bản thân/người thân

Nhân viên ADMIN/STAFF xác minh danh tính hoặc quyền đại diện theo quy trình bệnh viện, sau đó dùng Swagger/API `POST /api/v1/patient-links/invitations` với `{ "patientId": "UUID", "relationship": "SELF", "expiresInMinutes": 15 }` (người thân dùng `GUARDIAN`). API trả mã `MA-…` chỉ một lần; mã có 256 bit ngẫu nhiên, DB chỉ lưu SHA-256, hạn tối đa 60 phút. QR của bệnh viện có thể chứa nguyên chuỗi mã này; không đưa mã lên dịch vụ tạo QR công khai.

Bệnh nhân quét QR hoặc dán mã tại **Liên kết hồ sơ**, frontend gửi `{ "linkCode": "MA-…" }` tới `POST /patient-links`. Một mã chỉ liên kết cho một tài khoản, được khóa trong transaction để chống hai tài khoản nhận cùng lúc. Tài khoản có thể liên kết nhiều bệnh nhân; mỗi lần dùng dịch vụ phải chọn một hồ sơ. `GET /patient-links` trả danh sách hồ sơ còn hiệu lực, không cần hồ sơ đang chọn.

Nhân viên xem liên kết qua `GET /patient-links/patients/:patientId`, thu hồi qua `DELETE /patient-links/:linkId`. Sau thu hồi, JWT cũ cũng không được dùng truy cập hồ sơ đó. Bản này chưa tự động gửi OTP/SMS; không gán quyền chỉ dựa vào mã bệnh nhân, ngày sinh hoặc số điện thoại do client nhập. API email/password cũ giữ cho nhân viên và bộ dữ liệu demo backend; không xuất hiện trong frontend bệnh nhân.

## Chạy trên Windows

Mở PowerShell tại `D:\BVMinhAn\Zalominiapp`. Dùng `npm.cmd` nếu chính sách PowerShell chặn `npm.ps1`.

```powershell
npm.cmd ci
# Chỉ copy nếu chưa có .env; workspace hiện đã có .env với DB_PASSWORD trống.
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

Điền `DB_PASSWORD` của bạn trong `.env`. JWT secrets phải khác nhau và dài ít nhất 32 ký tự; `.env` đã được tạo với secrets ngẫu nhiên. Không gửi mật khẩu lên chat hoặc commit `.env`. Nếu mật khẩu có `#`, bọc giá trị bằng dấu nháy trong dotenv. Ứng dụng tự dựng connection string và escape ký tự đặc biệt; không cần điền `DATABASE_URL`.

```dotenv
DB_SERVER=192.168.8.16
DB_NAME=chamcong
DB_USER=sa
DB_PASSWORD="dien-mat-khau-tai-day"
DB_PORT=1433
DB_ENCRYPT=false
DB_TRUST_SERVER_CERTIFICATE=true
```

```powershell
npm.cmd run db:generate
npm.cmd run db:check
npm.cmd run db:migrate
# Chỉ trên môi trường demo: đặt ALLOW_DEMO_SEED=true trong .env
npm.cmd run db:seed
npm.cmd run dev
```

Lệnh `db:migrate` tạo schema `hospital` nếu chưa tồn tại trước khi Prisma tạo bảng lịch sử migration. Migration tạo các bảng, index và ràng buộc ứng dụng; không sửa bảng SSO. Không chạy `prisma migrate reset` hoặc `db push` trên `chamcong`. Cần quyền tạo schema/bảng cho migration; khi triển khai nên dùng tài khoản ứng dụng riêng có quyền đọc/ghi trên `hospital` thay cho `sa`.

`DB_ENCRYPT=false` và `DB_TRUST_SERVER_CERTIFICATE=true` giữ đúng cấu hình mạng nội bộ đã cung cấp. Triển khai qua mạng công cộng cần HTTPS cho API và TLS kiểm chứng chứng chỉ cho database.

```powershell
Invoke-RestMethod http://localhost:3000/health
Invoke-RestMethod http://localhost:3000/ready
npm.cmd run typecheck
npm.cmd run build
npm.cmd start
npm.cmd test
```

`/health` kiểm tra tiến trình; `/ready` thực hiện truy vấn database, trả 503 khi không kết nối được. Swagger: `http://localhost:3000/api-docs`; OpenAPI JSON: `/api-docs.json`.

## Dữ liệu demo và đăng nhập

Seed có 20 bệnh nhân, 10 bác sĩ, 5 chuyên khoa, lịch từ hôm qua đến 7 ngày tới, lịch hẹn, hồ sơ, kết quả công bố/chưa công bố, hóa đơn và thông báo. Tất cả là nhân vật hư cấu, email `.invalid`, không có bệnh nhân thật. Chạy seed lặp lại cùng ngày không xóa dữ liệu hoặc đổi mật khẩu tài khoản đã có. Lịch demo cập nhật theo ngày khi chạy seed; không chạy seed trên production.

Tài khoản: `admin@demo.invalid`, `staff@demo.invalid`, `doctor1@demo.invalid` … `doctor10@demo.invalid`, `patient1@demo.invalid` … `patient20@demo.invalid`. Mật khẩu là giá trị `SEED_PASSWORD` trong `.env`. Đổi mật khẩu tài khoản riêng trước khi dùng ngoài demo.

```powershell
$body = @{ email = 'patient1@demo.invalid'; password = 'gia-tri-SEED_PASSWORD' } | ConvertTo-Json
$session = Invoke-RestMethod -Method Post http://localhost:3000/api/v1/auth/login -ContentType 'application/json' -Body $body
$headers = @{ Authorization = "Bearer $($session.data.accessToken)" }
Invoke-RestMethod http://localhost:3000/api/v1/patients/me -Headers $headers
```

## API và quyền

Prefix `/api/v1`. Xem toàn bộ endpoint, body, tham số và quyền tại Swagger. Response có `success`, `data`, `message`, `meta`; danh sách dùng `page`, `limit` (tối đa 100), `meta.total`. Lỗi có `meta.code`. Tiền trả chuỗi decimal; thời gian UTC ISO 8601; ngày sinh và ngày hàng đợi dùng `YYYY-MM-DD`.

| Module                | Chức năng chính                                           | Quyền                                                                  |
| --------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------- |
| auth                  | login, refresh, logout, me, change-password               | tài khoản đang hoạt động                                               |
| users                 | tạo, xem, bật/tắt tài khoản, audit-logs                   | ADMIN                                                                  |
| patients              | CRUD, tìm `search`, lọc `gender`, `/me`                   | ADMIN/STAFF quản lý; PATIENT của mình; DOCTOR bệnh nhân được phân công |
| doctors, specialties  | danh sách, chi tiết, tìm kiếm; lọc bác sĩ `specialtyId`   | tài khoản đăng nhập; ADMIN quản trị                                    |
| doctors/:id/schedules | tạo/sửa, tra lịch bằng `from`, `to`; `/:scheduleId/slots` | ADMIN/STAFF quản lịch                                                  |
| appointments          | tạo, xem, `/:id/cancel`, `/:id/status`                    | PATIENT của mình; nhân viên theo quyền                                 |
| queue                 | cấp số, xem theo `date`, `room`, chuyển trạng thái        | ADMIN/STAFF cấp số; PATIENT chỉ thấy vé của mình                       |
| medical-records       | danh sách theo `patientId`, chi tiết, tạo, công bố        | nhân viên; DOCTOR hồ sơ của mình; PATIENT hồ sơ đã công bố của mình    |
| lab-results           | danh mục `/tests`, lọc `recordId`, chi tiết, tạo, công bố | PATIENT chỉ kết quả đã công bố trong hồ sơ đã công bố của mình         |
| invoices, payments    | tạo hóa đơn từ dòng, xem, trả MOCK, lịch sử               | ADMIN/STAFF; PATIENT của mình; DOCTOR không truy cập                   |
| notifications         | danh sách cá nhân, `/:id/read`                            | chủ tài khoản                                                          |
| hospital              | xem thông tin; cập nhật                                   | công khai xem; ADMIN sửa                                               |

Booking nhận `patientId`, `scheduleId`, `specialtyId`, `startsAt`, `reason?`. Lấy UUID qua API sau đăng nhập. Slot bắt đầu đúng bước `slotMinutes`, nằm trọn trong lịch, chưa qua; kiểm tra chuyên khoa, sức chứa và lịch trùng bệnh nhân. Khi hủy sẽ trả chỗ và tạo thông báo nội bộ. Lịch có booking không được sửa; tắt bác sĩ/chuyên khoa sẽ chặn booking mới.

Trạng thái lịch: `PENDING → CONFIRMED → COMPLETED`; PENDING/CONFIRMED có thể CANCELLED; trạng thái cuối không mở lại. PATIENT chỉ hủy trước giờ hẹn; không hủy lúc đang phục vụ. Số khám chỉ cấp cho lịch CONFIRMED trong ngày địa phương Việt Nam (UTC+7), tăng theo ngày/phòng. WAITING → CALLED → SERVING → COMPLETED; WAITING/CALLED có thể CANCELLED. Không có tên bệnh nhân trong thông tin số đang gọi.

Thanh toán chỉ `POST /payments/mock`, body `{ "invoiceId": "UUID" }`, header `Idempotency-Key` dài 8–100 ký tự chữ/số/`_`/`-`. Gửi lại cùng khóa, tài khoản và hóa đơn trả cùng giao dịch; khóa khác cho hóa đơn đã trả nhận 409. Không xử lý tiền thật, không gọi Zalo/HIS. Logout thu hồi mọi phiên; đổi mật khẩu cũng thu hồi access/refresh. Refresh token chỉ lưu hash, xoay vòng; dùng lại token cũ thu hồi mọi phiên của tài khoản.

## Kiểm thử database riêng

`npm.cmd test` chạy unit/HTTP và kiểm tra cơ chế cách ly database, không cần kết nối database. Integration test dùng SQL Server thật; không dùng SQLite/memory để khẳng định khóa đồng thời. Workspace đã cấu hình `hospital_app_test` trên SQL Server riêng với database ứng dụng.

Trên máy mới, nếu tài khoản có quyền CREATE DATABASE, lệnh sau sẽ tạo `hospital_app_test` khi chưa có và lưu `TEST_DATABASE_URL` vào `.env`, không sửa database ứng dụng. Nếu `TEST_DATABASE_URL` đã có, lệnh giữ nguyên cấu hình:

```powershell
npm.cmd run db:test:setup
```

Nếu không có quyền CREATE DATABASE, nhờ DBA tạo database dùng thử có tên kết thúc `_test` và cấp quyền tạo schema/bảng. Điền `TEST_DATABASE_URL` riêng trong `.env`:

```dotenv
TEST_DATABASE_URL="sqlserver://192.168.8.16:1433;database=hospital_app_test;user=YOUR_TEST_USER;password={YOUR_TEST_PASSWORD};encrypt=false;trustServerCertificate=true;schema=hospital"
```

```powershell
npm.cmd run test:integration
```

Runner từ chối tên database không kết thúc `_test`, schema khác `hospital` hoặc connection string có thuộc tính trùng gây mơ hồ. Cơ chế kiểm tra vẫn đọc đúng mật khẩu có dấu chấm phẩy trong ngoặc nhọn. Test setup kiểm tra lại database trước khi chạy fixture; unit test luôn dùng URL cục bộ giả, không kế thừa database ứng dụng.

Runner áp migration, tạo dữ liệu fixture gắn UUID, kiểm thử auth/RBAC/CRUD/ownership/publication/booking/queue/payment/refresh rồi chỉ dọn fixture của lần chạy. Không reset database. Nếu thiếu TEST_DATABASE_URL, lệnh kết thúc lỗi thay vì báo test pass.

## Cấu trúc và giới hạn

`src/modules` chia theo nghiệp vụ; routes làm controller mỏng và validate Zod, service giữ quyền/nghiệp vụ, Prisma quản truy vấn. `config`, `middlewares`, `utils`, `integrations` dùng chung. Transaction SERIALIZABLE, khóa UPDLOCK/HOLDLOCK và retry deadlock bảo vệ booking, queue, payment. Audit độc lập và danh sách hóa đơn dùng READ COMMITTED với retry; ghi audit chỉ INSERT, tránh truy vấn đọc lại gây chuyển đổi khóa khi nhiều màn hình tải đồng thời. Database có filtered unique index cho liên kết nullable, một thanh toán thành công/hóa đơn và CHECK trạng thái/số tiền; Prisma schema không biểu diễn hết các ràng buộc này nên phải giữ migration SQL khi tạo migration mới.

Không log body, password, token hoặc nội dung bệnh án. Audit lưu actor/action/entity/time. Production cần cấu hình CORS_ORIGINS thực tế, HTTPS, quản lý secrets, backup và giám sát. Nếu đặt sau reverse proxy, cấu hình trust proxy theo đúng hạ tầng trước khi dùng rate limit theo IP; không tin tùy ý X-Forwarded-For.

Xem [docs/HIS_INTEGRATION.md](docs/HIS_INTEGRATION.md) cho adapter HIS, Zalo và payment thật. Backend chưa kết nối HIS/SSO, chưa gửi Zalo và chưa có cổng thanh toán thật. SQL Server cần phiên bản được Prisma 6 hỗ trợ (2017 trở lên): [tài liệu Prisma](https://www.prisma.io/docs/orm/v6/overview/databases/sql-server).

## Trạng thái xác minh

Đã chạy TypeScript typecheck/build của backend và frontend, 24 unit/HTTP/isolation test backend, 32 integration test trên SQL Server `hospital_app_test` và 38 test frontend (tổng 94). Frontend kiểm tra điều hướng native Zalo theo App ID, đăng nhập bảo vệ màn hình, đặt lịch/xác nhận, hủy lịch/xác nhận, thanh toán MOCK và giữ idempotency key khi lỗi mạng, refresh đồng thời, logout trong lúc refresh và múi giờ Việt Nam. Backend kiểm tra thêm bộ lọc lịch hẹn trước phân trang và các danh sách/audit tải đồng thời. Migration và seed dữ liệu giả lập đã chạy thành công trên schema `hospital` của database ứng dụng. Health, readiness và đăng nhập demo qua dev proxy đã trả 200.

Bundle Zalo đã được build, chưa upload hoặc xác minh bằng Zalo mobile thật. Kiểm tra trực quan bằng trình duyệt bị giới hạn do công cụ Windows không xác định được URL hiện tại; các test giao diện ở trên chạy bằng React Testing Library/jsdom. API HTTPS trên tên miền được cung cấp hiện trả 404 và cần triển khai backend trước khi thử trên thiết bị.

Các kiểm tra này chưa thay thế kiểm thử tải, nghiệm thu nghiệp vụ hoặc tích hợp đối tác thật. Migration lock dùng connector nội bộ `mssql`; provider trong `schema.prisma` vẫn là `sqlserver`. Cấu hình Prisma nằm trong `prisma.config.ts`.

## Trợ lý bệnh viện

Mở **Trợ lý bệnh viện** từ Trang chủ, Đăng nhập hoặc Hướng dẫn. Chat sử dụng REST API hiện có và Prisma/SQL Server. Dùng `GET /api/v1/chat` để tải phiên hoặc `POST /api/v1/chat` để gửi câu hỏi, chọn ngày hoặc thực hiện nút. `POST /api/v1/chat/action` xác minh nút mở màn hình hoặc gọi điện. Các request mang `X-Chat-Key` ngẫu nhiên. Khi chọn hồ sơ, client gửi thêm JWT và `X-Patient-Id` như các chức năng hiện có. Nút có hiệu lực ở lượt mới nhất. Request gửi lại với cùng `requestId` trả lại kết quả đã lưu nếu giao dịch trước đã thành công.

### Cấu hình

1. Dùng SQL Server ứng dụng đã cấu hình theo các mục ở trên. Chạy `npm.cmd run db:check`, `npm.cmd run db:generate` và `npm.cmd run db:migrate` để có bảng `hospital.chat_sessions` và `hospital.chat_messages`.
2. Khởi động lại API và Mini App bằng `npm.cmd run dev` và `npm.cmd run web:dev`. Môi trường Zalo dùng URL HTTPS của Backend đã triển khai.
3. Mặc định `CHAT_AI_PROVIDER=off`. Bộ nhận diện tiếng Việt tại Backend vẫn xử lý các luồng đã hỗ trợ. Để dùng AI, đặt `CHAT_AI_PROVIDER=gemini` hoặc `openai`, chọn model hỗ trợ JSON qua `CHAT_AI_MODEL` và đặt `CHAT_AI_KEY` trong cấu hình Backend. Các biến này có trong `.env.example` và `deploy/.env.production.example`. Chỉ bật provider ngoài khi bệnh viện đã chấp thuận xử lý tin nhắn. Provider nhận một tin nhắn đã che mẫu email và dãy số, ngày/ca đang chọn và danh sách chuyên khoa công khai ở những lượt cần phân loại. Nội dung người dùng gõ tự do vẫn có thể chứa thông tin riêng tư. Provider không nhận hồ sơ từ SQL hay JWT, không trực tiếp chạy công cụ. Chat trả lời bằng dữ liệu nghiệp vụ đã kiểm tra.
4. Điền thông tin bệnh viện và số điện thoại thật, chuyên khoa, bác sĩ và lịch bác sĩ tại hệ thống quản trị hiện có. Tại mục Thông tin bệnh viện, quản trị viên có thể cập nhật danh mục dịch vụ và bảng giá công khai để chat tra cứu. Chế độ xem thử không chạy nghiệp vụ chat. Trước khi vận hành, áp dụng chính sách lưu và xóa transcript của bệnh viện cho hai bảng chat. Giao diện khôi phục tối đa 40 lượt gần nhất.

### Kiểm thử

- `npm.cmd exec vitest -- run tests/chat.test.ts tests/chat-provider.test.ts` kiểm tra tiếng Việt, ngữ cảnh, nút theo lượt, nhánh cấp cứu, lỗi provider, quyền trước tra cứu và xử lý hết chỗ.
- `npm.cmd run web:test` kiểm tra giao diện, gửi nội dung/nút theo API, thử lại và mở lại lịch sử.
- `npm.cmd run test:integration` dùng `TEST_DATABASE_URL` riêng. Test chat kiểm tra chuyển phiên khách sang hồ sơ xác thực, đặt hẹn qua nút xác nhận, hai request đồng thời, quyền đọc lại lịch sử và đổi giờ giữ nguyên mã lịch.
- Thử trên Zalo thật. Từ Đăng nhập mở trợ lý, nhập “Đặt lịch Tim mạch ngày mai”, chọn buổi và giờ còn chỗ, đăng nhập/chọn hồ sơ, chọn tiếp tục và xác nhận. Kiểm tra mã lịch trong Lịch khám, đổi giờ, tải lại chat, đổi hồ sơ và mở Kết quả xét nghiệm. Thử nút gọi bệnh viện bằng số cấu hình thực tế.

Chat đọc trạng thái viện phí qua luồng hóa đơn hiện có. Đổi giờ chỉ áp dụng cho lịch tương lai đang chờ hoặc đã xác nhận và chưa gắn phiếu xếp hàng/hồ sơ khám. Bệnh viện có thể đổi đích nghiệp vụ tại `src/modules/chat/business-tools.ts` khi có adapter HIS. Dữ liệu/tình trạng thanh toán từ HIS/cổng thật và hệ thống chuyển tiếp hội thoại cho nhân viên cần nguồn chính thức. Hiện nút hỗ trợ mở gọi điện bệnh viện hoặc màn hình liên hệ.

### Bộ 10 hồ sơ để thao tác

Chạy trong môi trường kiểm thử, với backend trỏ đúng database ứng dụng hoặc database riêng kết thúc bằng `_test`.

```powershell
$env:ALLOW_DEMO_SEED = 'true'
npm.cmd run db:seed:demo10
Remove-Item Env:ALLOW_DEMO_SEED
```

Tìm mã bệnh nhân `BN-261101` đến `BN-261110` trong trang quản trị. Dùng luồng cấp mã liên kết hiện có để mở một hồ sơ mẫu trên Mini App. Mỗi bệnh nhân có một lượt đã khám, một lịch sắp tới, kết quả công bố và hóa đơn mẫu. Các ca sắp tới tính từ lần tạo đầu tiên. Chạy lại dùng cùng ID và giữ các thay đổi đã thao tác. Thông tin bệnh viện là cấu hình dùng chung. Đăng nhập, mã mời, chat và nhật ký phát sinh qua thao tác của ứng dụng.

## Chạy bản vận hành

Bản web và API có thể chạy chung một địa chỉ. Bản web tại `/miniapp/` gọi API tại `/api/v1` cùng máy chủ. Bản dành cho Zalo vẫn dùng URL HTTPS trong `frontend/.env.production`.

```powershell
npm.cmd run db:check
npm.cmd run app:build
npm.cmd start
```

Mở `http://127.0.0.1:3000/miniapp/` nếu Backend dùng cổng mặc định. `/ready` kiểm tra kết nối SQL và schema chat. Nếu thiếu migration, áp dụng bằng tài khoản migration như hướng dẫn ở phần database. Trên trình duyệt có thể vào Trang chủ, thông tin bệnh viện và chat công khai. Mở Mini App trong Zalo để xác thực hồ sơ và dùng chức năng cá nhân.

Phát hành public bằng cấu hình HTTPS và gói release hiện có. Mở tuyến `/miniapp/` theo mẫu Nginx, cùng với `/api/` và `/ready`. Bản vận hành dùng dữ liệu SQL đang cấu hình. Viện phí hiển thị để tra cứu và thanh toán tại quầy trong khi chưa tích hợp cổng thanh toán trực tuyến. Chế độ xem mẫu chỉ hiện khi bật `VITE_ENABLE_PREVIEW=true` trong Vite development.

tải khoản quản trị

thai@gmail.com
Thaithai123@

