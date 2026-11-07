USE DentalClinicDB_dev;
GO

IF OBJECT_ID(N'dbo.job_titles', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.job_titles (
        id          BIGINT IDENTITY(1,1) PRIMARY KEY,
        code        NVARCHAR(50)  NOT NULL UNIQUE,
        name_ar     NVARCHAR(100) NOT NULL,
        is_active   BIT           NOT NULL CONSTRAINT DF_job_titles_is_active DEFAULT 1
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.job_titles WHERE code = N'Other')
    INSERT INTO dbo.job_titles (code, name_ar) VALUES (N'Other', N'أخرى');
GO

IF COL_LENGTH(N'dbo.patients', N'whatsapp_mobile') IS NULL
    ALTER TABLE dbo.patients ADD whatsapp_mobile NVARCHAR(20) NULL;
GO
IF COL_LENGTH(N'dbo.patients', N'photo_path') IS NULL
    ALTER TABLE dbo.patients ADD photo_path NVARCHAR(300) NULL;
GO
IF COL_LENGTH(N'dbo.patients', N'job_title_id') IS NULL
    ALTER TABLE dbo.patients ADD job_title_id BIGINT NULL
        CONSTRAINT FK_patients_job_titles REFERENCES dbo.job_titles(id);
GO
IF COL_LENGTH(N'dbo.patients', N'sales_employee_id') IS NULL
    ALTER TABLE dbo.patients ADD sales_employee_id BIGINT NULL
        CONSTRAINT FK_patients_sales_employee REFERENCES dbo.employees(id);
GO
IF COL_LENGTH(N'dbo.patients', N'sales_employee_phone') IS NULL
    ALTER TABLE dbo.patients ADD sales_employee_phone NVARCHAR(20) NULL;
GO
IF COL_LENGTH(N'dbo.patients', N'additional_mobile') IS NULL
    ALTER TABLE dbo.patients ADD additional_mobile NVARCHAR(20) NULL;
GO
IF COL_LENGTH(N'dbo.patients', N'email') IS NULL
    ALTER TABLE dbo.patients ADD email NVARCHAR(150) NULL;
GO
IF COL_LENGTH(N'dbo.patients', N'emergency_contact_name') IS NULL
    ALTER TABLE dbo.patients ADD emergency_contact_name NVARCHAR(150) NULL;
GO
IF COL_LENGTH(N'dbo.patients', N'emergency_contact_phone') IS NULL
    ALTER TABLE dbo.patients ADD emergency_contact_phone NVARCHAR(20) NULL;
GO
IF COL_LENGTH(N'dbo.patients', N'notes') IS NULL
    ALTER TABLE dbo.patients ADD notes NVARCHAR(500) NULL;
GO

SELECT COLUMN_NAME, DATA_TYPE
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME = N'patients'
ORDER BY ORDINAL_POSITION;
GO