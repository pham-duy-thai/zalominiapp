import 'dotenv/config';
import { createHash } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { vietnamDay } from '../src/modules/chat/chat-intent';

require('../scripts/database-env.cjs').configureDatabase();
const { assertApplicationDatabase } = require('../scripts/application-database.cjs');
const db = new PrismaClient();

function fixtureId(key: string) {
  const h = createHash('sha256').update(`minh-an-demo10:${key}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

const specialties = [
  'Nội tổng quát',
  'Nhi',
  'Tim mạch',
  'Da liễu',
  'Tai mũi họng',
  'Mắt',
  'Cơ xương khớp',
  'Răng hàm mặt',
  'Tiêu hóa',
  'Thần kinh',
];

const patientNames = [
  'Nguyễn Ngọc Mai',
  'Trần Minh Quân',
  'Lê Thu Hà',
  'Phạm Đức Anh',
  'Võ Mỹ Linh',
  'Đặng Hoàng Nam',
  'Bùi Thanh Hương',
  'Đỗ Quốc Huy',
  'Hồ Bảo Trâm',
  'Vũ Anh Tuấn',
];
const doctorNames = [
  'Nguyễn Hải Yến',
  'Trần Quốc Bảo',
  'Lê Minh Châu',
  'Phạm Hữu Phúc',
  'Võ Thanh Tâm',
  'Đặng Quang Vinh',
  'Bùi Phương Thảo',
  'Đỗ Tiến Đạt',
  'Hồ Ánh Dương',
  'Vũ Trọng Nghĩa',
];
const labNames = [
  'Công thức máu',
  'Ferritin huyết thanh',
  'Cholesterol toàn phần',
  'IgE toàn phần',
  'CRP định lượng',
  'Glucose máu',
  'Acid uric máu',
  'Thời gian prothrombin',
  'ALT huyết thanh',
  'Vitamin B12',
];
const feedbackNotes = ['Đăng ký thuận tiện.', 'Thời gian chờ hơi lâu.', 'Hướng dẫn rõ ràng.'];

async function main() {
  if (process.env.NODE_ENV === 'production' || process.env.ALLOW_DEMO_SEED !== 'true')
    throw new Error('DEMO_DISABLED');
  assertApplicationDatabase(process.env.DATABASE_URL);
  const day = (offset: number) => vietnamDay(new Date(Date.now() + offset * 86400000));
  const past = new Date(`${day(-1)}T09:00:00+07:00`);
  await db.$transaction(
    async (tx) => {
      for (const [index, name] of specialties.entries()) {
        const n = String(index + 1).padStart(2, '0');
        const id = (table: string) => fixtureId(`${table}:${n}`);
        const legacyCode = `DEMO10-${n}`;
        const patientCode = `BN-2611${n}`;
        const invoiceCode = `VP-2611${n}`;
        const labCode = `XN-26${n}`;
        const paymentCode = `GD-2611${n}`;
        const patientName = patientNames[index];
        const doctorName = doctorNames[index];
        const labName = labNames[index];
        const userId = id('user');
        const patientId = id('patient');
        const specialtyId = id('specialty');
        const doctorId = id('doctor');
        const room = `P.2${n}`;
        const amount = '150000.00';
        const paid = index % 2 === 0;
        // Refresh only fields that still contain the original fixture labels.
        await tx.patient.updateMany({
          where: { id: patientId, code: legacyCode },
          data: { code: patientCode },
        });
        await tx.patient.updateMany({
          where: { id: patientId, fullName: `[DEMO10] Bệnh nhân ${n}` },
          data: { fullName: patientName },
        });
        await tx.doctor.updateMany({
          where: { id: doctorId, fullName: `[DEMO10] Bác sĩ ${n}` },
          data: { fullName: doctorName },
        });
        // An existing specialty with the same name can serve new appointments.
        const existingSpecialty = await tx.specialty.findUnique({
          where: { name: `Khoa ${name}` },
          select: { id: true },
        });
        const specialtyName =
          existingSpecialty && existingSpecialty.id !== specialtyId
            ? `Phòng khám ${name}`
            : `Khoa ${name}`;
        await tx.specialty.updateMany({
          where: { id: specialtyId, name: `[DEMO10] ${name}` },
          data: { name: specialtyName },
        });
        await tx.doctorSchedule.updateMany({
          where: {
            id: { in: [id('schedule-past'), id('schedule-future')] },
            room: `${legacyCode}-PHONG`,
          },
          data: { room },
        });
        await tx.queueCounter.updateMany({
          where: { id: id('counter'), room: `${legacyCode}-PHONG` },
          data: { room },
        });
        await tx.labTest.updateMany({
          where: { id: id('test'), code: `TEST-${legacyCode}` },
          data: { code: labCode },
        });
        await tx.labTest.updateMany({
          where: { id: id('test'), name: `[DEMO10] Xét nghiệm ${n}` },
          data: { name: labName },
        });
        await tx.invoice.updateMany({
          where: { id: id('invoice'), code: `INV-${legacyCode}` },
          data: { code: invoiceCode },
        });
        await tx.invoiceItem.updateMany({
          where: { id: id('item'), description: '[DEMO10] Phí khám' },
          data: { description: 'Phí khám ngoại trú' },
        });
        await tx.payment.updateMany({
          where: { id: id('payment'), providerReference: `MOCK-${legacyCode}` },
          data: { providerReference: paymentCode },
        });
        await tx.medicalRecord.updateMany({
          where: { id: id('record'), diagnosis: '[DEMO10] Hồ sơ minh họa' },
          data: { diagnosis: 'Khám và đánh giá ngoại trú' },
        });
        await tx.medicalRecord.updateMany({
          where: { id: id('record'), treatment: 'Nội dung dùng để kiểm thử giao diện.' },
          data: { treatment: 'Hẹn tái khám theo lịch.' },
        });
        await tx.labResult.updateMany({
          where: { id: id('result'), value: 'Kết quả minh họa' },
          data: { value: 'Đã trả kết quả' },
        });
        await tx.appointment.updateMany({
          where: { id: id('appointment-past'), reason: 'Dữ liệu thao tác thử' },
          data: { reason: 'Khám ngoại trú' },
        });
        await tx.appointment.updateMany({
          where: { id: id('appointment-future'), reason: 'Dữ liệu thao tác thử' },
          data: { reason: 'Tái khám theo lịch' },
        });
        await tx.notification.updateMany({
          where: { id: id('notice'), title: '[DEMO10] Thông báo', body: 'Dữ liệu thao tác thử.' },
          data: {
            title: 'Nhắc lịch tái khám',
            body: 'Vui lòng xem ngày và giờ hẹn trong mục Lịch khám.',
          },
        });
        await tx.satisfactionFeedback.updateMany({
          where: { id: id('feedback'), comment: '[DEMO10] Phản hồi minh họa.' },
          data: { comment: feedbackNotes[index % feedbackNotes.length] },
        });
        await tx.user.upsert({
          where: { id: userId },
          update: {},
          create: { id: userId, role: 'PATIENT' },
        });
        await tx.patient.upsert({
          where: { id: patientId },
          update: {},
          create: {
            id: patientId,
            userId,
            code: patientCode,
            fullName: patientName,
            dateOfBirth: new Date('1990-01-01'),
            gender: index % 2 ? 'MALE' : 'FEMALE',
          },
        });
        await tx.patientLink.upsert({
          where: { userId_patientId: { userId, patientId } },
          update: {},
          create: { id: id('link'), userId, patientId, relationship: 'SELF' },
        });
        await tx.specialty.upsert({
          where: { id: specialtyId },
          update: {},
          create: { id: specialtyId, name: specialtyName },
        });
        await tx.doctor.upsert({
          where: { id: doctorId },
          update: {},
          create: { id: doctorId, specialtyId, fullName: doctorName },
        });
        for (const [kind, startsAt] of [
          ['past', past],
          ['future', new Date(`${day(1 + (index % 5))}T14:00:00+07:00`)],
        ] as const) {
          const scheduleId = id(`schedule-${kind}`);
          await tx.doctorSchedule.upsert({
            where: { id: scheduleId },
            update: {},
            create: {
              id: scheduleId,
              doctorId,
              room,
              startsAt,
              endsAt: new Date(startsAt.getTime() + 7200000),
              slotMinutes: 30,
              capacity: 2,
            },
          });
          await tx.appointment.upsert({
            where: { id: id(`appointment-${kind}`) },
            update: {},
            create: {
              id: id(`appointment-${kind}`),
              patientId,
              scheduleId,
              startsAt,
              status: kind === 'past' ? 'COMPLETED' : 'CONFIRMED',
              reason: kind === 'past' ? 'Khám ngoại trú' : 'Tái khám theo lịch',
            },
          });
        }
        await tx.queueCounter.upsert({
          where: { id: id('counter') },
          update: {},
          create: {
            id: id('counter'),
            date: new Date(`${day(-1)}T00:00:00Z`),
            room,
            lastNumber: 1,
          },
        });
        await tx.queueTicket.upsert({
          where: { id: id('ticket') },
          update: {},
          create: {
            id: id('ticket'),
            appointmentId: id('appointment-past'),
            counterId: id('counter'),
            number: 1,
            status: 'COMPLETED',
          },
        });
        await tx.medicalRecord.upsert({
          where: { id: id('record') },
          update: {},
          create: {
            id: id('record'),
            patientId,
            doctorId,
            appointmentId: id('appointment-past'),
            diagnosis: 'Khám và đánh giá ngoại trú',
            treatment: 'Hẹn tái khám theo lịch.',
            published: true,
            visitedAt: past,
          },
        });
        await tx.labTest.upsert({
          where: { id: id('test') },
          update: {},
          create: { id: id('test'), code: labCode, name: labName },
        });
        await tx.labResult.upsert({
          where: { id: id('result') },
          update: {},
          create: {
            id: id('result'),
            recordId: id('record'),
            labTestId: id('test'),
            value: 'Đã trả kết quả',
            publishedAt: past,
          },
        });
        await tx.invoice.upsert({
          where: { id: id('invoice') },
          update: {},
          create: {
            id: id('invoice'),
            patientId,
            code: invoiceCode,
            total: amount,
            status: paid ? 'PAID' : 'UNPAID',
          },
        });
        await tx.invoiceItem.upsert({
          where: { id: id('item') },
          update: {},
          create: {
            id: id('item'),
            invoiceId: id('invoice'),
            description: 'Phí khám ngoại trú',
            quantity: 1,
            unitPrice: amount,
          },
        });
        await tx.payment.upsert({
          where: { id: id('payment') },
          update: {},
          create: {
            id: id('payment'),
            invoiceId: id('invoice'),
            userId,
            amount,
            provider: 'MOCK',
            status: paid ? 'SUCCEEDED' : 'FAILED',
            idempotencyKey: paymentCode,
            providerReference: paymentCode,
          },
        });
        await tx.notification.upsert({
          where: { id: id('notice') },
          update: {},
          create: {
            id: id('notice'),
            userId,
            title: 'Nhắc lịch tái khám',
            body: 'Vui lòng xem ngày và giờ hẹn trong mục Lịch khám.',
          },
        });
        await tx.satisfactionFeedback.upsert({
          where: { id: id('feedback') },
          update: {},
          create: {
            id: id('feedback'),
            userId,
            patientId,
            rating: (index % 5) + 1,
            comment: feedbackNotes[index % feedbackNotes.length],
          },
        });
      }
    },
    { isolationLevel: 'Serializable', timeout: 120000 },
  );
  console.info('Đã chuẩn bị 10 hồ sơ và dữ liệu liên kết.');
}
main()
  .catch((error: unknown) => {
    const code = error instanceof Prisma.PrismaClientKnownRequestError ? error.code : '';
    console.error(
      error instanceof Error && error.message === 'DEMO_DISABLED'
        ? 'Demo seed requires ALLOW_DEMO_SEED=true and a non-production environment.'
        : `Demo seed failed ${code}. Verify SQL Server connectivity, target database, migrations and permissions.`,
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
