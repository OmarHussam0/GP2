USE DentalClinicDB_dev;
GO

-- 0015: قائمة الأمراض، ربطها بالاستشارة، ونطاق 'other' لبنود الخطة
-- آمن للتشغيل أكثر من مرة (idempotent). شغّله بـ Windows Authentication

-- ===== الحالات الصحية =====
IF OBJECT_ID(N'dbo.health_conditions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.health_conditions (
        id         BIGINT IDENTITY(1,1) PRIMARY KEY,
        name_ar    NVARCHAR(100) NOT NULL,
        name_en    NVARCHAR(100) NULL,
        is_active  BIT NOT NULL CONSTRAINT DF_health_conditions_is_active DEFAULT 1,
        sort_order INT NOT NULL CONSTRAINT DF_health_conditions_sort DEFAULT 0
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.health_conditions WHERE name_ar = N'ارتفاع ضغط مزمن')
    INSERT INTO dbo.health_conditions (name_ar, name_en, sort_order) VALUES (N'ارتفاع ضغط مزمن', N'Chronic hypertension', 1);
IF NOT EXISTS (SELECT 1 FROM dbo.health_conditions WHERE name_ar = N'سكري')
    INSERT INTO dbo.health_conditions (name_ar, name_en, sort_order) VALUES (N'سكري', N'Diabetes', 2);
IF NOT EXISTS (SELECT 1 FROM dbo.health_conditions WHERE name_ar = N'فشل كلوي')
    INSERT INTO dbo.health_conditions (name_ar, name_en, sort_order) VALUES (N'فشل كلوي', N'Kidney failure', 3);
IF NOT EXISTS (SELECT 1 FROM dbo.health_conditions WHERE name_ar = N'التهاب كبد')
    INSERT INTO dbo.health_conditions (name_ar, name_en, sort_order) VALUES (N'التهاب كبد', N'Hepatitis', 4);
IF NOT EXISTS (SELECT 1 FROM dbo.health_conditions WHERE name_ar = N'حساسية')
    INSERT INTO dbo.health_conditions (name_ar, name_en, sort_order) VALUES (N'حساسية', N'Allergy', 5);
IF NOT EXISTS (SELECT 1 FROM dbo.health_conditions WHERE name_ar = N'أمراض قلب مزمنة')
    INSERT INTO dbo.health_conditions (name_ar, name_en, sort_order) VALUES (N'أمراض قلب مزمنة', N'Chronic heart disease', 6);
IF NOT EXISTS (SELECT 1 FROM dbo.health_conditions WHERE name_ar = N'هشاشة العظام')
    INSERT INTO dbo.health_conditions (name_ar, name_en, sort_order) VALUES (N'هشاشة العظام', N'Osteoporosis', 7);
IF NOT EXISTS (SELECT 1 FROM dbo.health_conditions WHERE name_ar = N'سرطان')
    INSERT INTO dbo.health_conditions (name_ar, name_en, sort_order) VALUES (N'سرطان', N'Cancer', 8);
IF NOT EXISTS (SELECT 1 FROM dbo.health_conditions WHERE name_ar = N'اضطرابات الغدة الدرقية')
    INSERT INTO dbo.health_conditions (name_ar, name_en, sort_order) VALUES (N'اضطرابات الغدة الدرقية', N'Thyroid disorders', 9);
GO

-- ===== ربط الاستشارة بالحالات =====
IF OBJECT_ID(N'dbo.consultation_conditions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.consultation_conditions (
        id                  BIGINT IDENTITY(1,1) PRIMARY KEY,
        consultation_id     BIGINT NOT NULL CONSTRAINT FK_consultation_conditions_consultations REFERENCES dbo.consultations(id),
        health_condition_id BIGINT NOT NULL CONSTRAINT FK_consultation_conditions_conditions REFERENCES dbo.health_conditions(id),
        CONSTRAINT UQ_consultation_conditions UNIQUE (consultation_id, health_condition_id)
    );
END
GO

-- ===== هل يتناول أدوية (نعم/لا) =====
IF COL_LENGTH(N'dbo.consultations', N'takes_medications') IS NULL
    ALTER TABLE dbo.consultations ADD takes_medications BIT NOT NULL CONSTRAINT DF_consultations_takes_meds DEFAULT 0;
GO

-- ===== plan_items: نطاق ثالث 'other' =====
-- إسقاط القيدين القديمين فقط إذا لم يكونا يدعمان 'other'
IF EXISTS (SELECT 1 FROM sys.check_constraints
           WHERE name = N'CK_plan_items_scope' AND parent_object_id = OBJECT_ID(N'dbo.plan_items')
             AND definition NOT LIKE N'%other%')
    ALTER TABLE dbo.plan_items DROP CONSTRAINT CK_plan_items_scope;
GO
IF EXISTS (SELECT 1 FROM sys.check_constraints
           WHERE name = N'CK_plan_items_target' AND parent_object_id = OBJECT_ID(N'dbo.plan_items')
             AND definition NOT LIKE N'%other%')
    ALTER TABLE dbo.plan_items DROP CONSTRAINT CK_plan_items_target;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_plan_items_scope' AND parent_object_id = OBJECT_ID(N'dbo.plan_items'))
    ALTER TABLE dbo.plan_items ADD CONSTRAINT CK_plan_items_scope CHECK (scope IN (N'tooth', N'jaw', N'other'));
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_plan_items_target' AND parent_object_id = OBJECT_ID(N'dbo.plan_items'))
    ALTER TABLE dbo.plan_items ADD CONSTRAINT CK_plan_items_target CHECK (
        (scope = N'tooth' AND tooth_fdi IS NOT NULL) OR
        (scope = N'jaw'   AND jaw IS NOT NULL) OR
        (scope = N'other' AND tooth_fdi IS NULL AND jaw IS NULL));
GO
