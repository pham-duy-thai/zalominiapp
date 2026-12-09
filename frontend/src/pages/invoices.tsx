import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, CreditCard, Info, Receipt, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { Button } from 'zmp-ui';
import { api, post } from '../lib/api';
import { previewEnabled } from '../lib/preview-mode';
import { useApiQuery } from '../lib/queries';
import { dateText, money } from '../lib/format';
import type { Invoice } from '../lib/types';
import {
  Badge,
  Confirm,
  Empty,
  IconTile,
  InlineError,
  Pager,
  Screen,
  State,
  useToast,
} from '../components/ui';

const showSimulatedPayment = () =>
  import.meta.env.DEV && (previewEnabled() || import.meta.env.MODE === 'test');

export function Invoices() {
  const [page, setPage] = useState(1);
  const query = useApiQuery<Invoice[]>(['invoices', page], `/invoices?limit=10&page=${page}`);
  return (
    <Screen title="Viện phí" subtitle="Thông tin hóa đơn thăm khám">
      <div className="info-note">
        <Info size={20} />
        <p>
          {showSimulatedPayment()
            ? 'Đang dùng thanh toán mô phỏng. Không thu tiền thật và không yêu cầu thông tin thẻ.'
            : 'Vui lòng liên hệ quầy thu ngân để thanh toán viện phí.'}
        </p>
      </div>
      <State loading={query.isPending} error={query.error} retry={query.refetch}>
        {query.data?.data.length ? (
          <div className="list-stack">
            {query.data.data.map((invoice) => (
              <Link to={`/invoices/${invoice.id}`} className="card invoice-card" key={invoice.id}>
                <div className="card-topline">
                  <span className="small-label">{invoice.code}</span>
                  <Badge status={invoice.status} />
                </div>
                <div className="invoice-row">
                  <IconTile icon={Receipt} color="orange" />
                  <div>
                    <span>Ngày lập {dateText(invoice.createdAt)}</span>
                    <h2>{money(invoice.total)}</h2>
                  </div>
                  <ChevronRight size={20} />
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <Empty
            title="Chưa có hóa đơn"
            description="Hóa đơn do bệnh viện phát hành sẽ xuất hiện tại đây."
          />
        )}
        <Pager page={page} total={query.data?.meta?.total || 0} onChange={setPage} />
      </State>
    </Screen>
  );
}
export function InvoiceDetail() {
  const { id } = useParams();
  const [confirm, setConfirm] = useState(false);
  const key = useRef<string | null>(null);
  const client = useQueryClient();
  const toast = useToast();
  const query = useApiQuery<Invoice>(['invoice', id], `/invoices/${id}`);
  const payment = useMutation({
    mutationFn: () => {
      key.current ||= `mini-${crypto.randomUUID()}`;
      return api.request('/payments/mock', {
        ...post({ invoiceId: id }),
        headers: { 'Idempotency-Key': key.current },
      });
    },
    onSuccess: async () => {
      setConfirm(false);
      await Promise.all([
        client.invalidateQueries({ queryKey: ['invoices'] }),
        client.invalidateQueries({ queryKey: ['invoice', id] }),
      ]);
      toast('Thanh toán mô phỏng thành công. Không phát sinh tiền thật.');
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: ['invoice', id] });
    },
  });
  return (
    <Screen title="Chi tiết viện phí">
      <State loading={query.isPending} error={query.error} retry={query.refetch}>
        {query.data && (
          <>
            {query.data.data.status === 'PAID' && (
              <div className="success-panel">
                <CheckCircle2 size={26} />
                <div>
                  <strong>Hóa đơn đã thanh toán</strong>
                  <p>Xem chi tiết và lịch sử giao dịch bên dưới.</p>
                </div>
              </div>
            )}
            <section className="card invoice-total">
              <IconTile icon={Receipt} color="orange" />
              <span>HÓA ĐƠN {query.data.data.code}</span>
              <h2>{money(query.data.data.total)}</h2>
              <Badge status={query.data.data.status} />
              <p>Ngày lập {dateText(query.data.data.createdAt)}</p>
            </section>
            <section className="card invoice-items">
              <h2>Chi tiết dịch vụ</h2>
              {query.data.data.items?.map((item) => (
                <div className="invoice-line" key={item.id}>
                  <div>
                    <strong>{item.description}</strong>
                    <p>
                      Số lượng {item.quantity} × {money(item.unitPrice)}
                    </p>
                  </div>
                  <span>{money(String(Number(item.unitPrice) * item.quantity))}</span>
                </div>
              ))}
              <div className="invoice-line total">
                <strong>Tổng cộng</strong>
                <strong>{money(query.data.data.total)}</strong>
              </div>
            </section>
            {query.data.data.payments?.length ? (
              <section className="card invoice-items">
                <h2>Lịch sử thanh toán</h2>
                {query.data.data.payments.map((transaction) => (
                  <div className="invoice-line" key={transaction.id}>
                    <div>
                      <strong>
                        {transaction.provider === 'MOCK'
                          ? 'Giao dịch mô phỏng'
                          : transaction.provider}
                      </strong>
                      <p>{dateText(transaction.createdAt)}</p>
                    </div>
                    <span>{money(transaction.amount)}</span>
                  </div>
                ))}
              </section>
            ) : null}
            <div className="info-note">
              <ShieldCheck size={20} />
              <p>
                {showSimulatedPayment()
                  ? 'Thanh toán mô phỏng chỉ dùng để kiểm tra luồng hóa đơn.'
                  : 'Vui lòng liên hệ quầy thu ngân để thanh toán viện phí.'}
              </p>
            </div>
            {showSimulatedPayment() && query.data.data.status === 'UNPAID' && (
              <Button
                fullWidth
                size="large"
                loading={payment.isPending}
                disabled={payment.isPending}
                onClick={() => setConfirm(true)}
              >
                <CreditCard size={19} />
                Thanh toán mô phỏng
              </Button>
            )}
          </>
        )}
      </State>
      <Confirm
        title="Thanh toán mô phỏng"
        open={showSimulatedPayment() && confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => payment.mutate()}
        pending={payment.isPending}
        confirmText="Xác nhận mô phỏng"
      >
        <p>Hóa đơn sẽ được đánh dấu đã thanh toán trong hệ thống thử nghiệm.</p>
        <div className="mock-amount">{query.data && money(query.data.data.total)}</div>
        <p>Không chuyển tiền thật. Không nhập tài khoản ngân hàng hoặc thông tin thẻ.</p>
        <InlineError error={payment.error} />
      </Confirm>
    </Screen>
  );
}
