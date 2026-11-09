// فحص خفيف عند الإقلاع: هل الجداول/الأعمدة/البيانات الأولية التي يعتمد عليها الباك إند موجودة؟
// لا يوقف السيرفر؛ يطبع تحذيرًا واضحًا باسم العنصر الناقص وملف الـ migration الذي يجب تشغيله.
// عند إضافة migration جديدة يغيّر الهيكل: أضف العناصر الجديدة هنا.

// جدول -> الـ migration الذي ينشئه (وجود الجدول يعني وجود كل أعمدته الأصلية)
const TABLES = {
  branches: '0002_branches_and_numbers.sql',
  number_sequences: '0002_branches_and_numbers.sql',
  users: '0003_users_roles_employees.sql',
  roles: '0003_users_roles_employees.sql',
  user_roles: '0003_users_roles_employees.sql',
  employees: '0003_users_roles_employees.sql',
  genders: '0004_patients_and_blacklist.sql',
  marital_statuses: '0004_patients_and_blacklist.sql',
  nationalities: '0004_patients_and_blacklist.sql',
  patient_statuses: '0004_patients_and_blacklist.sql',
  patients: '0004_patients_and_blacklist.sql',
  patient_flags: '0004_patients_and_blacklist.sql',
  blacklist_entries: '0004_patients_and_blacklist.sql',
  lead_sources: '0005_sales_and_whatsapp.sql',
  sales_leads: '0005_sales_and_whatsapp.sql',
  lead_followups: '0005_sales_and_whatsapp.sql',
  ai_bookings: '0005_sales_and_whatsapp.sql',
  specialties: '0006_doctors_appointments_visits.sql',
  appointment_statuses: '0006_doctors_appointments_visits.sql',
  visit_types: '0006_doctors_appointments_visits.sql',
  queue_statuses: '0006_doctors_appointments_visits.sql',
  doctors: '0006_doctors_appointments_visits.sql',
  appointments: '0006_doctors_appointments_visits.sql',
  appointment_status_history: '0006_doctors_appointments_visits.sql',
  visits: '0006_doctors_appointments_visits.sql',
  job_titles: '0007_patients_extended_fields.sql',
  procedure_types: '0012_procedures_catalog.sql',
  measurement_units: '0012_procedures_catalog.sql',
  procedures: '0012_procedures_catalog.sql',
  teeth: '0014_consultations.sql',
  consultations: '0014_consultations.sql',
  consultation_plans: '0014_consultations.sql',
  plan_items: '0014_consultations.sql',
  health_conditions: '0015_consultation_health_and_other.sql',
  consultation_conditions: '0015_consultation_health_and_other.sql',
  case_stages: '0016_sales_cases.sql',
  cases: '0016_sales_cases.sql',
  deals: '0016_sales_cases.sql',
  installments: '0016_sales_cases.sql',
  guarantors: '0016_sales_cases.sql',
  case_guarantors: '0016_sales_cases.sql',
  document_types: '0018_legal.sql',
  case_documents: '0018_legal.sql',
  case_events: '0018_legal.sql'
};

// أعمدة أُضيفت لاحقًا بـ ALTER TABLE (هذه أكثر ما يُنسى تشغيله): [جدول, عمود, migration]
const ADDED_COLUMNS = [
  ...['whatsapp_mobile', 'photo_path', 'job_title_id', 'sales_employee_id', 'sales_employee_phone', 'additional_mobile',
    'email', 'emergency_contact_name', 'emergency_contact_phone', 'notes']
    .map((c) => ['patients', c, '0007_patients_extended_fields.sql']),
  ['ai_bookings', 'appointment_id', '0006_doctors_appointments_visits.sql'],
  ['appointments', 'notes', '0009_appointments_notes.sql'],
  ['visits', 'is_deleted', '0010_visits_soft_delete.sql'],
  ['sales_leads', 'gender_id', '0011_sales_leads_expand.sql'],
  ['sales_leads', 'note', '0011_sales_leads_expand.sql'],
  ['sales_leads', 'sales_employee_phone', '0011_sales_leads_expand.sql'],
  ['sales_leads', 'last_follow_up_by', '0011_sales_leads_expand.sql'],
  ['consultations', 'takes_medications', '0015_consultation_health_and_other.sql'],
  ['cases', 'case_code', '0017_case_code.sql'],
  ['cases', 'last_action_by', '0017_case_code.sql'],
  ['cases', 'invoice_no', '0018_legal.sql']
];

// بيانات أولية يعتمد عليها الكود (إدخال بدونها ينجح بصمت لكن بلا صفوف)
const SEEDS = [
  ['case_stages', 'code', ['Sales', 'Legal', 'Completed'], '0016_sales_cases.sql'],
  ['document_types', 'code', ['Agreement', 'CoverageBook', 'InitialDiagnosis', 'DebtAcknowledgment', 'PromissoryNote'], '0018_legal.sql'],
  ['patient_statuses', 'code', ['Active', 'Inactive'], '0004_patients_and_blacklist.sql'],
  ['roles', 'code', ['Admin'], '0003_users_roles_employees.sql']
];

async function checkSchema(getPool) {
  const warnings = [];
  try {
    const pool = await getPool();
    const cols = await pool.request().query(
      `SELECT LOWER(TABLE_NAME) AS t, LOWER(COLUMN_NAME) AS c FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = N'dbo'`
    );
    const have = new Set(cols.recordset.map((r) => `${r.t}.${r.c}`));
    const haveTables = new Set(cols.recordset.map((r) => r.t));

    for (const [t, file] of Object.entries(TABLES)) {
      if (!haveTables.has(t)) warnings.push(`Missing table dbo.${t} — run sql/${file}`);
    }
    for (const [t, c, file] of ADDED_COLUMNS) {
      if (haveTables.has(t) && !have.has(`${t}.${c}`)) warnings.push(`Missing column ${t}.${c} — run sql/${file}`);
    }

    // نطاق 'other' في plan_items (0015)
    if (haveTables.has('plan_items')) {
      const ck = await pool.request().query(
        `SELECT definition FROM sys.check_constraints WHERE name = N'CK_plan_items_scope' AND parent_object_id = OBJECT_ID(N'dbo.plan_items')`
      );
      if (!ck.recordset.length || !/other/i.test(ck.recordset[0].definition)) {
        warnings.push(`plan_items.scope does not allow 'other' — run sql/0015_consultation_health_and_other.sql`);
      }
    }

    for (const [t, col, codes, file] of SEEDS) {
      if (!haveTables.has(t)) continue; // سبق التحذير من الجدول نفسه
      const r = await pool.request().query(`SELECT ${col} AS v FROM dbo.${t}`);
      const present = new Set(r.recordset.map((x) => x.v));
      const missing = codes.filter((x) => !present.has(x));
      if (missing.length) warnings.push(`Missing seed rows in dbo.${t}.${col}: ${missing.join(', ')} — run sql/${file}`);
    }
  } catch (err) {
    console.warn(`⚠ Schema check could not run: ${err.message}`);
    return;
  }
  if (warnings.length === 0) {
    console.log('✓ Schema check passed (all expected tables/columns/seed rows found).');
    return;
  }
  console.warn('⚠ Schema check found problems — the database is behind the code:');
  for (const w of warnings) console.warn(`  ⚠ ${w}`);
  console.warn('  Run the listed files in SSMS (Windows Authentication, DentalClinicDB_dev), in numeric order, then restart the backend.');
}

module.exports = { checkSchema };
