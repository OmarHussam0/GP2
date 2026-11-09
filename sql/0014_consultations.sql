USE DentalClinicDB_dev;
GO

-- 0014: الاستشارة السريرية - المرحلة 1 (الأسنان، الاستشارة، الخطط A/B، بنود الخطة)
-- آمن للتشغيل أكثر من مرة (idempotent). شغّله بـ Windows Authentication

-- ===== الأسنان (ترقيم FDI - الأسنان الدائمة) =====
IF OBJECT_ID(N'dbo.teeth', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.teeth (
        id         BIGINT IDENTITY(1,1) PRIMARY KEY,
        fdi_code   INT NOT NULL CONSTRAINT UQ_teeth_fdi UNIQUE,
        jaw        NVARCHAR(10) NOT NULL CONSTRAINT CK_teeth_jaw CHECK (jaw IN (N'upper', N'lower')),
        side       NVARCHAR(5)  NOT NULL CONSTRAINT CK_teeth_side CHECK (side IN (N'right', N'left')),
        sort_order INT NOT NULL
    );
END
GO

-- sort_order: صف الفك العلوي من 18 إلى 28 ثم السفلي من 48 إلى 38 (كما يُرسم المخطط)
;WITH n AS (SELECT v FROM (VALUES (1),(2),(3),(4),(5),(6),(7),(8)) AS x(v)),
q AS (SELECT q FROM (VALUES (1),(2),(3),(4)) AS x(q)),
src AS (
    SELECT q.q * 10 + n.v AS fdi_code,
           CASE WHEN q.q IN (1, 2) THEN N'upper' ELSE N'lower' END AS jaw,
           CASE WHEN q.q IN (1, 4) THEN N'right' ELSE N'left' END AS side,
           -- ترتيب العرض: يمين→يسار للعلوي (18..11 ثم 21..28) وللسفلي (48..41 ثم 31..38)
           CASE q.q
               WHEN 1 THEN 9 - n.v
               WHEN 2 THEN 8 + n.v
               WHEN 4 THEN 100 + 9 - n.v
               WHEN 3 THEN 100 + 8 + n.v
           END AS sort_order
    FROM q CROSS JOIN n
)
INSERT INTO dbo.teeth (fdi_code, jaw, side, sort_order)
SELECT s.fdi_code, s.jaw, s.side, s.sort_order
FROM src s
WHERE NOT EXISTS (SELECT 1 FROM dbo.teeth t WHERE t.fdi_code = s.fdi_code);
GO

-- ===== الاستشارات =====
IF OBJECT_ID(N'dbo.consultations', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.consultations (
        id                 BIGINT IDENTITY(1,1) PRIMARY KEY,
        consultation_no    NVARCHAR(30) NOT NULL CONSTRAINT UQ_consultations_no UNIQUE,
        patient_id         BIGINT NOT NULL CONSTRAINT FK_consultations_patients REFERENCES dbo.patients(id),
        doctor_id          BIGINT NOT NULL CONSTRAINT FK_consultations_doctors REFERENCES dbo.doctors(id),
        branch_id          BIGINT NOT NULL CONSTRAINT FK_consultations_branches REFERENCES dbo.branches(id),
        visit_id           BIGINT NULL CONSTRAINT FK_consultations_visits REFERENCES dbo.visits(id),
        chronic_diseases   NVARCHAR(500)  NULL,
        medications        NVARCHAR(500)  NULL,
        is_smoker          BIT NOT NULL CONSTRAINT DF_consultations_is_smoker DEFAULT 0,
        is_pregnant        BIT NOT NULL CONSTRAINT DF_consultations_is_pregnant DEFAULT 0,
        first_dental_visit BIT NOT NULL CONSTRAINT DF_consultations_first_visit DEFAULT 0,
        health_notes       NVARCHAR(1000) NULL,
        session_note       NVARCHAR(1000) NULL,
        status             NVARCHAR(20) NOT NULL CONSTRAINT DF_consultations_status DEFAULT N'Draft',  -- Draft / SentToSales
        created_by         BIGINT NULL,
        created_at         DATETIME2 NOT NULL CONSTRAINT DF_consultations_created_at DEFAULT SYSDATETIME(),
        is_deleted         BIT NOT NULL CONSTRAINT DF_consultations_is_deleted DEFAULT 0,
        row_version        ROWVERSION
    );
END
GO

-- استشارة واحدة فعّالة لكل زيارة
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_consultations_visit' AND object_id = OBJECT_ID(N'dbo.consultations'))
    CREATE UNIQUE INDEX UX_consultations_visit ON dbo.consultations (visit_id)
    WHERE visit_id IS NOT NULL AND is_deleted = 0;
GO

-- ===== خطط الاستشارة (A / B) =====
IF OBJECT_ID(N'dbo.consultation_plans', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.consultation_plans (
        id              BIGINT IDENTITY(1,1) PRIMARY KEY,
        consultation_id BIGINT NOT NULL CONSTRAINT FK_consultation_plans_consultations REFERENCES dbo.consultations(id),
        plan_code       NVARCHAR(1) NOT NULL CONSTRAINT CK_consultation_plans_code CHECK (plan_code IN (N'A', N'B')),
        total_amount    DECIMAL(12,3) NOT NULL CONSTRAINT DF_consultation_plans_total DEFAULT 0,
        CONSTRAINT UQ_consultation_plans UNIQUE (consultation_id, plan_code)
    );
END
GO

-- ===== بنود الخطة =====
-- TODO (مراحل لاحقة): إصدارات الخطة/التعديلات/الصفقة (after-sales) ترتبط هنا
IF OBJECT_ID(N'dbo.plan_items', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.plan_items (
        id                    BIGINT IDENTITY(1,1) PRIMARY KEY,
        consultation_plan_id  BIGINT NOT NULL CONSTRAINT FK_plan_items_plans REFERENCES dbo.consultation_plans(id),
        scope                 NVARCHAR(10) NOT NULL CONSTRAINT CK_plan_items_scope CHECK (scope IN (N'tooth', N'jaw')),
        tooth_fdi             INT NULL,
        jaw                   NVARCHAR(10) NULL,
        procedure_id          BIGINT NOT NULL CONSTRAINT FK_plan_items_procedures REFERENCES dbo.procedures(id),
        qty                   INT NOT NULL CONSTRAINT DF_plan_items_qty DEFAULT 1 CONSTRAINT CK_plan_items_qty CHECK (qty >= 1),
        unit_price            DECIMAL(12,3) NOT NULL,   -- لقطة من procedures.default_price وقت الإضافة
        line_total            AS (qty * unit_price) PERSISTED,
        sort_order            INT NOT NULL CONSTRAINT DF_plan_items_sort DEFAULT 0,
        CONSTRAINT CK_plan_items_target CHECK (
            (scope = N'tooth' AND tooth_fdi IS NOT NULL) OR (scope = N'jaw' AND jaw IS NOT NULL)),
        CONSTRAINT CK_plan_items_jaw CHECK (jaw IS NULL OR jaw IN (N'upper', N'lower', N'full'))
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_plan_items_plan' AND object_id = OBJECT_ID(N'dbo.plan_items'))
    CREATE INDEX IX_plan_items_plan ON dbo.plan_items (consultation_plan_id);
GO
