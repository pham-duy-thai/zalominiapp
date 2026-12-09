import React, { useEffect, useState } from 'react';
import {
  Activity,
  LayoutDashboard,
  Users,
  CalendarDays,
  Stethoscope,
  HeartPulse,
  FlaskConical,
  Wallet,
  Star,
  Bell,
  Settings,
  Shield,
  LogOut,
  RefreshCw,
  Plus,
  Search,
  Menu,
} from 'lucide-react';
import { adminApi } from './api';
import { ErpPanel } from './erp-panel';
import { errorMessage, post } from '../lib/api';
import type { Tokens, User } from '../lib/types';
import './styles.css';

type Row = Record<string, any>;
type Field = {
  key: string;
  label: string;
  type?: string;
  options?: string[];
  optional?: boolean;
  value?: string;
};
type Section = {
  id: string;
  title: string;
  icon: typeof Users;
  path: string;
  columns: [string, string][];
  admin?: boolean;
  fields?: Field[];
};
const sections: Section[] = [
  {
    id: 'erp',
    title: 'Kết nối ERP',
    icon: Settings,
    path: '/admin/erp/status',
    admin: true,
    columns: [],
  },
  {
    id: 'erp-patients',
    title: 'Bệnh nhân từ ERP',
    icon: Users,
    path: '/admin/erp/patients',
    admin: true,
    columns: [
      ['externalId', 'ID ERP'],
      ['code', 'Mã bệnh nhân'],
      ['fullName', 'Tên bệnh nhân'],
    ],
  },
  {
    id: 'queue',
    title: 'Điều phối số thứ tự',
    icon: Activity,
    path: '/admin/queue',
    columns: [
      ['number', 'Số thứ tự'],
      ['appointment.patient.fullName', 'Bệnh nhân'],
      ['status', 'Trạng thái'],
    ],
  },
  {
    id: 'overview',
    title: 'Tổng quan',
    icon: LayoutDashboard,
    path: '/admin/overview',
    columns: [],
  },
  {
    id: 'patients',
    title: 'Bệnh nhân & liên kết Zalo',
    icon: Users,
    path: '/patients',
    columns: [
      ['code', 'Mã bệnh nhân'],
      ['fullName', 'Họ và tên'],
      ['dateOfBirth', 'Ngày sinh'],
      ['phone', 'Điện thoại'],
    ],
    fields: [
      { key: 'code', label: 'Mã bệnh nhân' },
      { key: 'fullName', label: 'Họ và tên' },
      { key: 'dateOfBirth', label: 'Ngày sinh', type: 'date' },
      { key: 'gender', label: 'Giới tính', options: ['MALE', 'FEMALE', 'OTHER'] },
      { key: 'phone', label: 'Điện thoại', optional: true },
      { key: 'address', label: 'Địa chỉ', optional: true },
    ],
  },
  {
    id: 'appointments',
    title: 'Lịch hẹn khám',
    icon: CalendarDays,
    path: '/admin/appointments',
    columns: [
      ['id', 'Mã lịch hẹn'],
      ['patient.fullName', 'Bệnh nhân'],
      ['startsAt', 'Thời gian'],
      ['schedule.doctor.fullName', 'Bác sĩ'],
      ['schedule.room', 'Phòng'],
      ['status', 'Trạng thái'],
    ],
  },
  {
    id: 'doctors',
    title: 'Bác sĩ & lịch làm việc',
    icon: Stethoscope,
    path: '/doctors',
    columns: [
      ['fullName', 'Bác sĩ'],
      ['specialty.name', 'Chuyên khoa'],
      ['biography', 'Giới thiệu'],
    ],
    admin: false,
    fields: [
      { key: 'fullName', label: 'Tên bác sĩ' },
      { key: 'specialtyId', label: 'Chuyên khoa', type: 'specialty' },
      { key: 'biography', label: 'Giới thiệu', optional: true },
    ],
  },
  {
    id: 'specialties',
    title: 'Chuyên khoa',
    icon: HeartPulse,
    path: '/specialties',
    columns: [
      ['name', 'Chuyên khoa'],
      ['description', 'Mô tả'],
    ],
    fields: [
      { key: 'name', label: 'Tên chuyên khoa' },
      { key: 'description', label: 'Mô tả', optional: true },
    ],
  },
  {
    id: 'schedules',
    title: 'Lịch làm việc',
    icon: CalendarDays,
    path: '/admin/schedules',
    columns: [
      ['doctor.fullName', 'Bác sĩ'],
      ['startsAt', 'Bắt đầu'],
      ['endsAt', 'Kết thúc'],
      ['room', 'Phòng'],
      ['capacity', 'Số lượt/khung'],
      ['slotMinutes', 'Phút/lượt'],
      ['active', 'Hoạt động'],
    ],
  },
  {
    id: 'records',
    title: 'Hồ sơ khám',
    icon: HeartPulse,
    path: '/admin/records',
    columns: [
      ['patient.fullName', 'Bệnh nhân'],
      ['visitedAt', 'Ngày khám'],
      ['diagnosis', 'Chẩn đoán'],
      ['published', 'Công bố'],
    ],
    fields: [
      { key: 'appointmentId', label: 'ID lịch hẹn' },
      { key: 'diagnosis', label: 'Chẩn đoán' },
      { key: 'treatment', label: 'Điều trị' },
    ],
  },
  {
    id: 'results',
    title: 'Kết quả xét nghiệm',
    icon: FlaskConical,
    path: '/admin/results',
    columns: [
      ['record.patient.fullName', 'Bệnh nhân'],
      ['labTest.name', 'Xét nghiệm'],
      ['value', 'Kết quả'],
      ['publishedAt', 'Ngày công bố'],
    ],
    fields: [
      { key: 'recordId', label: 'ID hồ sơ khám' },
      { key: 'labTestId', label: 'ID danh mục xét nghiệm' },
      { key: 'value', label: 'Kết quả' },
    ],
  },
  {
    id: 'invoices',
    title: 'Viện phí',
    icon: Wallet,
    path: '/admin/invoices',
    columns: [
      ['code', 'Hóa đơn'],
      ['patient.fullName', 'Bệnh nhân'],
      ['total', 'Tổng tiền'],
      ['status', 'Trạng thái'],
      ['createdAt', 'Ngày tạo'],
    ],
    fields: [
      { key: 'patientId', label: 'Bệnh nhân', type: 'patient' },
      { key: 'description', label: 'Nội dung thu' },
      { key: 'quantity', label: 'Số lượng', type: 'number', value: '1' },
      { key: 'unitPrice', label: 'Đơn giá', type: 'number' },
    ],
  },
  {
    id: 'feedback',
    title: 'Báo cáo hài lòng',
    icon: Star,
    path: '/admin/feedback',
    columns: [
      ['patient.fullName', 'Tên bệnh nhân'],
      ['patient.code', 'Mã bệnh nhân'],
      ['createdAt', 'Ngày đánh giá'],
      ['rating', 'Mức độ hài lòng'],
      ['comment', 'Góp ý'],
    ],
  },
  {
    id: 'notifications',
    title: 'Thông báo Mini App',
    icon: Bell,
    path: '/admin/notifications',
    columns: [
      ['title', 'Tiêu đề'],
      ['body', 'Nội dung'],
      ['createdAt', 'Ngày gửi'],
      ['readAt', 'Ngày đọc'],
    ],
    fields: [
      { key: 'patientId', label: 'Bệnh nhân nhận thông báo', type: 'patient' },
      { key: 'title', label: 'Tiêu đề' },
      { key: 'body', label: 'Nội dung' },
    ],
  },
  {
    id: 'users',
    title: 'Tài khoản & phân quyền',
    icon: Shield,
    path: '/users',
    admin: true,
    columns: [
      ['email', 'Email'],
      ['role', 'Vai trò'],
      ['active', 'Hoạt động'],
      ['createdAt', 'Ngày tạo'],
    ],
    fields: [
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'password', label: 'Mật khẩu (ít nhất 12 ký tự)', type: 'password' },
      { key: 'role', label: 'Vai trò', options: ['STAFF', 'ADMIN', 'DOCTOR', 'PATIENT'] },
    ],
  },
  {
    id: 'audit',
    title: 'Nhật ký thao tác',
    icon: Activity,
    path: '/users/audit-logs',
    admin: true,
    columns: [
      ['createdAt', 'Thời gian'],
      ['userId', 'Tài khoản'],
      ['action', 'Thao tác'],
      ['entityId', 'Đối tượng'],
    ],
  },
  {
    id: 'settings',
    title: 'Thông tin bệnh viện',
    icon: Settings,
    path: '/hospital',
    admin: true,
    columns: [],
    fields: [
      { key: 'name', label: 'Tên bệnh viện' },
      { key: 'address', label: 'Địa chỉ' },
      { key: 'phone', label: 'Điện thoại' },
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'workingHours', label: 'Giờ làm việc' },
      { key: 'serviceInfo', label: 'Thông tin dịch vụ', type: 'textarea', optional: true },
      { key: 'pricingInfo', label: 'Bảng giá công khai', type: 'textarea', optional: true },
    ],
  },
];
const labels: Record<string, string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
  UNPAID: 'Chưa thanh toán',
  PAID: 'Đã thanh toán',
  VOID: 'Đã vô hiệu',
  ADMIN: 'Quản trị viên',
  STAFF: 'Nhân viên',
  PATIENT: 'Bệnh nhân',
  DOCTOR: 'Bác sĩ',
  MALE: 'Nam',
  FEMALE: 'Nữ',
  OTHER: 'Khác',
};
function value(row: Row, key: string): any {
  return key.split('.').reduce((v, k) => v?.[k], row);
}
function display(v: any, key: string): string {
  if (v == null || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Có' : 'Chưa';
  if (key === 'rating')
    return `${v}/5 · ${v >= 4 ? 'Hài lòng' : v === 3 ? 'Bình thường' : 'Không hài lòng'}`;
  if (key === 'total') return Number(v).toLocaleString('vi-VN') + ' ₫';
  if (/At$|startsAt|dateOfBirth/.test(key))
    return new Date(v).toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      ...(key === 'dateOfBirth'
        ? { dateStyle: 'short' }
        : { dateStyle: 'short', timeStyle: 'short' }),
    });
  return labels[String(v)] || String(v);
}
export function AdminApp() {
  const [user, setUser] = useState<User | null>(null);
  const [loginError, setLoginError] = useState('');
  const [logging, setLogging] = useState(false);
  const [current, setCurrent] = useState('overview');
  const [page, setPage] = useState(1);
  const [queue, setQueue] = useState({
    date: new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10),
    room: 'P101',
  });
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({ from: '', to: '', sentiment: '' });
  const [data, setData] = useState<Row[]>([]);
  const [summary, setSummary] = useState<Row>({});
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const [form, setForm] = useState<{
    title: string;
    path: string;
    method?: string;
    fields: Field[];
    initial?: Row;
    transform?: (r: Row) => Row;
  } | null>(null);
  const [choices, setChoices] = useState<Record<string, Row[]>>({});
  const [busy, setBusy] = useState(false);
  const [links, setLinks] = useState<{ patient: Row; rows: Row[] } | null>(null);
  const [invitation, setInvitation] = useState<Row | null>(null);
  const [mobile, setMobile] = useState(false);
  const section = sections.find((s) => s.id === current)!;
  useEffect(() => {
    adminApi.onExpired(() => {
      setUser(null);
      setLoginError('Phiên đã hết hạn. Vui lòng đăng nhập lại.');
    });
  }, []);
  useEffect(() => {
    if (!user) return;
    let live = true;
    setLoading(true);
    setError('');
    setData([]);
    setSummary({});
    const q = new URLSearchParams({
      ...(current === 'queue' ? queue : {}),
      page: String(page),
      limit: '20',
      ...(search ? { search } : {}),
      ...(current === 'feedback'
        ? Object.fromEntries(Object.entries(filters).filter(([, v]) => v))
        : {}),
    });
    adminApi
      .request<any>(`${section.path}?${q}`)
      .then((r: any) => {
        if (!live) return;
        if (current === 'overview') setSummary(r.data);
        else if (current === 'settings' || current === 'erp') setData([r.data]);
        else {
          setData(r.data);
          setTotal(r.meta?.total ?? r.data.length);
          setSummary(r.summary ?? {});
        }
      })
      .catch((e) => {
        if (live) setError(errorMessage(e));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [user, current, page, search, filters, queue, reload]);
  useEffect(() => {
    if (!form) return;
    let live = true;
    for (const type of ['patient', 'specialty'])
      if (form.fields.some((f) => f.type === type)) {
        adminApi
          .request<Row[]>(`/${type === 'patient' ? 'patients' : 'specialties'}?limit=100`)
          .then((r) => {
            if (live) setChoices((c) => ({ ...c, [type]: r.data }));
          })
          .catch((e) => {
            if (live) setError(errorMessage(e));
          });
      }
    return () => {
      live = false;
    };
  }, [form]);
  async function mutate(path: string, body?: Row, method = 'POST') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await adminApi.request<Row>(path, {
        method,
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      setReload((n) => n + 1);
      setNotice('Đã thực hiện thành công.');
      return r.data ?? {};
    } catch (e) {
      setError(errorMessage(e));
      return null;
    } finally {
      setBusy(false);
    }
  }
  function navigate(id: string) {
    setCurrent(id);
    setPage(1);
    setSearch('');
    setError('');
    setNotice('');
    setMobile(false);
    setLinks(null);
    setInvitation(null);
  }
  async function login(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLogging(true);
    setLoginError('');
    const f = new FormData(e.currentTarget);
    try {
      const t = await adminApi.publicRequest<Tokens>(
        '/auth/login',
        post({ email: f.get('email'), password: f.get('password') }),
      );
      adminApi.setTokens(t.data);
      const account = await adminApi.request<User>('/auth/me');
      if (!['ADMIN', 'STAFF'].includes(account.data.role)) {
        adminApi.setTokens(null);
        setLoginError('Chỉ quản trị viên và nhân viên được truy cập trang này.');
        return;
      }
      setUser(account.data);
    } catch (e) {
      adminApi.setTokens(null);
      setLoginError(errorMessage(e));
    } finally {
      setLogging(false);
    }
  }
  async function logout() {
    setBusy(true);
    try {
      await adminApi.request('/auth/logout', post());
    } catch {
    } finally {
      adminApi.setTokens(null);
      setUser(null);
      setData([]);
      setLinks(null);
      setInvitation(null);
      setForm(null);
      setBusy(false);
      navigate('overview');
    }
  }
  if (!user)
    return (
      <div className="login-shell">
        <div className="login-brand">
          <div className="brand-icon">
            <HeartPulse />
          </div>
          <span>
            MINH AN <small>MINI APP CONSOLE</small>
          </span>
        </div>
        <form className="login-card" onSubmit={login}>
          <span className="eyebrow">DÀNH CHO NHÂN VIÊN BỆNH VIỆN</span>
          <h1>Chào mừng trở lại</h1>
          <p>Đăng nhập để quản lý dịch vụ và chăm sóc khách hàng trên Zalo Mini App.</p>
          <label>
            Email
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label>
            Mật khẩu
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          {loginError && (
            <p role="alert" className="error">
              {loginError}
            </p>
          )}
          <button className="primary" disabled={logging}>
            {logging ? 'Đang đăng nhập…' : 'Đăng nhập quản trị'}
          </button>
          <small>Sử dụng tài khoản ADMIN hoặc STAFF do bệnh viện cấp.</small>
        </form>
        <footer>Minh An · Tận tâm vì sức khỏe bạn</footer>
      </div>
    );
  const canCreate =
    section.fields &&
    (user.role === 'ADMIN' || !['doctors', 'specialties', 'settings', 'users'].includes(current));
  function openCreate() {
    if (!section.fields) return;
    setError('');
    setForm({
      title: current === 'settings' ? 'Cập nhật thông tin bệnh viện' : `Thêm · ${section.title}`,
      path:
        ({ records: '/medical-records', results: '/lab-results', invoices: '/invoices' } as Row)[
          current
        ] || section.path,
      method: current === 'settings' ? 'PATCH' : 'POST',
      fields: section.fields,
      initial: current === 'settings' ? data[0] : {},
      transform:
        current === 'invoices'
          ? (r) => ({
              patientId: r.patientId,
              items: [
                {
                  description: r.description,
                  quantity: Number(r.quantity),
                  unitPrice: String(r.unitPrice),
                },
              ],
            })
          : current === 'settings'
            ? (r) => ({
                ...r,
                serviceInfo: r.serviceInfo?.trim() || null,
                pricingInfo: r.pricingInfo?.trim() || null,
              })
            : undefined,
    });
  }
  return (
    <div className="admin-shell">
      <aside className={mobile ? 'sidebar open' : 'sidebar'}>
        <div className="brand">
          <div className="brand-icon">
            <HeartPulse />
          </div>
          <div>
            <b>MINH AN</b>
            <small>Mini App Console</small>
          </div>
        </div>
        <div className="nav-label">KHÔNG GIAN QUẢN TRỊ</div>
        <nav>
          {sections
            .filter((s) => !s.admin || user.role === 'ADMIN')
            .map((s) => (
              <button
                key={s.id}
                className={current === s.id ? 'active' : ''}
                onClick={() => navigate(s.id)}
              >
                <s.icon size={18} />
                {s.title}
              </button>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="live-dot" /> Zalo Mini App · Minh An
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <button className="mobile-menu" aria-label="Mở menu" onClick={() => setMobile(!mobile)}>
            <Menu />
          </button>
          <span>
            Quản trị <span className="crumb">/ {section.title}</span>
          </span>
          <div className="account">
            <span className="avatar">{user.email?.slice(0, 1).toUpperCase()}</span>
            <span>
              <b>{user.email}</b>
              <small>{labels[user.role]}</small>
            </span>
            <button
              disabled={busy}
              onClick={() => {
                setError('');
                setForm({
                  title: 'Đổi mật khẩu',
                  path: '/auth/change-password',
                  fields: [
                    { key: 'currentPassword', label: 'Mật khẩu hiện tại', type: 'password' },
                    {
                      key: 'newPassword',
                      label: 'Mật khẩu mới (ít nhất 12 ký tự)',
                      type: 'password',
                    },
                  ],
                });
              }}
            >
              Đổi mật khẩu
            </button>
            <button title="Đăng xuất" aria-label="Đăng xuất" disabled={busy} onClick={logout}>
              <LogOut size={18} />
            </button>
          </div>
        </header>
        <main>
          <div className="page-heading">
            <div>
              <span className="eyebrow">ZALO MINI APP / MINH AN</span>
              <h1>{section.title}</h1>
              <p>Quản lý dịch vụ, kết nối và chăm sóc khách hàng.</p>
            </div>
            <div className="actions">
              <button onClick={() => setReload((n) => n + 1)} disabled={loading}>
                <RefreshCw size={16} />
                Làm mới
              </button>
              {canCreate && (
                <button className="primary" onClick={openCreate}>
                  <Plus size={16} />
                  {current === 'settings' ? 'Chỉnh sửa' : 'Thêm mới'}
                </button>
              )}
            </div>
          </div>
          {error && (
            <div role="alert" className="error">
              {error}
              <button onClick={() => setReload((n) => n + 1)}>Thử lại</button>
            </div>
          )}
          {notice && (
            <div role="status" className="success">
              {notice}
            </div>
          )}
          {current === 'overview' ? (
            <>
              <div className="stats">
                {[
                  ['patients', 'Bệnh nhân đang hoạt động'],
                  ['pending', 'Lịch hẹn chờ xác nhận'],
                  ['unpaid', 'Hóa đơn chưa thanh toán'],
                  ['feedback', 'Đánh giá đã nhận'],
                ].map(([k, label]) => (
                  <div className="stat" key={k}>
                    <span>{label}</span>
                    <strong>{loading ? '…' : (summary[k]?.toLocaleString('vi-VN') ?? '—')}</strong>
                    <small>Dữ liệu từ hệ thống Mini App</small>
                  </div>
                ))}
              </div>
              <section className="panel welcome">
                <div>
                  <span className="eyebrow">ĐỒNG HÀNH CÙNG KHÁCH HÀNG</span>
                  <h2>Mỗi kết nối, một trải nghiệm tốt hơn.</h2>
                  <p>
                    Theo dõi lịch hẹn, liên kết hồ sơ và tiếp nhận góp ý trong một không gian quản
                    trị.
                  </p>
                  <button className="primary" onClick={() => navigate('appointments')}>
                    Quản lý lịch hẹn →
                  </button>
                </div>
                <HeartPulse size={110} />
              </section>
              <h2>Truy cập nhanh</h2>
              <div className="quick-grid">
                {sections
                  .filter((s) =>
                    ['patients', 'feedback', 'notifications', 'doctors'].includes(s.id),
                  )
                  .map((s) => (
                    <button key={s.id} onClick={() => navigate(s.id)}>
                      <s.icon />
                      <b>{s.title}</b>
                      <span>Mở quản lý →</span>
                    </button>
                  ))}
              </div>
            </>
          ) : current === 'erp' ? (
            <ErpPanel key={reload} status={data[0] as any} />
          ) : current === 'settings' ? (
            <section className="panel">
              <h2>Thông tin hiển thị trên Mini App</h2>
              {loading ? (
                <p role="status">Đang tải…</p>
              ) : (
                data[0] && (
                  <dl>
                    {section.fields?.map((f) => (
                      <div key={f.key}>
                        <dt>{f.label}</dt>
                        <dd>{data[0][f.key]}</dd>
                      </div>
                    ))}
                  </dl>
                )
              )}
            </section>
          ) : (
            <>
              {current === 'feedback' && (
                <div className="stats feedback-stats">
                  {[
                    ['satisfied', 'Hài lòng · 4–5 sao'],
                    ['neutral', 'Bình thường · 3 sao'],
                    ['unsatisfied', 'Không hài lòng · 1–2 sao'],
                  ].map(([k, label]) => (
                    <button
                      key={k}
                      className={`stat ${k}`}
                      onClick={() => {
                        setFilters((f) => ({ ...f, sentiment: f.sentiment === k ? '' : k }));
                        setPage(1);
                      }}
                    >
                      <span>{label}</span>
                      <strong>{loading ? '…' : (summary[k] ?? '—')}</strong>
                    </button>
                  ))}
                </div>
              )}
              <section className="panel">
                <div className="toolbar">
                  {current === 'queue' && (
                    <div className="filters">
                      <label>
                        Ngày
                        <input
                          type="date"
                          required
                          value={queue.date}
                          onChange={(e) => {
                            if (e.target.value) {
                              setQueue((q) => ({ ...q, date: e.target.value }));
                              setPage(1);
                            }
                          }}
                        />
                      </label>
                      <label>
                        Phòng
                        <input
                          value={queue.room}
                          maxLength={40}
                          onChange={(e) => {
                            setQueue((q) => ({ ...q, room: e.target.value }));
                            setPage(1);
                          }}
                        />
                      </label>
                    </div>
                  )}
                  <form
                    className="search"
                    onSubmit={(e) => {
                      e.preventDefault();
                      setSearch(String(new FormData(e.currentTarget).get('search') || ''));
                      setPage(1);
                    }}
                  >
                    <Search size={17} />
                    <input
                      key={current}
                      name="search"
                      placeholder={current === 'feedback' ? 'Tìm tên bệnh nhân…' : 'Tìm kiếm…'}
                      maxLength={120}
                    />
                    <button type="submit">Tìm</button>
                  </form>
                  {current === 'feedback' && (
                    <div className="filters">
                      <label>
                        Từ ngày
                        <input
                          type="date"
                          value={filters.from}
                          onChange={(e) => {
                            setFilters((f) => ({ ...f, from: e.target.value }));
                            setPage(1);
                          }}
                        />
                      </label>
                      <label>
                        Đến ngày
                        <input
                          type="date"
                          min={filters.from}
                          value={filters.to}
                          onChange={(e) => {
                            setFilters((f) => ({ ...f, to: e.target.value }));
                            setPage(1);
                          }}
                        />
                      </label>
                      <select
                        aria-label="Mức độ hài lòng"
                        value={filters.sentiment}
                        onChange={(e) => {
                          setFilters((f) => ({ ...f, sentiment: e.target.value }));
                          setPage(1);
                        }}
                      >
                        <option value="">Tất cả mức độ</option>
                        <option value="satisfied">Hài lòng</option>
                        <option value="neutral">Bình thường</option>
                        <option value="unsatisfied">Không hài lòng</option>
                      </select>
                    </div>
                  )}
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>STT</th>
                        {section.columns.map(([k, l]) => (
                          <th key={k}>{l}</th>
                        ))}
                        <th>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? (
                        <tr>
                          <td colSpan={section.columns.length + 2} role="status">
                            Đang tải dữ liệu…
                          </td>
                        </tr>
                      ) : data.length === 0 ? (
                        <tr>
                          <td className="empty" colSpan={section.columns.length + 2}>
                            {error ? 'Không tải được dữ liệu.' : 'Chưa có dữ liệu phù hợp.'}
                          </td>
                        </tr>
                      ) : (
                        data.map((row, i) => (
                          <tr key={row.id || row.externalId}>
                            <td>{(page - 1) * 20 + i + 1}</td>
                            {section.columns.map(([k]) => (
                              <td key={k}>
                                {['status', 'role', 'rating', 'active', 'published'].includes(k) ? (
                                  <span className={`badge ${value(row, k)}`}>
                                    {display(value(row, k), k)}
                                  </span>
                                ) : (
                                  <span title={display(value(row, k), k)}>
                                    {display(value(row, k), k)}
                                  </span>
                                )}
                              </td>
                            ))}
                            <td>
                              <div className="row-actions">
                                {current === 'queue' && (
                                  <>
                                    {(
                                      {
                                        WAITING: ['CALLED', 'CANCELLED'],
                                        CALLED: ['SERVING', 'CANCELLED'],
                                        SERVING: ['COMPLETED'],
                                      } as Row
                                    )[row.status]?.map((status: string) => (
                                      <button
                                        key={status}
                                        disabled={busy}
                                        onClick={() =>
                                          void mutate(
                                            `/queue/${row.id}/status`,
                                            { status },
                                            'PATCH',
                                          )
                                        }
                                      >
                                        {
                                          (
                                            {
                                              CALLED: 'Gọi số',
                                              SERVING: 'Bắt đầu phục vụ',
                                              COMPLETED: 'Hoàn tất',
                                              CANCELLED: 'Hủy số',
                                            } as Row
                                          )[status]
                                        }
                                      </button>
                                    ))}
                                  </>
                                )}
                                {current === 'patients' && (
                                  <>
                                    <button
                                      disabled={busy}
                                      onClick={async () => {
                                        const r = await adminApi
                                          .request<Row[]>(`/patient-links/patients/${row.id}`)
                                          .catch((e) => {
                                            setError(errorMessage(e));
                                            return null;
                                          });
                                        if (r) setLinks({ patient: row, rows: r.data });
                                      }}
                                    >
                                      Liên kết
                                    </button>
                                    <button
                                      onClick={() =>
                                        setForm({
                                          title: `Cấp mã liên kết · ${row.fullName}`,
                                          path: '/patient-links/invitations',
                                          fields: [
                                            {
                                              key: 'relationship',
                                              label: 'Quan hệ (sau khi xác minh danh tính)',
                                              options: ['SELF', 'GUARDIAN'],
                                            },
                                            {
                                              key: 'expiresInMinutes',
                                              label: 'Hiệu lực (phút, tối đa 60)',
                                              type: 'number',
                                              value: '15',
                                            },
                                          ],
                                          transform: (r) => ({
                                            ...r,
                                            patientId: row.id,
                                            expiresInMinutes: Number(r.expiresInMinutes),
                                          }),
                                        })
                                      }
                                    >
                                      Cấp mã
                                    </button>
                                  </>
                                )}
                                {current === 'appointments' && (
                                  <>
                                    {row.status === 'PENDING' && (
                                      <button
                                        disabled={busy}
                                        onClick={() =>
                                          void mutate(
                                            `/appointments/${row.id}/status`,
                                            { status: 'CONFIRMED' },
                                            'PATCH',
                                          )
                                        }
                                      >
                                        Xác nhận
                                      </button>
                                    )}
                                    {['PENDING', 'CONFIRMED'].includes(row.status) && (
                                      <button
                                        disabled={busy}
                                        onClick={() => {
                                          if (window.confirm('Hủy lịch hẹn này?'))
                                            void mutate(`/appointments/${row.id}/cancel`);
                                        }}
                                      >
                                        Hủy
                                      </button>
                                    )}
                                    {row.status === 'CONFIRMED' && (
                                      <button
                                        disabled={busy}
                                        onClick={async () => {
                                          const r = await mutate('/queue', {
                                            appointmentId: row.id,
                                          });
                                          if (r) setNotice(`Đã cấp số thứ tự: ${r.number}`);
                                        }}
                                      >
                                        Cấp số
                                      </button>
                                    )}
                                  </>
                                )}
                                {current === 'doctors' && (
                                  <button
                                    onClick={() =>
                                      setForm({
                                        title: `Thêm lịch · ${row.fullName}`,
                                        path: `/doctors/${row.id}/schedules`,
                                        fields: [
                                          {
                                            key: 'startsAt',
                                            label: 'Bắt đầu',
                                            type: 'datetime-local',
                                          },
                                          {
                                            key: 'endsAt',
                                            label: 'Kết thúc',
                                            type: 'datetime-local',
                                          },
                                          {
                                            key: 'room',
                                            label: 'Phòng (chữ/số, gạch dưới hoặc gạch ngang)',
                                          },
                                          {
                                            key: 'slotMinutes',
                                            label: 'Phút mỗi lượt',
                                            type: 'number',
                                            value: '30',
                                          },
                                          {
                                            key: 'capacity',
                                            label: 'Số lượt mỗi khung giờ',
                                            type: 'number',
                                            value: '1',
                                          },
                                        ],
                                        transform: (r) => ({
                                          ...r,
                                          startsAt: new Date(r.startsAt).toISOString(),
                                          endsAt: new Date(r.endsAt).toISOString(),
                                          slotMinutes: Number(r.slotMinutes),
                                          capacity: Number(r.capacity),
                                        }),
                                      })
                                    }
                                  >
                                    Thêm lịch
                                  </button>
                                )}
                                {((current === 'records' && !row.published) ||
                                  (current === 'results' && !row.publishedAt)) && (
                                  <button
                                    disabled={busy}
                                    onClick={() => {
                                      if (
                                        window.confirm(
                                          'Công bố dữ liệu để khách hàng có thể xem trên Mini App?',
                                        )
                                      )
                                        void mutate(
                                          `${current === 'records' ? '/medical-records' : '/lab-results'}/${row.id}/publish`,
                                        );
                                    }}
                                  >
                                    Công bố
                                  </button>
                                )}
                                {current === 'users' && row.id !== user.id && (
                                  <button
                                    disabled={busy}
                                    onClick={() => {
                                      if (
                                        window.confirm(
                                          `${row.active ? 'Khóa' : 'Mở khóa'} tài khoản ${row.email}?`,
                                        )
                                      )
                                        void mutate(
                                          `/users/${row.id}`,
                                          { active: !row.active },
                                          'PATCH',
                                        );
                                    }}
                                  >
                                    {row.active ? 'Khóa' : 'Mở khóa'}
                                  </button>
                                )}
                                {[
                                  'feedback',
                                  'notifications',
                                  'audit',
                                  'invoices',
                                  'specialties',
                                ].includes(current) && '—'}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="pagination">
                  <span>Tổng {total.toLocaleString('vi-VN')} bản ghi</span>
                  <div>
                    <button disabled={page === 1 || loading} onClick={() => setPage((p) => p - 1)}>
                      ← Trước
                    </button>
                    <span>Trang {page}</span>
                    <button
                      disabled={page * 20 >= total || loading}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Sau →
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}
          <footer className="page-footer">
            Minh An · Quản trị Zalo Mini App{' '}
            <span>Dữ liệu được bảo vệ bằng phân quyền hệ thống</span>
          </footer>
        </main>
      </div>
      {form && (
        <div className="modal-backdrop">
          <section className="modal" role="dialog" aria-modal="true" aria-label={form.title}>
            <h2>{form.title}</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const raw = Object.fromEntries(new FormData(e.currentTarget));
                const body = form.transform
                  ? form.transform(raw)
                  : Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== ''));
                const r = await mutate(form.path, body, form.method);
                if (r) {
                  if (form.path === '/auth/change-password') {
                    adminApi.setTokens(null);
                    setUser(null);
                    setLoginError('Đã đổi mật khẩu. Vui lòng đăng nhập lại.');
                    navigate('overview');
                  }
                  if (form.path === '/patient-links/invitations') setInvitation(r);
                  if (form.path === '/admin/notifications')
                    setNotice(`Đã gửi thông báo trong Mini App đến ${r.recipients} tài khoản.`);
                  setForm(null);
                }
              }}
            >
              {form.fields.map((f) => (
                <label key={f.key}>
                  {f.label}
                  {f.type === 'patient' || f.type === 'specialty' ? (
                    <>
                      <input
                        type="search"
                        placeholder="Tìm theo tên hoặc mã (tối đa 100 kết quả)"
                        aria-label={`Tìm ${f.label}`}
                        onChange={async (e) => {
                          try {
                            const r = await adminApi.request<Row[]>(
                              `/${f.type === 'patient' ? 'patients' : 'specialties'}?limit=100&search=${encodeURIComponent(e.target.value)}`,
                            );
                            setChoices((c) => ({ ...c, [f.type!]: r.data }));
                          } catch (e) {
                            setError(errorMessage(e));
                          }
                        }}
                      />
                      <select name={f.key} required>
                        <option value="">Chọn…</option>
                        {choices[f.type]?.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.fullName || r.name} {r.code ? `· ${r.code}` : ''}
                          </option>
                        ))}
                      </select>
                    </>
                  ) : f.options ? (
                    <select name={f.key} required defaultValue={form.initial?.[f.key]}>
                      {f.options.map((v) => (
                        <option key={v} value={v}>
                          {labels[v] ||
                            ({ SELF: 'Bản thân', GUARDIAN: 'Người giám hộ' } as Row)[v] ||
                            v}
                        </option>
                      ))}
                    </select>
                  ) : f.type === 'textarea' ? (
                    <textarea
                      name={f.key}
                      rows={4}
                      maxLength={3000}
                      defaultValue={form.initial?.[f.key] ?? f.value}
                    />
                  ) : (
                    <input
                      name={f.key}
                      type={f.type || 'text'}
                      required={!f.optional}
                      defaultValue={form.initial?.[f.key] ?? f.value}
                      min={f.type === 'number' ? 0 : undefined}
                      minLength={
                        f.type === 'password' ? (f.key === 'currentPassword' ? 1 : 12) : undefined
                      }
                      autoComplete={
                        f.type === 'password'
                          ? f.key === 'currentPassword'
                            ? 'current-password'
                            : 'new-password'
                          : undefined
                      }
                    />
                  )}
                </label>
              ))}
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <div className="actions">
                <button type="button" disabled={busy} onClick={() => setForm(null)}>
                  Đóng
                </button>
                <button className="primary" disabled={busy}>
                  {busy ? 'Đang lưu…' : 'Lưu'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {links && (
        <div className="modal-backdrop">
          <section className="modal" role="dialog" aria-modal="true" aria-label="Liên kết hồ sơ">
            <h2>Liên kết · {links.patient.fullName}</h2>
            {links.rows.length === 0 ? (
              <p>Chưa có liên kết.</p>
            ) : (
              links.rows.map((l) => (
                <div className="link-row" key={l.id}>
                  <span>
                    {l.userId}
                    <small>
                      {l.relationship} · {l.revokedAt ? 'Đã thu hồi' : 'Đang hoạt động'}
                    </small>
                  </span>
                  {!l.revokedAt && (
                    <button
                      disabled={busy}
                      onClick={async () => {
                        if (window.confirm('Thu hồi quyền truy cập hồ sơ này?')) {
                          const r = await mutate(`/patient-links/${l.id}`, undefined, 'DELETE');
                          if (r) setLinks(null);
                        }
                      }}
                    >
                      Thu hồi
                    </button>
                  )}
                </div>
              ))
            )}
            <button onClick={() => setLinks(null)}>Đóng</button>
          </section>
        </div>
      )}
      {invitation && (
        <div className="modal-backdrop">
          <section className="modal" role="dialog" aria-modal="true" aria-label="Mã liên kết">
            <h2>Mã liên kết dùng một lần</h2>
            <p>Chỉ giao mã cho người đã được xác minh danh tính hoặc quyền đại diện.</p>
            <code className="link-code">{invitation.linkCode}</code>
            <p>Hết hạn: {display(invitation.expiresAt, 'expiresAt')}</p>
            <button onClick={() => setInvitation(null)}>Đã ghi nhận</button>
          </section>
        </div>
      )}
    </div>
  );
}
