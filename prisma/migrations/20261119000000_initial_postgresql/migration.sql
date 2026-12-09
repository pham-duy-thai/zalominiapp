-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "hospital";

-- CreateTable
CREATE TABLE "hospital"."users" (
    "id" CHAR(36) NOT NULL,
    "email" VARCHAR(191),
    "passwordHash" VARCHAR(100),
    "role" VARCHAR(20) NOT NULL DEFAULT 'PATIENT',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "tokenVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."refresh_sessions" (
    "id" CHAR(36) NOT NULL,
    "userId" CHAR(36) NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."patients" (
    "id" CHAR(36) NOT NULL,
    "userId" CHAR(36),
    "code" VARCHAR(40) NOT NULL,
    "fullName" VARCHAR(120) NOT NULL,
    "dateOfBirth" DATE NOT NULL,
    "gender" VARCHAR(10) NOT NULL,
    "phone" VARCHAR(20),
    "address" VARCHAR(255),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "patients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."auth_identities" (
    "id" CHAR(36) NOT NULL,
    "userId" CHAR(36) NOT NULL,
    "provider" VARCHAR(20) NOT NULL DEFAULT 'ZALO',
    "appId" VARCHAR(40) NOT NULL,
    "subject" VARCHAR(128) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_identities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."patient_links" (
    "id" CHAR(36) NOT NULL,
    "userId" CHAR(36) NOT NULL,
    "patientId" CHAR(36) NOT NULL,
    "relationship" VARCHAR(20) NOT NULL,
    "verificationMethod" VARCHAR(40) NOT NULL DEFAULT 'STAFF_INVITATION',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMPTZ(3),

    CONSTRAINT "patient_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."patient_link_invitations" (
    "id" CHAR(36) NOT NULL,
    "patientId" CHAR(36) NOT NULL,
    "createdById" CHAR(36) NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "relationship" VARCHAR(20) NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "usedAt" TIMESTAMPTZ(3),
    "usedById" CHAR(36),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "patient_link_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."specialties" (
    "id" CHAR(36) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "specialties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."doctors" (
    "id" CHAR(36) NOT NULL,
    "userId" CHAR(36),
    "specialtyId" CHAR(36) NOT NULL,
    "fullName" VARCHAR(120) NOT NULL,
    "biography" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "doctors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."doctor_schedules" (
    "id" CHAR(36) NOT NULL,
    "doctorId" CHAR(36) NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "slotMinutes" INTEGER NOT NULL DEFAULT 30,
    "capacity" INTEGER NOT NULL DEFAULT 1,
    "room" VARCHAR(40) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "doctor_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."appointments" (
    "id" CHAR(36) NOT NULL,
    "patientId" CHAR(36) NOT NULL,
    "scheduleId" CHAR(36) NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "reason" VARCHAR(500),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."queue_counters" (
    "id" CHAR(36) NOT NULL,
    "date" DATE NOT NULL,
    "room" VARCHAR(40) NOT NULL,
    "lastNumber" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "queue_counters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."queue_tickets" (
    "id" CHAR(36) NOT NULL,
    "appointmentId" CHAR(36) NOT NULL,
    "counterId" CHAR(36) NOT NULL,
    "number" INTEGER NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'WAITING',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "queue_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."medical_records" (
    "id" CHAR(36) NOT NULL,
    "patientId" CHAR(36) NOT NULL,
    "doctorId" CHAR(36) NOT NULL,
    "appointmentId" CHAR(36),
    "diagnosis" TEXT NOT NULL,
    "treatment" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "visitedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "medical_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."lab_tests" (
    "id" CHAR(36) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "unit" VARCHAR(40),
    "referenceRange" VARCHAR(120),

    CONSTRAINT "lab_tests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."lab_results" (
    "id" CHAR(36) NOT NULL,
    "recordId" CHAR(36) NOT NULL,
    "labTestId" CHAR(36) NOT NULL,
    "value" VARCHAR(255) NOT NULL,
    "publishedAt" TIMESTAMPTZ(3),

    CONSTRAINT "lab_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."invoices" (
    "id" CHAR(36) NOT NULL,
    "patientId" CHAR(36) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'UNPAID',
    "total" DECIMAL(14,2) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."invoice_items" (
    "id" CHAR(36) NOT NULL,
    "invoiceId" CHAR(36) NOT NULL,
    "description" VARCHAR(255) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "invoice_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."payments" (
    "id" CHAR(36) NOT NULL,
    "invoiceId" CHAR(36) NOT NULL,
    "userId" CHAR(36) NOT NULL,
    "idempotencyKey" VARCHAR(100) NOT NULL,
    "provider" VARCHAR(20) NOT NULL DEFAULT 'MOCK',
    "providerReference" VARCHAR(100) NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."notifications" (
    "id" CHAR(36) NOT NULL,
    "userId" CHAR(36) NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "body" VARCHAR(500) NOT NULL,
    "readAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."hospital_info" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "name" VARCHAR(120) NOT NULL,
    "address" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(40) NOT NULL,
    "email" VARCHAR(191) NOT NULL,
    "workingHours" VARCHAR(500) NOT NULL,
    "serviceInfo" VARCHAR(3000),
    "pricingInfo" VARCHAR(3000),

    CONSTRAINT "hospital_info_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."audit_logs" (
    "id" CHAR(36) NOT NULL,
    "userId" CHAR(36) NOT NULL,
    "action" VARCHAR(80) NOT NULL,
    "entityId" VARCHAR(100) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."external_mappings" (
    "id" CHAR(36) NOT NULL,
    "source" VARCHAR(40) NOT NULL,
    "entityType" VARCHAR(40) NOT NULL,
    "internalId" VARCHAR(100) NOT NULL,
    "externalId" VARCHAR(100) NOT NULL,
    "syncedAt" TIMESTAMPTZ(3),

    CONSTRAINT "external_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."satisfaction_feedback" (
    "id" CHAR(36) NOT NULL,
    "userId" CHAR(36) NOT NULL,
    "patientId" CHAR(36) NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" VARCHAR(2000) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "satisfaction_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."chat_sessions" (
    "id" CHAR(64) NOT NULL,
    "userId" CHAR(36),
    "patientId" CHAR(36),
    "revision" INTEGER NOT NULL DEFAULT 0,
    "draft" TEXT NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "chat_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital"."chat_messages" (
    "sessionId" CHAR(64) NOT NULL,
    "revision" INTEGER NOT NULL,
    "requestId" CHAR(36) NOT NULL,
    "inputHash" CHAR(64) NOT NULL,
    "userText" VARCHAR(1000) NOT NULL,
    "reply" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("sessionId","revision")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "hospital"."users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_sessions_tokenHash_key" ON "hospital"."refresh_sessions"("tokenHash");

-- CreateIndex
CREATE INDEX "refresh_sessions_userId_expiresAt_idx" ON "hospital"."refresh_sessions"("userId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "patients_userId_key" ON "hospital"."patients"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "patients_code_key" ON "hospital"."patients"("code");

-- CreateIndex
CREATE INDEX "patients_fullName_idx" ON "hospital"."patients"("fullName");

-- CreateIndex
CREATE UNIQUE INDEX "auth_identities_provider_appId_subject_key" ON "hospital"."auth_identities"("provider", "appId", "subject");

-- CreateIndex
CREATE UNIQUE INDEX "auth_identities_userId_provider_appId_key" ON "hospital"."auth_identities"("userId", "provider", "appId");

-- CreateIndex
CREATE INDEX "patient_links_patientId_revokedAt_idx" ON "hospital"."patient_links"("patientId", "revokedAt");

-- CreateIndex
CREATE UNIQUE INDEX "patient_links_userId_patientId_key" ON "hospital"."patient_links"("userId", "patientId");

-- CreateIndex
CREATE UNIQUE INDEX "patient_link_invitations_tokenHash_key" ON "hospital"."patient_link_invitations"("tokenHash");

-- CreateIndex
CREATE INDEX "patient_link_invitations_patientId_expiresAt_idx" ON "hospital"."patient_link_invitations"("patientId", "expiresAt");

-- CreateIndex
CREATE INDEX "patient_link_invitations_createdById_idx" ON "hospital"."patient_link_invitations"("createdById");

-- CreateIndex
CREATE INDEX "patient_link_invitations_usedById_idx" ON "hospital"."patient_link_invitations"("usedById");

-- CreateIndex
CREATE UNIQUE INDEX "specialties_name_key" ON "hospital"."specialties"("name");

-- CreateIndex
CREATE UNIQUE INDEX "doctors_userId_key" ON "hospital"."doctors"("userId");

-- CreateIndex
CREATE INDEX "doctors_specialtyId_active_idx" ON "hospital"."doctors"("specialtyId", "active");

-- CreateIndex
CREATE INDEX "doctor_schedules_doctorId_startsAt_endsAt_idx" ON "hospital"."doctor_schedules"("doctorId", "startsAt", "endsAt");

-- CreateIndex
CREATE UNIQUE INDEX "doctor_schedules_doctorId_startsAt_key" ON "hospital"."doctor_schedules"("doctorId", "startsAt");

-- CreateIndex
CREATE INDEX "appointments_scheduleId_startsAt_status_idx" ON "hospital"."appointments"("scheduleId", "startsAt", "status");

-- CreateIndex
CREATE INDEX "appointments_patientId_startsAt_idx" ON "hospital"."appointments"("patientId", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "queue_counters_date_room_key" ON "hospital"."queue_counters"("date", "room");

-- CreateIndex
CREATE UNIQUE INDEX "queue_tickets_appointmentId_key" ON "hospital"."queue_tickets"("appointmentId");

-- CreateIndex
CREATE INDEX "queue_tickets_counterId_status_idx" ON "hospital"."queue_tickets"("counterId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "queue_tickets_counterId_number_key" ON "hospital"."queue_tickets"("counterId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "medical_records_appointmentId_key" ON "hospital"."medical_records"("appointmentId");

-- CreateIndex
CREATE INDEX "medical_records_patientId_published_visitedAt_idx" ON "hospital"."medical_records"("patientId", "published", "visitedAt");

-- CreateIndex
CREATE UNIQUE INDEX "lab_tests_code_key" ON "hospital"."lab_tests"("code");

-- CreateIndex
CREATE INDEX "lab_results_recordId_publishedAt_idx" ON "hospital"."lab_results"("recordId", "publishedAt");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_code_key" ON "hospital"."invoices"("code");

-- CreateIndex
CREATE INDEX "invoices_patientId_status_createdAt_idx" ON "hospital"."invoices"("patientId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "invoice_items_invoiceId_idx" ON "hospital"."invoice_items"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "payments_idempotencyKey_key" ON "hospital"."payments"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "payments_providerReference_key" ON "hospital"."payments"("providerReference");

-- CreateIndex
CREATE INDEX "payments_invoiceId_status_idx" ON "hospital"."payments"("invoiceId", "status");

-- CreateIndex
CREATE INDEX "notifications_userId_createdAt_idx" ON "hospital"."notifications"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_userId_createdAt_idx" ON "hospital"."audit_logs"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_action_entityId_idx" ON "hospital"."audit_logs"("action", "entityId");

-- CreateIndex
CREATE UNIQUE INDEX "external_mappings_source_entityType_externalId_key" ON "hospital"."external_mappings"("source", "entityType", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "external_mappings_source_entityType_internalId_key" ON "hospital"."external_mappings"("source", "entityType", "internalId");

-- CreateIndex
CREATE INDEX "satisfaction_feedback_patientId_createdAt_idx" ON "hospital"."satisfaction_feedback"("patientId", "createdAt");

-- CreateIndex
CREATE INDEX "chat_sessions_updatedAt_idx" ON "hospital"."chat_sessions"("updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "chat_messages_sessionId_requestId_key" ON "hospital"."chat_messages"("sessionId", "requestId");

-- AddForeignKey
ALTER TABLE "hospital"."refresh_sessions" ADD CONSTRAINT "refresh_sessions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "hospital"."users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."patients" ADD CONSTRAINT "patients_userId_fkey" FOREIGN KEY ("userId") REFERENCES "hospital"."users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."auth_identities" ADD CONSTRAINT "auth_identities_userId_fkey" FOREIGN KEY ("userId") REFERENCES "hospital"."users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."patient_links" ADD CONSTRAINT "patient_links_userId_fkey" FOREIGN KEY ("userId") REFERENCES "hospital"."users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."patient_links" ADD CONSTRAINT "patient_links_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "hospital"."patients"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."patient_link_invitations" ADD CONSTRAINT "patient_link_invitations_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "hospital"."patients"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."patient_link_invitations" ADD CONSTRAINT "patient_link_invitations_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "hospital"."users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."patient_link_invitations" ADD CONSTRAINT "patient_link_invitations_usedById_fkey" FOREIGN KEY ("usedById") REFERENCES "hospital"."users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."doctors" ADD CONSTRAINT "doctors_userId_fkey" FOREIGN KEY ("userId") REFERENCES "hospital"."users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."doctors" ADD CONSTRAINT "doctors_specialtyId_fkey" FOREIGN KEY ("specialtyId") REFERENCES "hospital"."specialties"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."doctor_schedules" ADD CONSTRAINT "doctor_schedules_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "hospital"."doctors"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."appointments" ADD CONSTRAINT "appointments_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "hospital"."patients"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."appointments" ADD CONSTRAINT "appointments_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "hospital"."doctor_schedules"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."queue_tickets" ADD CONSTRAINT "queue_tickets_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "hospital"."appointments"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."queue_tickets" ADD CONSTRAINT "queue_tickets_counterId_fkey" FOREIGN KEY ("counterId") REFERENCES "hospital"."queue_counters"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."medical_records" ADD CONSTRAINT "medical_records_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "hospital"."patients"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."medical_records" ADD CONSTRAINT "medical_records_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "hospital"."doctors"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."medical_records" ADD CONSTRAINT "medical_records_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "hospital"."appointments"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."lab_results" ADD CONSTRAINT "lab_results_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "hospital"."medical_records"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."lab_results" ADD CONSTRAINT "lab_results_labTestId_fkey" FOREIGN KEY ("labTestId") REFERENCES "hospital"."lab_tests"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."invoices" ADD CONSTRAINT "invoices_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "hospital"."patients"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."invoice_items" ADD CONSTRAINT "invoice_items_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "hospital"."invoices"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."payments" ADD CONSTRAINT "payments_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "hospital"."invoices"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."payments" ADD CONSTRAINT "payments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "hospital"."users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "hospital"."users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."audit_logs" ADD CONSTRAINT "audit_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "hospital"."users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."satisfaction_feedback" ADD CONSTRAINT "satisfaction_feedback_userId_fkey" FOREIGN KEY ("userId") REFERENCES "hospital"."users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."satisfaction_feedback" ADD CONSTRAINT "satisfaction_feedback_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "hospital"."patients"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "hospital"."chat_messages" ADD CONSTRAINT "chat_messages_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "hospital"."chat_sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- Preserve application constraints from the SQL Server schema.
ALTER TABLE "hospital"."users" ADD CONSTRAINT "CK_users_business" CHECK ("role" IN ('ADMIN','STAFF','DOCTOR','PATIENT') AND "tokenVersion" >= 0);
ALTER TABLE "hospital"."patients" ADD CONSTRAINT "CK_patients_business" CHECK ("gender" IN ('MALE','FEMALE','OTHER'));
ALTER TABLE "hospital"."doctor_schedules" ADD CONSTRAINT "CK_doctor_schedules_business" CHECK ("endsAt" > "startsAt" AND "slotMinutes" BETWEEN 5 AND 240 AND "capacity" BETWEEN 1 AND 100);
ALTER TABLE "hospital"."appointments" ADD CONSTRAINT "CK_appointments_business" CHECK ("status" IN ('PENDING','CONFIRMED','COMPLETED','CANCELLED'));
ALTER TABLE "hospital"."queue_tickets" ADD CONSTRAINT "CK_queue_tickets_business" CHECK ("number" > 0 AND "status" IN ('WAITING','CALLED','SERVING','COMPLETED','CANCELLED'));
ALTER TABLE "hospital"."queue_counters" ADD CONSTRAINT "CK_queue_counters_business" CHECK ("lastNumber" >= 0);
ALTER TABLE "hospital"."invoices" ADD CONSTRAINT "CK_invoices_business" CHECK ("total" > 0 AND "status" IN ('UNPAID','PAID','VOID'));
ALTER TABLE "hospital"."invoice_items" ADD CONSTRAINT "CK_invoice_items_business" CHECK ("quantity" > 0 AND "unitPrice" >= 0);
ALTER TABLE "hospital"."payments" ADD CONSTRAINT "CK_payments_business" CHECK ("amount" > 0 AND "provider" = 'MOCK' AND "status" IN ('SUCCEEDED','FAILED'));
ALTER TABLE "hospital"."patient_links" ADD CONSTRAINT "CK_patient_links_relationship" CHECK ("relationship" IN ('SELF','GUARDIAN'));
ALTER TABLE "hospital"."patient_link_invitations" ADD CONSTRAINT "CK_patient_link_invitations_relationship" CHECK ("relationship" IN ('SELF','GUARDIAN'));
ALTER TABLE "hospital"."satisfaction_feedback" ADD CONSTRAINT "satisfaction_feedback_rating_check" CHECK ("rating" BETWEEN 1 AND 5);
