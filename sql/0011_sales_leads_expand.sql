-- 0011: توسيع جدول العملاء المحتملين (عملاء المبيعات)
-- آمن للتشغيل أكثر من مرة (idempotent). شغّله على DentalClinicDB_dev بصلاحية Windows Authentication.
-- ملاحظة: الأعمدة التالية موجودة أصلًا من 0005 وتُستخدم كما هي:
--   father_name_ar = الاسم الثاني، grandfather_name_ar = الثالث، family_name_ar = الرابع،
--   sales_employee_id, decision, is_deleted, created_at
USE DentalClinicDB_dev;
GO

IF COL_LENGTH(N'dbo.sales_leads', N'gender_id') IS NULL
    ALTER TABLE dbo.sales_leads ADD gender_id BIGINT NULL
        CONSTRAINT FK_sales_leads_genders REFERENCES dbo.genders(id);
GO
IF COL_LENGTH(N'dbo.sales_leads', N'note') IS NULL
    ALTER TABLE dbo.sales_leads ADD note NVARCHAR(500) NULL;
GO
IF COL_LENGTH(N'dbo.sales_leads', N'sales_employee_id') IS NULL
    ALTER TABLE dbo.sales_leads ADD sales_employee_id BIGINT NULL
        CONSTRAINT FK_sales_leads_employees REFERENCES dbo.employees(id);
GO
IF COL_LENGTH(N'dbo.sales_leads', N'sales_employee_phone') IS NULL
    ALTER TABLE dbo.sales_leads ADD sales_employee_phone NVARCHAR(30) NULL;
GO
IF COL_LENGTH(N'dbo.sales_leads', N'last_follow_up_by') IS NULL
    ALTER TABLE dbo.sales_leads ADD last_follow_up_by NVARCHAR(100) NULL;
GO
IF COL_LENGTH(N'dbo.sales_leads', N'is_deleted') IS NULL
    ALTER TABLE dbo.sales_leads ADD is_deleted BIT NOT NULL CONSTRAINT DF_sales_leads_is_deleted DEFAULT 0;
GO
IF COL_LENGTH(N'dbo.sales_leads', N'created_at') IS NULL
    ALTER TABLE dbo.sales_leads ADD created_at DATETIME2 NOT NULL CONSTRAINT DF_sales_leads_created_at DEFAULT SYSDATETIME();
GO

-- القرار: FollowUp / Accepted / Cancelled. العمود موجود (NULL)، نعبّئ القيم الفارغة ثم نجعله إلزاميًا مع قيمة افتراضية.
IF COL_LENGTH(N'dbo.sales_leads', N'decision') IS NULL
    ALTER TABLE dbo.sales_leads ADD decision NVARCHAR(20) NOT NULL CONSTRAINT DF_sales_leads_decision DEFAULT N'FollowUp';
GO
UPDATE dbo.sales_leads SET decision = N'FollowUp' WHERE decision IS NULL;
GO
IF EXISTS (SELECT 1 FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.sales_leads') AND name = N'decision' AND is_nullable = 1)
    ALTER TABLE dbo.sales_leads ALTER COLUMN decision NVARCHAR(30) NOT NULL;
GO
IF NOT EXISTS (
    SELECT 1 FROM sys.default_constraints dc
    JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
    WHERE dc.parent_object_id = OBJECT_ID(N'dbo.sales_leads') AND c.name = N'decision')
    ALTER TABLE dbo.sales_leads ADD CONSTRAINT DF_sales_leads_decision DEFAULT N'FollowUp' FOR decision;
GO

SELECT COL_LENGTH(N'dbo.sales_leads', N'gender_id') AS gender_id_len,
       COL_LENGTH(N'dbo.sales_leads', N'note') AS note_len;
GO
