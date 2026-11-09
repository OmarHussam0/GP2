USE DentalClinicDB_dev;
GO

-- 0010: حذف ناعم للزيارات
-- آمن للتشغيل أكثر من مرة (idempotent)

IF COL_LENGTH(N'dbo.visits', N'is_deleted') IS NULL
    ALTER TABLE dbo.visits ADD is_deleted BIT NOT NULL CONSTRAINT DF_visits_is_deleted DEFAULT 0;
GO
