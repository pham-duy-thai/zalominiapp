import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CalendarDays, ChevronRight, FileHeart, FlaskConical, Stethoscope } from 'lucide-react';
import { useApiQuery } from '../lib/queries';
import type { LabResult, RecordItem } from '../lib/types';
import { cleanName, dateText } from '../lib/format';
import { Empty, IconTile, Pager, Screen, State } from '../components/ui';

export function Records() {
  const [page, setPage] = useState(1);
  const query = useApiQuery<RecordItem[]>(
    ['records', page],
    `/medical-records?page=${page}&limit=10`,
  );
  return (
    <Screen title="Hồ sơ sức khỏe" subtitle="Lưu giữ từng lần thăm khám của bạn" back={false}>
      <Link to="/results" className="shortcut-banner">
        <IconTile icon={FlaskConical} color="purple" />
        <div>
          <strong>Kết quả xét nghiệm</strong>
          <p>Xem kết quả đã được công bố</p>
        </div>
        <ChevronRight size={20} />
      </Link>
      <div className="section-heading">
        <h2>Lịch sử thăm khám</h2>
        <span>{query.data?.meta?.total ?? '—'} lần khám</span>
      </div>
      <State loading={query.isPending} error={query.error} retry={query.refetch}>
        {query.data?.data.length ? (
          <div className="list-stack">
            {query.data.data.map((record) => (
              <Link className="card record-card" key={record.id} to={`/records/${record.id}`}>
                <div className="record-card-head">
                  <IconTile icon={FileHeart} />
                  <div>
                    <h3>{cleanName(record.doctor?.fullName || 'Hồ sơ khám bệnh')}</h3>
                    <p>
                      <CalendarDays size={13} />
                      {dateText(record.visitedAt)}
                    </p>
                  </div>
                  <ChevronRight size={20} />
                </div>
                <p className="record-summary">{record.diagnosis}</p>
                <span className="small-label">Xem chi tiết lần khám</span>
              </Link>
            ))}
          </div>
        ) : (
          <Empty
            title="Chưa có hồ sơ khám"
            description="Hồ sơ sẽ xuất hiện sau khi bác sĩ hoàn tất và công bố thông tin."
          />
        )}
        <Pager page={page} total={query.data?.meta?.total || 0} onChange={setPage} />
      </State>
      <p className="page-footnote">
        Chỉ hiển thị thông tin được bệnh viện công bố cho tài khoản của bạn.
      </p>
    </Screen>
  );
}
export function RecordDetail() {
  const { id } = useParams();
  const query = useApiQuery<RecordItem>(['record', id], `/medical-records/${id}`);
  return (
    <Screen title="Chi tiết lần khám">
      <State loading={query.isPending} error={query.error} retry={query.refetch}>
        {query.data && (
          <>
            <div className="card visit-heading">
              <IconTile icon={FileHeart} />
              <h2>Thông tin thăm khám</h2>
              <p>
                <CalendarDays size={17} />
                {dateText(query.data.data.visitedAt)}
              </p>
              <p>
                <Stethoscope size={17} />
                {cleanName(query.data.data.doctor?.fullName || 'Bác sĩ điều trị')}
              </p>
            </div>
            <section className="card clinical-section">
              <h2>Chẩn đoán</h2>
              <p>{query.data.data.diagnosis}</p>
            </section>
            <section className="card clinical-section">
              <h2>Điều trị & hướng dẫn</h2>
              <p>{query.data.data.treatment}</p>
            </section>
            <Link to={`/results?recordId=${id}`} className="shortcut-banner">
              <IconTile icon={FlaskConical} color="purple" />
              <div>
                <strong>Xét nghiệm của lần khám</strong>
                <p>Xem kết quả đã được công bố</p>
              </div>
              <ChevronRight size={20} />
            </Link>
          </>
        )}
      </State>
      <p className="page-footnote">
        Khi cần giải thích kết quả hoặc hướng dẫn điều trị, vui lòng liên hệ bác sĩ.
      </p>
    </Screen>
  );
}
export function Results() {
  const [params] = useSearchParams();
  const recordId = params.get('recordId');
  const [page, setPage] = useState(1);
  const query = useApiQuery<LabResult[]>(
    ['results', recordId, page],
    `/lab-results?limit=10&page=${page}${recordId ? `&recordId=${encodeURIComponent(recordId)}` : ''}`,
  );
  return (
    <Screen title="Kết quả xét nghiệm" subtitle="Kết quả đã được bệnh viện công bố">
      <div className="info-note">
        <FlaskConical size={20} />
        <p>
          Chỉ hiển thị kết quả đã công bố của hồ sơ đang chọn. Vui lòng trao đổi với bác sĩ để được
          giải thích kết quả.
        </p>
      </div>
      <State loading={query.isPending} error={query.error} retry={query.refetch}>
        {query.data?.data.length ? (
          <div className="list-stack">
            {query.data.data.map((result) => (
              <article className="card lab-card" key={result.id}>
                <div className="card-topline">
                  <span className="published-label">Đã công bố</span>
                  <span className="muted small">{dateText(result.publishedAt)}</span>
                </div>
                <h2>{cleanName(result.labTest.name)}</h2>
                <div className="lab-value">
                  <strong>{result.value}</strong>
                  {result.labTest.unit && <span>{result.labTest.unit}</span>}
                </div>
                {result.labTest.referenceRange && (
                  <p className="reference-range">Tham chiếu: {result.labTest.referenceRange}</p>
                )}
                <Link className="text-link" to={`/records/${result.recordId}`}>
                  Xem lần khám <ChevronRight size={16} />
                </Link>
              </article>
            ))}
          </div>
        ) : (
          <Empty
            title="Chưa có kết quả xét nghiệm"
            description="Bạn có thể quay lại sau khi bệnh viện công bố kết quả."
          />
        )}
        <Pager page={page} total={query.data?.meta?.total || 0} onChange={setPage} />
      </State>
    </Screen>
  );
}
