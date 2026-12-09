# Giao diện Mini App Minh An

## Chạy xem thử

Từ thư mục gốc chạy `npm.cmd run web:dev`, mở `http://127.0.0.1:3001/?preview=1` trong Simulator. Chọn hồ sơ để vào trang chủ. Không cần backend hoặc tài khoản Zalo khi xem thử. Nút Làm mới ở thanh màu vàng khởi tạo lại dữ liệu mẫu. Thoát quay lại xác thực Zalo thật.

Chế độ mẫu chỉ có trong Vite development; production loại mã dữ liệu mẫu và nút mở chế độ này. Không có endpoint backend bỏ qua xác thực.

## Các màn hình

| Màn hình          | Đường dẫn        | Thao tác                                                   |
| ----------------- | ---------------- | ---------------------------------------------------------- |
| Kết nối Zalo      | `/login`         | Xác thực thật, báo lỗi, thử lại; mở xem thử khi phát triển |
| Chọn hồ sơ        | `/profiles`      | Chọn cá nhân/người thân, đổi hồ sơ                         |
| Liên kết          | `/profiles/link` | Nhập mã/QR; Điền mã mẫu khi xem thử                        |
| Trang chủ         | `/`              | Tiện ích, lịch sắp tới, số thông báo chưa đọc              |
| Đặt lịch          | `/booking`       | Chuyên khoa, bác sĩ, ngày, giờ, lý do, xác nhận            |
| Lịch khám         | `/appointments`  | Sắp tới, đã qua, đã hủy; xác nhận hủy                      |
| Số thứ tự         | `/queue`         | Ngày, phòng, số đang gọi, vé của mình, tải lại             |
| Hồ sơ sức khỏe    | `/records`       | Danh sách lần khám và phân trang                           |
| Chi tiết lần khám | `/records/:id`   | Bác sĩ, chẩn đoán, hướng dẫn điều trị, xét nghiệm          |
| Xét nghiệm        | `/results`       | Giá trị, đơn vị, khoảng tham chiếu, liên kết lần khám      |
| Viện phí          | `/invoices`      | Hóa đơn và trạng thái                                      |
| Chi tiết viện phí | `/invoices/:id`  | Dịch vụ, tổng tiền, xác nhận thanh toán mẫu, lịch sử       |
| Thông báo         | `/notifications` | Tải lại, đánh dấu đã đọc, phân trang                       |
| Cá nhân           | `/profile`       | Thông tin, menu dịch vụ, đổi hồ sơ, đăng xuất              |
| Chỉnh sửa hồ sơ   | `/profile/edit`  | Cập nhật thông tin, kiểm tra trường nhập                   |
| Bệnh viện         | `/hospital`      | Địa chỉ, giờ làm việc, liên hệ                             |
| Hướng dẫn         | `/help`          | Câu hỏi thường gặp, hướng dẫn đặt lịch/liên kết/bảo mật    |

## Kiểm tra

`npm.cmd run web:test`: kiểm tra các màn hình với bộ dữ liệu mẫu thật của frontend, không gọi mạng; đặt lịch/xác nhận, hủy, thanh toán và retry, đổi hồ sơ, lịch theo ngày, liên kết mẫu và thông báo. `npm.cmd run web:build`: kiểm tra TypeScript và đóng gói production.

Thiết kế dùng khung di động tối đa 480px, có điều chỉnh cho màn hình dưới 360px, hỗ trợ safe area, bàn phím/focus và giảm chuyển động. Có trạng thái đang tải, trống, lỗi/thử lại và xác nhận trước thao tác thay đổi dữ liệu.

Đăng nhập Zalo, camera QR và kết nối API từ điện thoại vẫn phải được kiểm tra trên Device. HIS, thông tin bệnh viện chính thức và thanh toán thật cần cấu hình/tích hợp riêng; giao diện không đồng nghĩa các dịch vụ này đã vận hành thực tế.
