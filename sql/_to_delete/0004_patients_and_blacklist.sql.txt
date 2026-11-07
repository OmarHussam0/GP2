USE DentalClinicDB_dev;
GO

-- ===== جداول القوائم (لازم تنعمل قبل المرضى) =====
IF OBJECT_ID(N'dbo.genders', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.genders (
        id          BIGINT IDENTITY(1,1) PRIMARY KEY,
        code        NVARCHAR(30)  NOT NULL UNIQUE,
        name_ar     NVARCHAR(50)  NOT NULL,
        is_active   BIT           NOT NULL CONSTRAINT DF_genders_is_active DEFAULT 1
    );
END
GO

IF OBJECT_ID(N'dbo.marital_statuses', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.marital_statuses (
        id          BIGINT IDENTITY(1,1) PRIMARY KEY,
        code        NVARCHAR(30)  NOT NULL UNIQUE,
        name_ar     NVARCHAR(50)  NOT NULL,
        is_active   BIT           NOT NULL CONSTRAINT DF_marital_is_active DEFAULT 1
    );
END
GO

IF OBJECT_ID(N'dbo.nationalities', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.nationalities (
        id          BIGINT IDENTITY(1,1) PRIMARY KEY,
        code        NVARCHAR(30)  NOT NULL UNIQUE,
        name_ar     NVARCHAR(80)  NOT NULL,
        is_active   BIT           NOT NULL CONSTRAINT DF_nationalities_is_active DEFAULT 1
    );
END
GO

IF OBJECT_ID(N'dbo.patient_statuses', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.patient_statuses (
        id          BIGINT IDENTITY(1,1) PRIMARY KEY,
        code        NVARCHAR(30)  NOT NULL UNIQUE,
        name_ar     NVARCHAR(50)  NOT NULL,
        is_active   BIT           NOT NULL CONSTRAINT DF_patient_statuses_is_active DEFAULT 1
    );
END
GO

-- بيانات القوائم الأولية (تُضاف مرة واحدة فقط)
IF NOT EXISTS (SELECT 1 FROM dbo.genders WHERE code = N'Male')
    INSERT INTO dbo.genders (code, name_ar) VALUES (N'Male', N'ذكر');
IF NOT EXISTS (SELECT 1 FROM dbo.genders WHERE code = N'Female')
    INSERT INTO dbo.genders (code, name_ar) VALUES (N'Female', N'أنثى');

IF NOT EXISTS (SELECT 1 FROM dbo.marital_statuses WHERE code = N'Single')
    INSERT INTO dbo.marital_statuses (code, name_ar) VALUES (N'Single', N'أعزب');
IF NOT EXISTS (SELECT 1 FROM dbo.marital_statuses WHERE code = N'Married')
    INSERT INTO dbo.marital_statuses (code, name_ar) VALUES (N'Married', N'متزوج');
IF NOT EXISTS (SELECT 1 FROM dbo.marital_statuses WHERE code = N'Divorced')
    INSERT INTO dbo.marital_statuses (code, name_ar) VALUES (N'Divorced', N'مطلق');
IF NOT EXISTS (SELECT 1 FROM dbo.marital_statuses WHERE code = N'Widowed')
    INSERT INTO dbo.marital_statuses (code, name_ar) VALUES (N'Widowed', N'أرمل');

IF NOT EXISTS (SELECT 1 FROM dbo.nationalities WHERE code = N'Jordanian')
    INSERT INTO dbo.nationalities (code, name_ar) VALUES (N'Jordanian', N'أردني');
IF NOT EXISTS (SELECT 1 FROM dbo.nationalities WHERE code = N'Other')
    INSERT INTO dbo.nationalities (code, name_ar) VALUES (N'Other', N'غير أردني');

IF NOT EXISTS (SELECT 1 FROM dbo.patient_statuses WHERE code = N'Active')
    INSERT INTO dbo.patient_statuses (code, name_ar) VALUES (N'Active', N'فعّال');
IF NOT EXISTS (SELECT 1 FROM dbo.patient_statuses WHERE code = N'Inactive')
    INSERT INTO dbo.patient_statuses (code, name_ar) VALUES (N'Inactive', N'غير فعّال');
GO

-- ===== المرضى =====
IF OBJECT_ID(N'dbo.patients', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.patients (
        id                  BIGINT IDENTITY(1,1) PRIMARY KEY,
        code                NVARCHAR(30)  NOT NULL UNIQUE,
        branch_id           BIGINT        NOT NULL CONSTRAINT FK_patients_branches REFERENCES dbo.branches(id),
        first_name_ar       NVARCHAR(100) NULL,
        father_name_ar      NVARCHAR(100) NULL,
        grandfather_name_ar NVARCHAR(100) NULL,
        family_name_ar      NVARCHAR(100) NULL,
        name_complete       AS (CASE WHEN first_name_ar IS NOT NULL
                                      AND father_name_ar IS NOT NULL
                                      AND grandfather_name_ar IS NOT NULL
                                      AND family_name_ar IS NOT NULL
                                 THEN 1 ELSE 0 END) PERSISTED,
        gender_id           BIGINT        NULL CONSTRAINT FK_patients_genders REFERENCES dbo.genders(id),
        marital_status_id   BIGINT        NULL CONSTRAINT FK_patients_marital REFERENCES dbo.marital_statuses(id),
        nationality_id      BIGINT        NULL CONSTRAINT FK_patients_nationalities REFERENCES dbo.nationalities(id),
        birth_date          DATE          NULL,
        mobile              NVARCHAR(20)  NULL,
        phone               NVARCHAR(20)  NULL,
        national_id         NVARCHAR(30)  NULL,
        passport_no         NVARCHAR(30)  NULL,
        address             NVARCHAR(300) NULL,
        status_id           BIGINT        NOT NULL CONSTRAINT FK_patients_status REFERENCES dbo.patient_statuses(id),
        is_deleted          BIT           NOT NULL CONSTRAINT DF_patients_is_deleted DEFAULT 0,
        created_at          DATETIME2     NOT NULL CONSTRAINT DF_patients_created_at DEFAULT SYSDATETIME(),
        created_by          BIGINT        NULL CONSTRAINT FK_patients_created_by REFERENCES dbo.users(id),
        updated_at          DATETIME2     NULL,
        updated_by          BIGINT        NULL CONSTRAINT FK_patients_updated_by REFERENCES dbo.users(id),
        row_version         ROWVERSION
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_patients_national_id')
BEGIN
    CREATE INDEX IX_patients_national_id ON dbo.patients(national_id);
END
GO

-- ===== علامات المريض (مثل: مرفوض سابقًا) =====
IF OBJECT_ID(N'dbo.patient_flags', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.patient_flags (
        id          BIGINT IDENTITY(1,1) PRIMARY KEY,
        patient_id  BIGINT        NOT NULL CONSTRAINT FK_patient_flags_patients REFERENCES dbo.patients(id),
        flag_code   NVARCHAR(50)  NOT NULL,
        note        NVARCHAR(500) NULL,
        is_active   BIT           NOT NULL CONSTRAINT DF_patient_flags_is_active DEFAULT 1,
        created_at  DATETIME2     NOT NULL CONSTRAINT DF_patient_flags_created_at DEFAULT SYSDATETIME(),
        created_by  BIGINT        NULL CONSTRAINT FK_patient_flags_created_by REFERENCES dbo.users(id)
    );
END
GO

-- ===== القائمة السوداء =====
IF OBJECT_ID(N'dbo.blacklist_entries', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.blacklist_entries (
        id           BIGINT IDENTITY(1,1) PRIMARY KEY,
        national_id  NVARCHAR(30)  NULL,
        passport_no  NVARCHAR(30)  NULL,
        full_name_ar NVARCHAR(200) NULL,
        reason       NVARCHAR(500) NOT NULL,
        patient_id   BIGINT       NULL CONSTRAINT FK_blacklist_patients REFERENCES dbo.patients(id),
        is_active    BIT          NOT NULL CONSTRAINT DF_blacklist_is_active DEFAULT 1,
        is_deleted   BIT          NOT NULL CONSTRAINT DF_blacklist_is_deleted DEFAULT 0,
        created_at   DATETIME2    NOT NULL CONSTRAINT DF_blacklist_created_at DEFAULT SYSDATETIME(),
        created_by   BIGINT       NULL CONSTRAINT FK_blacklist_created_by REFERENCES dbo.users(id),
        CONSTRAINT CK_blacklist_has_id CHECK (national_id IS NOT NULL OR passport_no IS NOT NULL)
    );
END
GO

-- منع تكرار الرقم الوطني أو الجواز في القائمة النشطة فقط
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_blacklist_national_id')
BEGIN
    CREATE UNIQUE INDEX UX_blacklist_national_id ON dbo.blacklist_entries(national_id)
        WHERE national_id IS NOT NULL AND is_active = 1 AND is_deleted = 0;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_blacklist_passport_no')
BEGIN
    CREATE UNIQUE INDEX UX_blacklist_passport_no ON dbo.blacklist_entries(passport_no)
        WHERE passport_no IS NOT NULL AND is_active = 1 AND is_deleted = 0;
END
GO

-- التحقق
SELECT name FROM sys.tables ORDER BY name;
SELECT SYSDATETIME() AS server_local_time, SYSDATETIMEOFFSET() AS server_with_offset;
GO