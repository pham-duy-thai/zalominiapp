const zone = 'Asia/Ho_Chi_Minh';
export const dateText = (value: string, options?: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: zone,
    ...options,
  }).format(new Date(value));
export const timeText = (value: string) =>
  new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: zone }).format(
    new Date(value),
  );
export const money = (value: string) =>
  new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 2,
  }).format(Number(value));
export function todayKey(at = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: zone,
  }).formatToParts(at);
  const get = (key: string) => parts.find((p) => p.type === key)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
export function dayRange(day: string) {
  const from = new Date(`${day}T00:00:00+07:00`);
  return { from: from.toISOString(), to: new Date(from.getTime() + 86400000).toISOString() };
}
export const statusText: Record<string, string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
  UNPAID: 'Chưa thanh toán',
  PAID: 'Đã thanh toán',
  VOID: 'Đã vô hiệu',
  WAITING: 'Đang chờ',
  CALLED: 'Đến lượt của bạn',
  SERVING: 'Đang khám',
};
export const cleanName = (value: string) => value.replace(/\s*\(GIẢ LẬP\)/g, '').trim();
