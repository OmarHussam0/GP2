const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { getPool, sql } = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', async (req, res) => {
  try {
    await getPool();
    res.json({ status: 'ok', db: 'connected', time: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ status: 'error', error: err.message });
  }
});

app.get('/api/branches', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .query('SELECT id, code, name_ar, name_en FROM dbo.branches ORDER BY code');
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// كل القوائم المساعدة اللازمة لشاشة التسجيل، بطلب واحد
app.get('/api/lookups', async (req, res) => {
  try {
    const pool = await getPool();

    const [genders, maritalStatuses, nationalities, jobTitles, employees] = await Promise.all([
      pool.request().query('SELECT id, code, name_ar FROM dbo.genders WHERE is_active = 1 ORDER BY name_ar'),
      pool.request().query('SELECT id, code, name_ar FROM dbo.marital_statuses WHERE is_active = 1 ORDER BY name_ar'),
      pool.request().query('SELECT id, code, name_ar FROM dbo.nationalities WHERE is_active = 1 ORDER BY name_ar'),
      pool.request().query('SELECT id, code, name_ar FROM dbo.job_titles WHERE is_active = 1 ORDER BY name_ar'),
      pool.request().query('SELECT id, name_ar FROM dbo.employees WHERE is_active = 1 ORDER BY name_ar')
    ]);

    res.json({
      genders: genders.recordset,
      maritalStatuses: maritalStatuses.recordset,
      nationalities: nationalities.recordset,
      jobTitles: jobTitles.recordset,
      employees: employees.recordset
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// escape LIKE wildcards so user input is matched literally
function likeEscape(s) {
  return s.replace(/[!%_[]/g, (c) => `!${c}`);
}

app.get('/api/patients', async (req, res) => {
  try {
    const { branch_id, date_from, date_to, q, include_deleted } = req.query;
    const pool = await getPool();
    const request = pool.request();
    const where = [];

    // include_deleted=1 → المحذوفون فقط، الافتراضي → الفعّالون فقط
    request.input('is_deleted', sql.Bit, include_deleted === '1' || include_deleted === 'true' ? 1 : 0);
    where.push('p.is_deleted = @is_deleted');

    if (branch_id) {
      if (!/^\d+$/.test(branch_id)) return res.status(400).json({ error: 'branch_id غير صالح' });
      request.input('branch_id', sql.BigInt, branch_id);
      where.push('p.branch_id = @branch_id');
    }
    if (date_from) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date_from)) return res.status(400).json({ error: 'date_from غير صالح' });
      request.input('date_from', sql.Date, date_from);
      where.push('p.created_at >= @date_from');
    }
    if (date_to) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date_to)) return res.status(400).json({ error: 'date_to غير صالح' });
      request.input('date_to', sql.Date, date_to);
      where.push('p.created_at < DATEADD(day, 1, CAST(@date_to AS DATETIME2))');
    }
    if (q && q.trim()) {
      request.input('q', sql.NVarChar, `%${likeEscape(q.trim())}%`);
      where.push(`(
        p.code LIKE @q ESCAPE '!'
        OR p.first_name_ar LIKE @q ESCAPE '!'
        OR p.father_name_ar LIKE @q ESCAPE '!'
        OR p.grandfather_name_ar LIKE @q ESCAPE '!'
        OR p.family_name_ar LIKE @q ESCAPE '!'
        OR CONCAT(p.first_name_ar, ' ', p.father_name_ar, ' ', p.grandfather_name_ar, ' ', p.family_name_ar) LIKE @q ESCAPE '!'
        OR p.national_id LIKE @q ESCAPE '!'
        OR p.mobile LIKE @q ESCAPE '!'
      )`);
    }

    const result = await request.query(`
      SELECT
        p.id, p.code, p.first_name_ar, p.father_name_ar, p.grandfather_name_ar, p.family_name_ar,
        p.name_complete, p.mobile, p.whatsapp_mobile, p.national_id, p.email,
        p.branch_id, p.created_at, p.gender_id, p.photo_path, p.status_id,
        b.name_ar AS branch_name,
        ps.name_ar AS status_name,
        ps.code AS status_code,
        g.code AS gender_code
      FROM dbo.patients p
      JOIN dbo.branches b ON b.id = p.branch_id
      JOIN dbo.patient_statuses ps ON ps.id = p.status_id
      LEFT JOIN dbo.genders g ON g.id = p.gender_id
      WHERE ${where.join(' AND ')}
      ORDER BY p.id DESC
    `);
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// حذف ناعم واسترجاع. updated_by اختياري (id المستخدم من الواجهة) لأن الـ API لا يملك جلسات بعد.
async function setPatientDeleted(req, res, isDeleted) {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const userId = /^\d+$/.test(String(req.body?.user_id ?? '')) ? req.body.user_id : null;
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.BigInt, req.params.id)
      .input('is_deleted', sql.Bit, isDeleted)
      .input('user_id', sql.BigInt, userId)
      .query(`
        UPDATE dbo.patients
        SET is_deleted = @is_deleted, updated_at = SYSDATETIME(), updated_by = @user_id
        OUTPUT INSERTED.id
        WHERE id = @id AND is_deleted <> @is_deleted
      `);
    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'المريض غير موجود أو الحالة لم تتغير' });
    }
    res.json({ id: result.recordset[0].id, is_deleted: isDeleted });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
}

app.delete('/api/patients/:id', (req, res) => setPatientDeleted(req, res, 1));
app.post('/api/patients/:id/restore', (req, res) => setPatientDeleted(req, res, 0));

// ===== التحقق من أرقام الهاتف: 9627 + 8 أرقام (12 رقمًا) =====
const isValidPhone = (v) => /^9627\d{8}$/.test(String(v ?? ''));
const PHONE_ERR = 'يجب أن يكون الرقم 9627 متبوعًا بـ 8 أرقام (12 رقمًا) بدون مسافات أو أحرف';

// يتحقق من مجموعة حقول هاتف. fields: [[الاسم, التسمية, مطلوب?], ...] — يرجع نص الخطأ أو null
function validatePhones(body, fields) {
  const b = body || {};
  for (const [key, label, required] of fields) {
    const raw = b[key];
    const empty = raw === undefined || raw === null || String(raw) === '';
    if (empty) {
      if (required) return `${label} مطلوب — ${PHONE_ERR}`;
      continue;
    }
    if (!isValidPhone(raw)) return `${label} غير صالح — ${PHONE_ERR}`;
  }
  return null;
}

const PATIENT_PHONE_FIELDS = [
  ['mobile', 'الجوال', true],
  ['whatsapp_mobile', 'جوال واتساب', true],
  ['additional_mobile', 'الجوال الإضافي', false],
  ['emergency_contact_phone', 'جوال الطوارئ', false],
  ['sales_employee_phone', 'هاتف المبيعات', false]
];

// حقول المريض القابلة للتعديل (أسماء ثابتة من الكود، وليست من الطلب، لذلك آمنة في بناء الاستعلام)
const PATIENT_TEXT_FIELDS = [
  'first_name_ar', 'father_name_ar', 'grandfather_name_ar', 'family_name_ar',
  'mobile', 'whatsapp_mobile', 'national_id', 'passport_no', 'sales_employee_phone',
  'additional_mobile', 'email', 'address', 'emergency_contact_name', 'emergency_contact_phone', 'notes'
];
const PATIENT_ID_FIELDS = [
  'branch_id', 'gender_id', 'marital_status_id', 'nationality_id', 'job_title_id', 'sales_employee_id'
];

// تفاصيل مريض واحد كاملة (لملف المريض ولفورم التعديل)
app.get('/api/patients/:id', async (req, res) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.BigInt, req.params.id)
      .query(`
        SELECT p.*,
          b.name_ar  AS branch_name,
          ps.name_ar AS status_name,
          ps.code    AS status_code,
          g.name_ar  AS gender_name,
          ms.name_ar AS marital_status_name,
          n.name_ar  AS nationality_name,
          jt.name_ar AS job_title_name,
          e.name_ar  AS sales_employee_name
        FROM dbo.patients p
        JOIN dbo.branches b ON b.id = p.branch_id
        JOIN dbo.patient_statuses ps ON ps.id = p.status_id
        LEFT JOIN dbo.genders g ON g.id = p.gender_id
        LEFT JOIN dbo.marital_statuses ms ON ms.id = p.marital_status_id
        LEFT JOIN dbo.nationalities n ON n.id = p.nationality_id
        LEFT JOIN dbo.job_titles jt ON jt.id = p.job_title_id
        LEFT JOIN dbo.employees e ON e.id = p.sales_employee_id
        WHERE p.id = @id
      `);
    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'المريض غير موجود' });
    }
    res.json(result.recordset[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// تعديل بيانات مريض موجود. الرمز والتاريخ الأصلي وحالة الحذف لا تتغير من هنا.
app.put('/api/patients/:id', async (req, res) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const body = req.body || {};
    if (!body.branch_id || !body.first_name_ar || !String(body.first_name_ar).trim()) {
      return res.status(400).json({ error: 'branch_id و first_name_ar مطلوبان' });
    }
    const phoneErr = validatePhones(body, PATIENT_PHONE_FIELDS);
    if (phoneErr) return res.status(400).json({ error: phoneErr });
    const pool = await getPool();

    const statusCode = body.is_active === false ? 'Inactive' : 'Active';
    const statusResult = await pool
      .request()
      .input('code', sql.NVarChar, statusCode)
      .query('SELECT id FROM dbo.patient_statuses WHERE code = @code');
    const statusId = statusResult.recordset[0].id;

    const request = pool.request().input('id', sql.BigInt, req.params.id).input('status_id', sql.BigInt, statusId);
    for (const f of PATIENT_TEXT_FIELDS) request.input(f, sql.NVarChar, body[f] || null);
    for (const f of PATIENT_ID_FIELDS) request.input(f, sql.BigInt, body[f] || null);
    request.input('birth_date', sql.Date, body.birth_date || null);

    const setClause = [...PATIENT_TEXT_FIELDS, ...PATIENT_ID_FIELDS, 'birth_date', 'status_id']
      .map((f) => `${f} = @${f}`)
      .join(', ');

    const result = await request.query(`
      UPDATE dbo.patients
      SET ${setClause}, updated_at = SYSDATETIME()
      OUTPUT INSERTED.id, INSERTED.code
      WHERE id = @id AND is_deleted = 0
    `);
    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'المريض غير موجود أو محذوف' });
    }
    res.json(result.recordset[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/patients', async (req, res) => {
  try {
    const {
      branch_id, first_name_ar, father_name_ar, grandfather_name_ar, family_name_ar,
      mobile, whatsapp_mobile,
      birth_date, gender_id, marital_status_id, national_id, passport_no, nationality_id,
      job_title_id, is_active, sales_employee_id, sales_employee_phone,
      additional_mobile, email, address, emergency_contact_name, emergency_contact_phone, notes
    } = req.body;

    if (!branch_id || !first_name_ar) {
      return res.status(400).json({ error: 'branch_id و first_name_ar مطلوبان' });
    }
    const phoneErr = validatePhones(req.body, PATIENT_PHONE_FIELDS);
    if (phoneErr) return res.status(400).json({ error: phoneErr });

    const pool = await getPool();

    // رقم تسلسلي مبسّط للاختبار فقط. الترقيم الرسمي يُبنى لاحقًا على number_sequences.
    const branchResult = await pool
      .request()
      .input('branch_id', sql.BigInt, branch_id)
      .query(`SELECT code AS branch_code FROM dbo.branches WHERE id = @branch_id`);

    if (branchResult.recordset.length === 0) {
      return res.status(400).json({ error: 'فرع غير موجود' });
    }

    const branch_code = branchResult.recordset[0].branch_code;

    // الرقم التالي يُحسب من بادئة الكود نفسها (بغض النظر عن branch_id) حتى لا يتأخر عن أي كود موجود
    const computeNextNo = async () => {
      const r = await pool
        .request()
        .input('prefix', sql.NVarChar, `${branch_code}-%`)
        .query(`
          SELECT ISNULL(MAX(TRY_CAST(RIGHT(p.code, 6) AS INT)), 0) + 1 AS next_no
          FROM dbo.patients p
          WHERE p.code LIKE @prefix
        `);
      return r.recordset[0].next_no;
    };

    const statusCode = is_active === false ? 'Inactive' : 'Active';
    const statusResult = await pool
      .request()
      .input('code', sql.NVarChar, statusCode)
      .query(`SELECT id FROM dbo.patient_statuses WHERE code = @code`);
    const statusId = statusResult.recordset[0].id;

    const MAX_ATTEMPTS = 5;
    let insertResult = null;
    let lastNo = 0;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const nextNo = Math.max(await computeNextNo(), lastNo + 1);
      lastNo = nextNo;
      const patientCode = `${branch_code}-${String(nextNo).padStart(6, '0')}`;
      try {
    insertResult = await pool
      .request()
      .input('code', sql.NVarChar, patientCode)
      .input('branch_id', sql.BigInt, branch_id)
      .input('first_name_ar', sql.NVarChar, first_name_ar)
      .input('father_name_ar', sql.NVarChar, father_name_ar || null)
      .input('grandfather_name_ar', sql.NVarChar, grandfather_name_ar || null)
      .input('family_name_ar', sql.NVarChar, family_name_ar || null)
      .input('mobile', sql.NVarChar, mobile || null)
      .input('whatsapp_mobile', sql.NVarChar, whatsapp_mobile || null)
      .input('birth_date', sql.Date, birth_date || null)
      .input('gender_id', sql.BigInt, gender_id || null)
      .input('marital_status_id', sql.BigInt, marital_status_id || null)
      .input('national_id', sql.NVarChar, national_id || null)
      .input('passport_no', sql.NVarChar, passport_no || null)
      .input('nationality_id', sql.BigInt, nationality_id || null)
      .input('job_title_id', sql.BigInt, job_title_id || null)
      .input('sales_employee_id', sql.BigInt, sales_employee_id || null)
      .input('sales_employee_phone', sql.NVarChar, sales_employee_phone || null)
      .input('additional_mobile', sql.NVarChar, additional_mobile || null)
      .input('email', sql.NVarChar, email || null)
      .input('address', sql.NVarChar, address || null)
      .input('emergency_contact_name', sql.NVarChar, emergency_contact_name || null)
      .input('emergency_contact_phone', sql.NVarChar, emergency_contact_phone || null)
      .input('notes', sql.NVarChar, notes || null)
      .input('status_id', sql.BigInt, statusId)
      .query(`
        INSERT INTO dbo.patients
          (code, branch_id, first_name_ar, father_name_ar, grandfather_name_ar, family_name_ar,
           mobile, whatsapp_mobile, birth_date, gender_id, marital_status_id, national_id,
           passport_no, nationality_id, job_title_id, sales_employee_id, sales_employee_phone,
           additional_mobile, email, address, emergency_contact_name, emergency_contact_phone,
           notes, status_id)
        OUTPUT INSERTED.id, INSERTED.code
        VALUES
          (@code, @branch_id, @first_name_ar, @father_name_ar, @grandfather_name_ar, @family_name_ar,
           @mobile, @whatsapp_mobile, @birth_date, @gender_id, @marital_status_id, @national_id,
           @passport_no, @nationality_id, @job_title_id, @sales_employee_id, @sales_employee_phone,
           @additional_mobile, @email, @address, @emergency_contact_name, @emergency_contact_phone,
           @notes, @status_id)
      `);
        break;
      } catch (e) {
        const isDup = (e.number === 2627 || e.number === 2601) && /code/i.test(e.message || '');
        if (!isDup) throw e;
        if (attempt === MAX_ATTEMPTS) {
          return res.status(409).json({ error: 'تعذّر توليد كود مريض فريد، حاول مرة أخرى' });
        }
      }
    }

    res.status(201).json(insertResult.recordset[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ⚠️ مؤقت: المقارنة الآن نص عادي بدون تشفير. لازم تُستبدل بـ bcrypt قبل أي استخدام حقيقي خارج التطوير.
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'اسم المستخدم وكلمة المرور مطلوبان' });
    }

    const pool = await getPool();
    const userResult = await pool
      .request()
      .input('username', sql.NVarChar, username)
      .query(`
        SELECT id, username, full_name, password_hash, is_active, is_locked
        FROM dbo.users
        WHERE username = @username
      `);

    if (userResult.recordset.length === 0) {
      return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
    }

    const user = userResult.recordset[0];

    if (!user.is_active || user.is_locked) {
      return res.status(403).json({ error: 'الحساب غير نشط أو مقفل' });
    }

    if (user.password_hash !== password) {
      return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
    }

    const rolesResult = await pool
      .request()
      .input('user_id', sql.BigInt, user.id)
      .query(`
        SELECT r.code, r.name_ar
        FROM dbo.user_roles ur
        JOIN dbo.roles r ON r.id = ur.role_id
        WHERE ur.user_id = @user_id
      `);

    res.json({
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      roles: rolesResult.recordset
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// تغيير كلمة مرور المستخدم الحالي
// ملاحظة: المقارنة نصية صريحة على password_hash مثل /api/login (نفس الطريقة عمداً) - TODO: الانتقال إلى bcrypt لاحقاً
app.post('/api/me/change-password', async (req, res) => {
  try {
    const { user_id, current_password, new_password } = req.body || {};
    if (!/^\d+$/.test(String(user_id ?? ''))) return res.status(400).json({ error: 'user_id غير صالح' });
    if (typeof current_password !== 'string' || typeof new_password !== 'string' || !current_password || !new_password) {
      return res.status(400).json({ error: 'كلمة المرور الحالية والجديدة مطلوبتان' });
    }
    if (new_password.length < 4) return res.status(400).json({ error: 'كلمة المرور الجديدة يجب ألا تقل عن 4 أحرف' });
    if (new_password === current_password) return res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تختلف عن الحالية' });

    const pool = await getPool();
    const userResult = await pool
      .request()
      .input('id', sql.BigInt, user_id)
      .query('SELECT id, password_hash, is_active, is_locked FROM dbo.users WHERE id = @id');
    if (userResult.recordset.length === 0) return res.status(404).json({ error: 'المستخدم غير موجود' });
    const user = userResult.recordset[0];
    if (!user.is_active || user.is_locked) return res.status(403).json({ error: 'الحساب غير نشط أو مقفل' });
    if (user.password_hash !== current_password) {
      return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة' });
    }

    await pool
      .request()
      .input('id', sql.BigInt, user.id)
      .input('password_hash', sql.NVarChar, new_password)
      .query('UPDATE dbo.users SET password_hash = @password_hash WHERE id = @id');
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ===== الموظفون =====
app.get('/api/employees', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT e.id, e.name_ar, e.job_title_ar, e.mobile, e.is_sales, e.is_active,
             b.name_ar AS branch_name, u.username
      FROM dbo.employees e
      JOIN dbo.branches b ON b.id = e.branch_id
      JOIN dbo.users u ON u.id = e.user_id
      ORDER BY e.id DESC
    `);
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ينشئ حساب دخول (users) وموظف (employees) معًا بخطوة واحدة
app.post('/api/employees', async (req, res) => {
  try {
    const { branch_id, username, full_name, job_title_ar, mobile, is_sales, password } = req.body;
    if (!branch_id || !username || !full_name || !password) {
      return res.status(400).json({ error: 'branch_id و username و full_name و password مطلوبون' });
    }
    const phoneErr = validatePhones(req.body, [['mobile', 'جوال الموظف', false]]);
    if (phoneErr) return res.status(400).json({ error: phoneErr });
    const pool = await getPool();

    const userResult = await pool
      .request()
      .input('username', sql.NVarChar, username)
      .input('full_name', sql.NVarChar, full_name)
      .input('password', sql.NVarChar, password)
      .query(`
        INSERT INTO dbo.users (username, full_name, password_hash)
        OUTPUT INSERTED.id
        VALUES (@username, @full_name, @password)
      `);
    const userId = userResult.recordset[0].id;

    const empResult = await pool
      .request()
      .input('branch_id', sql.BigInt, branch_id)
      .input('user_id', sql.BigInt, userId)
      .input('name_ar', sql.NVarChar, full_name)
      .input('job_title_ar', sql.NVarChar, job_title_ar || null)
      .input('mobile', sql.NVarChar, mobile || null)
      .input('is_sales', sql.Bit, is_sales ? 1 : 0)
      .query(`
        INSERT INTO dbo.employees (branch_id, user_id, name_ar, job_title_ar, mobile, is_sales)
        OUTPUT INSERTED.id
        VALUES (@branch_id, @user_id, @name_ar, @job_title_ar, @mobile, @is_sales)
      `);

    res.status(201).json({ id: empResult.recordset[0].id, user_id: userId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ===== الأطباء =====
app.get('/api/doctors', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT d.id, d.display_name_ar, d.is_active, s.name_ar AS specialty_name
      FROM dbo.doctors d
      LEFT JOIN dbo.specialties s ON s.id = d.specialty_id
      ORDER BY d.id DESC
    `);
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/doctors', async (req, res) => {
  try {
    const { display_name_ar, specialty_id } = req.body;
    if (!display_name_ar) {
      return res.status(400).json({ error: 'display_name_ar مطلوب' });
    }
    const pool = await getPool();
    const result = await pool
      .request()
      .input('display_name_ar', sql.NVarChar, display_name_ar)
      .input('specialty_id', sql.BigInt, specialty_id || null)
      .query(`
        INSERT INTO dbo.doctors (display_name_ar, specialty_id)
        OUTPUT INSERTED.id
        VALUES (@display_name_ar, @specialty_id)
      `);
    res.status(201).json({ id: result.recordset[0].id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ===== المواعيد =====
// الموعد يقع على نصف ساعة فقط (:00 أو :30)، نفس قيد قاعدة البيانات
function isHalfHour(value) {
  return /T\d{2}:(00|30)(:00(\.0+)?)?$/.test(String(value || ''));
}

// الأعمدة المشتركة لقائمة المواعيد وتفاصيل الموعد
const APPOINTMENT_SELECT = `
  SELECT a.id, a.appointment_no, a.scheduled_start, a.notes, a.cancel_reason, a.source,
         CONVERT(NVARCHAR(19), a.scheduled_start, 126) AS scheduled_local,
         a.branch_id, a.patient_id, a.doctor_id, a.status_id,
         b.name_ar AS branch_name,
         p.code AS patient_code,
         CONCAT_WS(' ', p.first_name_ar, p.father_name_ar, p.grandfather_name_ar, p.family_name_ar) AS patient_name,
         d.display_name_ar AS doctor_name,
         st.code AS status_code, st.name_ar AS status_name
  FROM dbo.appointments a
  JOIN dbo.branches b ON b.id = a.branch_id
  JOIN dbo.patients p ON p.id = a.patient_id
  JOIN dbo.doctors d ON d.id = a.doctor_id
  JOIN dbo.appointment_statuses st ON st.id = a.status_id
`;

// قائمة المواعيد مع الفلاتر. only_cancelled=1 → الملغاة فقط، الافتراضي → الكل
app.get('/api/appointments', async (req, res) => {
  try {
    const { branch_id, patient_id, doctor_id, date_from, date_to, q, only_cancelled } = req.query;
    const pool = await getPool();
    const request = pool.request();
    const where = ['1 = 1'];

    if (only_cancelled === '1' || only_cancelled === 'true') {
      where.push(`st.code = N'Cancelled'`);
    }
    for (const [name, value] of [['branch_id', branch_id], ['patient_id', patient_id], ['doctor_id', doctor_id]]) {
      if (value === undefined || value === '') continue;
      if (!/^\d+$/.test(value)) return res.status(400).json({ error: `${name} غير صالح` });
      request.input(name, sql.BigInt, value);
      where.push(`a.${name} = @${name}`);
    }
    if (date_from) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date_from)) return res.status(400).json({ error: 'date_from غير صالح' });
      request.input('date_from', sql.Date, date_from);
      where.push('a.scheduled_start >= @date_from');
    }
    if (date_to) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date_to)) return res.status(400).json({ error: 'date_to غير صالح' });
      request.input('date_to', sql.Date, date_to);
      where.push('a.scheduled_start < DATEADD(day, 1, CAST(@date_to AS DATETIME2))');
    }
    if (q && q.trim()) {
      request.input('q', sql.NVarChar, `%${likeEscape(q.trim())}%`);
      where.push(`(
        a.appointment_no LIKE @q ESCAPE '!'
        OR p.code LIKE @q ESCAPE '!'
        OR CONCAT_WS(' ', p.first_name_ar, p.father_name_ar, p.grandfather_name_ar, p.family_name_ar) LIKE @q ESCAPE '!'
        OR d.display_name_ar LIKE @q ESCAPE '!'
      )`);
    }

    const result = await request.query(`
      ${APPOINTMENT_SELECT}
      WHERE ${where.join(' AND ')}
      ORDER BY a.scheduled_start DESC, a.id DESC
    `);
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// تفاصيل موعد واحد
app.get('/api/appointments/:id', async (req, res) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.BigInt, req.params.id)
      .query(`${APPOINTMENT_SELECT} WHERE a.id = @id`);
    if (result.recordset.length === 0) return res.status(404).json({ error: 'الموعد غير موجود' });
    res.json(result.recordset[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/appointments', async (req, res) => {
  try {
    const { patient_id, doctor_id, scheduled_start, notes } = req.body;
    if (!patient_id || !doctor_id || !scheduled_start) {
      return res.status(400).json({ error: 'patient_id و doctor_id و scheduled_start مطلوبة' });
    }
    if (!isHalfHour(scheduled_start)) {
      return res.status(400).json({ error: 'وقت الموعد لازم يكون على :00 أو :30' });
    }
    const pool = await getPool();

    const patientResult = await pool
      .request()
      .input('patient_id', sql.BigInt, patient_id)
      .query('SELECT branch_id FROM dbo.patients WHERE id = @patient_id');
    if (patientResult.recordset.length === 0) {
      return res.status(400).json({ error: 'مريض غير موجود' });
    }
    const branchId = patientResult.recordset[0].branch_id;
    const apptNo = `APPT-${Date.now()}`;

    const statusResult = await pool.request().query(`SELECT id FROM dbo.appointment_statuses WHERE code = 'Scheduled'`);
    const statusId = statusResult.recordset[0].id;

    const insertResult = await pool
      .request()
      .input('appointment_no', sql.NVarChar, apptNo)
      .input('branch_id', sql.BigInt, branchId)
      .input('patient_id', sql.BigInt, patient_id)
      .input('doctor_id', sql.BigInt, doctor_id)
      .input('status_id', sql.BigInt, statusId)
      .input('scheduled_start', sql.DateTime2, scheduled_start)
      .input('notes', sql.NVarChar, notes || null)
      .query(`
        INSERT INTO dbo.appointments (appointment_no, branch_id, patient_id, doctor_id, status_id, scheduled_start, notes, source)
        OUTPUT INSERTED.id
        VALUES (@appointment_no, @branch_id, @patient_id, @doctor_id, @status_id, @scheduled_start, @notes, N'manual')
      `);
    const newId = insertResult.recordset[0].id;

    await pool
      .request()
      .input('appointment_id', sql.BigInt, newId)
      .input('to_status_id', sql.BigInt, statusId)
      .query(`
        INSERT INTO dbo.appointment_status_history (appointment_id, from_status_id, to_status_id)
        VALUES (@appointment_id, NULL, @to_status_id)
      `);

    res.status(201).json({ id: newId, appointment_no: apptNo });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// تعديل موعد: الطبيب والوقت والملاحظات. الموعد الملغى لا يُعدَّل.
app.put('/api/appointments/:id', async (req, res) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const { doctor_id, scheduled_start, notes } = req.body || {};
    if (!doctor_id || !scheduled_start) {
      return res.status(400).json({ error: 'doctor_id و scheduled_start مطلوبان' });
    }
    if (!isHalfHour(scheduled_start)) {
      return res.status(400).json({ error: 'وقت الموعد لازم يكون على :00 أو :30' });
    }
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.BigInt, req.params.id)
      .input('doctor_id', sql.BigInt, doctor_id)
      .input('scheduled_start', sql.DateTime2, scheduled_start)
      .input('notes', sql.NVarChar, notes || null)
      .query(`
        UPDATE a
        SET a.doctor_id = @doctor_id, a.scheduled_start = @scheduled_start, a.notes = @notes
        OUTPUT INSERTED.id
        FROM dbo.appointments a
        JOIN dbo.appointment_statuses st ON st.id = a.status_id
        WHERE a.id = @id AND st.code <> N'Cancelled'
      `);
    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'الموعد غير موجود أو ملغى' });
    }
    res.json({ id: result.recordset[0].id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// إلغاء موعد: تتغير الحالة إلى ملغى ويُحفظ السبب ويُسجَّل في السجل
app.post('/api/appointments/:id/cancel', async (req, res) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const reason = String(req.body?.reason || '').trim();
    if (!reason) return res.status(400).json({ error: 'سبب الإلغاء مطلوب' });
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.BigInt, req.params.id)
      .input('reason', sql.NVarChar, reason)
      .query(`
        DECLARE @cancelled BIGINT = (SELECT id FROM dbo.appointment_statuses WHERE code = N'Cancelled');
        DECLARE @old BIGINT = (SELECT status_id FROM dbo.appointments WHERE id = @id);
        DECLARE @n INT;

        UPDATE dbo.appointments
        SET status_id = @cancelled, cancel_reason = @reason
        WHERE id = @id AND status_id <> @cancelled;
        SET @n = @@ROWCOUNT;

        IF @n > 0
          INSERT INTO dbo.appointment_status_history (appointment_id, from_status_id, to_status_id, reason)
          VALUES (@id, @old, @cancelled, @reason);

        SELECT @n AS changed;
      `);
    if (result.recordset[0].changed === 0) {
      return res.status(404).json({ error: 'الموعد غير موجود أو ملغى مسبقًا' });
    }
    res.json({ id: Number(req.params.id), status_code: 'Cancelled' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ===== الزيارات =====
// قائمة الزيارات. scope=today → زيارات اليوم، scope=past → قبل اليوم، include_deleted=1 → المحذوفة فقط
app.get('/api/visits', async (req, res) => {
  try {
    const { branch_id, patient_id, doctor_id, visit_type_id, queue_status_id, queue_codes, date_from, date_to, q, scope, include_deleted } = req.query;
    const pool = await getPool();
    const request = pool.request();
    const where = [];

    request.input('is_deleted', sql.Bit, include_deleted === '1' || include_deleted === 'true' ? 1 : 0);
    where.push('v.is_deleted = @is_deleted');

    if (scope === 'today') where.push('v.visit_date = CAST(GETDATE() AS DATE)');
    if (scope === 'past') where.push('v.visit_date < CAST(GETDATE() AS DATE)');

    for (const [name, value] of [
      ['branch_id', branch_id], ['patient_id', patient_id], ['doctor_id', doctor_id],
      ['visit_type_id', visit_type_id], ['queue_status_id', queue_status_id]
    ]) {
      if (value === undefined || value === '') continue;
      if (!/^\d+$/.test(value)) return res.status(400).json({ error: `${name} غير صالح` });
      request.input(name, sql.BigInt, value);
      where.push(`v.${name} = @${name}`);
    }
    // queue_codes=Waiting,Called → تصفية بأكواد حالة الطابور (تستخدمها صفحة العيادة)
    if (queue_codes) {
      const codes = String(queue_codes).split(',').map((c) => c.trim()).filter(Boolean);
      if (codes.length === 0 || codes.length > 10 || codes.some((c) => !/^[A-Za-z]+$/.test(c))) {
        return res.status(400).json({ error: 'queue_codes غير صالح' });
      }
      codes.forEach((c, i) => request.input(`qc${i}`, sql.NVarChar, c));
      where.push(`qs.code IN (${codes.map((_, i) => `@qc${i}`).join(', ')})`);
    }
    if (date_from) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date_from)) return res.status(400).json({ error: 'date_from غير صالح' });
      request.input('date_from', sql.Date, date_from);
      where.push('v.visit_date >= @date_from');
    }
    if (date_to) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date_to)) return res.status(400).json({ error: 'date_to غير صالح' });
      request.input('date_to', sql.Date, date_to);
      where.push('v.visit_date <= @date_to');
    }
    if (q && q.trim()) {
      request.input('q', sql.NVarChar, `%${likeEscape(q.trim())}%`);
      where.push(`(
        p.code LIKE @q ESCAPE '!'
        OR CONCAT_WS(' ', p.first_name_ar, p.father_name_ar, p.grandfather_name_ar, p.family_name_ar) LIKE @q ESCAPE '!'
        OR d.display_name_ar LIKE @q ESCAPE '!'
      )`);
    }

    const result = await request.query(`
      SELECT v.id, v.visit_date, v.queue_no, v.is_deleted,
             v.branch_id, v.patient_id, v.doctor_id, v.visit_type_id, v.queue_status_id,
             pb.name_ar AS patient_branch_name,
             ab.name_ar AS source_branch_name,
             p.code AS patient_code,
             CONCAT_WS(' ', p.first_name_ar, p.father_name_ar, p.grandfather_name_ar, p.family_name_ar) AS patient_name,
             d.display_name_ar AS doctor_name,
             vt.name_ar AS visit_type_name,
             qs.code AS queue_code,
             qs.name_ar AS queue_status_name,
             CONVERT(NVARCHAR(19), v.entered_at, 126) AS entered_local,
             CONVERT(NVARCHAR(19), a.scheduled_start, 126) AS appointment_local
      FROM dbo.visits v
      JOIN dbo.branches pb ON pb.id = v.branch_id
      JOIN dbo.patients p ON p.id = v.patient_id
      JOIN dbo.doctors d ON d.id = v.doctor_id
      JOIN dbo.visit_types vt ON vt.id = v.visit_type_id
      JOIN dbo.queue_statuses qs ON qs.id = v.queue_status_id
      LEFT JOIN dbo.appointments a ON a.id = v.appointment_id
      LEFT JOIN dbo.branches ab ON ab.id = a.branch_id
      WHERE ${where.join(' AND ')}
      ORDER BY v.visit_date DESC, v.id DESC
    `);
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// حذف ناعم واسترجاع للزيارة
async function setVisitDeleted(req, res, isDeleted) {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.BigInt, req.params.id)
      .input('is_deleted', sql.Bit, isDeleted)
      .query(`
        UPDATE dbo.visits SET is_deleted = @is_deleted
        OUTPUT INSERTED.id
        WHERE id = @id AND is_deleted <> @is_deleted
      `);
    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'الزيارة غير موجودة أو الحالة لم تتغير' });
    }
    res.json({ id: result.recordset[0].id, is_deleted: isDeleted });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
}

app.delete('/api/visits/:id', (req, res) => setVisitDeleted(req, res, 1));
app.post('/api/visits/:id/restore', (req, res) => setVisitDeleted(req, res, 0));

// تغيير حالة الطابور للزيارة (Waiting/Called/InVisit/Done/Removed)
app.post('/api/visits/:id/queue-status', async (req, res) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const code = req.body && req.body.code;
    if (typeof code !== 'string' || !code) return res.status(400).json({ error: 'code مطلوب' });
    const pool = await getPool();
    const statusResult = await pool
      .request()
      .input('code', sql.NVarChar, code)
      .query('SELECT id, code FROM dbo.queue_statuses WHERE code = @code AND is_active = 1');
    if (statusResult.recordset.length === 0) {
      return res.status(400).json({ error: 'حالة الطابور غير صالحة' });
    }
    const status = statusResult.recordset[0];
    const result = await pool
      .request()
      .input('id', sql.BigInt, req.params.id)
      .input('queue_status_id', sql.BigInt, status.id)
      .input('code', sql.NVarChar, status.code)
      .query(`
        UPDATE dbo.visits
        SET queue_status_id = @queue_status_id,
            called_at   = CASE WHEN @code = N'Called'  THEN SYSDATETIME() ELSE called_at END,
            started_at  = CASE WHEN @code = N'InVisit' THEN SYSDATETIME() ELSE started_at END,
            finished_at = CASE WHEN @code = N'Done'    THEN SYSDATETIME() ELSE finished_at END
        OUTPUT INSERTED.id
        WHERE id = @id AND is_deleted = 0
      `);
    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'الزيارة غير موجودة' });
    }
    res.json({ id: result.recordset[0].id, queue_code: status.code });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/visits', async (req, res) => {
  try {
    const { patient_id, doctor_id, appointment_id, visit_type_id } = req.body;
    if (!patient_id || !doctor_id) {
      return res.status(400).json({ error: 'patient_id و doctor_id مطلوبان' });
    }
    if (!visit_type_id || !/^\d+$/.test(String(visit_type_id))) {
      return res.status(400).json({ error: 'visit_type_id مطلوب' });
    }
    const pool = await getPool();

    const visitTypeResult = await pool
      .request()
      .input('visit_type_id', sql.BigInt, visit_type_id)
      .query('SELECT id FROM dbo.visit_types WHERE id = @visit_type_id AND is_active = 1');
    if (visitTypeResult.recordset.length === 0) {
      return res.status(400).json({ error: 'نوع الزيارة غير صالح أو غير فعّال' });
    }
    const visitTypeId = visitTypeResult.recordset[0].id;

    const patientResult = await pool
      .request()
      .input('patient_id', sql.BigInt, patient_id)
      .query('SELECT branch_id FROM dbo.patients WHERE id = @patient_id');
    if (patientResult.recordset.length === 0) {
      return res.status(400).json({ error: 'مريض غير موجود' });
    }
    const branchId = patientResult.recordset[0].branch_id;

    const queueStatusResult = await pool.request().query(`SELECT id FROM dbo.queue_statuses WHERE code = 'Waiting'`);
    const queueStatusId = queueStatusResult.recordset[0].id;

    const nextQueueResult = await pool
      .request()
      .input('branch_id', sql.BigInt, branchId)
      .query(`
        SELECT ISNULL(MAX(queue_no), 0) + 1 AS next_no
        FROM dbo.visits
        WHERE branch_id = @branch_id AND visit_date = CAST(GETDATE() AS DATE)
      `);
    const nextQueueNo = nextQueueResult.recordset[0].next_no;

    const insertResult = await pool
      .request()
      .input('branch_id', sql.BigInt, branchId)
      .input('patient_id', sql.BigInt, patient_id)
      .input('doctor_id', sql.BigInt, doctor_id)
      .input('appointment_id', sql.BigInt, appointment_id || null)
      .input('visit_type_id', sql.BigInt, visitTypeId)
      .input('queue_no', sql.Int, nextQueueNo)
      .input('queue_status_id', sql.BigInt, queueStatusId)
      .query(`
        INSERT INTO dbo.visits (branch_id, patient_id, doctor_id, appointment_id, visit_type_id, visit_date, queue_no, queue_status_id)
        OUTPUT INSERTED.id
        VALUES (@branch_id, @patient_id, @doctor_id, @appointment_id, @visit_type_id, CAST(GETDATE() AS DATE), @queue_no, @queue_status_id)
      `);

    res.status(201).json({ id: insertResult.recordset[0].id, queue_no: nextQueueNo });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ===== القائمة السوداء =====
app.get('/api/blacklist', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT id, national_id, passport_no, full_name_ar, reason, is_active
      FROM dbo.blacklist_entries
      WHERE is_deleted = 0
      ORDER BY id DESC
    `);
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/blacklist', async (req, res) => {
  try {
    const { national_id, passport_no, full_name_ar, reason } = req.body;
    if ((!national_id && !passport_no) || !reason) {
      return res.status(400).json({ error: 'الرقم الوطني أو الجواز مطلوب، والسبب مطلوب' });
    }
    const pool = await getPool();
    const result = await pool
      .request()
      .input('national_id', sql.NVarChar, national_id || null)
      .input('passport_no', sql.NVarChar, passport_no || null)
      .input('full_name_ar', sql.NVarChar, full_name_ar || null)
      .input('reason', sql.NVarChar, reason)
      .query(`
        INSERT INTO dbo.blacklist_entries (national_id, passport_no, full_name_ar, reason)
        OUTPUT INSERTED.id
        VALUES (@national_id, @passport_no, @full_name_ar, @reason)
      `);
    res.status(201).json({ id: result.recordset[0].id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ===== عملاء المبيعات =====
const LEAD_DECISIONS = ['FollowUp', 'Accepted', 'Cancelled'];

// الاسم الثاني/الثالث/الرابع مخزّنة في father_name_ar / grandfather_name_ar / family_name_ar
const LEAD_SELECT = `
  SELECT l.id, l.branch_id, l.gender_id, l.sales_employee_id, l.lead_source_id,
         l.first_name_ar,
         l.father_name_ar AS second_name_ar,
         l.grandfather_name_ar AS third_name_ar,
         l.family_name_ar AS fourth_name_ar,
         CONCAT_WS(' ', l.first_name_ar, l.father_name_ar, l.grandfather_name_ar, l.family_name_ar) AS full_name,
         l.mobile, l.note, l.decision, l.last_follow_up_by, l.is_deleted, l.created_at,
         COALESCE(l.sales_employee_phone, e.mobile) AS sales_employee_phone,
         b.name_ar AS branch_name,
         g.name_ar AS gender_name,
         e.name_ar AS sales_employee_name
  FROM dbo.sales_leads l
  JOIN dbo.branches b ON b.id = l.branch_id
  LEFT JOIN dbo.genders g ON g.id = l.gender_id
  LEFT JOIN dbo.employees e ON e.id = l.sales_employee_id
`;

// يتحقق من حقول العميل المشتركة بين الإضافة والتعديل ويرجع { error } أو { value }
function parseLeadBody(body) {
  const clean = (x, max) => (x === undefined || x === null ? '' : String(x).trim().slice(0, max));
  const isId = (x) => /^\d+$/.test(String(x ?? ''));
  const b = body || {};
  if (!isId(b.branch_id)) return { error: 'branch_id مطلوب' };
  if (!isId(b.gender_id)) return { error: 'gender_id مطلوب' };
  const first = clean(b.first_name_ar, 50);
  if (!first) return { error: 'first_name_ar مطلوب' };
  const mobile = clean(b.mobile, 20);
  const phoneErr = validatePhones({ mobile }, [['mobile', 'الجوال', true]]);
  if (phoneErr) return { error: phoneErr };
  return {
    value: {
      branch_id: b.branch_id,
      gender_id: b.gender_id,
      first_name_ar: first,
      second_name_ar: clean(b.second_name_ar, 50) || null,
      third_name_ar: clean(b.third_name_ar, 50) || null,
      fourth_name_ar: clean(b.fourth_name_ar, 50) || null,
      mobile,
      note: clean(b.note, 500) || null
    }
  };
}

app.get('/api/sales-leads', async (req, res) => {
  try {
    const {
      branch_id, gender_id, sales_employee_id, decision, date_from, date_to,
      q, name, mobile, note, include_deleted
    } = req.query;
    const pool = await getPool();
    const request = pool.request();
    const where = [];

    request.input('is_deleted', sql.Bit, include_deleted === '1' || include_deleted === 'true' ? 1 : 0);
    where.push('l.is_deleted = @is_deleted');

    for (const [col, value] of [['branch_id', branch_id], ['gender_id', gender_id], ['sales_employee_id', sales_employee_id]]) {
      if (value === undefined || value === '') continue;
      if (!/^\d+$/.test(value)) return res.status(400).json({ error: `${col} غير صالح` });
      request.input(col, sql.BigInt, value);
      where.push(`l.${col} = @${col}`);
    }
    if (decision) {
      if (!LEAD_DECISIONS.includes(decision)) return res.status(400).json({ error: 'decision غير صالح' });
      request.input('decision', sql.NVarChar, decision);
      where.push('l.decision = @decision');
    }
    if (date_from) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date_from)) return res.status(400).json({ error: 'date_from غير صالح' });
      request.input('date_from', sql.Date, date_from);
      where.push('l.created_at >= @date_from');
    }
    if (date_to) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date_to)) return res.status(400).json({ error: 'date_to غير صالح' });
      request.input('date_to', sql.Date, date_to);
      where.push('l.created_at < DATEADD(day, 1, CAST(@date_to AS DATETIME2))');
    }
    const fullName = `CONCAT_WS(' ', l.first_name_ar, l.father_name_ar, l.grandfather_name_ar, l.family_name_ar)`;
    if (q && q.trim()) {
      request.input('q', sql.NVarChar, `%${likeEscape(q.trim())}%`);
      where.push(`(${fullName} LIKE @q ESCAPE '!' OR l.mobile LIKE @q ESCAPE '!')`);
    }
    if (name && name.trim()) {
      request.input('name', sql.NVarChar, `%${likeEscape(name.trim())}%`);
      where.push(`${fullName} LIKE @name ESCAPE '!'`);
    }
    if (mobile && mobile.trim()) {
      request.input('mobile', sql.NVarChar, `%${likeEscape(mobile.trim())}%`);
      where.push(`l.mobile LIKE @mobile ESCAPE '!'`);
    }
    if (note && note.trim()) {
      request.input('note', sql.NVarChar, `%${likeEscape(note.trim())}%`);
      where.push(`l.note LIKE @note ESCAPE '!'`);
    }

    const result = await request.query(`
      ${LEAD_SELECT}
      WHERE ${where.join(' AND ')}
      ORDER BY l.id DESC
    `);
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/sales-leads/:id', async (req, res) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.BigInt, req.params.id)
      .query(`${LEAD_SELECT} WHERE l.id = @id`);
    if (result.recordset.length === 0) return res.status(404).json({ error: 'العميل غير موجود' });
    res.json(result.recordset[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/sales-leads', async (req, res) => {
  try {
    const parsed = parseLeadBody(req.body);
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    const f = parsed.value;
    const pool = await getPool();
    const result = await pool
      .request()
      .input('branch_id', sql.BigInt, f.branch_id)
      .input('gender_id', sql.BigInt, f.gender_id)
      .input('first_name_ar', sql.NVarChar, f.first_name_ar)
      .input('second', sql.NVarChar, f.second_name_ar)
      .input('third', sql.NVarChar, f.third_name_ar)
      .input('fourth', sql.NVarChar, f.fourth_name_ar)
      .input('mobile', sql.NVarChar, f.mobile)
      .input('note', sql.NVarChar, f.note)
      .query(`
        INSERT INTO dbo.sales_leads
          (branch_id, gender_id, first_name_ar, father_name_ar, grandfather_name_ar, family_name_ar, mobile, note, decision)
        OUTPUT INSERTED.id
        VALUES (@branch_id, @gender_id, @first_name_ar, @second, @third, @fourth, @mobile, @note, N'FollowUp')
      `);
    res.status(201).json({ id: result.recordset[0].id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/sales-leads/:id', async (req, res) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const parsed = parseLeadBody(req.body);
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    const f = parsed.value;
    const { decision, sales_employee_id, sales_employee_phone, last_follow_up_by } = req.body;
    if (!LEAD_DECISIONS.includes(decision)) return res.status(400).json({ error: 'decision غير صالح' });
    const spErr = validatePhones({ sales_employee_phone: String(sales_employee_phone ?? '').trim() }, [['sales_employee_phone', 'هاتف المبيعات', false]]);
    if (spErr) return res.status(400).json({ error: spErr });
    if (sales_employee_id && !/^\d+$/.test(String(sales_employee_id))) {
      return res.status(400).json({ error: 'sales_employee_id غير صالح' });
    }
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.BigInt, req.params.id)
      .input('branch_id', sql.BigInt, f.branch_id)
      .input('gender_id', sql.BigInt, f.gender_id)
      .input('first_name_ar', sql.NVarChar, f.first_name_ar)
      .input('second', sql.NVarChar, f.second_name_ar)
      .input('third', sql.NVarChar, f.third_name_ar)
      .input('fourth', sql.NVarChar, f.fourth_name_ar)
      .input('mobile', sql.NVarChar, f.mobile)
      .input('note', sql.NVarChar, f.note)
      .input('decision', sql.NVarChar, decision)
      .input('sales_employee_id', sql.BigInt, sales_employee_id || null)
      .input('sales_employee_phone', sql.NVarChar, String(sales_employee_phone || '').trim().slice(0, 30) || null)
      .input('last_follow_up_by', sql.NVarChar, String(last_follow_up_by || '').trim().slice(0, 100) || null)
      .query(`
        UPDATE dbo.sales_leads
        SET branch_id = @branch_id, gender_id = @gender_id, first_name_ar = @first_name_ar,
            father_name_ar = @second, grandfather_name_ar = @third, family_name_ar = @fourth,
            mobile = @mobile, note = @note, decision = @decision,
            sales_employee_id = @sales_employee_id, sales_employee_phone = @sales_employee_phone,
            last_follow_up_by = COALESCE(@last_follow_up_by, last_follow_up_by)
        OUTPUT INSERTED.id
        WHERE id = @id
      `);
    if (result.recordset.length === 0) return res.status(404).json({ error: 'العميل غير موجود' });
    res.json({ id: result.recordset[0].id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// حذف ناعم واسترجاع لعميل المبيعات
async function setLeadDeleted(req, res, isDeleted) {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.BigInt, req.params.id)
      .input('is_deleted', sql.Bit, isDeleted)
      .query(`
        UPDATE dbo.sales_leads SET is_deleted = @is_deleted
        OUTPUT INSERTED.id
        WHERE id = @id AND is_deleted <> @is_deleted
      `);
    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'العميل غير موجود أو الحالة لم تتغير' });
    }
    res.json({ id: result.recordset[0].id, is_deleted: isDeleted });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
}

app.delete('/api/sales-leads/:id', (req, res) => setLeadDeleted(req, res, 1));
app.post('/api/sales-leads/:id/restore', (req, res) => setLeadDeleted(req, res, 0));

// قوائم إضافية لشاشات الاختبار
app.get('/api/extra-lookups', async (req, res) => {
  try {
    const pool = await getPool();
    const [specialties, leadSources, doctors, patients, visitTypes, queueStatuses, genders, salesEmployees] = await Promise.all([
      pool.request().query('SELECT id, name_ar FROM dbo.specialties WHERE is_active = 1 ORDER BY name_ar'),
      pool.request().query('SELECT id, name_ar FROM dbo.lead_sources WHERE is_active = 1 ORDER BY name_ar'),
      pool.request().query('SELECT id, display_name_ar FROM dbo.doctors WHERE is_active = 1 ORDER BY display_name_ar'),
      pool.request().query('SELECT id, code, first_name_ar FROM dbo.patients WHERE is_deleted = 0 ORDER BY id DESC'),
      pool.request().query('SELECT id, code, name_ar FROM dbo.visit_types WHERE is_active = 1 ORDER BY name_ar'),
      pool.request().query('SELECT id, name_ar FROM dbo.queue_statuses WHERE is_active = 1 ORDER BY id'),
      pool.request().query('SELECT id, code, name_ar FROM dbo.genders WHERE is_active = 1 ORDER BY name_ar'),
      pool.request().query('SELECT id, name_ar, mobile FROM dbo.employees WHERE is_sales = 1 AND is_active = 1 ORDER BY name_ar')
    ]);
    res.json({
      specialties: specialties.recordset,
      leadSources: leadSources.recordset,
      doctors: doctors.recordset,
      patients: patients.recordset,
      visitTypes: visitTypes.recordset,
      queueStatuses: queueStatuses.recordset,
      genders: genders.recordset,
      salesEmployees: salesEmployees.recordset
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ===== كتالوج الإجراءات =====
// حذف/تعطيل ناعم فقط حتى تبقى السجلات السابقة صالحة
const PROCEDURE_LEVELS = ['tooth', 'other'];

function parseProcedureBody(body) {
  const b = body || {};
  const name_ar = typeof b.name_ar === 'string' ? b.name_ar.trim() : '';
  if (!name_ar) return { error: 'الاسم بالعربي مطلوب' };
  if (name_ar.length > 100) return { error: 'الاسم بالعربي طويل جداً' };
  const clean = (v, max) => (v == null || String(v).trim() === '' ? null : String(v).trim().slice(0, max));
  const id = (v, label) => {
    if (v == null || v === '') return { value: null };
    if (!/^\d+$/.test(String(v))) return { error: `${label} غير صالح` };
    return { value: String(v) };
  };
  const type = id(b.procedure_type_id, 'نوع الإجراء');
  if (type.error) return { error: type.error };
  const unit = id(b.measurement_unit_id, 'وحدة القياس');
  if (unit.error) return { error: unit.error };
  let price = null;
  if (b.default_price != null && b.default_price !== '') {
    price = Number(b.default_price);
    if (!Number.isFinite(price) || price < 0 || price > 9999999999) return { error: 'السعر الافتراضي غير صالح' };
    price = Math.round(price * 100) / 100;
  }
  return {
    value: {
      code: clean(b.code, 30),
      name_ar,
      name_en: clean(b.name_en, 100),
      procedure_type_id: type.value,
      measurement_unit_id: unit.value,
      default_price: price,
      is_active: b.is_active === false || b.is_active === 0 || b.is_active === '0' ? 0 : 1
    }
  };
}

function bindProcedure(request, v) {
  return request
    .input('code', sql.NVarChar, v.code)
    .input('name_ar', sql.NVarChar, v.name_ar)
    .input('name_en', sql.NVarChar, v.name_en)
    .input('procedure_type_id', sql.BigInt, v.procedure_type_id)
    .input('measurement_unit_id', sql.BigInt, v.measurement_unit_id)
    .input('default_price', sql.Decimal(12, 2), v.default_price)
    .input('is_active', sql.Bit, v.is_active);
}

app.get('/api/procedures', async (req, res) => {
  try {
    const { level, q, is_active, include_deleted, procedure_type_id } = req.query;
    if (!PROCEDURE_LEVELS.includes(level)) return res.status(400).json({ error: 'level مطلوب (tooth أو other)' });
    const pool = await getPool();
    const request = pool.request();
    request.input('level', sql.NVarChar, level);
    request.input('is_deleted', sql.Bit, include_deleted === '1' || include_deleted === 'true' ? 1 : 0);
    const where = ['p.level = @level', 'p.is_deleted = @is_deleted'];
    if (is_active === '0' || is_active === '1') {
      request.input('is_active', sql.Bit, Number(is_active));
      where.push('p.is_active = @is_active');
    }
    if (procedure_type_id) {
      if (!/^\d+$/.test(procedure_type_id)) return res.status(400).json({ error: 'procedure_type_id غير صالح' });
      request.input('procedure_type_id', sql.BigInt, procedure_type_id);
      where.push('p.procedure_type_id = @procedure_type_id');
    }
    if (q && q.trim()) {
      request.input('q', sql.NVarChar, `%${likeEscape(q.trim())}%`);
      where.push(`(p.code LIKE @q ESCAPE '!' OR p.name_ar LIKE @q ESCAPE '!' OR p.name_en LIKE @q ESCAPE '!')`);
    }
    const result = await request.query(`
      SELECT p.id, p.code, p.name_ar, p.name_en, p.procedure_type_id, p.measurement_unit_id,
             p.default_price, p.level, p.is_active, p.is_deleted, p.created_at,
             pt.name_ar AS type_name_ar, pt.name_en AS type_name_en,
             mu.name_ar AS unit_name_ar, mu.name_en AS unit_name_en
      FROM dbo.procedures p
      LEFT JOIN dbo.procedure_types pt ON pt.id = p.procedure_type_id
      LEFT JOIN dbo.measurement_units mu ON mu.id = p.measurement_unit_id
      WHERE ${where.join(' AND ')}
      ORDER BY p.id DESC
    `);
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/procedures', async (req, res) => {
  try {
    const level = req.body && req.body.level;
    if (!PROCEDURE_LEVELS.includes(level)) return res.status(400).json({ error: 'level مطلوب (tooth أو other)' });
    const parsed = parseProcedureBody(req.body);
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    const pool = await getPool();
    const request = bindProcedure(pool.request(), parsed.value).input('level', sql.NVarChar, level);
    const result = await request.query(`
      INSERT INTO dbo.procedures (code, name_ar, name_en, procedure_type_id, measurement_unit_id, default_price, level, is_active)
      OUTPUT INSERTED.id
      VALUES (@code, @name_ar, @name_en, @procedure_type_id, @measurement_unit_id, @default_price, @level, @is_active)
    `);
    res.status(201).json({ id: result.recordset[0].id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// المستوى (level) ثابت بعد الإنشاء ولا يُعدَّل
app.put('/api/procedures/:id', async (req, res) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const parsed = parseProcedureBody(req.body);
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    const pool = await getPool();
    const request = bindProcedure(pool.request(), parsed.value).input('id', sql.BigInt, req.params.id);
    const result = await request.query(`
      UPDATE dbo.procedures
      SET code = @code, name_ar = @name_ar, name_en = @name_en,
          procedure_type_id = @procedure_type_id, measurement_unit_id = @measurement_unit_id,
          default_price = @default_price, is_active = @is_active
      OUTPUT INSERTED.id
      WHERE id = @id AND is_deleted = 0
    `);
    if (result.recordset.length === 0) return res.status(404).json({ error: 'الإجراء غير موجود' });
    res.json({ id: result.recordset[0].id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/procedures/:id/toggle-active', async (req, res) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.BigInt, req.params.id)
      .query(`
        UPDATE dbo.procedures SET is_active = 1 - is_active
        OUTPUT INSERTED.id, INSERTED.is_active
        WHERE id = @id AND is_deleted = 0
      `);
    if (result.recordset.length === 0) return res.status(404).json({ error: 'الإجراء غير موجود' });
    res.json(result.recordset[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

async function setProcedureDeleted(req, res, isDeleted) {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.BigInt, req.params.id)
      .input('is_deleted', sql.Bit, isDeleted)
      .query(`
        UPDATE dbo.procedures SET is_deleted = @is_deleted
        OUTPUT INSERTED.id
        WHERE id = @id AND is_deleted <> @is_deleted
      `);
    if (result.recordset.length === 0) {
      return res.status(404).json({ error: 'الإجراء غير موجود أو الحالة لم تتغير' });
    }
    res.json({ id: result.recordset[0].id, is_deleted: isDeleted });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
}

app.delete('/api/procedures/:id', (req, res) => setProcedureDeleted(req, res, 1));
app.post('/api/procedures/:id/restore', (req, res) => setProcedureDeleted(req, res, 0));

app.get('/api/procedure-lookups', async (req, res) => {
  try {
    const pool = await getPool();
    const [types, units] = await Promise.all([
      pool.request().query('SELECT id, name_ar, name_en FROM dbo.procedure_types WHERE is_active = 1 ORDER BY id'),
      pool.request().query('SELECT id, name_ar, name_en FROM dbo.measurement_units WHERE is_active = 1 ORDER BY id')
    ]);
    res.json({ procedureTypes: types.recordset, measurementUnits: units.recordset });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ===== الاستشارة السريرية (المرحلة 1) =====
// TODO (مراحل لاحقة): المختبر، الصور الطبية، إصدارات الخطة/التعديلات/الصفقة

app.get('/api/teeth', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query('SELECT id, fdi_code, jaw, side, sort_order FROM dbo.teeth ORDER BY sort_order');
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

async function recomputePlanTotal(pool, planId) {
  await pool
    .request()
    .input('plan_id', sql.BigInt, planId)
    .query(`
      UPDATE dbo.consultation_plans
      SET total_amount = ISNULL((SELECT SUM(line_total) FROM dbo.plan_items WHERE consultation_plan_id = @plan_id), 0)
      WHERE id = @plan_id
    `);
}

async function loadConsultation(pool, id) {
  const head = await pool
    .request()
    .input('id', sql.BigInt, id)
    .query(`
      SELECT c.id, c.consultation_no, c.visit_id, c.patient_id, c.doctor_id, c.branch_id,
             c.chronic_diseases, c.medications, c.is_smoker, c.is_pregnant, c.first_dental_visit,
             c.health_notes, c.session_note, c.status, c.created_at, c.takes_medications,
             p.code AS patient_code, p.national_id AS patient_national_id,
             CONCAT_WS(' ', p.first_name_ar, p.father_name_ar, p.grandfather_name_ar, p.family_name_ar) AS patient_name,
             g.code AS gender_code,
             d.display_name_ar AS doctor_name,
             b.name_ar AS branch_name
      FROM dbo.consultations c
      JOIN dbo.patients p ON p.id = c.patient_id
      LEFT JOIN dbo.genders g ON g.id = p.gender_id
      JOIN dbo.doctors d ON d.id = c.doctor_id
      JOIN dbo.branches b ON b.id = c.branch_id
      WHERE c.id = @id AND c.is_deleted = 0
    `);
  if (head.recordset.length === 0) return null;
  const consultation = head.recordset[0];

  const plansResult = await pool
    .request()
    .input('id', sql.BigInt, id)
    .query('SELECT id, plan_code, total_amount FROM dbo.consultation_plans WHERE consultation_id = @id ORDER BY plan_code');
  // فك السن يُؤخذ من جدول teeth؛ بنود 'jaw' القديمة تبقى في إجمالي الخطة لكنها لا تظهر في الجداول الثلاثة
  const itemsResult = await pool
    .request()
    .input('id', sql.BigInt, id)
    .query(`
      SELECT i.id, i.consultation_plan_id, i.scope, i.tooth_fdi, i.jaw, i.procedure_id, i.qty,
             i.unit_price, i.line_total, i.sort_order,
             pr.name_ar AS procedure_name_ar, pr.name_en AS procedure_name_en,
             mu.name_ar AS unit_name_ar, mu.name_en AS unit_name_en,
             t.jaw AS tooth_jaw
      FROM dbo.plan_items i
      JOIN dbo.consultation_plans cp ON cp.id = i.consultation_plan_id
      JOIN dbo.procedures pr ON pr.id = i.procedure_id
      LEFT JOIN dbo.measurement_units mu ON mu.id = pr.measurement_unit_id
      LEFT JOIN dbo.teeth t ON t.fdi_code = i.tooth_fdi
      WHERE cp.consultation_id = @id
      ORDER BY i.sort_order, i.id
    `);
  const sum = (arr) => arr.reduce((s, it) => s + Number(it.line_total || 0), 0);
  consultation.plans = plansResult.recordset.map((pl) => {
    const items = itemsResult.recordset.filter((it) => it.consultation_plan_id === pl.id);
    const upper = items.filter((it) => it.scope === 'tooth' && it.tooth_jaw === 'upper');
    const lower = items.filter((it) => it.scope === 'tooth' && it.tooth_jaw === 'lower');
    const other = items.filter((it) => it.scope === 'other');
    return {
      ...pl,
      upper_items: upper,
      lower_items: lower,
      other_items: other,
      upper_total: sum(upper),
      lower_total: sum(lower),
      other_total: sum(other)
    };
  });

  const condResult = await pool
    .request()
    .input('id', sql.BigInt, id)
    .query('SELECT health_condition_id FROM dbo.consultation_conditions WHERE consultation_id = @id');
  consultation.condition_ids = condResult.recordset.map((r) => r.health_condition_id);

  // سجل استشارات المريض
  const historyResult = await pool
    .request()
    .input('patient_id', sql.BigInt, consultation.patient_id)
    .query(`
      SELECT c.id, c.consultation_no, c.created_at, c.status, c.health_notes AS description,
             vt.name_ar AS visit_type_name, d.display_name_ar AS doctor_name
      FROM dbo.consultations c
      JOIN dbo.doctors d ON d.id = c.doctor_id
      LEFT JOIN dbo.visits v ON v.id = c.visit_id
      LEFT JOIN dbo.visit_types vt ON vt.id = v.visit_type_id
      WHERE c.patient_id = @patient_id AND c.is_deleted = 0
      ORDER BY c.id DESC
    `);
  consultation.history = historyResult.recordset;
  return consultation;
}

app.get('/api/health-conditions', async (req, res) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .query('SELECT id, name_ar, name_en FROM dbo.health_conditions WHERE is_active = 1 ORDER BY sort_order, id');
    res.json(result.recordset);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// فتح استشارة المسودة للزيارة أو إرجاع الموجودة
app.post('/api/consultations', async (req, res) => {
  try {
    const visitId = req.body && req.body.visit_id;
    if (!visitId || !/^\d+$/.test(String(visitId))) return res.status(400).json({ error: 'visit_id مطلوب' });
    const userId = /^\d+$/.test(String(req.body.user_id ?? '')) ? req.body.user_id : null;
    const pool = await getPool();

    const findExisting = async () => {
      const r = await pool
        .request()
        .input('visit_id', sql.BigInt, visitId)
        .query('SELECT id FROM dbo.consultations WHERE visit_id = @visit_id AND is_deleted = 0');
      return r.recordset.length ? r.recordset[0].id : null;
    };

    let id = await findExisting();
    let created = false;
    if (!id) {
      const visit = await pool
        .request()
        .input('visit_id', sql.BigInt, visitId)
        .query(`
          SELECT v.patient_id, v.doctor_id, v.branch_id, b.code AS branch_code
          FROM dbo.visits v JOIN dbo.branches b ON b.id = v.branch_id
          WHERE v.id = @visit_id AND v.is_deleted = 0
        `);
      if (visit.recordset.length === 0) return res.status(404).json({ error: 'الزيارة غير موجودة' });
      const v = visit.recordset[0];

      const tx = new sql.Transaction(pool);
      await tx.begin();
      try {
        const next = await new sql.Request(tx)
          .input('branch_id', sql.BigInt, v.branch_id)
          .query(`
            SELECT ISNULL(MAX(TRY_CAST(RIGHT(consultation_no, 5) AS INT)), 0) + 1 AS next_no
            FROM dbo.consultations WITH (UPDLOCK, HOLDLOCK)
            WHERE branch_id = @branch_id
          `);
        const consultationNo = `C-${v.branch_code}-${String(next.recordset[0].next_no).padStart(5, '0')}`;
        const ins = await new sql.Request(tx)
          .input('consultation_no', sql.NVarChar, consultationNo)
          .input('patient_id', sql.BigInt, v.patient_id)
          .input('doctor_id', sql.BigInt, v.doctor_id)
          .input('branch_id', sql.BigInt, v.branch_id)
          .input('visit_id', sql.BigInt, visitId)
          .input('created_by', sql.BigInt, userId)
          .query(`
            INSERT INTO dbo.consultations (consultation_no, patient_id, doctor_id, branch_id, visit_id, created_by)
            OUTPUT INSERTED.id
            VALUES (@consultation_no, @patient_id, @doctor_id, @branch_id, @visit_id, @created_by)
          `);
        id = ins.recordset[0].id;
        await new sql.Request(tx)
          .input('cid', sql.BigInt, id)
          .query(`INSERT INTO dbo.consultation_plans (consultation_id, plan_code) VALUES (@cid, N'A'), (@cid, N'B')`);
        await tx.commit();
        created = true;
      } catch (err) {
        await tx.rollback().catch(() => {});
        // سباق على نفس الزيارة: أرجع التي أُنشئت
        id = await findExisting();
        if (!id) throw err;
      }
    }
    res.status(created ? 201 : 200).json({ id, created });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/consultations/:id', async (req, res) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const pool = await getPool();
    const record = await loadConsultation(pool, req.params.id);
    if (!record) return res.status(404).json({ error: 'الاستشارة غير موجودة' });
    res.json(record);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/consultations/:id', async (req, res) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const b = req.body || {};
    const text = (v, max, label) => {
      if (v == null || String(v).trim() === '') return { value: null };
      if (String(v).length > max) return { error: `${label} طويل جداً (الحد ${max})` };
      return { value: String(v).trim() };
    };
    const takesMeds = b.takes_medications ? 1 : 0;
    const fields = {
      medications: text(takesMeds ? b.medications : null, 500, 'الأدوية'),
      health_notes: text(b.health_notes, 1000, 'الملاحظات'),
    };
    for (const f of Object.values(fields)) if (f.error) return res.status(400).json({ error: f.error });
    // معرّفات الحالات الصحية المختارة (الحقل القديم chronic_diseases لم يعد يُستخدم)
    const rawIds = Array.isArray(b.condition_ids) ? b.condition_ids : [];
    if (rawIds.length > 50 || rawIds.some((x) => !/^\d+$/.test(String(x)))) {
      return res.status(400).json({ error: 'condition_ids غير صالح' });
    }
    const conditionIds = [...new Set(rawIds.map(String))];

    const pool = await getPool();
    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      const result = await new sql.Request(tx)
        .input('id', sql.BigInt, req.params.id)
        .input('medications', sql.NVarChar, fields.medications.value)
        .input('health_notes', sql.NVarChar, fields.health_notes.value)
        .input('takes_medications', sql.Bit, takesMeds)
        .input('is_smoker', sql.Bit, b.is_smoker ? 1 : 0)
        .input('is_pregnant', sql.Bit, b.is_pregnant ? 1 : 0)
        .input('first_dental_visit', sql.Bit, b.first_dental_visit ? 1 : 0)
        .query(`
          UPDATE dbo.consultations
          SET medications = @medications, health_notes = @health_notes, takes_medications = @takes_medications,
              is_smoker = @is_smoker, is_pregnant = @is_pregnant, first_dental_visit = @first_dental_visit
          OUTPUT INSERTED.id
          WHERE id = @id AND is_deleted = 0
        `);
      if (result.recordset.length === 0) {
        await tx.rollback();
        return res.status(404).json({ error: 'الاستشارة غير موجودة' });
      }
      await new sql.Request(tx).input('id', sql.BigInt, req.params.id)
        .query('DELETE FROM dbo.consultation_conditions WHERE consultation_id = @id');
      if (conditionIds.length) {
        const request = new sql.Request(tx).input('id', sql.BigInt, req.params.id);
        conditionIds.forEach((cid, i) => request.input(`h${i}`, sql.BigInt, cid));
        await request.query(`
          INSERT INTO dbo.consultation_conditions (consultation_id, health_condition_id)
          SELECT @id, hc.id FROM dbo.health_conditions hc
          WHERE hc.is_active = 1 AND hc.id IN (${conditionIds.map((_, i) => `@h${i}`).join(', ')})
        `);
      }
      await tx.commit();
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
    res.json({ id: req.params.id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/consultations/:id/plans/:plan_code/items', async (req, res) => {
  try {
    const { id, plan_code } = req.params;
    if (!/^\d+$/.test(id)) return res.status(400).json({ error: 'id غير صالح' });
    if (plan_code !== 'A' && plan_code !== 'B') return res.status(400).json({ error: 'plan_code يجب أن يكون A أو B' });
    const b = req.body || {};
    if (b.scope !== 'tooth' && b.scope !== 'jaw') return res.status(400).json({ error: 'scope يجب أن يكون tooth أو jaw' });
    if (!b.procedure_id || !/^\d+$/.test(String(b.procedure_id))) return res.status(400).json({ error: 'procedure_id مطلوب' });
    const qty = b.qty == null || b.qty === '' ? 1 : Number(b.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 999) return res.status(400).json({ error: 'الكمية غير صالحة' });

    const pool = await getPool();
    let toothFdi = null;
    let jaw = null;
    if (b.scope === 'tooth') {
      toothFdi = Number(b.tooth_fdi);
      const tooth = await pool.request().input('fdi', sql.Int, toothFdi).query('SELECT 1 AS ok FROM dbo.teeth WHERE fdi_code = @fdi');
      if (!Number.isInteger(toothFdi) || tooth.recordset.length === 0) return res.status(400).json({ error: 'رقم السن غير صالح' });
    } else {
      jaw = b.jaw;
      if (!['upper', 'lower', 'full'].includes(jaw)) return res.status(400).json({ error: 'الفك غير صالح' });
    }

    const plan = await pool
      .request()
      .input('cid', sql.BigInt, id)
      .input('code', sql.NVarChar, plan_code)
      .query(`
        SELECT cp.id FROM dbo.consultation_plans cp
        JOIN dbo.consultations c ON c.id = cp.consultation_id
        WHERE cp.consultation_id = @cid AND cp.plan_code = @code AND c.is_deleted = 0
      `);
    if (plan.recordset.length === 0) return res.status(404).json({ error: 'الخطة غير موجودة' });
    const planId = plan.recordset[0].id;

    // الأسنان ← إجراءات level=tooth ، الفك ← level=other ؛ فعّالة وغير محذوفة فقط
    const proc = await pool
      .request()
      .input('pid', sql.BigInt, b.procedure_id)
      .input('level', sql.NVarChar, b.scope === 'tooth' ? 'tooth' : 'other')
      .query(`
        SELECT id, default_price FROM dbo.procedures
        WHERE id = @pid AND level = @level AND is_active = 1 AND is_deleted = 0
      `);
    if (proc.recordset.length === 0) {
      return res.status(400).json({ error: 'الإجراء غير صالح لهذا النوع أو غير فعّال' });
    }
    const unitPrice = proc.recordset[0].default_price == null ? 0 : proc.recordset[0].default_price;

    const ins = await pool
      .request()
      .input('plan_id', sql.BigInt, planId)
      .input('scope', sql.NVarChar, b.scope)
      .input('tooth_fdi', sql.Int, toothFdi)
      .input('jaw', sql.NVarChar, jaw)
      .input('procedure_id', sql.BigInt, proc.recordset[0].id)
      .input('qty', sql.Int, qty)
      .input('unit_price', sql.Decimal(12, 3), unitPrice)
      .query(`
        INSERT INTO dbo.plan_items (consultation_plan_id, scope, tooth_fdi, jaw, procedure_id, qty, unit_price, sort_order)
        OUTPUT INSERTED.id
        VALUES (@plan_id, @scope, @tooth_fdi, @jaw, @procedure_id, @qty, @unit_price,
                ISNULL((SELECT MAX(sort_order) FROM dbo.plan_items WHERE consultation_plan_id = @plan_id), 0) + 1)
      `);
    await recomputePlanTotal(pool, planId);
    res.status(201).json({ id: ins.recordset[0].id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

async function findPlanId(pool, consultationId, planCode) {
  const plan = await pool
    .request()
    .input('cid', sql.BigInt, consultationId)
    .input('code', sql.NVarChar, planCode)
    .query(`
      SELECT cp.id FROM dbo.consultation_plans cp
      JOIN dbo.consultations c ON c.id = cp.consultation_id
      WHERE cp.consultation_id = @cid AND cp.plan_code = @code AND c.is_deleted = 0
    `);
  return plan.recordset.length ? plan.recordset[0].id : null;
}

// إضافة نفس إجراء السن إلى عدة أسنان دفعة واحدة (لقطة سعر لكل بند)
app.post('/api/consultations/:id/plans/:plan_code/tooth-items', async (req, res) => {
  try {
    const { id, plan_code } = req.params;
    if (!/^\d+$/.test(id)) return res.status(400).json({ error: 'id غير صالح' });
    if (plan_code !== 'A' && plan_code !== 'B') return res.status(400).json({ error: 'plan_code يجب أن يكون A أو B' });
    const b = req.body || {};
    if (b.jaw !== 'upper' && b.jaw !== 'lower') return res.status(400).json({ error: 'الفك يجب أن يكون upper أو lower' });
    if (!b.procedure_id || !/^\d+$/.test(String(b.procedure_id))) return res.status(400).json({ error: 'procedure_id مطلوب' });
    const fdis = Array.isArray(b.tooth_fdis) ? [...new Set(b.tooth_fdis.map(Number))] : [];
    if (fdis.length === 0 || fdis.length > 16 || fdis.some((n) => !Number.isInteger(n))) {
      return res.status(400).json({ error: 'tooth_fdis غير صالح' });
    }

    const pool = await getPool();
    const planId = await findPlanId(pool, id, plan_code);
    if (!planId) return res.status(404).json({ error: 'الخطة غير موجودة' });

    const proc = await pool
      .request()
      .input('pid', sql.BigInt, b.procedure_id)
      .query(`SELECT id, default_price FROM dbo.procedures WHERE id = @pid AND level = N'tooth' AND is_active = 1 AND is_deleted = 0`);
    if (proc.recordset.length === 0) return res.status(400).json({ error: 'الإجراء غير صالح أو غير فعّال' });
    const unitPrice = proc.recordset[0].default_price == null ? 0 : proc.recordset[0].default_price;

    const request = pool.request()
      .input('plan_id', sql.BigInt, planId)
      .input('jaw', sql.NVarChar, b.jaw)
      .input('procedure_id', sql.BigInt, proc.recordset[0].id)
      .input('unit_price', sql.Decimal(12, 3), unitPrice);
    fdis.forEach((n, i) => request.input(`f${i}`, sql.Int, n));
    const list = fdis.map((_, i) => `@f${i}`).join(', ');
    // كل الأسنان يجب أن تكون موجودة وتنتمي للفك المحدد، وإلا لا يُضاف شيء
    const check = await request.query(`SELECT COUNT(*) AS n FROM dbo.teeth WHERE jaw = @jaw AND fdi_code IN (${list})`);
    if (check.recordset[0].n !== fdis.length) return res.status(400).json({ error: 'أرقام الأسنان لا تطابق الفك المحدد' });
    await request.query(`
      INSERT INTO dbo.plan_items (consultation_plan_id, scope, tooth_fdi, jaw, procedure_id, qty, unit_price, sort_order)
      SELECT @plan_id, N'tooth', t.fdi_code, NULL, @procedure_id, 1, @unit_price,
             ISNULL((SELECT MAX(sort_order) FROM dbo.plan_items WHERE consultation_plan_id = @plan_id), 0)
               + ROW_NUMBER() OVER (ORDER BY t.sort_order)
      FROM dbo.teeth t WHERE t.jaw = @jaw AND t.fdi_code IN (${list})
    `);
    await recomputePlanTotal(pool, planId);
    res.status(201).json({ added: fdis.length });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// إجراء غير مرتبط بسن أو فك (scope='other') مع كمية
app.post('/api/consultations/:id/plans/:plan_code/other-items', async (req, res) => {
  try {
    const { id, plan_code } = req.params;
    if (!/^\d+$/.test(id)) return res.status(400).json({ error: 'id غير صالح' });
    if (plan_code !== 'A' && plan_code !== 'B') return res.status(400).json({ error: 'plan_code يجب أن يكون A أو B' });
    const b = req.body || {};
    if (!b.procedure_id || !/^\d+$/.test(String(b.procedure_id))) return res.status(400).json({ error: 'procedure_id مطلوب' });
    const qty = b.qty == null || b.qty === '' ? 1 : Number(b.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 999) return res.status(400).json({ error: 'الكمية غير صالحة' });
    const pool = await getPool();
    const planId = await findPlanId(pool, id, plan_code);
    if (!planId) return res.status(404).json({ error: 'الخطة غير موجودة' });
    const proc = await pool
      .request()
      .input('pid', sql.BigInt, b.procedure_id)
      .query(`SELECT id, default_price FROM dbo.procedures WHERE id = @pid AND level = N'other' AND is_active = 1 AND is_deleted = 0`);
    if (proc.recordset.length === 0) return res.status(400).json({ error: 'الإجراء غير صالح أو غير فعّال' });
    const ins = await pool
      .request()
      .input('plan_id', sql.BigInt, planId)
      .input('procedure_id', sql.BigInt, proc.recordset[0].id)
      .input('qty', sql.Int, qty)
      .input('unit_price', sql.Decimal(12, 3), proc.recordset[0].default_price == null ? 0 : proc.recordset[0].default_price)
      .query(`
        INSERT INTO dbo.plan_items (consultation_plan_id, scope, tooth_fdi, jaw, procedure_id, qty, unit_price, sort_order)
        OUTPUT INSERTED.id
        VALUES (@plan_id, N'other', NULL, NULL, @procedure_id, @qty, @unit_price,
                ISNULL((SELECT MAX(sort_order) FROM dbo.plan_items WHERE consultation_plan_id = @plan_id), 0) + 1)
      `);
    await recomputePlanTotal(pool, planId);
    res.status(201).json({ id: ins.recordset[0].id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// تعديل كمية البند (السعر المجمَّد لا يتغير)
app.put('/api/plan-items/:id', async (req, res) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const qty = Number(req.body && req.body.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 999) return res.status(400).json({ error: 'الكمية غير صالحة' });
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.BigInt, req.params.id)
      .input('qty', sql.Int, qty)
      .query('UPDATE dbo.plan_items SET qty = @qty OUTPUT INSERTED.consultation_plan_id WHERE id = @id');
    if (result.recordset.length === 0) return res.status(404).json({ error: 'البند غير موجود' });
    await recomputePlanTotal(pool, result.recordset[0].consultation_plan_id);
    res.json({ id: req.params.id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// إزالة بند من الخطة (مسودة): حذف فعلي للسطر لأن الجدول لا يحمل is_deleted حسب المواصفات
app.delete('/api/plan-items/:id', async (req, res) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.BigInt, req.params.id)
      .query('DELETE FROM dbo.plan_items OUTPUT DELETED.consultation_plan_id WHERE id = @id');
    if (result.recordset.length === 0) return res.status(404).json({ error: 'البند غير موجود' });
    await recomputePlanTotal(pool, result.recordset[0].consultation_plan_id);
    res.json({ id: req.params.id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// TODO: سير عمل المبيعات الحقيقي (الصفقة، إصدارات الخطة) في مرحلة لاحقة؛ حالياً نغيّر الحالة فقط
app.post('/api/consultations/:id/send-to-sales', async (req, res) => {
  try {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'id غير صالح' });
    const pool = await getPool();
    const result = await pool
      .request()
      .input('id', sql.BigInt, req.params.id)
      .query(`UPDATE dbo.consultations SET status = N'SentToSales' OUTPUT INSERTED.id WHERE id = @id AND is_deleted = 0`);
    if (result.recordset.length === 0) return res.status(404).json({ error: 'الاستشارة غير موجودة' });
    res.json({ ok: true, id: result.recordset[0].id, status: 'SentToSales' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`GP2 backend running on http://localhost:${PORT}`);
});
