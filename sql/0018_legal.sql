USE DentalClinicDB_dev;
GO

-- 0018: الشؤون القانونية (المرحلة 1) - رقم الفاتورة، أنواع المستندات، مستندات الحالة، سجل أحداث الحالة
-- سير العمل المبسّط: الاستشارة -> المبيعات -> القانونية -> مكتمل
-- آمن للتشغيل أكثر من مرة (idempotent). شغّله بـ Windows Authentication على localhost,14330

-- ===== رقم الفاتورة: PI-<رمز الفرع>-<5 أرقام> =====
IF COL_LENGTH(N'dbo.cases', N'invoice_no') IS NULL
    ALTER TABLE dbo.cases ADD invoice_no NVARCHAR(20) NULL;
GO

-- تعبئة الحالات الموجودة في القانونية/المكتمل (تسلسل لكل فرع بترتيب المعرّف، يكمل بعد أكبر رقم موجود)
;WITH numbered AS (
    SELECT c.id, b.code AS branch_code,
           ROW_NUMBER() OVER (PARTITION BY c.branch_id ORDER BY c.id) AS rn,
           ISNULL((SELECT MAX(TRY_CAST(RIGHT(x.invoice_no, 5) AS INT))
                   FROM dbo.cases x
                   WHERE x.branch_id = c.branch_id AND x.invoice_no IS NOT NULL), 0) AS base_no
    FROM dbo.cases c
    JOIN dbo.branches b ON b.id = c.branch_id
    JOIN dbo.case_stages s ON s.id = c.current_stage_id
    WHERE c.invoice_no IS NULL AND s.code IN (N'Legal', N'Completed')
)
UPDATE c
SET invoice_no = CONCAT(N'PI-', n.branch_code, N'-', RIGHT(CONCAT(N'00000', n.base_no + n.rn), 5))
FROM dbo.cases c
JOIN numbered n ON n.id = c.id;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_cases_invoice_no' AND object_id = OBJECT_ID(N'dbo.cases'))
    CREATE UNIQUE INDEX UX_cases_invoice_no ON dbo.cases (invoice_no) WHERE invoice_no IS NOT NULL;
GO

-- ===== أنواع المستندات =====
IF OBJECT_ID(N'dbo.document_types', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.document_types (
        id         BIGINT IDENTITY(1,1) PRIMARY KEY,
        code       NVARCHAR(30) NOT NULL CONSTRAINT UQ_document_types_code UNIQUE,
        name_ar    NVARCHAR(100) NOT NULL,
        name_en    NVARCHAR(100) NOT NULL,
        sort_order INT NOT NULL,
        is_active  BIT NOT NULL CONSTRAINT DF_document_types_active DEFAULT 1
    );
END
GO

INSERT INTO dbo.document_types (code, name_ar, name_en, sort_order)
SELECT v.code, v.name_ar, v.name_en, v.sort_order
FROM (VALUES
    (N'Agreement',          N'الاتفاقية',               N'Agreement',                 1),
    (N'CoverageBook',       N'كتاب تغطية التكاليف',     N'Cost Coverage Letter',      2),
    (N'InitialDiagnosis',   N'نموذج التشخيص الأولي',    N'Initial Diagnosis Form',    3),
    (N'DebtAcknowledgment', N'إقرار الدين',             N'Debt Acknowledgment',       4),
    (N'PromissoryNote',     N'كمبيالة',                 N'Promissory Note',           5)
) AS v(code, name_ar, name_en, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM dbo.document_types d WHERE d.code = v.code);
GO

-- ===== مستندات الحالة (الأعمدة الخاصة برفع النسخة الموقّعة مؤجلة للمرحلة 2) =====
IF OBJECT_ID(N'dbo.case_documents', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.case_documents (
        id               BIGINT IDENTITY(1,1) PRIMARY KEY,
        case_id          BIGINT NOT NULL CONSTRAINT FK_case_documents_cases REFERENCES dbo.cases(id),
        document_type_id BIGINT NOT NULL CONSTRAINT FK_case_documents_types REFERENCES dbo.document_types(id),
        doc_no           NVARCHAR(30) NULL,
        issued_at        DATETIME2 NULL,
        issued_by        NVARCHAR(100) NULL,
        CONSTRAINT UQ_case_documents UNIQUE (case_id, document_type_id)
    );
END
GO

-- منع تكرار رقم المستند ضمن النوع نفسه
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_case_documents_no' AND object_id = OBJECT_ID(N'dbo.case_documents'))
    CREATE UNIQUE INDEX UX_case_documents_no ON dbo.case_documents (document_type_id, doc_no) WHERE doc_no IS NOT NULL;
GO

-- ===== سجل أحداث الحالة (التاريخ / التدقيق) =====
IF OBJECT_ID(N'dbo.case_events', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.case_events (
        id            BIGINT IDENTITY(1,1) PRIMARY KEY,
        case_id       BIGINT NOT NULL CONSTRAINT FK_case_events_cases REFERENCES dbo.cases(id),
        action        NVARCHAR(40) NOT NULL,
        from_stage_id BIGINT NULL CONSTRAINT FK_case_events_from REFERENCES dbo.case_stages(id),
        to_stage_id   BIGINT NULL CONSTRAINT FK_case_events_to REFERENCES dbo.case_stages(id),
        reason        NVARCHAR(300) NULL,
        by_user       NVARCHAR(100) NULL,
        at            DATETIME2 NOT NULL CONSTRAINT DF_case_events_at DEFAULT SYSDATETIME()
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_case_events_case' AND object_id = OBJECT_ID(N'dbo.case_events'))
    CREATE INDEX IX_case_events_case ON dbo.case_events (case_id, at);
GO
