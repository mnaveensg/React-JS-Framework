-- 003_mfa.sql
-- Second sign-in factor: one linked Google account per user plus single-use recovery codes.
-- Rows are removed when an administrator resets a user's MFA, which forces enrolment at the next sign-in.

IF OBJECT_ID(N'dbo.UserMfa', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.UserMfa (
        UserId      INT NOT NULL CONSTRAINT PK_UserMfa PRIMARY KEY CONSTRAINT FK_UserMfa_Users REFERENCES dbo.Users (UserId),
        GoogleSub   NVARCHAR(64) NOT NULL,  -- stable Google account id ("sub" claim), never the email
        GoogleEmail NVARCHAR(256) NOT NULL, -- shown to administrators only
        EnrolledAt  DATETIME2(3) NOT NULL CONSTRAINT DF_UserMfa_EnrolledAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UX_UserMfa_GoogleSub UNIQUE (GoogleSub)
    );
END;

IF OBJECT_ID(N'dbo.MfaRecoveryCodes', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.MfaRecoveryCodes (
        RecoveryCodeId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_MfaRecoveryCodes PRIMARY KEY,
        UserId         INT NOT NULL CONSTRAINT FK_MfaRecoveryCodes_Users REFERENCES dbo.Users (UserId),
        CodeHash       CHAR(64) NOT NULL,   -- keyed HMAC-SHA256 hex, never the code
        UsedAt         DATETIME2(3) NULL,
        CreatedAt      DATETIME2(3) NOT NULL CONSTRAINT DF_MfaRecoveryCodes_CreatedAt DEFAULT (SYSUTCDATETIME())
    );
    CREATE UNIQUE INDEX UX_MfaRecoveryCodes_UserCode ON dbo.MfaRecoveryCodes (UserId, CodeHash);
END;
