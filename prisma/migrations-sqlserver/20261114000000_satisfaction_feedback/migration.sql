CREATE TABLE [hospital].[satisfaction_feedback] (
  [id] CHAR(36) NOT NULL,
  [userId] CHAR(36) NOT NULL,
  [patientId] CHAR(36) NOT NULL,
  [rating] INT NOT NULL,
  [comment] NVARCHAR(2000) NOT NULL,
  [createdAt] DATETIME2 NOT NULL CONSTRAINT [satisfaction_feedback_createdAt_df] DEFAULT SYSUTCDATETIME(),
  CONSTRAINT [satisfaction_feedback_pkey] PRIMARY KEY ([id]),
  CONSTRAINT [satisfaction_feedback_rating_check] CHECK ([rating] BETWEEN 1 AND 5),
  CONSTRAINT [satisfaction_feedback_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [hospital].[users]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT [satisfaction_feedback_patientId_fkey] FOREIGN KEY ([patientId]) REFERENCES [hospital].[patients]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION
);
CREATE INDEX [satisfaction_feedback_patientId_createdAt_idx] ON [hospital].[satisfaction_feedback]([patientId], [createdAt]);
