import { useState } from 'react';
import { adminApi } from './api';
import { errorMessage } from '../lib/api';
type Column = {
  schemaName: string;
  objectName: string;
  objectType: string;
  columnName: string;
  dataType: string;
  nullable: string;
};
export function ErpPanel({
  status,
}: {
  status?: { enabled: boolean; patientViewConfigured: boolean; mode: string };
}) {
  const [columns, setColumns] = useState<Column[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  async function inspect() {
    setBusy(true);
    setError('');
    try {
      const r = await adminApi.request<Column[]>('/admin/erp/schema');
      setColumns(r.data);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel">
      <div style={{ padding: 24 }}>
        <h2>Kết nối dữ liệu ERP bệnh viện</h2>
        <p>
          Backend đọc ERP bằng kết nối SQL Server riêng. Tài khoản Zalo, liên kết hồ sơ, thông báo
          và đánh giá tiếp tục thuộc database Mini App.
        </p>
        <dl>
          <div>
            <dt>Kết nối</dt>
            <dd>{status?.enabled ? 'Đã bật cấu hình · chưa xác nhận kết nối' : 'Chưa bật'}</dd>
          </div>
          <div>
            <dt>Chế độ</dt>
            <dd>Chỉ đọc dữ liệu</dd>
          </div>
          <div>
            <dt>Ánh xạ bệnh nhân</dt>
            <dd>
              {status?.patientViewConfigured
                ? 'Đã khai báo view · cần kiểm chứng'
                : 'Chưa cấu hình view và cột'}
            </dd>
          </div>
        </dl>
        <p>
          Cấu hình ERP_DATABASE_URL và tài khoản chỉ đọc tại máy chủ. Không nhập mật khẩu database
          vào trình duyệt.
        </p>
        <button className="primary" disabled={!status?.enabled || busy} onClick={inspect}>
          {busy ? 'Đang kiểm tra…' : 'Kiểm tra kết nối & xem cấu trúc'}
        </button>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {columns && (
          <>
            <p role="status">
              Đã đọc {columns.length} cột được tài khoản ERP cho phép xem. Chỉ hiển thị cấu trúc,
              không lấy dữ liệu trong bảng.
            </p>
            <label>
              Lọc tên bảng/cột
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Ví dụ: patient, benhnhan…"
              />
            </label>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {['Schema', 'Bảng / view', 'Loại', 'Cột', 'Kiểu', 'Cho phép NULL'].map((t) => (
                      <th key={t}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {columns
                    .filter((c) =>
                      `${c.schemaName} ${c.objectName} ${c.columnName}`
                        .toLowerCase()
                        .includes(search.toLowerCase()),
                    )
                    .map((c, i) => (
                      <tr key={i}>
                        <td>{c.schemaName}</td>
                        <td>{c.objectName}</td>
                        <td>{c.objectType}</td>
                        <td>{c.columnName}</td>
                        <td>{c.dataType}</td>
                        <td>{c.nullable}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
