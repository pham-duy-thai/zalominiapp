import { z } from 'zod';
import { intents, Intent } from './chat.types';

export const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9:/-]+/g, ' ')
    .trim();
export const vietnamDay = (now = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(now);

export const interpretation = z
  .object({
    intent: z.enum(intents),
    specialty: z.string().max(100).optional(),
    doctor: z.string().max(100).optional(),
    date: z.iso.date().optional(),
    period: z.enum(['am', 'pm']).optional(),
    time: z
      .string()
      .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
      .optional(),
  })
  .strict();
export type Interpretation = z.infer<typeof interpretation>;

export function interpret(text: string, now = new Date()): Interpretation {
  const s = normalize(text);
  const today = vietnamDay(now);
  const relative = /\bngay kia\b/.test(s)
    ? 2
    : /\bmai\b/.test(s)
      ? 1
      : /\b(hom nay|sang nay|chieu nay)\b/.test(s)
        ? 0
        : undefined;
  const nearest = s.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/);
  const exact =
    s.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0] ??
    (nearest
      ? `${nearest[3] || today.slice(0, 4)}-${nearest[2].padStart(2, '0')}-${nearest[1].padStart(2, '0')}`
      : undefined);
  const date =
    relative !== undefined
      ? vietnamDay(new Date(now.getTime() + relative * 86400000))
      : z.iso.date().safeParse(exact).data;
  const period = /\b(chieu|buoi toi)\b/.test(s)
    ? 'pm'
    : /\bsang\b/.test(s.replace(/doi sang/g, 'doi'))
      ? 'am'
      : undefined;
  const hour = s.match(/\b([01]?\d|2[0-3])\s*(?::|h\s*|gio\s*)([0-5]\d)?(?=\b|$)/);
  const time = hour
    ? `${String(Number(hour[1]) + (period === 'pm' && Number(hour[1]) < 12 ? 12 : 0)).padStart(2, '0')}:${hour[2] ?? '00'}`
    : undefined;
  const wantsBooking =
    /\b(dat lich|dat hen|muon kham|can kham|dang ky kham|con cho|gio trong|lich trong|xep lich)\b/.test(
      s,
    ) && !/\b(da dat|xem lich|tra cuu|quy trinh|huong dan|cach dat)\b/.test(s);
  const rules: [RegExp, Intent][] = [
    [
      /\b(ngung tho|khong tho duoc|bat tinh|khong tinh|kho tho nang|dau nguc du doi|chay mau khong cam|meo mieng|khong the tho|ngat xiu|co giat|dot quy|tu tu|soc phan ve|cap cuu)\b/,
      'EMERGENCY',
    ],
    [/^(thoi|huy|bo qua|bat dau lai|dung lai)( yeu cau| dat lich)?$/, 'CANCEL'],
    [/\b(nhan vien|tong dai|gap nguoi|hotline|tu van vien)\b/, 'SUPPORT'],
    [/\b(ket qua|xet nghiem cua toi)\b/, 'RESULTS'],
    [/\b(lich su|benh an|ho so suc khoe|da kham)\b/, 'RECORDS'],
    [/\b(vien phi|hoa don|da thanh toan|thanh toan chua|trang thai thanh toan)\b/, 'INVOICES'],
    [/\b(bang gia|bao nhieu tien|chi phi|gia kham|het bao nhieu)\b/, 'PRICES'],
    [/\b(doi lich|doi gio|doi hen|dich lich|chuyen lich|huy lich da dat)\b/, 'RESCHEDULE'],
    [
      /\b(lich hen|lich kham|lich da dat)\b/.test(s) &&
      !wantsBooking &&
      !/\b(huong dan|quy trinh)\b/.test(s)
        ? /./
        : /a^/,
      'APPOINTMENTS',
    ],
    [/\b(gio lam viec|dia chi|o dau|mo cua|gio mo|thong tin benh vien)\b/, 'HOSPITAL'],
    [/\b(huong dan|quy trinh|cach dung|cach su dung)\b/, 'HELP'],
    [wantsBooking ? /./ : /a^/, 'BOOK_APPOINTMENT'],
    [/\b(bac si|bs)\b/, 'DOCTORS'],
    [/\b(chuyen khoa)\b/, 'SPECIALTIES'],
    [/\bdich vu\b/, 'SERVICES'],
    [/\b(trieu chung|bi benh gi|ke don|uong thuoc|dau|sot|ho nhieu|kho tho)\b/, 'MEDICAL'],
    [/^(xin chao|chao|chao ban|hello|hi)$/, 'GREETING'],
    [/^(cam on|cam on ban|thanks)$/, 'THANKS'],
  ];
  return {
    intent:
      rules.find(([rule]) => rule.test(s))?.[1] ??
      (date || period || time ? 'CONTINUE' : 'UNKNOWN'),
    date,
    period,
    time,
  };
}
