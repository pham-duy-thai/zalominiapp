import express from 'express';
import path from 'node:path';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { db } from './config/database';
import { errorHandler } from './middlewares/errors';
import { ApiError } from './utils/errors';
import { result } from './utils/http';
import { openapi } from './config/openapi';
import { authRoutes } from './modules/auth/auth.routes';
import { patientRoutes } from './modules/patients/patients.routes';
import { doctorRoutes } from './modules/doctors/doctors.routes';
import { specialtyRoutes } from './modules/specialties/specialties.routes';
import { appointmentRoutes } from './modules/appointments/appointments.routes';
import { queueRoutes } from './modules/queue/queue.routes';
import { medicalRecordRoutes } from './modules/medical-records/medical-records.routes';
import { labResultRoutes } from './modules/lab-results/lab-results.routes';
import { invoiceRoutes } from './modules/invoices/invoices.routes';
import { paymentRoutes } from './modules/payments/payments.routes';
import { notificationRoutes } from './modules/notifications/notifications.routes';
import { hospitalRoutes } from './modules/hospital/hospital.routes';
import { feedbackRoutes } from './modules/feedback/feedback.routes';
import { adminRoutes } from './modules/admin/admin.routes';
import { erpRoutes } from './modules/admin/erp.routes';
import { userRoutes } from './modules/users/users.routes';
import { patientLinkRoutes } from './modules/patient-links/patient-links.routes';
import { chatRoutes } from './modules/chat/chat.routes';
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY === 'loopback' ? 'loopback' : false);
  app.use(helmet());
  const origins = new Set(env.CORS_ORIGINS.split(',').map((s) => s.trim()));
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || origins.has(origin)) callback(null, true);
        else callback(new ApiError(403, 'CORS_DENIED', 'Origin not allowed'));
      },
    }),
  );
  app.use(express.json({ limit: '64kb' }));
  app.use(
    '/api',
    rateLimit({
      windowMs: 60000,
      limit: 300,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: {
        success: false,
        data: null,
        message: 'Too many requests',
        meta: { code: 'RATE_LIMITED' },
      },
    }),
  );
  app.get('/health', (_req, res) => res.json(result({ status: 'ok' })));
  app.get('/ready', async (_req, res) => {
    try {
      await db.$queryRaw`SELECT s.id, m.revision, h."serviceInfo", h."pricingInfo"
        FROM hospital.chat_sessions AS s
        CROSS JOIN hospital.chat_messages AS m
        CROSS JOIN hospital.hospital_info AS h LIMIT 0`;
      res.json(result({ database: 'connected' }));
    } catch {
      res.status(503).json({
        success: false,
        data: null,
        message: 'Database or required schema unavailable',
        meta: { code: 'DATABASE_UNAVAILABLE' },
      });
    }
  });
  for (const [path, router] of Object.entries({
    auth: authRoutes,
    chat: chatRoutes,
    patients: patientRoutes,
    doctors: doctorRoutes,
    specialties: specialtyRoutes,
    appointments: appointmentRoutes,
    queue: queueRoutes,
    'medical-records': medicalRecordRoutes,
    'lab-results': labResultRoutes,
    invoices: invoiceRoutes,
    payments: paymentRoutes,
    notifications: notificationRoutes,
    hospital: hospitalRoutes,
    users: userRoutes,
    feedback: feedbackRoutes,
    admin: adminRoutes,
    'patient-links': patientLinkRoutes,
  }))
    app.use(`/api/v1/${path}`, router);
  app.get('/api-docs.json', (_req, res) => res.json(openapi()));
  app.use('/api/v1/admin/erp', erpRoutes);
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapi()));
  app.use(
    '/miniapp',
    express.static(path.resolve(__dirname, '../frontend/portal-dist'), {
      index: 'index.html',
      dotfiles: 'deny',
      setHeaders(res, filename) {
        res.setHeader(
          'Cache-Control',
          filename.endsWith('.html') ? 'no-store' : 'public, max-age=3600',
        );
      },
    }),
  );
  app.use(
    '/admin',
    express.static(path.resolve(__dirname, '../admin-dist'), {
      index: 'admin.html',
      dotfiles: 'deny',
      setHeaders(res, filename) {
        res.setHeader(
          'Cache-Control',
          filename.endsWith('.html') ? 'no-store' : 'public, max-age=3600',
        );
      },
    }),
  );
  app.use(() => {
    throw new ApiError(404, 'NOT_FOUND', 'Endpoint not found');
  });
  app.use(errorHandler);
  return app;
}
