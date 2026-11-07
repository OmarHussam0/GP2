USE DentalClinicDB_dev;
GO

-- جدول الفروع
IF OBJECT_ID(N'dbo.branches', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.branches (
        id          BIGINT IDENTITY(1,1) PRIMARY KEY,
        code        NVARCHAR(10)  NOT NULL UNIQUE,
        name_ar     NVARCHAR(100) NOT NULL,
        name_en     NVARCHAR(100) NULL,
        is_active   BIT           NOT NULL CONSTRAINT DF_branches_is_active DEFAULT 1,
        created_at  DATETIME2     NOT NULL CONSTRAINT DF_branches_created_at DEFAULT SYSDATETIME(),
        created_by  NVARCHAR(100) NULL
    );
END
GO

-- جدول الترقيم (يعطي كل مريض أو كتاب رقمه التسلسلي)
IF OBJECT_ID(N'dbo.number_sequences', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.number_sequences (
        name           NVARCHAR(50) NOT NULL,
        branch_id      BIGINT       NOT NULL CONSTRAINT FK_number_sequences_branches REFERENCES dbo.branches(id),
        sequence_year  INT          NOT NULL CONSTRAINT DF_number_sequences_year DEFAULT 0,
        last_value     BIGINT       NOT NULL CONSTRAINT DF_number_sequences_last DEFAULT 0,
        CONSTRAINT PK_number_sequences PRIMARY KEY (name, branch_id, sequence_year)
    );
END
GO

-- الفرعان الأساسيان (إذا لم يكونا موجودين)
IF NOT EXISTS (SELECT 1 FROM dbo.branches WHERE code = N'001')
    INSERT INTO dbo.branches (code, name_ar, name_en) VALUES (N'001', N'عمّان', N'Amman');
IF NOT EXISTS (SELECT 1 FROM dbo.branches WHERE code = N'002')
    INSERT INTO dbo.branches (code, name_ar, name_en) VALUES (N'002', N'إربد', N'Irbid');
GO

-- التحقق: يجب أن تظهر فرعان
SELECT id, code, name_ar FROM dbo.branches ORDER BY code;
GO