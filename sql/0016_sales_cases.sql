USE DentalClinicDB_dev;
GO

-- 0016: مرحلة المبيعات - الحالات (cases)، الصفقات، الأقساط، الكفلاء
-- سير العمل المبسّط: الاستشارة -> المبيعات -> القانونية -> مكتمل
-- آمن للتشغيل أكثر من مرة (idempotent). شغّله بـ Windows Authentication

-- ===== مراحل الحالة =====
IF OBJECT_ID(N'dbo.case_stages', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.case_stages (
        id         BIGINT IDENTITY(1,1) PRIMARY KEY,
        code       NVARCHAR(20) NOT NULL CONSTRAINT UQ_case_stages_code UNIQUE,
        name_ar    NVARCHAR(50) NOT NULL,
        name_en    NVARCHAR(50) NOT NULL,
        sort_order INT NOT NULL,
        is_active  BIT NOT NULL CONSTRAINT DF_case_stages_active DEFAULT 1
    );
END
GO

INSERT INTO dbo.case_stages (code, name_ar, name_en, sort_order)
SELECT v.code, v.name_ar, v.name_en, v.sort_order
FROM (VALUES
    (N'Sales',     N'مبيعات',  N'Sales',     1),
    (N'Legal',     N'قانونية', N'Legal',     2),
    (N'Completed', N'مكتمل',   N'Completed', 3),
    (N'Cancelled', N'ملغى',    N'Cancelled', 4),
    (N'Rejected',  N'مرفوض',   N'Rejected',  5)
) AS v(code, name_ar, name_en, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM dbo.case_stages s WHERE s.code = v.code);
GO

-- ===== الحالات =====
IF OBJECT_ID(N'dbo.cases', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.cases (
        id                    BIGINT IDENTITY(1,1) PRIMARY KEY,
        consultation_id       BIGINT NOT NULL CONSTRAINT UQ_cases_consultation UNIQUE
                                CONSTRAINT FK_cases_consultations REFERENCES dbo.consultations(id),
        patient_id            BIGINT NOT NULL CONSTRAINT FK_cases_patients REFERENCES dbo.patients(id),
        branch_id             BIGINT NOT NULL CONSTRAINT FK_cases_branches REFERENCES dbo.branches(id),
        current_stage_id      BIGINT NOT NULL CONSTRAINT FK_cases_stage REFERENCES dbo.case_stages(id),
        chosen_plan_code      NVARCHAR(1) NULL CONSTRAINT CK_cases_plan CHECK (chosen_plan_code IN (N'A', N'B')),
        ids_verified          BIT NOT NULL CONSTRAINT DF_cases_ids DEFAULT 0,
        down_payment_received BIT NOT NULL CONSTRAINT DF_cases_down DEFAULT 0,
        created_at            DATETIME2 NOT NULL CONSTRAINT DF_cases_created DEFAULT SYSDATETIME(),
        last_activity_at      DATETIME2 NOT NULL CONSTRAINT DF_cases_activity DEFAULT SYSDATETIME(),
        is_deleted            BIT NOT NULL CONSTRAINT DF_cases_deleted DEFAULT 0,
        row_version           ROWVERSION
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_cases_stage' AND object_id = OBJECT_ID(N'dbo.cases'))
    CREATE INDEX IX_cases_stage ON dbo.cases (current_stage_id, is_deleted);
GO

-- ===== الصفقات (صفقة حالية واحدة لكل حالة حاليًا) =====
IF OBJECT_ID(N'dbo.deals', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.deals (
        id                      BIGINT IDENTITY(1,1) PRIMARY KEY,
        case_id                 BIGINT NOT NULL CONSTRAINT FK_deals_cases REFERENCES dbo.cases(id),
        plan_code               NVARCHAR(1) NOT NULL CONSTRAINT CK_deals_plan CHECK (plan_code IN (N'A', N'B')),
        total_before_discount   DECIMAL(12,3) NOT NULL,
        discount                DECIMAL(12,3) NOT NULL CONSTRAINT DF_deals_discount DEFAULT 0,
        final_amount            DECIMAL(12,3) NOT NULL,
        payment_type            NVARCHAR(12) NOT NULL CONSTRAINT CK_deals_payment CHECK (payment_type IN (N'cash', N'installments')),
        down_payment            DECIMAL(12,3) NOT NULL CONSTRAINT DF_deals_down DEFAULT 0,
        installments_count      INT NOT NULL CONSTRAINT DF_deals_count DEFAULT 0,
        period_days             INT NOT NULL CONSTRAINT DF_deals_period DEFAULT 30,
        first_due_date          DATE NULL,
        last_installment_amount DECIMAL(12,3) NULL,
        created_at              DATETIME2 NOT NULL CONSTRAINT DF_deals_created DEFAULT SYSDATETIME()
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_deals_case' AND object_id = OBJECT_ID(N'dbo.deals'))
    CREATE INDEX IX_deals_case ON dbo.deals (case_id);
GO

-- ===== الأقساط =====
IF OBJECT_ID(N'dbo.installments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.installments (
        id       BIGINT IDENTITY(1,1) PRIMARY KEY,
        deal_id  BIGINT NOT NULL CONSTRAINT FK_installments_deals REFERENCES dbo.deals(id),
        seq_no   INT NOT NULL,
        due_date DATE NOT NULL,
        amount   DECIMAL(12,3) NOT NULL,
        CONSTRAINT UQ_installments_seq UNIQUE (deal_id, seq_no)
    );
END
GO

-- ===== الكفلاء =====
IF OBJECT_ID(N'dbo.guarantors', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.guarantors (
        id          BIGINT IDENTITY(1,1) PRIMARY KEY,
        name_ar     NVARCHAR(150) NOT NULL,
        national_id NVARCHAR(30) NULL,
        phone       NVARCHAR(20) NULL,
        created_at  DATETIME2 NOT NULL CONSTRAINT DF_guarantors_created DEFAULT SYSDATETIME(),
        is_deleted  BIT NOT NULL CONSTRAINT DF_guarantors_deleted DEFAULT 0
    );
END
GO

IF OBJECT_ID(N'dbo.case_guarantors', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.case_guarantors (
        id           BIGINT IDENTITY(1,1) PRIMARY KEY,
        case_id      BIGINT NOT NULL CONSTRAINT FK_case_guarantors_cases REFERENCES dbo.cases(id),
        guarantor_id BIGINT NOT NULL CONSTRAINT FK_case_guarantors_guarantors REFERENCES dbo.guarantors(id),
        CONSTRAINT UQ_case_guarantors UNIQUE (case_id, guarantor_id)
    );
END
GO
