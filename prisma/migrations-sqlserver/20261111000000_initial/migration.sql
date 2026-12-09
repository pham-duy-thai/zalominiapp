BEGIN TRY

BEGIN TRAN;

-- CreateSchema
IF NOT EXISTS (SELECT * FROM sys.schemas WHERE name = N'hospital') EXEC sp_executesql N'CREATE SCHEMA [hospital];';

-- CreateTable
CREATE TABLE [hospital].[users] (
    [id] CHAR(36) NOT NULL,
    [email] NVARCHAR(191) NOT NULL,
    [passwordHash] NVARCHAR(100) NOT NULL,
    [role] NVARCHAR(20) NOT NULL CONSTRAINT [users_role_df] DEFAULT 'PATIENT',
    [active] BIT NOT NULL CONSTRAINT [users_active_df] DEFAULT 1,
    [tokenVersion] INT NOT NULL CONSTRAINT [users_tokenVersion_df] DEFAULT 0,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [users_createdAt_df] DEFAULT SYSUTCDATETIME(),
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [users_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [users_email_key] UNIQUE NONCLUSTERED ([email])
);

-- CreateTable
CREATE TABLE [hospital].[refresh_sessions] (
    [id] CHAR(36) NOT NULL,
    [userId] CHAR(36) NOT NULL,
    [tokenHash] CHAR(64) NOT NULL,
    [expiresAt] DATETIME2 NOT NULL,
    [revokedAt] DATETIME2,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [refresh_sessions_createdAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [refresh_sessions_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [refresh_sessions_tokenHash_key] UNIQUE NONCLUSTERED ([tokenHash])
);

-- CreateTable
CREATE TABLE [hospital].[patients] (
    [id] CHAR(36) NOT NULL,
    [userId] CHAR(36),
    [code] NVARCHAR(40) NOT NULL,
    [fullName] NVARCHAR(120) NOT NULL,
    [dateOfBirth] DATE NOT NULL,
    [gender] NVARCHAR(10) NOT NULL,
    [phone] NVARCHAR(20),
    [address] NVARCHAR(255),
    [active] BIT NOT NULL CONSTRAINT [patients_active_df] DEFAULT 1,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [patients_createdAt_df] DEFAULT SYSUTCDATETIME(),
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [patients_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [patients_code_key] UNIQUE NONCLUSTERED ([code])
);

-- CreateTable
CREATE TABLE [hospital].[specialties] (
    [id] CHAR(36) NOT NULL,
    [name] NVARCHAR(120) NOT NULL,
    [description] NVARCHAR(max),
    [active] BIT NOT NULL CONSTRAINT [specialties_active_df] DEFAULT 1,
    CONSTRAINT [specialties_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [specialties_name_key] UNIQUE NONCLUSTERED ([name])
);

-- CreateTable
CREATE TABLE [hospital].[doctors] (
    [id] CHAR(36) NOT NULL,
    [userId] CHAR(36),
    [specialtyId] CHAR(36) NOT NULL,
    [fullName] NVARCHAR(120) NOT NULL,
    [biography] NVARCHAR(max),
    [active] BIT NOT NULL CONSTRAINT [doctors_active_df] DEFAULT 1,
    CONSTRAINT [doctors_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [hospital].[doctor_schedules] (
    [id] CHAR(36) NOT NULL,
    [doctorId] CHAR(36) NOT NULL,
    [startsAt] DATETIME2 NOT NULL,
    [endsAt] DATETIME2 NOT NULL,
    [slotMinutes] INT NOT NULL CONSTRAINT [doctor_schedules_slotMinutes_df] DEFAULT 30,
    [capacity] INT NOT NULL CONSTRAINT [doctor_schedules_capacity_df] DEFAULT 1,
    [room] NVARCHAR(40) NOT NULL,
    [active] BIT NOT NULL CONSTRAINT [doctor_schedules_active_df] DEFAULT 1,
    CONSTRAINT [doctor_schedules_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [doctor_schedules_doctorId_startsAt_key] UNIQUE NONCLUSTERED ([doctorId],[startsAt])
);

-- CreateTable
CREATE TABLE [hospital].[appointments] (
    [id] CHAR(36) NOT NULL,
    [patientId] CHAR(36) NOT NULL,
    [scheduleId] CHAR(36) NOT NULL,
    [startsAt] DATETIME2 NOT NULL,
    [status] NVARCHAR(20) NOT NULL CONSTRAINT [appointments_status_df] DEFAULT 'PENDING',
    [reason] NVARCHAR(500),
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [appointments_createdAt_df] DEFAULT SYSUTCDATETIME(),
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [appointments_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [hospital].[queue_counters] (
    [id] CHAR(36) NOT NULL,
    [date] DATE NOT NULL,
    [room] NVARCHAR(40) NOT NULL,
    [lastNumber] INT NOT NULL CONSTRAINT [queue_counters_lastNumber_df] DEFAULT 0,
    CONSTRAINT [queue_counters_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [queue_counters_date_room_key] UNIQUE NONCLUSTERED ([date],[room])
);

-- CreateTable
CREATE TABLE [hospital].[queue_tickets] (
    [id] CHAR(36) NOT NULL,
    [appointmentId] CHAR(36) NOT NULL,
    [counterId] CHAR(36) NOT NULL,
    [number] INT NOT NULL,
    [status] NVARCHAR(20) NOT NULL CONSTRAINT [queue_tickets_status_df] DEFAULT 'WAITING',
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [queue_tickets_createdAt_df] DEFAULT SYSUTCDATETIME(),
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [queue_tickets_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [queue_tickets_appointmentId_key] UNIQUE NONCLUSTERED ([appointmentId]),
    CONSTRAINT [queue_tickets_counterId_number_key] UNIQUE NONCLUSTERED ([counterId],[number])
);

-- CreateTable
CREATE TABLE [hospital].[medical_records] (
    [id] CHAR(36) NOT NULL,
    [patientId] CHAR(36) NOT NULL,
    [doctorId] CHAR(36) NOT NULL,
    [appointmentId] CHAR(36),
    [diagnosis] NVARCHAR(max) NOT NULL,
    [treatment] NVARCHAR(max) NOT NULL,
    [published] BIT NOT NULL CONSTRAINT [medical_records_published_df] DEFAULT 0,
    [visitedAt] DATETIME2 NOT NULL CONSTRAINT [medical_records_visitedAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [medical_records_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [hospital].[lab_tests] (
    [id] CHAR(36) NOT NULL,
    [code] NVARCHAR(40) NOT NULL,
    [name] NVARCHAR(120) NOT NULL,
    [unit] NVARCHAR(40),
    [referenceRange] NVARCHAR(120),
    CONSTRAINT [lab_tests_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [lab_tests_code_key] UNIQUE NONCLUSTERED ([code])
);

-- CreateTable
CREATE TABLE [hospital].[lab_results] (
    [id] CHAR(36) NOT NULL,
    [recordId] CHAR(36) NOT NULL,
    [labTestId] CHAR(36) NOT NULL,
    [value] NVARCHAR(255) NOT NULL,
    [publishedAt] DATETIME2,
    CONSTRAINT [lab_results_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [hospital].[invoices] (
    [id] CHAR(36) NOT NULL,
    [patientId] CHAR(36) NOT NULL,
    [code] NVARCHAR(40) NOT NULL,
    [status] NVARCHAR(20) NOT NULL CONSTRAINT [invoices_status_df] DEFAULT 'UNPAID',
    [total] DECIMAL(14,2) NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [invoices_createdAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [invoices_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [invoices_code_key] UNIQUE NONCLUSTERED ([code])
);

-- CreateTable
CREATE TABLE [hospital].[invoice_items] (
    [id] CHAR(36) NOT NULL,
    [invoiceId] CHAR(36) NOT NULL,
    [description] NVARCHAR(255) NOT NULL,
    [quantity] INT NOT NULL,
    [unitPrice] DECIMAL(14,2) NOT NULL,
    CONSTRAINT [invoice_items_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [hospital].[payments] (
    [id] CHAR(36) NOT NULL,
    [invoiceId] CHAR(36) NOT NULL,
    [userId] CHAR(36) NOT NULL,
    [idempotencyKey] NVARCHAR(100) NOT NULL,
    [provider] NVARCHAR(20) NOT NULL CONSTRAINT [payments_provider_df] DEFAULT 'MOCK',
    [providerReference] NVARCHAR(100) NOT NULL,
    [status] NVARCHAR(20) NOT NULL,
    [amount] DECIMAL(14,2) NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [payments_createdAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [payments_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [payments_idempotencyKey_key] UNIQUE NONCLUSTERED ([idempotencyKey]),
    CONSTRAINT [payments_providerReference_key] UNIQUE NONCLUSTERED ([providerReference])
);

-- CreateTable
CREATE TABLE [hospital].[notifications] (
    [id] CHAR(36) NOT NULL,
    [userId] CHAR(36) NOT NULL,
    [title] NVARCHAR(120) NOT NULL,
    [body] NVARCHAR(500) NOT NULL,
    [readAt] DATETIME2,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [notifications_createdAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [notifications_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [hospital].[hospital_info] (
    [id] INT NOT NULL CONSTRAINT [hospital_info_id_df] DEFAULT 1,
    [name] NVARCHAR(120) NOT NULL,
    [address] NVARCHAR(255) NOT NULL,
    [phone] NVARCHAR(40) NOT NULL,
    [email] NVARCHAR(191) NOT NULL,
    [workingHours] NVARCHAR(500) NOT NULL,
    CONSTRAINT [hospital_info_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [hospital].[audit_logs] (
    [id] CHAR(36) NOT NULL,
    [userId] CHAR(36) NOT NULL,
    [action] NVARCHAR(80) NOT NULL,
    [entityId] NVARCHAR(100) NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [audit_logs_createdAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [audit_logs_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [hospital].[external_mappings] (
    [id] CHAR(36) NOT NULL,
    [source] NVARCHAR(40) NOT NULL,
    [entityType] NVARCHAR(40) NOT NULL,
    [internalId] NVARCHAR(100) NOT NULL,
    [externalId] NVARCHAR(100) NOT NULL,
    [syncedAt] DATETIME2,
    CONSTRAINT [external_mappings_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [external_mappings_source_entityType_externalId_key] UNIQUE NONCLUSTERED ([source],[entityType],[externalId]),
    CONSTRAINT [external_mappings_source_entityType_internalId_key] UNIQUE NONCLUSTERED ([source],[entityType],[internalId])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [refresh_sessions_userId_expiresAt_idx] ON [hospital].[refresh_sessions]([userId], [expiresAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [patients_fullName_idx] ON [hospital].[patients]([fullName]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [doctors_specialtyId_active_idx] ON [hospital].[doctors]([specialtyId], [active]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [doctor_schedules_doctorId_startsAt_endsAt_idx] ON [hospital].[doctor_schedules]([doctorId], [startsAt], [endsAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [appointments_scheduleId_startsAt_status_idx] ON [hospital].[appointments]([scheduleId], [startsAt], [status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [appointments_patientId_startsAt_idx] ON [hospital].[appointments]([patientId], [startsAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [queue_tickets_counterId_status_idx] ON [hospital].[queue_tickets]([counterId], [status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [medical_records_patientId_published_visitedAt_idx] ON [hospital].[medical_records]([patientId], [published], [visitedAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [lab_results_recordId_publishedAt_idx] ON [hospital].[lab_results]([recordId], [publishedAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [invoices_patientId_status_createdAt_idx] ON [hospital].[invoices]([patientId], [status], [createdAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [invoice_items_invoiceId_idx] ON [hospital].[invoice_items]([invoiceId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [payments_invoiceId_status_idx] ON [hospital].[payments]([invoiceId], [status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [notifications_userId_createdAt_idx] ON [hospital].[notifications]([userId], [createdAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [audit_logs_userId_createdAt_idx] ON [hospital].[audit_logs]([userId], [createdAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [audit_logs_action_entityId_idx] ON [hospital].[audit_logs]([action], [entityId]);

-- AddForeignKey
ALTER TABLE [hospital].[refresh_sessions] ADD CONSTRAINT [refresh_sessions_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [hospital].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[patients] ADD CONSTRAINT [patients_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [hospital].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[doctors] ADD CONSTRAINT [doctors_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [hospital].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[doctors] ADD CONSTRAINT [doctors_specialtyId_fkey] FOREIGN KEY ([specialtyId]) REFERENCES [hospital].[specialties]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[doctor_schedules] ADD CONSTRAINT [doctor_schedules_doctorId_fkey] FOREIGN KEY ([doctorId]) REFERENCES [hospital].[doctors]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[appointments] ADD CONSTRAINT [appointments_patientId_fkey] FOREIGN KEY ([patientId]) REFERENCES [hospital].[patients]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[appointments] ADD CONSTRAINT [appointments_scheduleId_fkey] FOREIGN KEY ([scheduleId]) REFERENCES [hospital].[doctor_schedules]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[queue_tickets] ADD CONSTRAINT [queue_tickets_appointmentId_fkey] FOREIGN KEY ([appointmentId]) REFERENCES [hospital].[appointments]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[queue_tickets] ADD CONSTRAINT [queue_tickets_counterId_fkey] FOREIGN KEY ([counterId]) REFERENCES [hospital].[queue_counters]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[medical_records] ADD CONSTRAINT [medical_records_patientId_fkey] FOREIGN KEY ([patientId]) REFERENCES [hospital].[patients]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[medical_records] ADD CONSTRAINT [medical_records_doctorId_fkey] FOREIGN KEY ([doctorId]) REFERENCES [hospital].[doctors]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[medical_records] ADD CONSTRAINT [medical_records_appointmentId_fkey] FOREIGN KEY ([appointmentId]) REFERENCES [hospital].[appointments]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[lab_results] ADD CONSTRAINT [lab_results_recordId_fkey] FOREIGN KEY ([recordId]) REFERENCES [hospital].[medical_records]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[lab_results] ADD CONSTRAINT [lab_results_labTestId_fkey] FOREIGN KEY ([labTestId]) REFERENCES [hospital].[lab_tests]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[invoices] ADD CONSTRAINT [invoices_patientId_fkey] FOREIGN KEY ([patientId]) REFERENCES [hospital].[patients]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[invoice_items] ADD CONSTRAINT [invoice_items_invoiceId_fkey] FOREIGN KEY ([invoiceId]) REFERENCES [hospital].[invoices]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[payments] ADD CONSTRAINT [payments_invoiceId_fkey] FOREIGN KEY ([invoiceId]) REFERENCES [hospital].[invoices]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[payments] ADD CONSTRAINT [payments_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [hospital].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[notifications] ADD CONSTRAINT [notifications_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [hospital].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[audit_logs] ADD CONSTRAINT [audit_logs_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [hospital].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;


-- SQL Server nullable unique relations and business constraints.
CREATE UNIQUE INDEX [patients_userId_key] ON [hospital].[patients] ([userId]) WHERE [userId] IS NOT NULL;
CREATE UNIQUE INDEX [doctors_userId_key] ON [hospital].[doctors] ([userId]) WHERE [userId] IS NOT NULL;
CREATE UNIQUE INDEX [medical_records_appointmentId_key] ON [hospital].[medical_records] ([appointmentId]) WHERE [appointmentId] IS NOT NULL;
ALTER TABLE [hospital].[users] ADD CONSTRAINT [CK_users_business] CHECK ([role] IN ('ADMIN','STAFF','DOCTOR','PATIENT') AND [tokenVersion] >= 0);
ALTER TABLE [hospital].[patients] ADD CONSTRAINT [CK_patients_business] CHECK ([gender] IN ('MALE','FEMALE','OTHER'));
ALTER TABLE [hospital].[doctor_schedules] ADD CONSTRAINT [CK_doctor_schedules_business] CHECK ([endsAt] > [startsAt] AND [slotMinutes] BETWEEN 5 AND 240 AND [capacity] BETWEEN 1 AND 100);
ALTER TABLE [hospital].[appointments] ADD CONSTRAINT [CK_appointments_business] CHECK ([status] IN ('PENDING','CONFIRMED','COMPLETED','CANCELLED'));
ALTER TABLE [hospital].[queue_tickets] ADD CONSTRAINT [CK_queue_tickets_business] CHECK ([number] > 0 AND [status] IN ('WAITING','CALLED','SERVING','COMPLETED','CANCELLED'));
ALTER TABLE [hospital].[queue_counters] ADD CONSTRAINT [CK_queue_counters_business] CHECK ([lastNumber] >= 0);
ALTER TABLE [hospital].[invoices] ADD CONSTRAINT [CK_invoices_business] CHECK ([total] > 0 AND [status] IN ('UNPAID','PAID','VOID'));
ALTER TABLE [hospital].[invoice_items] ADD CONSTRAINT [CK_invoice_items_business] CHECK ([quantity] > 0 AND [unitPrice] >= 0);
ALTER TABLE [hospital].[payments] ADD CONSTRAINT [CK_payments_business] CHECK ([amount] > 0 AND [provider] = 'MOCK' AND [status] IN ('SUCCEEDED','FAILED'));
CREATE UNIQUE INDEX [payments_one_success_per_invoice] ON [hospital].[payments] ([invoiceId]) WHERE [status] = 'SUCCEEDED';

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
