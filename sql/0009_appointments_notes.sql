USE DentalClinicDB_dev;
GO

-- 0009: ملاحظات على المواعيد
-- آمن للتشغيل أكثر من مرة (idempotent)

IF COL_LENGTH(N'dbo.appointments', N'notes') IS NULL
    ALTER TABLE dbo.appointments ADD notes NVARCHAR(500) NULL;
GO
