import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Inbox,
  LoaderCircle,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Button, Modal, Page } from 'zmp-ui';
import { useNavigate, useLocation } from 'react-router-dom';
import { errorMessage } from '../lib/api';
import { statusText } from '../lib/format';

export function Screen({
  title,
  subtitle,
  children,
  back = true,
  action,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  back?: boolean;
  action?: ReactNode;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <Page className="screen" name={title}>
      <header className="screen-header">
        {back && (
          <button
            className="icon-button"
            aria-label="Quay lại"
            onClick={() =>
              window.history.state?.idx > 0
                ? navigate(-1)
                : navigate(location.pathname.startsWith('/profiles') ? '/profiles' : '/', {
                    replace: true,
                  })
            }
          >
            <ArrowLeft size={22} />
          </button>
        )}
        <div className="screen-title">
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </header>
      <div className="screen-body">{children}</div>
    </Page>
  );
}
export function State({
  loading,
  error,
  retry,
  children,
}: {
  loading: boolean;
  error: unknown;
  retry: () => unknown;
  children: ReactNode;
}) {
  if (loading)
    return (
      <div className="loading-state" role="status">
        <LoaderCircle className="spin" size={26} />
        <span>Đang tải thông tin…</span>
        <div className="skeleton-stack" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      </div>
    );
  if (error)
    return (
      <div className="state-card" role="alert">
        <AlertCircle size={30} />
        <h3>Chưa tải được dữ liệu</h3>
        <p>{errorMessage(error)}</p>
        <Button variant="secondary" size="small" onClick={() => void retry()}>
          Thử lại
        </Button>
      </div>
    );
  return <>{children}</>;
}
export function Empty({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="state-card">
      <div className="empty-icon">
        <Inbox size={30} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {children}
    </div>
  );
}
export function Badge({ status }: { status: string }) {
  return (
    <span className={`badge badge-${status.toLowerCase()}`}>{statusText[status] || status}</span>
  );
}
export function IconTile({ icon: Icon, color = 'teal' }: { icon: LucideIcon; color?: string }) {
  return (
    <span className={`icon-tile ${color}`}>
      <Icon size={24} strokeWidth={1.8} />
    </span>
  );
}
export function Pager({
  page,
  total,
  limit = 10,
  onChange,
}: {
  page: number;
  total: number;
  limit?: number;
  onChange: (page: number) => void;
}) {
  if (total <= limit) return null;
  return (
    <div className="pager">
      <button
        className="icon-button"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label="Trang trước"
      >
        <ChevronLeft size={20} />
      </button>
      <span>
        Trang {page} / {Math.ceil(total / limit)}
      </span>
      <button
        className="icon-button"
        disabled={page * limit >= total}
        onClick={() => onChange(page + 1)}
        aria-label="Trang sau"
      >
        <ChevronRight size={20} />
      </button>
    </div>
  );
}
export function Confirm({
  title,
  children,
  open,
  onClose,
  onConfirm,
  pending,
  confirmText = 'Xác nhận',
  danger = false,
}: {
  title: string;
  children: ReactNode;
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  pending: boolean;
  confirmText?: string;
  danger?: boolean;
}) {
  return (
    <Modal
      title={title}
      visible={open}
      onClose={() => !pending && onClose()}
      maskClosable={!pending}
      unmountOnClose
      actions={[
        { text: 'Quay lại', disabled: pending, onClick: onClose },
        {
          text: pending ? 'Đang xử lý…' : confirmText,
          highLight: !danger,
          danger,
          disabled: pending,
          onClick: onConfirm,
        },
      ]}
    >
      <div className="confirm-content">{children}</div>
    </Modal>
  );
}
export function InlineError({ error }: { error: unknown }) {
  return error ? (
    <div className="inline-error" role="alert">
      <AlertCircle size={18} />
      <span>{errorMessage(error)}</span>
    </div>
  ) : null;
}
const ToastContext = createContext<(message: string) => void>(() => undefined);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 4500);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <ToastContext.Provider value={setMessage}>
      {children}
      {message && (
        <div className="toast" role="status">
          <CheckCircle2 size={20} />
          <span>{message}</span>
          <button onClick={() => setMessage('')} aria-label="Đóng thông báo">
            <X size={18} />
          </button>
        </div>
      )}
    </ToastContext.Provider>
  );
}
export const useToast = () => useContext(ToastContext);

export function HospitalArt() {
  return (
    <svg className="hospital-art" viewBox="0 0 220 210" fill="none" aria-hidden="true">
      <circle cx="125" cy="110" r="82" fill="#d9f2eb" />
      <circle cx="192" cy="52" r="9" fill="#c2e7d9" />
      <circle cx="42" cy="61" r="6" fill="#c2e7d9" />
      <path d="M26 180H205" stroke="#9bcfc0" strokeWidth="2" strokeLinecap="round" />
      <rect
        x="80"
        y="60"
        width="94"
        height="120"
        rx="8"
        fill="white"
        stroke="#88c6b5"
        strokeWidth="2"
      />
      <rect
        x="48"
        y="106"
        width="43"
        height="74"
        rx="6"
        fill="#f1faf6"
        stroke="#88c6b5"
        strokeWidth="2"
      />
      <path d="M114 60V45H139V60" fill="white" />
      <rect x="112" y="35" width="30" height="32" rx="8" fill="#087f72" />
      <path d="M127 43V59M119 51H135" stroke="white" strokeWidth="4" strokeLinecap="round" />
      <path
        d="M94 85H105M120 85H131M146 85H157M94 106H105M120 106H131M146 106H157M58 122H69M58 141H69"
        stroke="#b6ded2"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path
        d="M114 180V146C114 138 120 133 127 133C134 133 140 138 140 146V180"
        fill="#d9f2eb"
        stroke="#88c6b5"
        strokeWidth="2"
      />
      <path d="M127 138V180" stroke="#88c6b5" strokeWidth="2" />
      <path d="M181 180V143" stroke="#7cb6a0" strokeWidth="3" />
      <ellipse cx="181" cy="132" rx="13" ry="21" fill="#75baa1" />
      <path d="M34 180V161" stroke="#7cb6a0" strokeWidth="3" />
      <ellipse cx="34" cy="153" rx="10" ry="15" fill="#91cbb4" />
      <rect x="154" y="157" width="39" height="23" rx="5" fill="#087f72" />
      <path d="M170 163V175M164 169H176" stroke="white" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
