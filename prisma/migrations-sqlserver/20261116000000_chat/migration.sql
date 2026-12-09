CREATE TABLE [hospital].[chat_sessions] (
  [id] CHAR(64) NOT NULL,
  [userId] CHAR(36),
  [patientId] CHAR(36),
  [revision] INT NOT NULL CONSTRAINT [chat_sessions_revision_df] DEFAULT 0,
  [draft] NVARCHAR(MAX) NOT NULL,
  [updatedAt] DATETIME2 NOT NULL,
  CONSTRAINT [chat_sessions_pkey] PRIMARY KEY ([id])
);
CREATE INDEX [chat_sessions_updatedAt_idx] ON [hospital].[chat_sessions]([updatedAt]);

CREATE TABLE [hospital].[chat_messages] (
  [sessionId] CHAR(64) NOT NULL,
  [revision] INT NOT NULL,
  [requestId] CHAR(36) NOT NULL,
  [inputHash] CHAR(64) NOT NULL,
  [userText] NVARCHAR(1000) NOT NULL,
  [reply] NVARCHAR(MAX) NOT NULL,
  [createdAt] DATETIME2 NOT NULL CONSTRAINT [chat_messages_createdAt_df] DEFAULT SYSUTCDATETIME(),
  CONSTRAINT [chat_messages_pkey] PRIMARY KEY ([sessionId], [revision]),
  CONSTRAINT [chat_messages_sessionId_requestId_key] UNIQUE ([sessionId], [requestId]),
  CONSTRAINT [chat_messages_sessionId_fkey] FOREIGN KEY ([sessionId]) REFERENCES [hospital].[chat_sessions]([id]) ON DELETE CASCADE ON UPDATE NO ACTION
);


ALTER TABLE [hospital].[hospital_info] ADD [serviceInfo] NVARCHAR(3000) NULL, [pricingInfo] NVARCHAR(3000) NULL;
