-- 001_init_schema.sql
-- Core schema: access control masters, sessions, audit and notifications.
-- Rules: never edit an applied migration (checksum is enforced); add a new numbered file instead.
-- Audit columns: CreatedBy/UpdatedBy/DeletedBy hold the username (survives user deletion), times are UTC.

IF OBJECT_ID(N'dbo.Departments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Departments (
        DepartmentId   INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Departments PRIMARY KEY,
        DepartmentName NVARCHAR(100) NOT NULL,
        Description    NVARCHAR(500) NULL,
        IsActive       BIT NOT NULL CONSTRAINT DF_Departments_IsActive DEFAULT (1),
        IsDeleted      BIT NOT NULL CONSTRAINT DF_Departments_IsDeleted DEFAULT (0),
        CreatedBy      NVARCHAR(100) NOT NULL,
        CreatedAt      DATETIME2(3) NOT NULL CONSTRAINT DF_Departments_CreatedAt DEFAULT (SYSUTCDATETIME()),
        UpdatedBy      NVARCHAR(100) NULL,
        UpdatedAt      DATETIME2(3) NULL,
        DeletedBy      NVARCHAR(100) NULL,
        DeletedAt      DATETIME2(3) NULL
    );
    CREATE UNIQUE INDEX UX_Departments_Name ON dbo.Departments (DepartmentName) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.Roles', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Roles (
        RoleId      INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Roles PRIMARY KEY,
        RoleName    NVARCHAR(100) NOT NULL,
        Description NVARCHAR(500) NULL,
        IsActive    BIT NOT NULL CONSTRAINT DF_Roles_IsActive DEFAULT (1),
        IsSystem    BIT NOT NULL CONSTRAINT DF_Roles_IsSystem DEFAULT (0), -- system roles cannot be deleted/deactivated/edited in access matrix
        IsDeleted   BIT NOT NULL CONSTRAINT DF_Roles_IsDeleted DEFAULT (0),
        CreatedBy   NVARCHAR(100) NOT NULL,
        CreatedAt   DATETIME2(3) NOT NULL CONSTRAINT DF_Roles_CreatedAt DEFAULT (SYSUTCDATETIME()),
        UpdatedBy   NVARCHAR(100) NULL,
        UpdatedAt   DATETIME2(3) NULL,
        DeletedBy   NVARCHAR(100) NULL,
        DeletedAt   DATETIME2(3) NULL
    );
    CREATE UNIQUE INDEX UX_Roles_Name ON dbo.Roles (RoleName) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.RoleDepartments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.RoleDepartments (
        RoleDepartmentId INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_RoleDepartments PRIMARY KEY,
        RoleId           INT NOT NULL CONSTRAINT FK_RoleDepartments_Roles REFERENCES dbo.Roles (RoleId),
        DepartmentId     INT NOT NULL CONSTRAINT FK_RoleDepartments_Departments REFERENCES dbo.Departments (DepartmentId),
        CreatedBy        NVARCHAR(100) NOT NULL,
        CreatedAt        DATETIME2(3) NOT NULL CONSTRAINT DF_RoleDepartments_CreatedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT UX_RoleDepartments_Pair UNIQUE (RoleId, DepartmentId)
    );
    CREATE INDEX IX_RoleDepartments_DepartmentId ON dbo.RoleDepartments (DepartmentId);
END;

IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Users (
        UserId       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Users PRIMARY KEY,
        Username     NVARCHAR(100) NOT NULL,
        PasswordHash NVARCHAR(100) NOT NULL,
        FullName     NVARCHAR(150) NOT NULL,
        Email        NVARCHAR(256) NOT NULL,
        DepartmentId INT NOT NULL CONSTRAINT FK_Users_Departments REFERENCES dbo.Departments (DepartmentId),
        RoleId       INT NOT NULL CONSTRAINT FK_Users_Roles REFERENCES dbo.Roles (RoleId),
        IsActive     BIT NOT NULL CONSTRAINT DF_Users_IsActive DEFAULT (1),
        IsDeleted    BIT NOT NULL CONSTRAINT DF_Users_IsDeleted DEFAULT (0),
        LastLoginAt  DATETIME2(3) NULL,
        CreatedBy    NVARCHAR(100) NOT NULL,
        CreatedAt    DATETIME2(3) NOT NULL CONSTRAINT DF_Users_CreatedAt DEFAULT (SYSUTCDATETIME()),
        UpdatedBy    NVARCHAR(100) NULL,
        UpdatedAt    DATETIME2(3) NULL,
        DeletedBy    NVARCHAR(100) NULL,
        DeletedAt    DATETIME2(3) NULL
    );
    CREATE UNIQUE INDEX UX_Users_Username ON dbo.Users (Username) WHERE IsDeleted = 0;
    CREATE INDEX IX_Users_FullName ON dbo.Users (FullName) WHERE IsDeleted = 0;
    CREATE INDEX IX_Users_Email ON dbo.Users (Email) WHERE IsDeleted = 0;
    CREATE INDEX IX_Users_RoleId ON dbo.Users (RoleId) WHERE IsDeleted = 0;
    CREATE INDEX IX_Users_DepartmentId ON dbo.Users (DepartmentId) WHERE IsDeleted = 0;
END;

IF OBJECT_ID(N'dbo.Screens', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Screens (
        ScreenId  INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Screens PRIMARY KEY,
        ScreenKey NVARCHAR(50) NOT NULL CONSTRAINT UX_Screens_Key UNIQUE, -- stable identifier used by API and UI
        NameKey   NVARCHAR(100) NOT NULL,                                  -- i18n key for the menu label
        Route     NVARCHAR(200) NOT NULL,
        MenuGroup NVARCHAR(50) NOT NULL,
        SortOrder INT NOT NULL,
        IsActive  BIT NOT NULL CONSTRAINT DF_Screens_IsActive DEFAULT (1)
    );
END;

IF OBJECT_ID(N'dbo.RoleScreenAccess', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.RoleScreenAccess (
        RoleId    INT NOT NULL CONSTRAINT FK_RoleScreenAccess_Roles REFERENCES dbo.Roles (RoleId),
        ScreenId  INT NOT NULL CONSTRAINT FK_RoleScreenAccess_Screens REFERENCES dbo.Screens (ScreenId),
        CanRead   BIT NOT NULL,
        CanWrite  BIT NOT NULL,
        UpdatedBy NVARCHAR(100) NOT NULL,
        UpdatedAt DATETIME2(3) NOT NULL CONSTRAINT DF_RoleScreenAccess_UpdatedAt DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_RoleScreenAccess PRIMARY KEY (RoleId, ScreenId),
        CONSTRAINT CK_RoleScreenAccess_WriteImpliesRead CHECK (CanWrite = 0 OR CanRead = 1)
    );
END;

IF OBJECT_ID(N'dbo.RefreshTokens', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.RefreshTokens (
        TokenId           UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_RefreshTokens PRIMARY KEY, -- JWT "jti"
        FamilyId          UNIQUEIDENTIFIER NOT NULL,                                          -- one family = one login session
        UserId            INT NOT NULL CONSTRAINT FK_RefreshTokens_Users REFERENCES dbo.Users (UserId),
        TokenHash         CHAR(64) NOT NULL,                                                  -- sha256 hex of the token, never the token
        IssuedAt          DATETIME2(3) NOT NULL CONSTRAINT DF_RefreshTokens_IssuedAt DEFAULT (SYSUTCDATETIME()),
        ExpiresAt         DATETIME2(3) NOT NULL,
        FamilyCreatedAt   DATETIME2(3) NOT NULL,                                              -- start of the session, drives the absolute cap
        RevokedAt         DATETIME2(3) NULL,
        RevokedReason     NVARCHAR(30) NULL,                                                  -- ROTATED | LOGOUT | REUSE_DETECTED | USER_DISABLED | SESSION_EXPIRED
        ReplacedByTokenId UNIQUEIDENTIFIER NULL,
        IpAddress         NVARCHAR(45) NULL,
        UserAgent         NVARCHAR(300) NULL
    );
    CREATE INDEX IX_RefreshTokens_FamilyId ON dbo.RefreshTokens (FamilyId);
    CREATE INDEX IX_RefreshTokens_UserId ON dbo.RefreshTokens (UserId);
    CREATE INDEX IX_RefreshTokens_ExpiresAt ON dbo.RefreshTokens (ExpiresAt);
END;

IF OBJECT_ID(N'dbo.AuditLogs', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AuditLogs (
        AuditId     BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_AuditLogs PRIMARY KEY,
        EntityType  NVARCHAR(50) NOT NULL,
        EntityId    NVARCHAR(50) NOT NULL,
        Action      NVARCHAR(20) NOT NULL, -- CREATE | UPDATE | DELETE | LOGIN | LOGOUT
        OldValues   NVARCHAR(MAX) NULL,
        NewValues   NVARCHAR(MAX) NULL,
        PerformedBy NVARCHAR(100) NOT NULL,
        PerformedAt DATETIME2(3) NOT NULL CONSTRAINT DF_AuditLogs_PerformedAt DEFAULT (SYSUTCDATETIME()),
        IpAddress   NVARCHAR(45) NULL,
        RequestId   NVARCHAR(64) NULL
    );
    CREATE INDEX IX_AuditLogs_EntityType ON dbo.AuditLogs (EntityType, AuditId DESC);
    CREATE INDEX IX_AuditLogs_PerformedBy ON dbo.AuditLogs (PerformedBy, AuditId DESC);
END;

IF OBJECT_ID(N'dbo.Notifications', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Notifications (
        NotificationId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Notifications PRIMARY KEY,
        UserId         INT NOT NULL CONSTRAINT FK_Notifications_Users REFERENCES dbo.Users (UserId),
        Type           NVARCHAR(20) NOT NULL, -- info | success | warning | error
        TitleKey       NVARCHAR(100) NOT NULL, -- i18n keys are translated by the UI
        MessageKey     NVARCHAR(100) NOT NULL,
        Params         NVARCHAR(1000) NULL,    -- JSON object used for i18n interpolation
        IsRead         BIT NOT NULL CONSTRAINT DF_Notifications_IsRead DEFAULT (0),
        CreatedAt      DATETIME2(3) NOT NULL CONSTRAINT DF_Notifications_CreatedAt DEFAULT (SYSUTCDATETIME()),
        ReadAt         DATETIME2(3) NULL
    );
    CREATE INDEX IX_Notifications_User ON dbo.Notifications (UserId, NotificationId DESC);
    CREATE INDEX IX_Notifications_Unread ON dbo.Notifications (UserId) WHERE IsRead = 0;
END;
