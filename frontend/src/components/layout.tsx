import { useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, CalendarDays, HeartPulse, House, UserRound } from 'lucide-react';
import { BottomNavigation } from 'zmp-ui';
import { useIsMutating } from '@tanstack/react-query';
import { useSession } from '../lib/session';
import { previewEnabled, openPreview } from '../lib/preview-mode';

const items = [
  { path: '/', label: 'Trang chủ', icon: House },
  { path: '/appointments', label: 'Lịch khám', icon: CalendarDays },
  { path: '/records', label: 'Hồ sơ', icon: HeartPulse },
  { path: '/notifications', label: 'Thông báo', icon: Bell },
  { path: '/profile', label: 'Cá nhân', icon: UserRound },
];
export function Layout() {
  const { session } = useSession();
  const busy = useIsMutating();
  const location = useLocation();
  const navigate = useNavigate();
  const active =
    items.find((item) =>
      item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path),
    )?.path || (location.pathname.startsWith('/results') ? '/records' : '');
  useEffect(() => {
    document.querySelector('.zaui-page')?.scrollTo({ top: 0 });
  }, [location.pathname]);
  return (
    <div className="mini-app-shell">
      {previewEnabled() && (
        <div className="preview-banner">
          <span>XEM THỬ · Dữ liệu mẫu, không phát sinh giao dịch thật</span>
          <button onClick={() => window.location.reload()}>Làm mới</button>
          <button onClick={() => openPreview(false)}>Thoát</button>
        </div>
      )}
      {session?.patient && !location.pathname.startsWith('/profiles') && (
        <button
          className="active-profile-bar"
          disabled={busy > 0}
          onClick={() => navigate('/profiles')}
        >
          <UserRound size={16} />
          <span>
            Hồ sơ: <strong>{session.patient.fullName}</strong>
          </span>
          <span>Đổi hồ sơ</span>
        </button>
      )}
      <div className="app-content">
        <Outlet />
      </div>
      <BottomNavigation
        className="app-bottom-nav"
        activeKey={active}
        onChange={(key) => navigate(key)}
      >
        {items.map(({ path, label, icon: Icon }) => (
          <BottomNavigation.Item
            key={path}
            itemKey={path}
            label={label}
            icon={<Icon size={22} strokeWidth={active === path ? 2.3 : 1.7} />}
          />
        ))}
      </BottomNavigation>
    </div>
  );
}
export function FeatureLink({
  to,
  children,
  className = '',
}: {
  to: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <NavLink className={className} to={to}>
      {children}
    </NavLink>
  );
}
