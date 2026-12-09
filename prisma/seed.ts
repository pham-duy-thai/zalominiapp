import 'dotenv/config';
import { createHash } from 'node:crypto';
import bcrypt from 'bcrypt';
import { Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';
require('../scripts/database-env.cjs').configureDatabase();
require('../scripts/application-database.cjs').assertApplicationDatabase(process.env.DATABASE_URL);
const db = new PrismaClient();
export function demoId(key: string) {
  const h = createHash('sha256').update(`hospital-demo:${key}`).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('SEED_PRODUCTION_DISABLED');
  if (process.env.ALLOW_DEMO_SEED !== 'true') throw new Error('SEED_OPT_IN_REQUIRED');
  const password = z
    .string()
    .min(12)
    .max(72)
    .refine((v) => Buffer.byteLength(v, 'utf8') <= 72)
    .parse(process.env.SEED_PASSWORD);
  const passwordHash = await bcrypt.hash(password, 12);
  const base = new Date();
  base.setUTCHours(2, 0, 0, 0);
  await db.$transaction(
    async (tx) => {
      for (const role of ['ADMIN', 'STAFF'])
        await tx.user.upsert({
          where: { email: `${role.toLowerCase()}@demo.invalid` },
          create: {
            id: demoId(role),
            email: `${role.toLowerCase()}@demo.invalid`,
            passwordHash,
            role,
          },
          update: {},
        });
      const names = [
        'Nội tổng quát (GIẢ LẬP)',
        'Nhi (GIẢ LẬP)',
        'Tim mạch (GIẢ LẬP)',
        'Da liễu (GIẢ LẬP)',
        'Tai mũi họng (GIẢ LẬP)',
      ];
      for (let i = 0; i < 5; i++)
        await tx.specialty.upsert({
          where: { id: demoId(`specialty-${i}`) },
          create: {
            id: demoId(`specialty-${i}`),
            name: names[i],
            description: 'Dữ liệu minh họa, không dùng chẩn đoán.',
          },
          update: {},
        });
      for (let i = 1; i <= 10; i++) {
        const userId = demoId(`doctor-user-${i}`),
          doctorId = demoId(`doctor-${i}`);
        await tx.user.upsert({
          where: { id: userId },
          create: { id: userId, email: `doctor${i}@demo.invalid`, passwordHash, role: 'DOCTOR' },
          update: {},
        });
        await tx.doctor.upsert({
          where: { id: doctorId },
          create: {
            id: doctorId,
            userId,
            specialtyId: demoId(`specialty-${(i - 1) % 5}`),
            fullName: `Bác sĩ giả lập ${i}`,
            biography: 'Nhân vật hư cấu dùng kiểm thử.',
          },
          update: {},
        });
        for (let day = -1; day <= 7; day++) {
          const startsAt = new Date(base.getTime() + day * 86400000),
            endsAt = new Date(startsAt.getTime() + 3 * 3600000);
          const key = `schedule-${i}-${startsAt.toISOString().slice(0, 10)}`;
          await tx.doctorSchedule.upsert({
            where: { id: demoId(key) },
            create: {
              id: demoId(key),
              doctorId,
              startsAt,
              endsAt,
              slotMinutes: 30,
              capacity: 2,
              room: `DEMO-${i}`,
            },
            update: {},
          });
        }
      }
      await tx.labTest.upsert({
        where: { id: demoId('lab') },
        create: {
          id: demoId('lab'),
          code: 'DEMO-GLU',
          name: 'Glucose (GIẢ LẬP)',
          unit: 'mmol/L',
          referenceRange: 'Chỉ minh họa',
        },
        update: {},
      });
      for (let i = 1; i <= 20; i++) {
        const userId = demoId(`patient-user-${i}`),
          patientId = demoId(`patient-${i}`),
          doctorNo = ((i - 1) % 10) + 1;
        await tx.user.upsert({
          where: { id: userId },
          create: { id: userId, email: `patient${i}@demo.invalid`, passwordHash, role: 'PATIENT' },
          update: {},
        });
        await tx.patient.upsert({
          where: { id: patientId },
          create: {
            id: patientId,
            userId,
            code: `DEMO-P${String(i).padStart(3, '0')}`,
            fullName: `Bệnh nhân giả lập ${i}`,
            dateOfBirth: new Date('1990-01-01T00:00:00Z'),
            gender: i % 2 ? 'MALE' : 'FEMALE',
            address: 'Địa chỉ giả lập',
          },
          update: {},
        });
        const past = new Date(base.getTime() - 86400000),
          future = new Date(base.getTime() + 86400000);
        for (const [label, startsAt, status] of [
          ['past', past, 'COMPLETED'],
          ['future', future, 'CONFIRMED'],
        ] as const) {
          await tx.appointment.upsert({
            where: { id: demoId(`${label}-appointment-${i}`) },
            create: {
              id: demoId(`${label}-appointment-${i}`),
              patientId,
              scheduleId: demoId(`schedule-${doctorNo}-${startsAt.toISOString().slice(0, 10)}`),
              startsAt,
              status,
              reason: 'Lịch khám giả lập',
            },
            update: {},
          });
        }
        const recordId = demoId(`record-${i}`);
        await tx.medicalRecord.upsert({
          where: { id: recordId },
          create: {
            id: recordId,
            patientId,
            doctorId: demoId(`doctor-${doctorNo}`),
            appointmentId: demoId(`past-appointment-${i}`),
            diagnosis: 'Chẩn đoán GIẢ LẬP, không có giá trị y khoa',
            treatment: 'Chỉ dùng minh họa API',
            published: true,
            visitedAt: past,
          },
          update: {},
        });
        for (const published of [true, false])
          await tx.labResult.upsert({
            where: { id: demoId(`lab-${i}-${published}`) },
            create: {
              id: demoId(`lab-${i}-${published}`),
              recordId,
              labTestId: demoId('lab'),
              value: '5.0 (GIẢ LẬP)',
              publishedAt: published ? past : null,
            },
            update: {},
          });
        await tx.invoice.upsert({
          where: { id: demoId(`invoice-${i}`) },
          create: {
            id: demoId(`invoice-${i}`),
            patientId,
            code: `DEMO-INV-${i}`,
            total: '150000.00',
            items: {
              create: [
                { description: 'Khám GIẢ LẬP', quantity: 1, unitPrice: '100000.00' },
                { description: 'Xét nghiệm GIẢ LẬP', quantity: 1, unitPrice: '50000.00' },
              ],
            },
          },
          update: {},
        });
        await tx.notification.upsert({
          where: { id: demoId(`notification-${i}`) },
          create: {
            id: demoId(`notification-${i}`),
            userId,
            title: 'Thông báo GIẢ LẬP',
            body: 'Đây là dữ liệu kiểm thử, không phải thông tin khám thật.',
          },
          update: {},
        });
      }
      await tx.hospitalInfo.upsert({
        where: { id: 1 },
        create: {
          id: 1,
          name: 'Bệnh viện minh họa (GIẢ LẬP)',
          address: 'Địa chỉ giả lập',
          phone: '0000000000',
          email: 'hospital@demo.invalid',
          workingHours: 'Thứ 2–7, 07:00–17:00 (Asia/Ho_Chi_Minh)',
        },
        update: {},
      });
    },
    { timeout: 120000 },
  );
  console.info(
    'Seeded synthetic data: 20 patients, 10 doctors, 5 specialties. Password is SEED_PASSWORD; existing accounts were preserved.',
  );
}
main()
  .catch((error: unknown) => {
    if (error instanceof Error && error.message === 'SEED_PRODUCTION_DISABLED') {
      console.error('Seed refused: NODE_ENV=production. Demo data cannot be loaded in production.');
    } else if (error instanceof Error && error.message === 'SEED_OPT_IN_REQUIRED') {
      console.error('Seed refused: set ALLOW_DEMO_SEED=true in .env to load synthetic demo data.');
    } else if (error instanceof z.ZodError) {
      console.error(
        'Seed failed: SEED_PASSWORD must contain 12–72 characters and at most 72 UTF-8 bytes.',
      );
    } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
      console.error(
        `Seed database error (${error.code}). Check migrations, constraints and database permissions. Credentials are not logged.`,
      );
    } else if (error instanceof Prisma.PrismaClientInitializationError) {
      console.error(
        'Seed could not connect to SQL Server. Run npm.cmd run db:check. Credentials are not logged.',
      );
    } else {
      console.error(
        'Seed failed unexpectedly. Check database availability and Prisma configuration. Credentials are not logged.',
      );
    }
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
