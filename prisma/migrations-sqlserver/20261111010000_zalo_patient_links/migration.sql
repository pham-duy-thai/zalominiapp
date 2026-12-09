BEGIN TRY

BEGIN TRAN;

-- AlterTable
ALTER TABLE [hospital].[users] DROP CONSTRAINT [users_email_key];
ALTER TABLE [hospital].[users] ALTER COLUMN [email] NVARCHAR(191) NULL;
ALTER TABLE [hospital].[users] ALTER COLUMN [passwordHash] NVARCHAR(100) NULL;
CREATE UNIQUE INDEX [users_email_key] ON [hospital].[users]([email]) WHERE [email] IS NOT NULL;

-- CreateTable
CREATE TABLE [hospital].[auth_identities] (
    [id] CHAR(36) NOT NULL,
    [userId] CHAR(36) NOT NULL,
    [provider] NVARCHAR(20) NOT NULL CONSTRAINT [auth_identities_provider_df] DEFAULT 'ZALO',
    [appId] NVARCHAR(40) NOT NULL,
    [subject] NVARCHAR(128) NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [auth_identities_createdAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [auth_identities_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [auth_identities_provider_appId_subject_key] UNIQUE NONCLUSTERED ([provider],[appId],[subject]),
    CONSTRAINT [auth_identities_userId_provider_appId_key] UNIQUE NONCLUSTERED ([userId],[provider],[appId])
);

-- CreateTable
CREATE TABLE [hospital].[patient_links] (
    [id] CHAR(36) NOT NULL,
    [userId] CHAR(36) NOT NULL,
    [patientId] CHAR(36) NOT NULL,
    [relationship] NVARCHAR(20) NOT NULL,
    [verificationMethod] NVARCHAR(40) NOT NULL CONSTRAINT [patient_links_verificationMethod_df] DEFAULT 'STAFF_INVITATION',
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [patient_links_createdAt_df] DEFAULT SYSUTCDATETIME(),
    [revokedAt] DATETIME2,
    CONSTRAINT [patient_links_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [patient_links_userId_patientId_key] UNIQUE NONCLUSTERED ([userId],[patientId])
);

-- CreateTable
CREATE TABLE [hospital].[patient_link_invitations] (
    [id] CHAR(36) NOT NULL,
    [patientId] CHAR(36) NOT NULL,
    [createdById] CHAR(36) NOT NULL,
    [tokenHash] CHAR(64) NOT NULL,
    [relationship] NVARCHAR(20) NOT NULL,
    [expiresAt] DATETIME2 NOT NULL,
    [usedAt] DATETIME2,
    [usedById] CHAR(36),
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [patient_link_invitations_createdAt_df] DEFAULT SYSUTCDATETIME(),
    CONSTRAINT [patient_link_invitations_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [patient_link_invitations_tokenHash_key] UNIQUE NONCLUSTERED ([tokenHash])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [patient_links_patientId_revokedAt_idx] ON [hospital].[patient_links]([patientId], [revokedAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [patient_link_invitations_patientId_expiresAt_idx] ON [hospital].[patient_link_invitations]([patientId], [expiresAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [patient_link_invitations_createdById_idx] ON [hospital].[patient_link_invitations]([createdById]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [patient_link_invitations_usedById_idx] ON [hospital].[patient_link_invitations]([usedById]);

-- AddForeignKey
ALTER TABLE [hospital].[auth_identities] ADD CONSTRAINT [auth_identities_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [hospital].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[patient_links] ADD CONSTRAINT [patient_links_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [hospital].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[patient_links] ADD CONSTRAINT [patient_links_patientId_fkey] FOREIGN KEY ([patientId]) REFERENCES [hospital].[patients]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[patient_link_invitations] ADD CONSTRAINT [patient_link_invitations_patientId_fkey] FOREIGN KEY ([patientId]) REFERENCES [hospital].[patients]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[patient_link_invitations] ADD CONSTRAINT [patient_link_invitations_createdById_fkey] FOREIGN KEY ([createdById]) REFERENCES [hospital].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [hospital].[patient_link_invitations] ADD CONSTRAINT [patient_link_invitations_usedById_fkey] FOREIGN KEY ([usedById]) REFERENCES [hospital].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE [hospital].[patient_links] ADD CONSTRAINT [CK_patient_links_relationship] CHECK ([relationship] IN ('SELF','GUARDIAN'));
ALTER TABLE [hospital].[patient_link_invitations] ADD CONSTRAINT [CK_patient_link_invitations_relationship] CHECK ([relationship] IN ('SELF','GUARDIAN'));

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
