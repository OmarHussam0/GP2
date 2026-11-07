USE DentalClinicDB_dev;
GO

-- ===== قوائم =====
IF OBJECT_ID(N'dbo.specialties', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.specialties (
        id          BIGINT IDENTITY(1,1) PRIMARY KEY,
        code        NVARCHAR(30)  NOT NULL UNIQUE,
        name_ar     NVARCHAR(100) NOT NULL,
        is_active   BIT           NOT NULL CONSTRAINT DF_specialties_is_active DEFAULT 1
    );
END
GO

IF OBJECT_ID(N'dbo.appointment_statuses', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.appointment_statuses (
        id          BIGINT IDENTITY(1,1) PRIMARY KEY,
        code        NVARCHAR(30)  NOT NULL UNIQUE,
        name_ar     NVARCHAR(50)  NOT NULL,
        is_active   BIT           NOT NULL CONSTRAINT DF_appt_statuses_is_active DEFAULT 1
    );
END
GO

IF OBJECT_ID(N'dbo.visit_types', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.visit_types (
        id          BIGINT IDENTITY(1,1) PRIMARY KEY,
        code        NVARCHAR(30)  NOT NULL UNIQUE,
        name_ar     NVARCHAR(50)  NOT NULL,
        is_active   BIT           NOT NULL CONSTRAINT DF_visit_types_is_active DEFAULT 1
    );
END
GO

IF OBJECT_ID(N'dbo.queue_statuses', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.queue_statuses (
        id          BIGINT IDENTITY(1,1) PRIMARY KEY,
        code        NVARCHAR(30)  NOT NULL UNIQUE,
        name_ar     NVARCHAR(50)  NOT NULL,
        is_active   BIT           NOT NULL CONSTRAINT DF_queue_statuses_is_active DEFAULT 1
    );
END
GO

-- بيانات القوائم الأولية
IF NOT EXISTS (SELECT 1 FROM dbo.specialties WHERE code = N'General')
    INSERT INTO dbo.specialties (code, name_ar) VALUES (N'General', N'طب أسنان عام');

IF NOT EXISTS (SELECT 1 FROM dbo.appointment_statuses WHERE code = N'Scheduled')
    INSERT INTO dbo.appointment_statuses (code, name_ar) VALUES (N'Scheduled', N'مجدول');
IF NOT EXISTS (SELECT 1 FROM dbo.appointment_statuses WHERE code = N'Confirmed')
    INSERT INTO dbo.appointment_statuses (code, name_ar) VALUES (N'Confirmed', N'مؤكد');
IF NOT EXISTS (SELECT 1 FROM dbo.appointment_statuses WHERE code = N'Cancelled')
    INSERT INTO dbo.appointment_statuses (code, name_ar) VALUES (N'Cancelled', N'ملغى');
IF NOT EXISTS (SELECT 1 FROM dbo.appointment_statuses WHERE code = N'Attended')
    INSERT INTO dbo.appointment_statuses (code, name_ar) VALUES (N'Attended', N'حضر');
IF NOT EXISTS (SELECT 1 FROM dbo.appointment_statuses WHERE code = N'NoShow')
    INSERT INTO dbo.appointment_statuses (code, name_ar) VALUES (N'NoShow', N'لم يحضر');

IF NOT EXISTS (SELECT 1 FROM dbo.visit_types WHERE code = N'Regular')
    INSERT INTO dbo.visit_types (code, name_ar) VALUES (N'Regular', N'زيارة عادية');
IF NOT EXISTS (SELECT 1 FROM dbo.visit_types WHERE code = N'Consultation')
    INSERT INTO dbo.visit_types (code, name_ar) VALUES (N'Consultation', N'استشارة');

IF NOT EXISTS (SELECT 1 FROM dbo.queue_statuses WHERE code = N'Waiting')
    INSERT INTO dbo.queue_statuses (code, name_ar) VALUES (N'Waiting', N'منتظر');
IF NOT EXISTS (SELECT 1 FROM dbo.queue_statuses WHERE code = N'Called')
    INSERT INTO dbo.queue_statuses (code, name_ar) VALUES (N'Called', N'مُستدعى');
IF NOT EXISTS (SELECT 1 FROM dbo.queue_statuses WHERE code = N'InVisit')
    INSERT INTO dbo.queue_statuses (code, name_ar) VALUES (N'InVisit', N'في الزيارة');
IF NOT EXISTS (SELECT 1 FROM dbo.queue_statuses WHERE code = N'Done')
    INSERT INTO dbo.queue_statuses (code, name_ar) VALUES (N'Done', N'منتهٍ');
IF NOT EXISTS (SELECT 1 FROM dbo.queue_statuses WHERE code = N'Removed')
    INSERT INTO dbo.queue_statuses (code, name_ar) VALUES (N'Removed', N'أُزيل');
GO

-- ===== الأطباء =====
IF OBJECT_ID(N'dbo.doctors', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.doctors (
        id              BIGINT IDENTITY(1,1) PRIMARY KEY,
        employee_id     BIGINT        NULL UNIQUE CONSTRAINT FK_doctors_employees REFERENCES dbo.employees(id),
        display_name_ar NVARCHAR(150) NOT NULL,
        specialty_id    BIGINT        NULL CONSTRAINT FK_doctors_specialties REFERENCES dbo.specialties(id),
        is_active       BIT           NOT NULL CONSTRAINT DF_doctors_is_active DEFAULT 1,
        created_at      DATETIME2     NOT NULL CONSTRAINT DF_doctors_created_at DEFAULT SYSDATETIME()
    );
END
GO

-- ===== المواعيد =====
IF OBJECT_ID(N'dbo.appointments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.appointments (
        id                  BIGINT IDENTITY(1,1) PRIMARY KEY,
        appointment_no      NVARCHAR(30)  NOT NULL UNIQUE,
        branch_id           BIGINT        NOT NULL CONSTRAINT FK_appointments_branches REFERENCES dbo.branches(id),
        patient_id          BIGINT        NOT NULL CONSTRAINT FK_appointments_patients REFERENCES dbo.patients(id),
        doctor_id           BIGINT        NOT NULL CONSTRAINT FK_appointments_doctors REFERENCES dbo.doctors(id),
        status_id           BIGINT        NOT NULL CONSTRAINT FK_appointments_statuses REFERENCES dbo.appointment_statuses(id),
        scheduled_start     DATETIME2     NOT NULL,
        source              NVARCHAR(10)  NOT NULL CONSTRAINT DF_appointments_source DEFAULT N'manual',
        ai_booking_id       NVARCHAR(100) NULL,
        cancel_reason       NVARCHAR(300) NULL,
        created_at          DATETIME2     NOT NULL CONSTRAINT DF_appointments_created_at DEFAULT SYSDATETIME(),
        created_by          BIGINT        NULL CONSTRAINT FK_appointments_created_by REFERENCES dbo.users(id),
        row_version         ROWVERSION,
        CONSTRAINT CK_appointments_half_hour CHECK (DATEPART(MINUTE, scheduled_start) IN (0, 30)),
        CONSTRAINT CK_appointments_source CHECK (source IN (N'manual', N'ai'))
    );
END
GO

-- بحث سريع عن مواعيد الطبيب في يوم معين
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_appointments_doctor_start')
BEGIN
    CREATE INDEX IX_appointments_doctor_start ON dbo.appointments(doctor_id, scheduled_start);
END
GO

-- منع تكرار حجز الواتساب
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_appointments_ai_booking_id')
BEGIN
    CREATE UNIQUE INDEX UX_appointments_ai_booking_id ON dbo.appointments(ai_booking_id)
        WHERE ai_booking_id IS NOT NULL;
END
GO

-- ===== سجل تغيّر حالة الموعد =====
IF OBJECT_ID(N'dbo.appointment_status_history', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.appointment_status_history (
        id              BIGINT IDENTITY(1,1) PRIMARY KEY,
        appointment_id  BIGINT        NOT NULL CONSTRAINT FK_appt_history_appointments REFERENCES dbo.appointments(id),
        from_status_id  BIGINT        NULL CONSTRAINT FK_appt_history_from REFERENCES dbo.appointment_statuses(id),
        to_status_id    BIGINT        NOT NULL CONSTRAINT FK_appt_history_to REFERENCES dbo.appointment_statuses(id),
        reason          NVARCHAR(300) NULL,
        changed_by      BIGINT        NULL CONSTRAINT FK_appt_history_users REFERENCES dbo.users(id),
        changed_at      DATETIME2     NOT NULL CONSTRAINT DF_appt_history_changed_at DEFAULT SYSDATETIME()
    );
END
GO

-- ===== الزيارات (جدول واحد) =====
IF OBJECT_ID(N'dbo.visits', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.visits (
        id                  BIGINT IDENTITY(1,1) PRIMARY KEY,
        branch_id           BIGINT    NOT NULL CONSTRAINT FK_visits_branches REFERENCES dbo.branches(id),
        patient_id          BIGINT    NOT NULL CONSTRAINT FK_visits_patients REFERENCES dbo.patients(id),
        doctor_id           BIGINT    NOT NULL CONSTRAINT FK_visits_doctors REFERENCES dbo.doctors(id),
        appointment_id      BIGINT    NULL CONSTRAINT FK_visits_appointments REFERENCES dbo.appointments(id),
        visit_type_id       BIGINT    NOT NULL CONSTRAINT FK_visits_visit_types REFERENCES dbo.visit_types(id),
        visit_date          DATE      NOT NULL,
        queue_no            INT       NOT NULL,
        queue_status_id     BIGINT    NOT NULL CONSTRAINT FK_visits_queue_statuses REFERENCES dbo.queue_statuses(id),
        entered_at          DATETIME2 NOT NULL CONSTRAINT DF_visits_entered_at DEFAULT SYSDATETIME(),
        called_at           DATETIME2 NULL,
        started_at          DATETIME2 NULL,
        finished_at         DATETIME2 NULL,
        created_by          BIGINT    NULL CONSTRAINT FK_visits_created_by REFERENCES dbo.users(id),
        row_version         ROWVERSION,
        CONSTRAINT UQ_visits_queue UNIQUE (branch_id, visit_date, queue_no)
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_visits_count')
BEGIN
    CREATE INDEX IX_visits_count ON dbo.visits(visit_date, doctor_id, branch_id);
END
GO

-- ===== ربط حجز الواتساب بالموعد =====
IF COL_LENGTH(N'dbo.ai_bookings', N'appointment_id') IS NULL
BEGIN
    ALTER TABLE dbo.ai_bookings
        ADD appointment_id BIGINT NULL
            CONSTRAINT FK_ai_bookings_appointments REFERENCES dbo.appointments(id);
END
GO

-- التحقق
SELECT COUNT(*) AS total_tables FROM sys.tables;
SELECT code, name_ar FROM dbo.appointment_statuses ORDER BY code;
GO