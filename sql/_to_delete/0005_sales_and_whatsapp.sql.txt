USE DentalClinicDB_dev;
GO

-- ===== مصادر العميل (قائمة) =====
IF OBJECT_ID(N'dbo.lead_sources', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.lead_sources (
        id          BIGINT IDENTITY(1,1) PRIMARY KEY,
        code        NVARCHAR(30)  NOT NULL UNIQUE,
        name_ar     NVARCHAR(80)  NOT NULL,
        is_active   BIT           NOT NULL CONSTRAINT DF_lead_sources_is_active DEFAULT 1
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.lead_sources WHERE code = N'WhatsApp')
    INSERT INTO dbo.lead_sources (code, name_ar) VALUES (N'WhatsApp', N'واتساب');
IF NOT EXISTS (SELECT 1 FROM dbo.lead_sources WHERE code = N'Facebook')
    INSERT INTO dbo.lead_sources (code, name_ar) VALUES (N'Facebook', N'فيسبوك');
IF NOT EXISTS (SELECT 1 FROM dbo.lead_sources WHERE code = N'Referral')
    INSERT INTO dbo.lead_sources (code, name_ar) VALUES (N'Referral', N'إحالة');
IF NOT EXISTS (SELECT 1 FROM dbo.lead_sources WHERE code = N'WalkIn')
    INSERT INTO dbo.lead_sources (code, name_ar) VALUES (N'WalkIn', N'زيارة مباشرة');
IF NOT EXISTS (SELECT 1 FROM dbo.lead_sources WHERE code = N'Other')
    INSERT INTO dbo.lead_sources (code, name_ar) VALUES (N'Other', N'أخرى');
GO

-- ===== العملاء المحتملون =====
IF OBJECT_ID(N'dbo.sales_leads', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.sales_leads (
        id                  BIGINT IDENTITY(1,1) PRIMARY KEY,
        branch_id           BIGINT        NOT NULL CONSTRAINT FK_sales_leads_branches REFERENCES dbo.branches(id),
        first_name_ar       NVARCHAR(100) NULL,
        father_name_ar      NVARCHAR(100) NULL,
        grandfather_name_ar NVARCHAR(100) NULL,
        family_name_ar      NVARCHAR(100) NULL,
        name_complete       AS (CASE WHEN first_name_ar IS NOT NULL
                                      AND father_name_ar IS NOT NULL
                                      AND grandfather_name_ar IS NOT NULL
                                      AND family_name_ar IS NOT NULL
                                 THEN 1 ELSE 0 END) PERSISTED,
        mobile              NVARCHAR(20)  NULL,
        lead_source_id      BIGINT        NULL CONSTRAINT FK_sales_leads_sources REFERENCES dbo.lead_sources(id),
        sales_employee_id   BIGINT        NULL CONSTRAINT FK_sales_leads_employees REFERENCES dbo.employees(id),
        decision            NVARCHAR(30)  NULL,
        patient_id          BIGINT        NULL CONSTRAINT FK_sales_leads_patients REFERENCES dbo.patients(id),
        is_deleted          BIT           NOT NULL CONSTRAINT DF_sales_leads_is_deleted DEFAULT 0,
        created_at          DATETIME2     NOT NULL CONSTRAINT DF_sales_leads_created_at DEFAULT SYSDATETIME(),
        created_by          BIGINT        NULL CONSTRAINT FK_sales_leads_created_by REFERENCES dbo.users(id),
        row_version         ROWVERSION
    );
END
GO

-- ===== متابعات العميل المحتمل =====
IF OBJECT_ID(N'dbo.lead_followups', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.lead_followups (
        id              BIGINT IDENTITY(1,1) PRIMARY KEY,
        lead_id         BIGINT        NOT NULL CONSTRAINT FK_lead_followups_leads REFERENCES dbo.sales_leads(id),
        employee_id     BIGINT        NULL CONSTRAINT FK_lead_followups_employees REFERENCES dbo.employees(id),
        note            NVARCHAR(500) NOT NULL,
        followup_at     DATETIME2     NOT NULL CONSTRAINT DF_lead_followups_at DEFAULT SYSDATETIME(),
        created_at      DATETIME2     NOT NULL CONSTRAINT DF_lead_followups_created_at DEFAULT SYSDATETIME()
    );
END
GO

-- ===== حجوزات الواتساب (من الذكاء الاصطناعي) =====
IF OBJECT_ID(N'dbo.ai_bookings', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.ai_bookings (
        id                  BIGINT IDENTITY(1,1) PRIMARY KEY,
        ai_booking_id       NVARCHAR(100) NOT NULL UNIQUE,
        full_name           NVARCHAR(200) NULL,
        phone               NVARCHAR(20)  NULL,
        scheduled_start     DATETIME2     NULL,
        branch_code_raw     NVARCHAR(10)  NULL,
        decision            NVARCHAR(30)  NULL,
        patient_id          BIGINT        NULL CONSTRAINT FK_ai_bookings_patients REFERENCES dbo.patients(id),
        received_at         DATETIME2     NOT NULL CONSTRAINT DF_ai_bookings_received_at DEFAULT SYSDATETIME()
    );
END
GO

-- التحقق
SELECT name FROM sys.tables ORDER BY name;
SELECT code, name_ar FROM dbo.lead_sources ORDER BY code;
GO