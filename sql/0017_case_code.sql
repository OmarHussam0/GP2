USE DentalClinicDB_dev;
GO

-- 0017: رمز الحالة (case_code) بصيغة SR-<رمز الفرع>-<5 أرقام> + آخر إجراء بواسطة
-- آمن للتشغيل أكثر من مرة (idempotent). شغّله بـ Windows Authentication

IF COL_LENGTH(N'dbo.cases', N'case_code') IS NULL
    ALTER TABLE dbo.cases ADD case_code NVARCHAR(20) NULL;
GO

IF COL_LENGTH(N'dbo.cases', N'last_action_by') IS NULL
    ALTER TABLE dbo.cases ADD last_action_by NVARCHAR(100) NULL;
GO

-- تعبئة الرموز للحالات الموجودة: تسلسل لكل فرع مرتبًا بالمعرّف (يكمل بعد أكبر رقم موجود إن وُجد)
;WITH numbered AS (
    SELECT c.id, b.code AS branch_code,
           ROW_NUMBER() OVER (PARTITION BY c.branch_id ORDER BY c.id) AS rn,
           ISNULL((SELECT MAX(TRY_CAST(RIGHT(x.case_code, 5) AS INT))
                   FROM dbo.cases x
                   WHERE x.branch_id = c.branch_id AND x.case_code IS NOT NULL), 0) AS base_no
    FROM dbo.cases c
    JOIN dbo.branches b ON b.id = c.branch_id
    WHERE c.case_code IS NULL
)
UPDATE c
SET case_code = CONCAT(N'SR-', n.branch_code, N'-', RIGHT(CONCAT(N'00000', n.base_no + n.rn), 5))
FROM dbo.cases c
JOIN numbered n ON n.id = c.id;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_cases_case_code' AND object_id = OBJECT_ID(N'dbo.cases'))
    CREATE UNIQUE INDEX UX_cases_case_code ON dbo.cases (case_code) WHERE case_code IS NOT NULL;
GO
