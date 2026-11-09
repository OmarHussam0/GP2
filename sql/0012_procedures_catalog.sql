USE DentalClinicDB_dev;
GO

-- 0012: كتالوج الإجراءات (أنواع الإجراءات، وحدات القياس، الإجراءات)
-- آمن للتشغيل أكثر من مرة (idempotent). شغّله بصلاحيات Windows Authentication

-- ===== أنواع الإجراءات =====
IF OBJECT_ID(N'dbo.procedure_types', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.procedure_types (
        id        BIGINT IDENTITY(1,1) PRIMARY KEY,
        name_ar   NVARCHAR(50) NOT NULL,
        name_en   NVARCHAR(50) NULL,
        is_active BIT NOT NULL CONSTRAINT DF_procedure_types_is_active DEFAULT 1
    );
END
GO

-- ===== وحدات القياس =====
IF OBJECT_ID(N'dbo.measurement_units', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.measurement_units (
        id        BIGINT IDENTITY(1,1) PRIMARY KEY,
        name_ar   NVARCHAR(50) NOT NULL,
        name_en   NVARCHAR(50) NULL,
        is_active BIT NOT NULL CONSTRAINT DF_measurement_units_is_active DEFAULT 1
    );
END
GO

-- ===== الإجراءات =====
IF OBJECT_ID(N'dbo.procedures', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.procedures (
        id                  BIGINT IDENTITY(1,1) PRIMARY KEY,
        code                NVARCHAR(30)  NULL,
        name_ar             NVARCHAR(100) NOT NULL,
        name_en             NVARCHAR(100) NULL,
        procedure_type_id   BIGINT NULL CONSTRAINT FK_procedures_procedure_types REFERENCES dbo.procedure_types(id),
        measurement_unit_id BIGINT NULL CONSTRAINT FK_procedures_measurement_units REFERENCES dbo.measurement_units(id),
        default_price       DECIMAL(12,2) NULL,
        level               NVARCHAR(10) NOT NULL CONSTRAINT CK_procedures_level CHECK (level IN (N'tooth', N'other')),
        is_active           BIT NOT NULL CONSTRAINT DF_procedures_is_active DEFAULT 1,
        is_deleted          BIT NOT NULL CONSTRAINT DF_procedures_is_deleted DEFAULT 0,
        created_at          DATETIME2 NOT NULL CONSTRAINT DF_procedures_created_at DEFAULT SYSDATETIME()
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_procedures_level' AND object_id = OBJECT_ID(N'dbo.procedures'))
    CREATE INDEX IX_procedures_level ON dbo.procedures (level, is_deleted, is_active);
GO

-- ===== بيانات أولية =====
IF NOT EXISTS (SELECT 1 FROM dbo.procedure_types WHERE name_ar = N'علاجات')
    INSERT INTO dbo.procedure_types (name_ar, name_en) VALUES (N'علاجات', N'Treatments');
IF NOT EXISTS (SELECT 1 FROM dbo.procedure_types WHERE name_ar = N'تركيبات')
    INSERT INTO dbo.procedure_types (name_ar, name_en) VALUES (N'تركيبات', N'Prosthetics');
IF NOT EXISTS (SELECT 1 FROM dbo.procedure_types WHERE name_ar = N'زراعة أسنان')
    INSERT INTO dbo.procedure_types (name_ar, name_en) VALUES (N'زراعة أسنان', N'Dental implants');
IF NOT EXISTS (SELECT 1 FROM dbo.procedure_types WHERE name_ar = N'طقم')
    INSERT INTO dbo.procedure_types (name_ar, name_en) VALUES (N'طقم', N'Denture');
IF NOT EXISTS (SELECT 1 FROM dbo.procedure_types WHERE name_ar = N'رفع جيب')
    INSERT INTO dbo.procedure_types (name_ar, name_en) VALUES (N'رفع جيب', N'Sinus lift');
IF NOT EXISTS (SELECT 1 FROM dbo.procedure_types WHERE name_ar = N'غشاء')
    INSERT INTO dbo.procedure_types (name_ar, name_en) VALUES (N'غشاء', N'Membrane');
IF NOT EXISTS (SELECT 1 FROM dbo.procedure_types WHERE name_ar = N'تقويم')
    INSERT INTO dbo.procedure_types (name_ar, name_en) VALUES (N'تقويم', N'Orthodontics');
IF NOT EXISTS (SELECT 1 FROM dbo.procedure_types WHERE name_ar = N'بار')
    INSERT INTO dbo.procedure_types (name_ar, name_en) VALUES (N'بار', N'Bar');
IF NOT EXISTS (SELECT 1 FROM dbo.procedure_types WHERE name_ar = N'زراعة عظم')
    INSERT INTO dbo.procedure_types (name_ar, name_en) VALUES (N'زراعة عظم', N'Bone graft');
IF NOT EXISTS (SELECT 1 FROM dbo.procedure_types WHERE name_ar = N'حارس ليلي')
    INSERT INTO dbo.procedure_types (name_ar, name_en) VALUES (N'حارس ليلي', N'Night guard');

IF NOT EXISTS (SELECT 1 FROM dbo.measurement_units WHERE name_ar = N'وحدة')
    INSERT INTO dbo.measurement_units (name_ar, name_en) VALUES (N'وحدة', N'Unit');
IF NOT EXISTS (SELECT 1 FROM dbo.measurement_units WHERE name_ar = N'قطعة')
    INSERT INTO dbo.measurement_units (name_ar, name_en) VALUES (N'قطعة', N'Piece');
IF NOT EXISTS (SELECT 1 FROM dbo.measurement_units WHERE name_ar = N'غرام')
    INSERT INTO dbo.measurement_units (name_ar, name_en) VALUES (N'غرام', N'Gram');
IF NOT EXISTS (SELECT 1 FROM dbo.measurement_units WHERE name_ar = N'طقم')
    INSERT INTO dbo.measurement_units (name_ar, name_en) VALUES (N'طقم', N'Set');
GO
