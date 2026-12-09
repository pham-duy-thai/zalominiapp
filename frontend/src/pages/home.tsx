import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CalendarCheck2,
  CalendarPlus2,
  ClipboardList,
  Clock3,
  FileHeart,
  FlaskConical,
  Heart,
  Hospital,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Star,
  Ticket,
  UserRound,
  Wallet,
} from 'lucide-react';
import { Button, Page } from 'zmp-ui';
import { useSession } from '../lib/session';
import { previewEnabled } from '../lib/preview-mode';
import { useApiQuery } from '../lib/queries';
import type { Appointment, Hospital as HospitalInfo, Notice } from '../lib/types';
import { cleanName, dateText, timeText } from '../lib/format';
import { HospitalArt, IconTile, State } from '../components/ui';

const services = [
  { to: '/chat', title: 'Trợ lý bệnh viện', icon: MessageCircle, color: 'teal' },
  { to: '/feedback', title: 'Đánh giá hài lòng', icon: Star, color: 'orange' },
  { to: '/booking', title: 'Đặt lịch khám', icon: CalendarPlus2, color: 'teal' },
  { to: '/queue', title: 'Số thứ tự', icon: Ticket, color: 'blue' },
  { to: '/results', title: 'Xét nghiệm', icon: FlaskConical, color: 'purple' },
  { to: '/invoices', title: 'Viện phí', icon: Wallet, color: 'orange' },
  { to: '/records', title: 'Hồ sơ sức khỏe', icon: FileHeart, color: 'rose' },
  { to: '/hospital', title: 'Bệnh viện', icon: Hospital, color: 'mint' },
];
export function Home() {
  const { session } = useSession();
  const hospital = useApiQuery<HospitalInfo>(['hospital'], '/hospital', { public: true });
  const notices = useApiQuery<Notice[]>(['notifications', 'home'], '/notifications?limit=100', {
    enabled: Boolean(session?.patient),
  });
  const unread = notices.data?.data.filter((n) => !n.readAt).length || 0;
  const appointments = useApiQuery<Appointment[]>(
    ['appointments', 'home'],
    '/appointments?view=upcoming&order=asc&limit=1',
    { enabled: Boolean(session?.patient) },
  );
  const next = appointments.data?.data
    .filter((a) => ['PENDING', 'CONFIRMED'].includes(a.status) && new Date(a.startsAt) > new Date())
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  const brand = import.meta.env.VITE_HOSPITAL_NAME || 'Bệnh viện Minh An';
  return (
    <Page className="screen home-screen" name="Trang chủ">
      <header className="home-header">
        <Link to="/hospital" className="brand">
          <span className="brand-mark">
            <Heart size={24} fill="currentColor" strokeWidth={1.5} />
            <span>+</span>
          </span>
          <span>
            <strong>{brand}</strong>
            <small>Tận tâm vì sức khỏe bạn</small>
          </span>
        </Link>
        <Link
          to="/notifications"
          className="icon-button notification-button"
          aria-label="Xem thông báo"
        >
          <Bell size={22} />
          {unread > 0 && (
            <span className="notification-count" aria-label={`${unread} thông báo chưa đọc`}>
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Link>
      </header>
      <div className="home-content">
        <section className="greeting">
          <p>
            Chào {session?.patient?.fullName ?? 'bạn'}, <span className="hello-wave">☀</span>
          </p>
          <h1>Hôm nay bạn thấy thế nào?</h1>
        </section>
        <section className="care-hero">
          <div className="hero-copy">
            <span className="eyebrow">SỨC KHỎE TRONG TẦM TAY</span>
            <h2>
              Chăm sóc bạn,
              <br />
              từ những điều nhỏ.
            </h2>
            <p>
              Đặt lịch thuận tiện.
              <br />
              An tâm mỗi lần thăm khám.
            </p>
            <Link to="/booking" className="hero-cta">
              Đặt lịch ngay <ArrowRight size={17} />
            </Link>
          </div>
          <HospitalArt />
        </section>
        <Link to={session ? '/profile' : '/login'} className="patient-strip">
          <span className="patient-avatar">
            <UserRound size={23} />
          </span>
          <div>
            <strong>{session?.patient?.fullName ?? 'Hồ sơ sức khỏe của bạn'}</strong>
            <p>
              {session?.patient
                ? `Mã bệnh nhân: ${session.patient.code}`
                : 'Đăng nhập để kết nối và theo dõi sức khỏe'}
            </p>
          </div>
          <ArrowRight size={19} />
        </Link>
        <section className="home-section">
          <div className="section-heading">
            <h2>Tiện ích cho bạn</h2>
            <span>{services.length} dịch vụ</span>
          </div>
          <div className="services-grid">
            {services.map(({ to, title, icon, color }) => (
              <Link to={to} className="service-item" key={to}>
                <IconTile icon={icon} color={color} />
                <span>{title}</span>
              </Link>
            ))}
          </div>
        </section>
        <section className="home-section">
          <div className="section-heading">
            <h2>Lịch khám sắp tới</h2>
            <Link to="/appointments">
              Xem tất cả <ArrowRight size={14} />
            </Link>
          </div>
          {session?.patient ? (
            <State
              loading={appointments.isPending}
              error={appointments.error}
              retry={appointments.refetch}
            >
              {next ? (
                <Link to="/appointments" className="upcoming-card">
                  <div className="appointment-date">
                    <strong>{dateText(next.startsAt, { day: '2-digit' }).split('/')[0]}</strong>
                    <span>
                      Tháng{' '}
                      {new Date(next.startsAt).toLocaleString('vi-VN', {
                        month: '2-digit',
                        timeZone: 'Asia/Ho_Chi_Minh',
                      })}
                    </span>
                  </div>
                  <div>
                    <span className="small-label">
                      {next.status === 'PENDING' ? 'Đang chờ xác nhận' : 'Lịch khám đã xác nhận'}
                    </span>
                    <h3>{cleanName(next.schedule.doctor?.fullName || 'Lịch khám của bạn')}</h3>
                    <p>
                      <Clock3 size={13} />
                      {timeText(next.startsAt)}
                      <span>·</span>
                      {next.schedule.room}
                    </p>
                  </div>
                  <ArrowRight size={18} />
                </Link>
              ) : (
                <div className="quiet-card">
                  <CalendarCheck2 size={28} />
                  <div>
                    <h3>Bạn chưa có lịch khám mới</h3>
                    <p>Chọn thời gian phù hợp để được chăm sóc.</p>
                    <Link to="/booking">
                      Đặt lịch khám <ArrowRight size={14} />
                    </Link>
                  </div>
                </div>
              )}
            </State>
          ) : (
            <div className="quiet-card">
              <CalendarCheck2 size={28} />
              <div>
                <h3>Không bỏ lỡ lịch hẹn</h3>
                <p>Đăng nhập để xem lịch khám của bạn.</p>
                <Link to="/login">
                  Đăng nhập <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          )}
        </section>
        <section className="care-note">
          <span>
            <ShieldCheck size={24} />
          </span>
          <div>
            <strong>Đồng hành cùng bạn mỗi ngày</strong>
            <p>Thông tin khám chữa bệnh được bảo vệ và chỉ hiển thị trong tài khoản của bạn.</p>
          </div>
        </section>
        <section className="home-section">
          <div className="section-heading">
            <h2>Thông tin bệnh viện</h2>
            <Link to="/hospital">
              Chi tiết <ArrowRight size={14} />
            </Link>
          </div>
          <State loading={hospital.isPending} error={hospital.error} retry={hospital.refetch}>
            <div className="hospital-summary">
              <div>
                <MapPin size={19} />
                <p>{hospital.data?.data.address || 'Chưa cập nhật địa chỉ'}</p>
              </div>
              <div>
                <Clock3 size={19} />
                <p>{hospital.data?.data.workingHours || 'Chưa cập nhật giờ làm việc'}</p>
              </div>
            </div>
          </State>
        </section>
        <footer className="demo-footer">
          <ShieldCheck size={13} />{' '}
          {previewEnabled() ? 'Xem thử · Dữ liệu mẫu' : 'Bệnh viện Minh An'}
        </footer>
      </div>
    </Page>
  );
}
