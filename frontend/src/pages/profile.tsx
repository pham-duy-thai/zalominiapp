import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ChevronRight,
  FileHeart,
  Info,
  CircleHelp,
  LogOut,
  Pencil,
  ShieldCheck,
  Star,
  UserRound,
  Wallet,
} from 'lucide-react';
import { Button } from 'zmp-ui';
import { api, post } from '../lib/api';
import { useSession } from '../lib/session';
import { previewEnabled } from '../lib/preview-mode';
import type { Patient } from '../lib/types';
import { dateText, todayKey } from '../lib/format';
import { Confirm, InlineError, Screen, useToast } from '../components/ui';
export function Profile() {
  const { session, logout } = useSession();
  const [confirm, setConfirm] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();
  const mutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      navigate('/', { replace: true });
      toast('Bạn đã đăng xuất.');
    },
    onError: () => {
      navigate('/', { replace: true });
      toast(
        'Đã xóa phiên trên thiết bị. Nếu mất mạng, phiên trên máy chủ có thể còn hiệu lực đến khi hết hạn.',
      );
    },
  });
  const p = session!.patient!;
  return (
    <Screen title="Cá nhân" back={false}>
      <section className="profile-card">
        <span className="profile-avatar">
          <UserRound size={36} />
        </span>
        <h2>{p.fullName}</h2>
        <span className="patient-code">Mã bệnh nhân · {p.code}</span>
        <Link to="/profile/edit" className="pill-link">
          <Pencil size={15} />
          Chỉnh sửa hồ sơ
        </Link>
      </section>
      <section className="card profile-details">
        <h2>Thông tin cá nhân</h2>
        <dl>
          <div>
            <dt>Ngày sinh</dt>
            <dd>{dateText(p.dateOfBirth)}</dd>
          </div>
          <div>
            <dt>Giới tính</dt>
            <dd>{{ MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' }[p.gender]}</dd>
          </div>
          <div>
            <dt>Số điện thoại</dt>
            <dd>{p.phone || 'Chưa cập nhật'}</dd>
          </div>
          <div>
            <dt>Địa chỉ</dt>
            <dd>{p.address || 'Chưa cập nhật'}</dd>
          </div>
          <div>
            <dt>Tài khoản</dt>
            <dd>
              {previewEnabled() ? 'Tài khoản mẫu · Chưa xác thực Zalo' : 'Đã xác thực bằng Zalo'}
            </dd>
          </div>
        </dl>
      </section>
      <div className="card menu-list">
        {[
          { to: '/feedback', label: 'Đánh giá hài lòng', icon: Star },
          { to: '/records', label: 'Hồ sơ sức khỏe', icon: FileHeart },
          { to: '/invoices', label: 'Hóa đơn viện phí', icon: Wallet },
          { to: '/profiles', label: 'Chọn / liên kết hồ sơ', icon: UserRound },
          { to: '/hospital', label: 'Thông tin bệnh viện', icon: Info },
          { to: '/help', label: 'Hướng dẫn & hỗ trợ', icon: CircleHelp },
        ].map(({ to, label, icon: Icon }) => (
          <Link key={to} to={to}>
            <Icon size={20} />
            <span>{label}</span>
            <ChevronRight size={18} />
          </Link>
        ))}
      </div>
      <Button type="danger" variant="secondary" fullWidth onClick={() => setConfirm(true)}>
        <LogOut size={18} />
        Đăng xuất
      </Button>
      <p className="page-footnote">
        <ShieldCheck size={14} />{' '}
        {previewEnabled()
          ? 'Xem thử · Dữ liệu mẫu'
          : 'Thông tin hồ sơ được bảo vệ theo tài khoản của bạn'}
      </p>
      <Confirm
        title="Đăng xuất tài khoản?"
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => mutation.mutate()}
        pending={mutation.isPending}
        confirmText="Đăng xuất"
      >
        <p>Thông tin phiên sẽ được xóa khỏi ứng dụng. Bạn có thể đăng nhập lại khi cần.</p>
      </Confirm>
    </Screen>
  );
}
export function EditProfile() {
  const { session, updatePatient } = useSession();
  const p = session!.patient!;
  const [fullName, setName] = useState(p.fullName);
  const [dateOfBirth, setBirth] = useState(p.dateOfBirth.slice(0, 10));
  const [gender, setGender] = useState(p.gender);
  const [phone, setPhone] = useState(p.phone || '');
  const [address, setAddress] = useState(p.address || '');
  const navigate = useNavigate();
  const toast = useToast();
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: () =>
      api.request<Patient>('/patients/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          dateOfBirth,
          gender,
          phone: phone.trim() || null,
          address: address.trim() || null,
        }),
      }),
    onSuccess: (response) => {
      updatePatient(response.data);
      client.setQueryData(['patient'], response);
      toast('Đã cập nhật hồ sơ của bạn.');
      navigate('/profile', { replace: true });
    },
  });
  return (
    <Screen title="Chỉnh sửa hồ sơ">
      <form
        className="card form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!mutation.isPending) mutation.mutate();
        }}
      >
        <label className="field">
          Họ và tên
          <input
            value={fullName}
            onChange={(e) => setName(e.target.value)}
            required
            minLength={2}
            maxLength={120}
            autoComplete="name"
          />
        </label>
        <label className="field">
          Ngày sinh
          <input
            type="date"
            value={dateOfBirth}
            max={todayKey()}
            onChange={(e) => setBirth(e.target.value)}
            required
          />
        </label>
        <label className="field">
          Giới tính
          <select value={gender} onChange={(e) => setGender(e.target.value as Patient['gender'])}>
            <option value="MALE">Nam</option>
            <option value="FEMALE">Nữ</option>
            <option value="OTHER">Khác</option>
          </select>
        </label>
        <label className="field">
          Số điện thoại
          <input
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            pattern="\+?[0-9]{8,15}"
            maxLength={16}
            placeholder="Nhập số điện thoại"
          />
        </label>
        <label className="field">
          Địa chỉ
          <textarea
            autoComplete="street-address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            rows={3}
            maxLength={255}
            placeholder="Nhập địa chỉ liên hệ"
          />
        </label>
        <InlineError error={mutation.error} />
        <Button
          htmlType="submit"
          fullWidth
          size="large"
          loading={mutation.isPending}
          disabled={mutation.isPending}
        >
          Lưu thay đổi
        </Button>
      </form>
    </Screen>
  );
}
