import { Button } from 'zmp-ui';
import { ShieldCheck } from 'lucide-react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { HospitalArt, InlineError, Screen } from '../components/ui';
import { useSession } from '../lib/session';
import { openPreview, previewAvailable } from '../lib/preview-mode';
export function Login() {
  const { session, authenticating, authError, authenticate } = useSession();
  const location = useLocation();
  if (session) return <Navigate to="/profiles" state={location.state} replace />;
  return (
    <Screen title="Kết nối tài khoản Zalo">
      <div className="login-intro">
        <HospitalArt />
        <div className="eyebrow">CHĂM SÓC SỨC KHỎE CÙNG MINH AN</div>
        <h2>Tiếp tục bằng Zalo</h2>
        <p>
          Không cần tạo mật khẩu mới.
          <br />
          Chọn hồ sơ bệnh nhân sau khi xác thực.
        </p>
      </div>
      <div className="card form-stack">
        {previewAvailable() && (
          <Button fullWidth variant="secondary" onClick={() => openPreview(true)}>
            Xem thử giao diện · Dữ liệu mẫu
          </Button>
        )}
        <Link to="/" className="guest-entry-link">
          Tiếp tục không đăng nhập
        </Link>
        <InlineError error={authError} />
        <Button
          fullWidth
          size="large"
          loading={authenticating}
          disabled={authenticating}
          onClick={() => void authenticate()}
        >
          {authenticating ? 'Đang xác thực với Zalo…' : 'Tiếp tục với Zalo'}
        </Button>
        <p className="privacy-note">
          <ShieldCheck size={17} />
          Tài khoản Zalo được xác minh tại máy chủ. Hồ sơ bệnh nhân chỉ xuất hiện sau khi được bệnh
          viện liên kết.
        </p>
      </div>
      <div className="info-note">
        <ShieldCheck size={19} />
        <p>Mở Mini App trong Zalo trên điện thoại để đặt lịch và tra cứu hồ sơ cá nhân.</p>
      </div>
      <Link to="/chat" className="page-footnote">
        Trò chuyện với trợ lý bệnh viện
      </Link>
    </Screen>
  );
}
