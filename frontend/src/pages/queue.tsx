import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Clock3, Info, RefreshCw, Ticket } from 'lucide-react';
import { useApiQuery } from '../lib/queries';
import type { Appointment, Queue as QueueData } from '../lib/types';
import { dayRange, todayKey } from '../lib/format';
import { Badge, Empty, Screen, State } from '../components/ui';
export function Queue() {
  const [params] = useSearchParams();
  const [room, setRoom] = useState(params.get('room') || '');
  const [draft, setDraft] = useState(params.get('room') || '');
  const [date, setDate] = useState(todayKey());
  const range = dayRange(date);
  const appointments = useApiQuery<Appointment[]>(
    ['appointments', 'queue', date],
    `/appointments?${new URLSearchParams(range)}&limit=100`,
  );
  const rooms = [...new Set(appointments.data?.data.map((a) => a.schedule.room) || [])];
  const query = useApiQuery<QueueData>(
    ['queue', date, room],
    `/queue?${new URLSearchParams({ date, room })}`,
    { enabled: !!room, interval: room ? 15000 : undefined },
  );
  return (
    <Screen title="Số thứ tự khám" subtitle="Theo dõi lượt khám theo ngày và phòng">
      <section className="card form-stack">
        <label className="field">
          Ngày khám
          <input
            type="date"
            value={date}
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value);
            }}
          />
        </label>
        {rooms.length > 0 && (
          <label className="field">
            Phòng trong lịch khám của bạn
            <select
              value={rooms.includes(room) ? room : ''}
              onChange={(e) => {
                setRoom(e.target.value);
                setDraft(e.target.value);
              }}
            >
              <option value="">Chọn phòng khám</option>
              {rooms.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
        )}
        <form
          className="queue-room-form"
          onSubmit={(e) => {
            e.preventDefault();
            setRoom(draft.trim());
          }}
        >
          <label className="field">
            Mã phòng khám
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={40}
              required
              placeholder="Nhập mã trên phiếu tiếp đón"
            />
          </label>
          <button className="small-action" type="submit">
            Xem số
          </button>
        </form>
      </section>
      <State
        loading={appointments.isPending}
        error={appointments.error}
        retry={appointments.refetch}
      >
        {!room && (
          <Empty
            title="Chọn phòng để xem số"
            description="Bạn có thể chọn phòng trong lịch khám hoặc nhập mã phòng do bệnh viện cung cấp."
          />
        )}
      </State>
      {room && (
        <State loading={query.isPending} error={query.error} retry={query.refetch}>
          <section className="queue-current">
            <div>
              <span className="live-indicator" />
              ĐANG GỌI · {room}
            </div>
            <strong>
              {query.data?.data.current
                ? String(query.data.data.current.number).padStart(3, '0')
                : '—'}
            </strong>
            <p>
              {query.data?.data.current
                ? 'Vui lòng theo dõi hướng dẫn tại phòng khám'
                : 'Chưa có số đang được gọi'}
            </p>
          </section>
          <div className="section-heading">
            <h2>Số thứ tự của bạn</h2>
            <button
              className="text-link"
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
            >
              <RefreshCw size={14} className={query.isFetching ? 'spin' : ''} />
              Làm mới
            </button>
          </div>
          {query.data?.data.tickets.length ? (
            query.data.data.tickets.map((ticket) => (
              <article className="card my-ticket" key={ticket.id}>
                <Ticket size={30} />
                <div>
                  <span>Số của bạn</span>
                  <strong>{String(ticket.number).padStart(3, '0')}</strong>
                </div>
                <Badge status={ticket.status} />
              </article>
            ))
          ) : (
            <Empty
              title="Bạn chưa được cấp số"
              description="Khi đến bệnh viện, vui lòng liên hệ quầy tiếp đón để nhận số khám."
            />
          )}
          <div className="queue-waiting">
            <Clock3 size={17} />
            {query.data?.data.waiting ?? 0} lượt đang chờ tại phòng {room}
          </div>
          <p className="page-footnote">
            Tự cập nhật mỗi 15 giây khi màn hình đang mở. Số chờ không phải thời gian chờ dự kiến.
          </p>
        </State>
      )}
      <div className="info-note">
        <Info size={19} />
        <p>
          Số khám được nhân viên cấp trong ngày cho lịch đã xác nhận. Đặt lịch online chưa đồng
          nghĩa đã được cấp số.
        </p>
      </div>
    </Screen>
  );
}
