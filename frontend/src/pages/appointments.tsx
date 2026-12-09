import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CalendarPlus2,
  CalendarDays,
  Clock3,
  MapPin,
  Stethoscope,
  Ticket,
  CheckCircle2,
} from 'lucide-react';
import { Button } from 'zmp-ui';
import { api, post } from '../lib/api';
import { useApiQuery } from '../lib/queries';
import type { Appointment } from '../lib/types';
import { cleanName, dateText, timeText } from '../lib/format';
import {
  Badge,
  Confirm,
  Empty,
  InlineError,
  Pager,
  Screen,
  State,
  useToast,
} from '../components/ui';

export function Appointments() {
  const location = useLocation();
  const [view, setView] = useState('upcoming');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Appointment | null>(null);
  const client = useQueryClient();
  const toast = useToast();
  const query = useApiQuery<Appointment[]>(
    ['appointments', view, page],
    `/appointments?view=${view}&page=${page}&limit=10&order=${view === 'upcoming' ? 'asc' : 'desc'}`,
  );
  const cancel = useMutation({
    mutationFn: (id: string) => api.request(`/appointments/${id}/cancel`, post()),
    onSuccess: async () => {
      setSelected(null);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['appointments'] }),
        client.invalidateQueries({ queryKey: ['notifications'] }),
        client.invalidateQueries({ queryKey: ['slots'] }),
      ]);
      toast('Đã hủy lịch khám.');
    },
  });
  return (
    <Screen
      title="Lịch khám của tôi"
      subtitle="Theo dõi những lần hẹn chăm sóc sức khỏe"
      back={false}
      action={
        <Link to="/booking" className="icon-button" aria-label="Đặt lịch khám mới">
          <CalendarPlus2 size={23} />
        </Link>
      }
    >
      {location.state?.booked && (
        <div className="success-panel" role="status">
          <CheckCircle2 size={26} />
          <div>
            <strong>Đã gửi yêu cầu đặt lịch</strong>
            <p>Theo dõi trạng thái bên dưới. Bệnh viện sẽ xác nhận lịch khám của bạn.</p>
          </div>
        </div>
      )}
      <div className="segmented-control">
        {[
          ['upcoming', 'Sắp tới'],
          ['history', 'Đã qua'],
          ['cancelled', 'Đã hủy'],
        ].map(([key, label]) => (
          <button
            key={key}
            aria-pressed={view === key}
            className={view === key ? 'active' : ''}
            onClick={() => {
              setView(key);
              setPage(1);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <State loading={query.isPending} error={query.error} retry={query.refetch}>
        {query.data?.data.length ? (
          <div className="list-stack">
            {query.data.data.map((a) => (
              <article className="card appointment-card" key={a.id}>
                <div className="card-topline">
                  <span className="small-label">LỊCH KHÁM</span>
                  <Badge status={a.status} />
                </div>
                <h2>
                  <Stethoscope size={20} />
                  {cleanName(a.schedule.doctor?.fullName || 'Bác sĩ khám')}
                </h2>
                <div className="detail-lines">
                  <p>
                    <CalendarDays size={17} />
                    {dateText(a.startsAt)}
                  </p>
                  <p>
                    <Clock3 size={17} />
                    {timeText(a.startsAt)}
                    <span className="divider-dot">·</span>
                    <MapPin size={16} />
                    {a.schedule.room}
                  </p>
                  {a.reason && <p className="appointment-reason">{a.reason}</p>}
                </div>
                {['PENDING', 'CONFIRMED'].includes(a.status) &&
                  new Date(a.startsAt) > new Date() && (
                    <div className="card-actions">
                      <Button
                        variant="tertiary"
                        type="danger"
                        size="small"
                        onClick={() => {
                          setSelected(a);
                          cancel.reset();
                        }}
                      >
                        Hủy lịch
                      </Button>
                      <Link
                        to={`/queue?room=${encodeURIComponent(a.schedule.room)}`}
                        className="text-link"
                      >
                        <Ticket size={16} />
                        Số thứ tự
                      </Link>
                    </div>
                  )}
              </article>
            ))}
          </div>
        ) : (
          <Empty
            title="Chưa có lịch khám"
            description={
              view === 'upcoming'
                ? 'Chọn bác sĩ và thời gian phù hợp cho lần thăm khám tiếp theo.'
                : 'Các lịch khám của bạn sẽ được hiển thị tại đây.'
            }
          >
            {view === 'upcoming' && (
              <Link to="/booking" className="pill-link">
                Đặt lịch khám
              </Link>
            )}
          </Empty>
        )}
        <Pager page={page} total={query.data?.meta?.total || 0} onChange={setPage} />
      </State>
      <Confirm
        title="Bạn muốn hủy lịch khám?"
        open={!!selected}
        onClose={() => setSelected(null)}
        onConfirm={() => selected && cancel.mutate(selected.id)}
        pending={cancel.isPending}
        confirmText="Hủy lịch khám"
        danger
      >
        <p>
          Lịch {selected && `${timeText(selected.startsAt)}, ${dateText(selected.startsAt)}`} sẽ
          được hủy. Bạn có thể đặt lại vào thời gian khác.
        </p>
        <InlineError error={cancel.error} />
      </Confirm>
    </Screen>
  );
}
