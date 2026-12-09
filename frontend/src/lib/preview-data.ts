import type { Patient, Appointment, Invoice, Notice, Envelope } from './types';
export const previewPatients: Patient[] = [
  {
    id: 'preview-self',
    code: 'MA-MAU-001',
    fullName: 'Nguyễn Minh Anh',
    dateOfBirth: '1992-05-18',
    gender: 'FEMALE',
    phone: '0900000000',
    address: 'Địa chỉ minh họa',
    relationship: 'SELF',
  },
  {
    id: 'preview-child',
    code: 'MA-MAU-002',
    fullName: 'Trần Bảo An',
    dateOfBirth: '2018-08-12',
    gender: 'MALE',
    phone: null,
    address: 'Địa chỉ minh họa',
    relationship: 'GUARDIAN',
  },
];
const specialties = [
  { id: 'noi', name: 'Nội tổng quát', description: 'Khám và tư vấn sức khỏe tổng quát' },
  { id: 'nhi', name: 'Nhi khoa', description: 'Chăm sóc sức khỏe trẻ em' },
];
const doctors = specialties.map((s, i) => ({
  id: `doctor-${i}`,
  fullName: i ? 'BS. Lê Hoàng Nam' : 'BS. Nguyễn Thanh Hà',
  specialtyId: s.id,
  specialty: s,
  biography: 'Thông tin bác sĩ minh họa',
}));
const future = () => new Date(Date.now() + 86400000).toISOString();
const schedule = (doctor = doctors[0], startsAt = future()) => ({
  id: `schedule-${doctor.id}`,
  doctorId: doctor.id,
  doctor,
  startsAt,
  endsAt: new Date(new Date(startsAt).getTime() + 4 * 3600000).toISOString(),
  room: 'P.101',
  slotMinutes: 30,
  capacity: 5,
});
const initialAppointment = (): Appointment => ({
  id: 'appointment-sample',
  startsAt: future(),
  status: 'CONFIRMED',
  reason: 'Khám sức khỏe định kỳ (dữ liệu mẫu)',
  schedule: schedule(),
});
const appointments = new Map<string, Appointment[]>();
const sampleSchedules = new Map<string, ReturnType<typeof schedule>>();
const originalPatients = structuredClone(previewPatients);
const invoices = new Map<string, Invoice>();
const notices: Notice[] = [
  {
    id: 'notice-1',
    title: 'Chào mừng bạn đến Minh An',
    body: 'Đây là dữ liệu mẫu để trải nghiệm giao diện. Không có lịch khám hoặc thanh toán thật.',
    readAt: null,
    createdAt: new Date().toISOString(),
  },
];
const welcomeNotice = structuredClone(notices[0]);
function addNotice(title: string, body: string) {
  notices.unshift({
    id: crypto.randomUUID(),
    title,
    body,
    readAt: null,
    createdAt: new Date().toISOString(),
  });
}
export function resetPreview() {
  appointments.clear();
  invoices.clear();
  sampleSchedules.clear();
  previewPatients.splice(0, previewPatients.length, ...structuredClone(originalPatients));
  notices.splice(0, notices.length, structuredClone(welcomeNotice));
}
export async function previewRequest<T>(
  path: string,
  options: RequestInit = {},
  patientId: string | null = null,
): Promise<Envelope<T>> {
  if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const url = new URL(path, 'https://preview.invalid');
  const p = url.pathname;
  const body = options.body ? JSON.parse(String(options.body)) : {};
  if (p === '/feedback' && options.method === 'POST') {
    return {
      success: true,
      data: { id: crypto.randomUUID(), createdAt: new Date().toISOString() } as T,
      message: 'OK',
      meta: null,
    };
  }
  const patient = previewPatients.find((x) => x.id === patientId) || previewPatients[0];
  if (!appointments.has(patient.id))
    appointments.set(patient.id, [
      initialAppointment(),
      {
        ...initialAppointment(),
        id: 'appointment-history',
        startsAt: new Date(Date.now() - 7 * 86400000).toISOString(),
        status: 'COMPLETED',
        reason: 'Lần khám trước (dữ liệu mẫu)',
      },
    ]);
  if (!invoices.has(patient.id))
    invoices.set(patient.id, {
      id: 'invoice-sample',
      code: 'MAU-2026-001',
      total: '150000.00',
      status: 'UNPAID',
      createdAt: new Date().toISOString(),
      items: [
        {
          id: 'item-1',
          description: 'Khám chuyên khoa (mẫu)',
          quantity: 1,
          unitPrice: '150000.00',
        },
      ],
      payments: [],
    });
  const rows = appointments.get(patient.id)!;
  const invoice = invoices.get(patient.id)!;
  const record = {
    id: 'record-sample',
    diagnosis: 'Khám sức khỏe định kỳ — nội dung minh họa',
    treatment: 'Thông tin mẫu để kiểm tra giao diện, không phải tư vấn y tế.',
    visitedAt: new Date(Date.now() - 7 * 86400000).toISOString(),
    doctor: doctors[0],
  };
  let data: unknown;
  let total: number | undefined;
  if (p === '/hospital')
    data = {
      name: 'Bệnh viện Minh An',
      address: 'Địa chỉ bệnh viện (minh họa)',
      phone: '0000000000',
      email: 'demo@example.invalid',
      workingHours: '07:00 – 17:00',
    };
  else if (p === '/auth/logout') {
    resetPreview();
    data = null;
  } else if (p === '/patient-links') {
    if (options.method === 'POST') {
      if (body.linkCode !== `MA-${'m'.repeat(43)}`) throw new Error('Mã mẫu không hợp lệ');
      const id = 'preview-linked';
      if (!previewPatients.some((p) => p.id === id))
        previewPatients.push({
          ...originalPatients[0],
          id,
          fullName: 'Lê Ngọc Mai',
          code: 'MA-MAU-003',
          relationship: 'GUARDIAN',
        });
      data = previewPatients.find((p) => p.id === id);
    } else data = previewPatients;
  } else if (p === '/patients/me') {
    if (options.method === 'PATCH') Object.assign(patient, body);
    data = patient;
  } else if (p === '/specialties') data = specialties;
  else if (p === '/doctors')
    data = doctors.filter(
      (d) =>
        !url.searchParams.get('specialtyId') ||
        d.specialtyId === url.searchParams.get('specialtyId'),
    );
  else if (p.endsWith('/slots')) {
    const d = doctors.find((x) => p.includes(x.id)) || doctors[0];
    const segments = p.split('/');
    const id = segments[segments.length - 2];
    const selected = sampleSchedules.get(id) || schedule(d);
    data = Array.from({ length: 16 }, (_, i) => {
      const startsAt = new Date(new Date(selected.startsAt).getTime() + i * 1800000).toISOString();
      const count = [...appointments.values()]
        .flat()
        .filter(
          (a) => a.schedule.id === id && a.startsAt === startsAt && a.status !== 'CANCELLED',
        ).length;
      return { startsAt, remaining: Math.max(0, 5 - count) };
    }).filter((slot) => new Date(slot.startsAt).getTime() > Date.now());
  } else if (p.includes('/schedules')) {
    const d = doctors.find((x) => p.includes(x.id)) || doctors[0];
    const from = url.searchParams.get('from') || new Date().toISOString();
    const day = new Date(new Date(from).getTime() + 7 * 3600000).toISOString().slice(0, 10);
    const selected = {
      ...schedule(d, new Date(`${day}T08:00:00+07:00`).toISOString()),
      id: `schedule-${d.id}-${day}`,
      endsAt: new Date(`${day}T16:00:00+07:00`).toISOString(),
    };
    sampleSchedules.set(selected.id, selected);
    data = [selected];
  } else if (p === '/appointments' && options.method === 'POST') {
    const row: Appointment = {
      id: crypto.randomUUID(),
      startsAt: body.startsAt,
      status: 'PENDING',
      reason: body.reason || null,
      schedule:
        sampleSchedules.get(body.scheduleId) ||
        schedule(
          doctors.find((d) => body.scheduleId === `schedule-${d.id}`) || doctors[0],
          body.startsAt,
        ),
    };
    rows.push(row);
    addNotice('Appointment created', 'Please open your appointment list to view details.');
    data = row;
  } else if (p.endsWith('/cancel')) {
    const row = rows.find((x) => p.includes(x.id));
    if (row && row.status !== 'CANCELLED') {
      row.status = 'CANCELLED';
      addNotice('Appointment cancelled', 'Please open your appointment list to view details.');
    }
    data = row;
  } else if (p === '/appointments')
    data = rows
      .filter((x) =>
        url.searchParams.get('view') === 'cancelled'
          ? x.status === 'CANCELLED'
          : ['past', 'history'].includes(url.searchParams.get('view') || '')
            ? x.status !== 'CANCELLED' &&
              (x.status === 'COMPLETED' || new Date(x.startsAt) < new Date())
            : x.status !== 'CANCELLED' &&
              x.status !== 'COMPLETED' &&
              new Date(x.startsAt) >= new Date(),
      )
      .filter(
        (x) =>
          (!url.searchParams.get('from') || x.startsAt >= url.searchParams.get('from')!) &&
          (!url.searchParams.get('to') || x.startsAt < url.searchParams.get('to')!),
      )
      .sort((a, b) =>
        url.searchParams.get('order') === 'desc'
          ? b.startsAt.localeCompare(a.startsAt)
          : a.startsAt.localeCompare(b.startsAt),
      );
  else if (p === '/medical-records') data = [record];
  else if (p.startsWith('/medical-records/')) data = record;
  else if (p === '/lab-results')
    data = [
      {
        id: 'result-1',
        recordId: record.id,
        value: '5.1',
        publishedAt: record.visitedAt,
        labTest: { name: 'Glucose (dữ liệu mẫu)', unit: 'mmol/L', referenceRange: '3.9 – 6.4' },
      },
    ];
  else if (p === '/invoices') data = [invoice];
  else if (p.startsWith('/invoices/')) data = invoice;
  else if (p === '/payments/mock') {
    invoice.status = 'PAID';
    const payment = {
      id: crypto.randomUUID(),
      amount: invoice.total,
      provider: 'MOCK',
      createdAt: new Date().toISOString(),
    };
    invoice.payments = [payment];
    addNotice(
      'Thanh toán mẫu thành công',
      'Hóa đơn mẫu đã được cập nhật. Không phát sinh giao dịch tiền thật.',
    );
    data = payment;
  } else if (p.endsWith('/read')) {
    const notice = notices.find((x) => p.includes(x.id));
    if (notice) notice.readAt = new Date().toISOString();
    data = notice;
  } else if (p === '/notifications') data = notices;
  else if (p === '/queue')
    data = {
      current: { number: 12, status: 'SERVING' },
      waiting: 3,
      tickets: [{ id: 'ticket-1', appointmentId: rows[0]?.id, number: 15, status: 'WAITING' }],
    };
  else throw new Error(`Không có dữ liệu mẫu cho ${p}`);
  if (Array.isArray(data)) {
    total = data.length;
    const page = Number(url.searchParams.get('page') || 1),
      limit = Number(url.searchParams.get('limit') || 100);
    data = data.slice((page - 1) * limit, page * limit);
  }
  return {
    success: true,
    data: structuredClone(data) as T,
    message: 'Dữ liệu mẫu',
    meta:
      total === undefined
        ? null
        : {
            total,
            page: Number(url.searchParams.get('page') || 1),
            limit: Number(url.searchParams.get('limit') || 100),
          },
  };
}
