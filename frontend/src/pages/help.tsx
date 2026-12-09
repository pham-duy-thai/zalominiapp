import { Link } from 'react-router-dom';
import { CalendarDays, ChevronRight, HeartHandshake, ShieldCheck, UsersRound } from 'lucide-react';
import { Screen } from '../components/ui';
const questions = [
  [
    'Tôi đặt lịch khám như thế nào?',
    'Chọn hồ sơ bệnh nhân, vào Đặt lịch khám, chọn chuyên khoa, bác sĩ, ngày và giờ còn chỗ. Kiểm tra thông tin trước khi gửi. Lịch chờ xác nhận chưa phải lịch đã được bệnh viện xác nhận.',
  ],
  [
    'Làm sao liên kết hồ sơ của người thân?',
    'Liên hệ quầy tiếp đón để xác minh danh tính và quyền đại diện. Nhân viên cấp mã hoặc QR liên kết một lần. Vào Chọn / liên kết hồ sơ để nhập mã, sau đó chọn đúng hồ sơ trước mỗi thao tác.',
  ],
  [
    'Vì sao chưa thấy kết quả xét nghiệm?',
    'Ứng dụng chỉ hiển thị kết quả đã được bệnh viện công bố và thuộc hồ sơ đang chọn. Hãy kiểm tra hồ sơ đang sử dụng. Nếu cần hỗ trợ, liên hệ bệnh viện.',
  ],
  [
    'Tôi có thể hủy lịch đã đặt không?',
    'Mở Lịch khám, chọn Hủy lịch và xác nhận. Khả năng hủy phụ thuộc thời điểm và trạng thái phục vụ. Nếu không còn nút hủy, vui lòng liên hệ bệnh viện.',
  ],
  [
    'Tôi thanh toán viện phí ở đâu?',
    'Bạn có thể tra cứu hóa đơn trong mục Viện phí và liên hệ quầy thu ngân để thanh toán.',
  ],
  [
    'Thông tin của tôi được bảo vệ thế nào?',
    'Tài khoản được xác minh qua Zalo. Chỉ hồ sơ đã được liên kết mới được truy cập. Không chia sẻ mã liên kết, mã OTP hoặc đưa điện thoại đã mở hồ sơ cho người không có quyền.',
  ],
];
export function Help() {
  return (
    <Screen title="Hướng dẫn & hỗ trợ" subtitle="Cùng bạn sử dụng Mini App dễ dàng hơn">
      <section className="help-hero">
        <HeartHandshake size={34} />
        <h2>Minh An luôn đồng hành</h2>
        <p>Tìm câu trả lời nhanh cho các thao tác thường dùng.</p>
      </section>
      <div className="help-shortcuts">
        <Link to="/chat">
          <HeartHandshake size={22} /> Trò chuyện với trợ lý
        </Link>
        <Link to="/booking">
          <CalendarDays size={22} />
          Đặt lịch khám
        </Link>
        <Link to="/profiles">
          <UsersRound size={22} />
          Chọn hồ sơ
        </Link>
      </div>
      <h2 className="help-heading">Câu hỏi thường gặp</h2>
      <div className="faq-list">
        {questions.map(([title, body]) => (
          <details key={title}>
            <summary>
              {title}
              <ChevronRight size={18} />
            </summary>
            <p>{body}</p>
          </details>
        ))}
      </div>
      <Link to="/hospital" className="shortcut-banner">
        <ShieldCheck size={24} />
        <div>
          <strong>Cần thêm hỗ trợ?</strong>
          <p>Xem thông tin liên hệ bệnh viện</p>
        </div>
        <ChevronRight size={20} />
      </Link>
      <p className="page-footnote">
        Mini App không thay thế thăm khám hoặc tư vấn trực tiếp. Nếu có tình trạng khẩn cấp, hãy đến
        cơ sở y tế gần nhất.
      </p>
    </Screen>
  );
}
