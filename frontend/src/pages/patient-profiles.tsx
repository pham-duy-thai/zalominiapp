import { useState, useEffect, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useIsMutating, useMutation } from '@tanstack/react-query';
import { Check, ChevronRight, Link2, Plus, QrCode, ShieldCheck, UserRound } from 'lucide-react';
import { scanQRCode } from 'zmp-sdk/apis';
import { Button } from 'zmp-ui';
import { api, post, ApiError } from '../lib/api';
import { useSession } from '../lib/session';
import { dateText } from '../lib/format';
import { previewEnabled } from '../lib/preview-mode';
import { Empty, InlineError, Screen, useToast } from '../components/ui';
export function PatientProfiles() {
  const { session, selectPatient, refreshPatients } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const busy = useIsMutating();
  const [error, setError] = useState<unknown>(null);
  const [choosing, setChoosing] = useState('');
  useEffect(() => {
    void refreshPatients().catch(setError);
  }, []);
  async function choose(id: string) {
    setError(null);
    setChoosing(id);
    try {
      await selectPatient(id);
      const next = location.state?.from;
      navigate(
        typeof next === 'string' &&
          next.startsWith('/') &&
          !next.startsWith('//') &&
          !next.startsWith('/profiles')
          ? next
          : '/',
        { replace: true },
      );
    } catch (e) {
      setError(e);
    } finally {
      setChoosing('');
    }
  }
  return (
    <Screen title="Chọn hồ sơ bệnh nhân" subtitle="Bạn muốn chăm sóc sức khỏe cho ai?" back={false}>
      <section className="profile-welcome">
        <div className="profile-welcome-icon">
          <UserRound size={30} />
        </div>
        <div>
          <span>GIA ĐÌNH CỦA BẠN</span>
          <h2>Một nơi chăm sóc cả nhà</h2>
          <p>Chọn hồ sơ để xem thông tin và đặt lịch khám.</p>
        </div>
      </section>
      <div className="info-note">
        <ShieldCheck size={20} />
        <p>
          Mỗi thao tác sẽ sử dụng hồ sơ được chọn. Bạn có thể đổi hồ sơ bất cứ lúc nào sau khi hoàn
          tất thao tác hiện tại.
        </p>
      </div>
      <InlineError error={error} />
      {session!.patients.length ? (
        <div className="list-stack">
          {session!.patients.map((p) => (
            <button
              className={`card linked-profile ${session!.patient?.id === p.id ? 'selected' : ''}`}
              key={p.id}
              disabled={!!choosing || busy > 0}
              aria-busy={choosing === p.id}
              aria-pressed={session!.patient?.id === p.id}
              onClick={() => void choose(p.id)}
            >
              <span className="patient-avatar">
                <UserRound size={24} />
              </span>
              <div>
                <strong>{p.fullName}</strong>
                <p>
                  {p.code} · {dateText(p.dateOfBirth)}
                </p>
                <small>
                  {p.relationship === 'GUARDIAN' ? 'Hồ sơ người thân' : 'Hồ sơ cá nhân'}
                </small>
              </div>
              {choosing === p.id ? (
                <span>Đang chọn…</span>
              ) : session!.patient?.id === p.id ? (
                <Check size={20} />
              ) : (
                <ChevronRight size={20} />
              )}
            </button>
          ))}
        </div>
      ) : (
        <Empty
          title="Bạn chưa có hồ sơ liên kết"
          description="Liên hệ quầy tiếp đón để được xác minh và nhận mã liên kết hồ sơ."
        />
      )}
      <Link to="/profiles/link" className="profile-add">
        <Plus size={19} />
        Liên kết hồ sơ bệnh nhân
      </Link>
      <p className="page-footnote">
        <ShieldCheck size={14} /> Thông tin sức khỏe chỉ hiển thị với tài khoản được cấp quyền.
      </p>
    </Screen>
  );
}
export function LinkPatientProfile() {
  const [code, setCode] = useState('');
  const [scanError, setScanError] = useState<unknown>(null);
  const [scanning, setScanning] = useState(false);
  const { refreshPatients } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const mutation = useMutation({
    mutationFn: () => api.request('/patient-links', post({ linkCode: code.trim() })),
    onSuccess: async () => {
      await refreshPatients();
      toast('Đã liên kết hồ sơ. Vui lòng chọn hồ sơ để tiếp tục.');
      navigate('/profiles', { replace: true });
    },
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!mutation.isPending) mutation.mutate();
  }
  async function scan() {
    setScanning(true);
    setScanError(null);
    try {
      const result = await scanQRCode();
      if (!/^MA-[A-Za-z0-9_-]{43}$/.test(result.content))
        throw new ApiError('LINK_CODE_INVALID', 422);
      setCode(result.content);
    } catch (error) {
      setScanError(error instanceof ApiError ? error : new ApiError('QR_UNAVAILABLE', 503));
    } finally {
      setScanning(false);
    }
  }
  return (
    <Screen title="Liên kết hồ sơ">
      <div className="info-note">
        <ShieldCheck size={20} />
        <p>
          Nhân viên bệnh viện sẽ kiểm tra danh tính hoặc quyền đại diện và cấp mã liên kết một lần
          cho bạn.
        </p>
      </div>
      <form className="card form-stack" onSubmit={submit}>
        {previewEnabled() && (
          <div className="info-note">
            <p>Thử liên kết thêm một hồ sơ người thân bằng mã mẫu.</p>
            <Button variant="secondary" onClick={() => setCode(`MA-${'m'.repeat(43)}`)}>
              Điền mã mẫu
            </Button>
          </div>
        )}
        <Button
          variant="secondary"
          fullWidth
          disabled={previewEnabled() || scanning || mutation.isPending}
          loading={scanning}
          onClick={() => void scan()}
        >
          <QrCode size={19} />
          Quét QR liên kết
        </Button>
        <InlineError error={scanError} />
        <label className="field">
          Mã liên kết do bệnh viện cấp
          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
            maxLength={46}
            minLength={46}
            rows={3}
            placeholder="Dán mã MA-… từ phiếu/mã QR của bệnh viện"
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        <InlineError error={mutation.error} />
        <Button
          htmlType="submit"
          fullWidth
          loading={mutation.isPending}
          disabled={mutation.isPending}
        >
          <Link2 size={18} />
          Liên kết hồ sơ
        </Button>
        <p className="privacy-note">
          Mã có hạn sử dụng và chỉ dùng cho một tài khoản. Không chia sẻ mã cho người khác.
        </p>
      </form>
      <p className="page-footnote">
        Nếu chưa có mã hoặc mã hết hạn, vui lòng liên hệ quầy tiếp đón bệnh viện.
      </p>
    </Screen>
  );
}
