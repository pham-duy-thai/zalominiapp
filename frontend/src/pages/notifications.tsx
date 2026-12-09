import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, CalendarCheck2, Check, CheckCheck } from 'lucide-react';
import { api } from '../lib/api';
import { useApiQuery } from '../lib/queries';
import type { Notice } from '../lib/types';
import { dateText, timeText } from '../lib/format';
import { Empty, IconTile, InlineError, Pager, Screen, State } from '../components/ui';
const titles: Record<string, string> = {
  'Appointment created': 'Đã gửi yêu cầu đặt lịch',
  'Appointment cancelled': 'Lịch khám đã được hủy',
};
export function Notifications() {
  const [page, setPage] = useState(1);
  const client = useQueryClient();
  const query = useApiQuery<Notice[]>(
    ['notifications', page],
    `/notifications?limit=10&page=${page}`,
  );
  const mark = useMutation({
    mutationFn: (id: string) => api.request(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }),
  });
  return (
    <Screen title="Thông báo" subtitle="Cập nhật từ bệnh viện dành cho bạn" back={false}>
      <div className="list-summary">
        <Bell size={18} />
        <span>Cập nhật lịch khám và thông tin từ bệnh viện</span>
        <button
          className="text-link"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
        >
          Làm mới
        </button>
      </div>
      <InlineError error={mark.error} />
      <State loading={query.isPending} error={query.error} retry={query.refetch}>
        {query.data?.data.length ? (
          <div className="list-stack">
            {query.data.data.map((notice) => (
              <article
                className={`card notice-card ${notice.readAt ? '' : 'unread'}`}
                key={notice.id}
              >
                <IconTile
                  icon={notice.title.startsWith('Appointment') ? CalendarCheck2 : Bell}
                  color={notice.readAt ? 'gray' : 'teal'}
                />
                <div>
                  <div className="notice-title">
                    <h2>{titles[notice.title] || notice.title}</h2>
                    {!notice.readAt && <i />}
                  </div>
                  <p>
                    {notice.body === 'Please open your appointment list to view details.'
                      ? 'Bạn có thể xem thông tin chi tiết tại mục Lịch khám.'
                      : notice.body}
                  </p>
                  <div className="notice-footer">
                    <time>
                      {timeText(notice.createdAt)} · {dateText(notice.createdAt)}
                    </time>
                    {!notice.readAt ? (
                      <button
                        className="text-link"
                        disabled={mark.isPending}
                        onClick={() => mark.mutate(notice.id)}
                      >
                        <Check size={14} />
                        Đã đọc
                      </button>
                    ) : (
                      <span>
                        <CheckCheck size={14} />
                        Đã đọc
                      </span>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <Empty
            title="Chưa có thông báo"
            description="Các cập nhật về lịch hẹn của bạn sẽ được gửi đến đây."
          />
        )}
        <Pager page={page} total={query.data?.meta?.total || 0} onChange={setPage} />
      </State>
    </Screen>
  );
}
