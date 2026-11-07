USE DentalClinicDB_dev;
GO

-- المستخدمون (حسابات الدخول)
IF OBJECT_ID(N'dbo.users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.users (
        id                          BIGINT IDENTITY(1,1) PRIMARY KEY,
        username                    NVARCHAR(50)  NOT NULL UNIQUE,
        full_name                   NVARCHAR(150) NOT NULL,
        email                       NVARCHAR(150) NULL,
        mobile                      NVARCHAR(20)  NULL,
        password_hash               NVARCHAR(256) NOT NULL,
        is_active                   BIT           NOT NULL CONSTRAINT DF_users_is_active DEFAULT 1,
        is_locked                   BIT           NOT NULL CONSTRAINT DF_users_is_locked DEFAULT 0,
        failed_attempts             INT           NOT NULL CONSTRAINT DF_users_failed DEFAULT 0,
        locked_at                   DATETIME2     NULL,
        password_change_interval_days INT         NOT NULL CONSTRAINT DF_users_pwd_interval DEFAULT 0,
        language_code               NVARCHAR(5)  NOT NULL CONSTRAINT DF_users_language DEFAULT N'ar',
        created_at                  DATETIME2     NOT NULL CONSTRAINT DF_users_created_at DEFAULT SYSDATETIME()
    );
END
GO

-- الأدوار
IF OBJECT_ID(N'dbo.roles', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.roles (
        id          BIGINT IDENTITY(1,1) PRIMARY KEY,
        code        NVARCHAR(50)  NOT NULL UNIQUE,
        name_ar     NVARCHAR(100) NOT NULL,
        name_en     NVARCHAR(100) NULL,
        is_active   BIT           NOT NULL CONSTRAINT DF_roles_is_active DEFAULT 1
    );
END
GO

-- ربط المستخدم بدوره (المستخدم يمكن أن يكون له أكثر من دور)
IF OBJECT_ID(N'dbo.user_roles', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.user_roles (
        user_id  BIGINT NOT NULL CONSTRAINT FK_user_roles_users REFERENCES dbo.users(id),
        role_id  BIGINT NOT NULL CONSTRAINT FK_user_roles_roles REFERENCES dbo.roles(id),
        CONSTRAINT PK_user_roles PRIMARY KEY (user_id, role_id)
    );
END
GO

-- الموظفون (البيانات الوظيفية، ولكل موظف حساب دخول)
IF OBJECT_ID(N'dbo.employees', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.employees (
        id            BIGINT IDENTITY(1,1) PRIMARY KEY,
        branch_id     BIGINT        NOT NULL CONSTRAINT FK_employees_branches REFERENCES dbo.branches(id),
        user_id       BIGINT        NOT NULL UNIQUE CONSTRAINT FK_employees_users REFERENCES dbo.users(id),
        name_ar       NVARCHAR(150) NOT NULL,
        name_en       NVARCHAR(150) NULL,
        job_title_ar  NVARCHAR(100) NULL,
        mobile        NVARCHAR(20)  NULL,
        is_sales      BIT           NOT NULL CONSTRAINT DF_employees_is_sales DEFAULT 0,
        is_active     BIT           NOT NULL CONSTRAINT DF_employees_is_active DEFAULT 1,
        created_at    DATETIME2     NOT NULL CONSTRAINT DF_employees_created_at DEFAULT SYSDATETIME()
    );
END
GO

-- الأدوار الأساسية (تُضاف مرة واحدة فقط)
IF NOT EXISTS (SELECT 1 FROM dbo.roles WHERE code = N'ClinicReception')
    INSERT INTO dbo.roles (code, name_ar, name_en) VALUES (N'ClinicReception', N'الاستقبال', N'Reception');
IF NOT EXISTS (SELECT 1 FROM dbo.roles WHERE code = N'Doctor')
    INSERT INTO dbo.roles (code, name_ar, name_en) VALUES (N'Doctor', N'الطبيب', N'Doctor');
IF NOT EXISTS (SELECT 1 FROM dbo.roles WHERE code = N'Sales')
    INSERT INTO dbo.roles (code, name_ar, name_en) VALUES (N'Sales', N'المبيعات', N'Sales');
IF NOT EXISTS (SELECT 1 FROM dbo.roles WHERE code = N'CreditAndSales')
    INSERT INTO dbo.roles (code, name_ar, name_en) VALUES (N'CreditAndSales', N'الائتمان', N'Credit');
IF NOT EXISTS (SELECT 1 FROM dbo.roles WHERE code = N'FinancialInvestigation')
    INSERT INTO dbo.roles (code, name_ar, name_en) VALUES (N'FinancialInvestigation', N'التحقيق المالي', N'Financial Investigation');
IF NOT EXISTS (SELECT 1 FROM dbo.roles WHERE code = N'Legal')
    INSERT INTO dbo.roles (code, name_ar, name_en) VALUES (N'Legal', N'القانونية', N'Legal');
IF NOT EXISTS (SELECT 1 FROM dbo.roles WHERE code = N'LabManager')
    INSERT INTO dbo.roles (code, name_ar, name_en) VALUES (N'LabManager', N'مدير المختبر', N'Lab Manager');
IF NOT EXISTS (SELECT 1 FROM dbo.roles WHERE code = N'Manager')
    INSERT INTO dbo.roles (code, name_ar, name_en) VALUES (N'Manager', N'المدير', N'Manager');
IF NOT EXISTS (SELECT 1 FROM dbo.roles WHERE code = N'Admin')
    INSERT INTO dbo.roles (code, name_ar, name_en) VALUES (N'Admin', N'الأدمن', N'Admin');
GO

-- التحقق
SELECT code, name_ar FROM dbo.roles ORDER BY code;
GO