USE DentalClinicDB_dev;
GO

-- 0013: مطابقة كتالوج الإجراءات مع قوائم الأسعار المعتمدة (tooth + other)
-- آمن للتشغيل أكثر من مرة (idempotent). شغّله بـ Windows Authentication
-- المفتاح: (name_ar + level). لا حذف فعلي؛ الإجراءات غير المدرجة تُعطَّل وتُحذف ناعماً.

-- تحذير: إعادة التشغيل بعد تعديل الإجراءات من الشاشة ستعيد الأسعار/الأنواع إلى القائمة المرجعية
-- وتحذف ناعمًا أي إجراء ليس فيها. شغّله مرة واحدة فقط على قاعدة جديدة.
SET NOCOUNT ON;

-- ===== 1) أنواع الإجراءات المطلوبة بالتهجئة الدقيقة =====
DECLARE @types TABLE (name_ar NVARCHAR(50), name_en NVARCHAR(50));
INSERT INTO @types (name_ar, name_en) VALUES
 (N'علاجات', N'Treatments'),
 (N'تركيبات', N'Prosthetics'),
 (N'زراعه اسنان', N'Dental implants'),
 (N'طقم', N'Denture'),
 (N'رفع جيب', N'Sinus lift'),
 (N'غشاء', N'Membrane'),
 (N'تقويم اسنان', N'Orthodontics'),
 (N'بار', N'Bar'),
 (N'زراعه عظم', N'Bone graft'),
 (N'حارس ليلي', N'Night guard');

INSERT INTO dbo.procedure_types (name_ar, name_en)
SELECT t.name_ar, t.name_en FROM @types t
WHERE NOT EXISTS (SELECT 1 FROM dbo.procedure_types x WHERE x.name_ar = t.name_ar);

-- تفعيل الأنواع المطلوبة إن كانت معطّلة
UPDATE x SET is_active = 1
FROM dbo.procedure_types x JOIN @types t ON t.name_ar = x.name_ar
WHERE x.is_active = 0;

-- ===== 2) وحدات القياس =====
IF NOT EXISTS (SELECT 1 FROM dbo.measurement_units WHERE name_ar = N'وحدة')
    INSERT INTO dbo.measurement_units (name_ar, name_en) VALUES (N'وحدة', N'Unit');
IF NOT EXISTS (SELECT 1 FROM dbo.measurement_units WHERE name_ar = N'قطعة')
    INSERT INTO dbo.measurement_units (name_ar, name_en) VALUES (N'قطعة', N'Piece');

-- ===== 3) البيانات المرجعية =====
CREATE TABLE #src (
    level      NVARCHAR(10)  NOT NULL,
    type_name  NVARCHAR(50)  NULL,
    name_ar    NVARCHAR(100) NOT NULL,
    name_en    NVARCHAR(100) NULL,
    price      DECIMAL(12,2) NOT NULL,
    unit_name  NVARCHAR(50)  NOT NULL,
    is_active  BIT           NOT NULL
);

-- القائمة A: مستوى الأسنان
INSERT INTO #src (level, type_name, name_ar, name_en, price, unit_name, is_active) VALUES
 (N'tooth', N'علاجات', N'حشوة كمبوزيت على أسطح', N'Composite filling (surfaces)', 15, N'وحدة', 1),
 (N'tooth', N'علاجات', N'دعامة معدنية داخل قناة السن', N'Metal post in root canal', 10, N'وحدة', 1),
 (N'tooth', N'علاجات', N'علاج العصب وحشو قنوات', N'Root canal treatment', 40, N'وحدة', 1),
 (N'tooth', N'علاجات', N'إعادة علاج العصب وحشو قنوات', N'Root canal retreatment', 50, N'وحدة', 1),
 (N'tooth', N'علاجات', N'تبييض الاسنان كيميائيا لفك واحد', N'Chemical teeth whitening (one jaw)', 90, N'وحدة', 0),
 (N'tooth', N'تركيبات', N'التاج المبني من البورسلان', N'Porcelain crown', 85, N'وحدة', 1),
 (N'tooth', N'تركيبات', N'التاج المبني من الزيركون', N'Zirconia crown', 145, N'وحدة', 1),
 (N'tooth', N'زراعه اسنان', N'الزراعة للزرعة الواحدة', N'Single implant', 320, N'وحدة', 1),
 (N'tooth', N'علاجات', N'تنظيف اللثة', N'Gum cleaning', 10, N'وحدة', 0),
 (N'tooth', N'علاجات', N'عملية قطع اللثة لإطالة التاج الوحدة للفك الواحد', N'Crown lengthening (one jaw, per unit)', 10, N'وحدة', 1),
 (N'tooth', N'علاجات', N'فصل جذر جراحيا', N'Surgical root resection', 15, N'وحدة', 1),
 (N'tooth', N'علاجات', N'قلع جذر مع فصل جذور', N'Root extraction with resection', 15, N'وحدة', 1),
 (N'tooth', N'علاجات', N'قلع ضرس مطمور كاملا بالعظم', N'Fully impacted molar extraction', 70, N'وحدة', 1),
 (N'tooth', N'علاجات', N'صورة بانوراما', N'Panoramic X-ray', 0, N'وحدة', 0),
 (N'tooth', N'علاجات', N'صورة اشعة بالكومبيوتر', N'CBCT scan', 0, N'وحدة', 0),
 (N'tooth', N'علاجات', N'فحص الفم كاملا - الكشفية', N'Full mouth examination', 0, N'وحدة', 0),
 (N'tooth', N'علاجات', N'صورة شعاعية صغيره داخل الفم', N'Periapical X-ray', 0, N'وحدة', 1),
 (N'tooth', N'تركيبات', N'قشور خزفيه ( فينير )', N'Veneer (porcelain laminate)', 175, N'وحدة', 1),
 (N'tooth', N'تركيبات', N'شفافية زيركون', N'Transparent zircon', 0, N'وحدة', 1),
 (N'tooth', N'طقم', N'طقم اسنان متحرك للفك الواحد', N'Removable denture (one jaw)', 300, N'وحدة', 0),
 (N'tooth', N'زراعه عظم', N'زراعه عظم للغرام الواحد', N'Bone graft (per gram)', 250, N'وحدة', 0),
 (N'tooth', N'تركيبات', N'Veneer E-max', N'Veneer E-max', 200, N'وحدة', 1),
 (N'tooth', N'رفع جيب', N'رفع جيب جه واحده', N'Sinus lift (one side)', 250, N'وحدة', 0),
 (N'tooth', N'غشاء', N'غشاء', N'Membrane', 170, N'وحدة', 0),
 (N'tooth', N'طقم', N'زرعات طقم متحرك', N'Implant-supported denture', 400, N'وحدة', 1),
 (N'tooth', N'تقويم اسنان', N'تقويم اسنان فك واحد', N'Orthodontics (one jaw)', 425, N'وحدة', 0),
 (N'tooth', N'حارس ليلي', N'حارس ليلي', N'Night guard', 25, N'وحدة', 1),
 (N'tooth', N'علاجات', N'قص اللثه للفك', N'Gingivectomy (one jaw)', 80, N'وحدة', 1),
 (N'tooth', N'تركيبات', N'زيركون HT', N'Zircon HT', 100, N'وحدة', 1),
 (N'tooth', N'تقويم اسنان', N'تقويم اسنان Stage 1 فك واحد', N'Orthodontics Stage 1 (one jaw)', 450, N'وحدة', 0),
 (N'tooth', N'تقويم اسنان', N'تقويم اسنان Stage 2 فك واحد', N'Orthodontics Stage 2 (one jaw)', 650, N'وحدة', 0),
 (N'tooth', N'تقويم اسنان', N'تقويم اسنان Stage 1 فك واحد شفاف', N'Clear orthodontics Stage 1 (one jaw)', 375, N'وحدة', 0),
 (N'tooth', N'تقويم اسنان', N'تقويم اسنان Stage 2 فك واحد شفاف', N'Clear orthodontics Stage 2 (one jaw)', 750, N'وحدة', 0),
 (N'tooth', N'بار', N'بار', N'Bar', 500, N'وحدة', 0),
 (N'tooth', N'بار', N'زرعات البار', N'Bar implants', 450, N'وحدة', 0);

-- القائمة B: مستوى آخر (بدون نوع)
INSERT INTO #src (level, type_name, name_ar, name_en, price, unit_name, is_active) VALUES
 (N'other', NULL, N'رفع الجيوب', N'رفع الجيوب', 15, N'قطعة', 0),
 (N'other', NULL, N'تبييض الاسنان كيميائيا لفك واحد', N'Chemical teeth whitening (one jaw)', 90, N'وحدة', 1),
 (N'other', NULL, N'صورة بانوراما', N'Panoramic X-ray', 0, N'وحدة', 1),
 (N'other', NULL, N'صورة اشعة بالكومبيوتر', N'CBCT scan', 0, N'وحدة', 1),
 (N'other', NULL, N'فحص الفم كاملا - الكشفية', N'Full mouth examination', 0, N'وحدة', 1),
 (N'other', NULL, N'طقم اسنان متحرك للفك الواحد', N'Removable denture (one jaw)', 300, N'وحدة', 1),
 (N'other', NULL, N'رفع جيب جه واحده', N'Sinus lift (one side)', 250, N'وحدة', 1),
 (N'other', NULL, N'غشاء', N'Membrane', 170, N'وحدة', 1),
 (N'other', NULL, N'تقويم اسنان فك واحد', N'Orthodontics (one jaw)', 425, N'وحدة', 1),
 (N'other', NULL, N'تقويم اسنان Stage 1 فك واحد', N'Orthodontics Stage 1 (one jaw)', 450, N'وحدة', 1),
 (N'other', NULL, N'تقويم اسنان Stage 2 فك واحد', N'Orthodontics Stage 2 (one jaw)', 650, N'وحدة', 1),
 (N'other', NULL, N'تقويم اسنان Stage 1 فك واحد شفاف', N'Clear orthodontics Stage 1 (one jaw)', 375, N'وحدة', 1),
 (N'other', NULL, N'تقويم اسنان Stage 2 فك واحد شفاف', N'Clear orthodontics Stage 2 (one jaw)', 750, N'وحدة', 1),
 (N'other', NULL, N'بار', N'Bar', 500, N'وحدة', 1),
 (N'other', NULL, N'زرعات البار', N'Bar implants', 450, N'وحدة', 1),
 (N'other', NULL, N'تنظيف اللثه', N'Gum cleaning', 10, N'وحدة', 1),
 (N'other', NULL, N'زراعه عظم -غرام', N'Bone graft (per gram)', 250, N'وحدة', 1),
 (N'other', NULL, N'الحرس الليلي', N'Night guard', 25, N'وحدة', 1);

-- حل المعرّفات مرة واحدة
SELECT s.level, s.name_ar, s.name_en, s.price, s.is_active,
       pt.id AS type_id, mu.id AS unit_id
INTO #resolved
FROM #src s
LEFT JOIN dbo.procedure_types pt ON pt.name_ar = s.type_name
JOIN dbo.measurement_units mu ON mu.name_ar = s.unit_name;

IF (SELECT COUNT(*) FROM #resolved) <> (SELECT COUNT(*) FROM #src)
    THROW 50001, N'وحدة قياس غير موجودة لبعض الصفوف', 1;
IF EXISTS (SELECT 1 FROM #src s JOIN #resolved r ON r.level = s.level AND r.name_ar = s.name_ar
           WHERE s.type_name IS NOT NULL AND r.type_id IS NULL)
    THROW 50002, N'نوع إجراء غير موجود لبعض الصفوف', 1;

-- ===== 4) تحديث الموجود =====
DECLARE @updated TABLE (level NVARCHAR(10));
UPDATE p SET
    name_en = r.name_en,
    procedure_type_id = r.type_id,
    measurement_unit_id = r.unit_id,
    default_price = r.price,
    is_active = r.is_active,
    is_deleted = 0
OUTPUT INSERTED.level INTO @updated
FROM dbo.procedures p
JOIN #resolved r ON r.level = p.level AND r.name_ar = p.name_ar
WHERE ISNULL(p.name_en, N'') <> ISNULL(r.name_en, N'')
   OR ISNULL(p.procedure_type_id, 0) <> ISNULL(r.type_id, 0)
   OR ISNULL(p.measurement_unit_id, 0) <> ISNULL(r.unit_id, 0)
   OR ISNULL(p.default_price, -1) <> r.price
   OR p.is_active <> r.is_active
   OR p.is_deleted <> 0;

-- ===== 5) إدراج الناقص =====
DECLARE @inserted TABLE (level NVARCHAR(10));
INSERT INTO dbo.procedures (name_ar, name_en, procedure_type_id, measurement_unit_id, default_price, level, is_active, is_deleted)
OUTPUT INSERTED.level INTO @inserted
SELECT r.name_ar, r.name_en, r.type_id, r.unit_id, r.price, r.level, r.is_active, 0
FROM #resolved r
WHERE NOT EXISTS (SELECT 1 FROM dbo.procedures p WHERE p.level = r.level AND p.name_ar = r.name_ar);

-- ===== 6) تعطيل وحذف ناعم لكل ما ليس في القائمة =====
DECLARE @deactivated TABLE (level NVARCHAR(10));
UPDATE p SET is_active = 0, is_deleted = 1
OUTPUT INSERTED.level INTO @deactivated
FROM dbo.procedures p
WHERE (p.is_active <> 0 OR p.is_deleted <> 1)
  AND NOT EXISTS (SELECT 1 FROM #resolved r WHERE r.level = p.level AND r.name_ar = p.name_ar);

-- ===== 7) تقرير =====
SELECT lv.level,
       (SELECT COUNT(*) FROM @inserted    WHERE level = lv.level) AS inserted,
       (SELECT COUNT(*) FROM @updated     WHERE level = lv.level) AS updated,
       (SELECT COUNT(*) FROM @deactivated WHERE level = lv.level) AS deactivated
FROM (VALUES (N'tooth'), (N'other')) AS lv(level);

DROP TABLE #resolved;
DROP TABLE #src;
