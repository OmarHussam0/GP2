import React, { useEffect, useState } from 'react';
import Login from './Login.jsx';
import Modal from './Modal.jsx';
import TablePage from './TestTables.jsx';
import AppointmentsPage from './Appointments.jsx';
import VisitsPage from './Visits.jsx';
import SalesLeadsPage from './SalesLeads.jsx';
import SalesCasesPage from './SalesCases.jsx';
import LegalCasesPage from './LegalCases.jsx';
import ClinicPage from './Clinic.jsx';
import ProceduresPage from './Procedures.jsx';
import ConsultationPage from './Consultation.jsx';
import { ThemeModal, ChangePasswordModal } from './HeaderTools.jsx';
import { useLang } from './i18n.jsx';
import PhoneInput, { isPhoneOk } from './PhoneInput.jsx';

const API_BASE = 'http://localhost:4000/api';

const emptyForm = {
  branch_id: '',
  first_name_ar: '',
  father_name_ar: '',
  grandfather_name_ar: '',
  family_name_ar: '',
  mobile: '',
  whatsapp_mobile: '',
  birth_date: '',
  gender_id: '',
  marital_status_id: '',
  national_id: '',
  passport_no: '',
  nationality_id: '',
  job_title_id: '',
  is_active: true,
  sales_employee_id: '',
  sales_employee_phone: '',
  additional_mobile: '',
  email: '',
  address: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
  notes: ''
};

const NAV_KEYS = ['patients', 'employees', 'doctors', 'appointments', 'visits', 'blacklist', 'sales-leads', 'sales', 'legal', 'clinic', 'procedures-tooth', 'procedures-other'];

// الصفحات التي تستخدم تخطيط المرضى (شريط علوي + قائمة جانبية قابلة للطي)
const PATIENTS_LAYOUT_PAGES = ['patients', 'appointments', 'visits', 'sales-leads', 'sales', 'legal', 'clinic', 'procedures-tooth', 'procedures-other', 'consultation'];

function Field({ label, required, children }) {
  return (
    <label style={{ display: 'grid', gap: 4, fontSize: 14, color: 'var(--color-ink-soft)' }}>
      <span>
        {label} {required && <span style={{ color: 'var(--color-danger)' }}>*</span>}
      </span>
      {children}
    </label>
  );
}

const PAGE_SIZES = [10, 25, 50];

function Icon({ children }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

const icons = {
  menu: <Icon><path d="M3 6h18M3 12h18M3 18h18" /></Icon>,
  logout: <Icon><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></Icon>,
  theme: <Icon><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></Icon>,
  lock: <Icon><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></Icon>,
  search: <Icon><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></Icon>,
  trash: <Icon><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6" /></Icon>,
  restore: <Icon><path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5" /></Icon>,
  edit: <Icon><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></Icon>,
  card: <Icon><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M6 16c.5-1.5 1.7-2 3-2s2.5.5 3 2M14 10h4M14 14h4" /></Icon>,
  print: <Icon><path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2" /><rect x="6" y="14" width="12" height="7" /></Icon>
};

// مجموعات القائمة الجانبية؛ المفاتيح غير الموجودة في NAV_KEYS تُتجاهل
const NAV_GROUPS = [
  { key: 'patientsGroup', items: ['patients', 'appointments', 'visits', 'blacklist'] },
  { key: 'clinicGroup', items: ['clinic', 'procedures-tooth', 'procedures-other'] },
  { key: 'salesGroup', items: ['sales-leads', 'sales', 'legal'] },
  { key: 'adminGroup', items: ['doctors', 'employees'] }
];

const NAV_ICONS = {
  patients: <Icon><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></Icon>,
  appointments: <Icon><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></Icon>,
  visits: <Icon><path d="M3 12h4l3-8 4 16 3-8h4" /></Icon>,
  blacklist: <Icon><circle cx="12" cy="12" r="9" /><path d="M5.6 5.6l12.8 12.8" /></Icon>,
  clinic: <Icon><path d="M4 21V7l8-4 8 4v14M9 21v-6h6v6M12 8v3M10.5 9.5h3" /></Icon>,
  'procedures-tooth': <Icon><path d="M7 3c-2.5 0-4 2-4 4.5 0 2 1 3 1.5 5S5 21 7 21c1.5 0 1.5-4 3-4h4c1.5 0 1.5 4 3 4 2 0 1.5-6.500 2.500-8.500S21 9.500 21 7.500C21 5 19.500 3 17 3c-2 0-3 1-5 1S9 3 7 3z" /></Icon>,
  'procedures-other': <Icon><path d="M9 4h6v5l4 9a2 2 0 0 1-1.800 3H6.800A2 2 0 0 1 5 18l4-9V4zM8 4h8M7.500 15h9" /></Icon>,
  sales: <Icon><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="3" /><path d="M6 12h.01M18 12h.01" /></Icon>,
  legal: <Icon><path d="M12 3v18M5 7h14M5 7l-3 7a3 3 0 0 0 6 0L5 7zM19 7l-3 7a3 3 0 0 0 6 0l-3-7zM8 21h8" /></Icon>,
  'sales-leads': <Icon><path d="M3 17l6-6 4 4 8-8M15 7h6v6" /></Icon>,
  doctors: <Icon><path d="M6 3v6a4 4 0 0 0 8 0V3M10 13v3a4 4 0 0 0 8 0v-1" /><circle cx="18" cy="12" r="2" /></Icon>,
  employees: <Icon><circle cx="9" cy="8" r="3.500" /><path d="M2 20c0-3.500 3-6 7-6s7 2.500 7 6M17 5a3.500 3.500 0 0 1 0 6.500M22 20c0-3-2-5-5-5.600" /></Icon>
};

function Sidebar({ page, setPage, collapsed }) {
  const { t } = useLang();
  const groups = NAV_GROUPS
    .map((g) => ({ ...g, items: g.items.filter((k) => NAV_KEYS.includes(k)) }))
    .filter((g) => g.items.length > 0);
  return (
    <aside className={`sidebar${collapsed ? ' is-collapsed' : ''}`}>
      <div className="sidebar-brand">
        <img src="/logo-icon.png" alt="" style={{ height: 28 }} />
        <span className="sidebar-brand-name">{t.appName}</span>
      </div>

      <nav className="sidebar-nav">
        {groups.map((g, i) => (
          <div key={g.key} className="sidebar-group">
            {i > 0 && <hr className="sidebar-divider" />}
            <div className="sidebar-group-label">{t.navGroups[g.key]}</div>
            {g.items.map((key) => {
              const active = page === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPage(key)}
                  className={`sidebar-item${active ? ' is-active' : ''}`}
                  title={t.nav[key]}
                  aria-current={active ? 'page' : undefined}
                >
                  <span className="sidebar-icon">{NAV_ICONS[key]}</span>
                  <span className="sidebar-label">{t.nav[key]}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>
    </aside>
  );
}

function Topbar({ title, currentUser, onLogout }) {
  const { t, toggleLang } = useLang();
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '16px 24px',
        borderBottom: '1px solid var(--color-border)',
        background: 'var(--color-surface)'
      }}
    >
      <h1 style={{ fontSize: 18 }}>{title}</h1>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ textAlign: 'end', fontSize: 13, color: 'var(--color-ink-soft)' }}>
          <div style={{ color: 'var(--color-ink)', fontWeight: 600 }}>{currentUser.full_name}</div>
          <div>{currentUser.roles.map((r) => r.name_ar).join('، ') || t.topbar.noRole}</div>
        </div>
        <button type="button" className="secondary" onClick={toggleLang}>
          {t.topbar.langToggle}
        </button>
        <button type="button" className="secondary" onClick={onLogout}>
          {t.topbar.logout}
        </button>
      </div>
    </div>
  );
}

function PatientsTopbar({ title, currentUser, onLogout, onToggleSidebar }) {
  const { t, toggleLang } = useLang();
  const [themeOpen, setThemeOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <div className="patients-topbar no-print">
      <div className="topbar-group">
        <button type="button" className="icon-btn" onClick={onToggleSidebar}
          title={t.topbar.toggleSidebar} aria-label={t.topbar.toggleSidebar}>{icons.menu}</button>
        <h1 style={{ fontSize: 18 }}>{title}</h1>
      </div>
      <div className="topbar-group">
        <button type="button" className="icon-btn" onClick={onLogout}
          title={t.topbar.logout} aria-label={t.topbar.logout}>{icons.logout}</button>
        <div className="topbar-user">
          <span className="avatar avatar-default avatar-neutral">{(currentUser.full_name || '?').trim().charAt(0)}</span>
          <span>{currentUser.full_name}</span>
        </div>
        <button type="button" className="icon-btn" title={t.topbar.toggleTheme} aria-label={t.topbar.toggleTheme}
          onClick={() => setThemeOpen(true)}>{icons.theme}</button>
        <button type="button" className="icon-btn" title={t.topbar.lock} aria-label={t.topbar.lock}
          onClick={() => setPasswordOpen(true)}>{icons.lock}</button>
        <button type="button" className="secondary" onClick={toggleLang}>{t.topbar.langToggle}</button>
      </div>
      {toast && (
        <div role="status" style={{
          position: 'fixed', insetBlockEnd: 24, insetInlineStart: 24, zIndex: 80, padding: '10px 16px',
          background: 'var(--color-success)', color: '#fff', borderRadius: 'var(--radius)'
        }}>{toast}</div>
      )}
      {themeOpen && <ThemeModal onClose={() => setThemeOpen(false)} />}
      {passwordOpen && (
        <ChangePasswordModal
          currentUser={currentUser}
          onClose={() => setPasswordOpen(false)}
          onChanged={() => { setPasswordOpen(false); setToast(t.password.success); }}
        />
      )}
    </div>
  );
}

// يحوّل سجل المريض القادم من الـ API إلى قيم الفورم (للتعديل)
function toForm(rec) {
  const form = {};
  for (const key of Object.keys(emptyForm)) {
    const v = rec[key];
    form[key] = v == null ? emptyForm[key] : v;
  }
  for (const key of ['branch_id', 'gender_id', 'marital_status_id', 'nationality_id', 'job_title_id', 'sales_employee_id']) {
    form[key] = rec[key] == null ? '' : String(rec[key]);
  }
  form.birth_date = formatDate(rec.birth_date);
  form.is_active = rec.status_code !== 'Inactive';
  return form;
}

function PatientWizard({ branches, lookups, onSaved, onClose, initial, patientId }) {
  const { t } = useLang();
  const w = t.wizard;
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(initial || emptyForm);
  const [error, setError] = useState('');

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function validateStep1() {
    if (!form.branch_id) return w.errBranch;
    if (!form.first_name_ar.trim()) return w.errFirstName;
    if (!form.mobile.trim()) return w.errMobile;
    if (!isPhoneOk(form.mobile, true)) return `${w.mobile}: ${t.common.phoneInvalid}`;
    if (!form.whatsapp_mobile.trim()) return w.errWhatsapp;
    if (!isPhoneOk(form.whatsapp_mobile, true)) return `${w.whatsapp}: ${t.common.phoneInvalid}`;
    return '';
  }

  // الحقول الاختيارية في الخطوتين 2 و3: فارغ مسموح، وإلا يجب أن تكون كاملة
  function validateOptionalPhones() {
    const list = [
      [3, 'additional_mobile', w.additionalMobile],
      [3, 'emergency_contact_phone', w.emergencyPhone],
      [2, 'sales_employee_phone', w.salesEmployeePhone]
    ];
    for (const [st, key, label] of list) {
      if (!isPhoneOk(form[key], false)) return { step: st, error: `${label}: ${t.common.phoneInvalid}` };
    }
    return null;
  }

  function goNext() {
    if (step === 1) {
      const err = validateStep1();
      if (err) {
        setError(err);
        return;
      }
    }
    const optErr = validateOptionalPhones();
    if (optErr && optErr.step === step) {
      setError(optErr.error);
      return;
    }
    setError('');
    setStep((s) => Math.min(s + 1, 4));
  }

  function goPrev() {
    setError('');
    setStep((s) => Math.max(s - 1, 1));
  }

  async function handleSave() {
    const step1Err = validateStep1();
    if (step1Err) {
      setStep(1);
      setError(step1Err);
      return;
    }
    const optErr = validateOptionalPhones();
    if (optErr) {
      setStep(optErr.step);
      setError(optErr.error);
      return;
    }
    setError('');
    try {
      const res = await fetch(patientId ? `${API_BASE}/patients/${patientId}` : `${API_BASE}/patients`, {
        method: patientId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || w.genericError);
        return;
      }
      onSaved(data.code);
    } catch (err) {
      setError(w.connectionError(err.message));
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
        {[1, 2, 3, 4].map((n) => (
          <span
            key={n}
            style={{
              flex: 1,
              textAlign: 'center',
              padding: '6px 0',
              borderRadius: 'var(--radius-sm)',
              background: step === n ? 'var(--color-primary)' : 'var(--color-bg)',
              color: step === n ? '#fff' : 'var(--color-ink-soft)',
              fontWeight: 600,
              fontSize: 13
            }}
          >
            {w.steps[n]}
          </span>
        ))}
      </div>

      <div style={{ display: 'grid', gap: 12 }}>
        {step === 1 && (
          <>
            <Field label={w.branch} required>
              <select value={form.branch_id} onChange={(e) => update('branch_id', e.target.value)}>
                <option value="">{w.branchPlaceholder}</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
              </select>
            </Field>
            <Field label={w.firstName} required>
              <input value={form.first_name_ar} onChange={(e) => update('first_name_ar', e.target.value)} />
            </Field>
            <Field label={w.fatherName}>
              <input value={form.father_name_ar} onChange={(e) => update('father_name_ar', e.target.value)} />
            </Field>
            <Field label={w.grandfatherName}>
              <input value={form.grandfather_name_ar} onChange={(e) => update('grandfather_name_ar', e.target.value)} />
            </Field>
            <Field label={w.familyName}>
              <input value={form.family_name_ar} onChange={(e) => update('family_name_ar', e.target.value)} />
            </Field>
            <Field label={w.mobile} required>
              <PhoneInput value={form.mobile} onChange={(v) => update('mobile', v)} required />
            </Field>
            <Field label={w.whatsapp} required>
              <PhoneInput value={form.whatsapp_mobile} onChange={(v) => update('whatsapp_mobile', v)} required />
            </Field>
          </>
        )}

        {step === 2 && (
          <>
            <Field label={w.birthDate}>
              <input type="date" value={form.birth_date} onChange={(e) => update('birth_date', e.target.value)} />
            </Field>
            <Field label={w.gender}>
              <select value={form.gender_id} onChange={(e) => update('gender_id', e.target.value)}>
                <option value="">{w.genderPlaceholder}</option>
                {lookups.genders.map((g) => <option key={g.id} value={g.id}>{g.name_ar}</option>)}
              </select>
            </Field>
            <Field label={w.maritalStatus}>
              <select value={form.marital_status_id} onChange={(e) => update('marital_status_id', e.target.value)}>
                <option value="">{w.genderPlaceholder}</option>
                {lookups.maritalStatuses.map((m) => <option key={m.id} value={m.id}>{m.name_ar}</option>)}
              </select>
            </Field>
            <Field label={w.nationalId}>
              <input value={form.national_id} onChange={(e) => update('national_id', e.target.value)} />
            </Field>
            <Field label={w.passportNo}>
              <input value={form.passport_no} onChange={(e) => update('passport_no', e.target.value)} />
            </Field>
            <Field label={w.nationality}>
              <select value={form.nationality_id} onChange={(e) => update('nationality_id', e.target.value)}>
                <option value="">{w.genderPlaceholder}</option>
                {lookups.nationalities.map((n) => <option key={n.id} value={n.id}>{n.name_ar}</option>)}
              </select>
            </Field>
            <Field label={w.jobTitle}>
              <select value={form.job_title_id} onChange={(e) => update('job_title_id', e.target.value)}>
                <option value="">{w.genderPlaceholder}</option>
                {lookups.jobTitles.map((j) => <option key={j.id} value={j.id}>{j.name_ar}</option>)}
              </select>
            </Field>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <input type="checkbox" checked={form.is_active} onChange={(e) => update('is_active', e.target.checked)} style={{ width: 'auto' }} />
              {w.isActive}
            </label>
            <Field label={w.salesEmployee}>
              <select value={form.sales_employee_id} onChange={(e) => update('sales_employee_id', e.target.value)}>
                <option value="">{w.salesEmployeeNone}</option>
                {lookups.employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.name_ar}</option>)}
              </select>
            </Field>
            <Field label={w.salesEmployeePhone}>
              <PhoneInput value={form.sales_employee_phone} onChange={(v) => update('sales_employee_phone', v)} />
            </Field>
          </>
        )}

        {step === 3 && (
          <>
            <Field label={w.additionalMobile}>
              <PhoneInput value={form.additional_mobile} onChange={(v) => update('additional_mobile', v)} />
            </Field>
            <Field label={w.email}>
              <input type="email" value={form.email} onChange={(e) => update('email', e.target.value)} />
            </Field>
            <Field label={w.address}>
              <input value={form.address} onChange={(e) => update('address', e.target.value)} />
            </Field>
            <Field label={w.emergencyName}>
              <input value={form.emergency_contact_name} onChange={(e) => update('emergency_contact_name', e.target.value)} />
            </Field>
            <Field label={w.emergencyPhone}>
              <PhoneInput value={form.emergency_contact_phone} onChange={(v) => update('emergency_contact_phone', v)} />
            </Field>
            <Field label={w.notes}>
              <textarea value={form.notes} onChange={(e) => update('notes', e.target.value)} rows={3} />
            </Field>
          </>
        )}

        {step === 4 && (
          <p style={{ color: 'var(--color-ink-soft)' }}>
            {w.insuranceNote}
          </p>
        )}

        {error && <p style={{ color: 'var(--color-danger)' }}>{error}</p>}

        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <button type="button" className="secondary" onClick={onClose}>{w.cancel}</button>
          {step > 1 && <button type="button" className="secondary" onClick={goPrev}>{w.prev}</button>}
          {step < 4 && <button type="button" onClick={goNext}>{w.next}</button>}
          {step === 4 && <button type="button" onClick={handleSave}>{w.save}</button>}
        </div>
      </div>
    </div>
  );
}

function Avatar({ photo, female, alt }) {
  if (photo) return <img className="avatar" src={photo} alt={alt} />;
  return (
    <span className={`avatar avatar-default ${female ? 'avatar-female' : 'avatar-neutral'}`}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z" />
      </svg>
    </span>
  );
}

function fullName(pt) {
  return [pt.first_name_ar, pt.father_name_ar, pt.grandfather_name_ar, pt.family_name_ar].filter(Boolean).join(' ');
}

function formatDate(value) {
  return value ? String(value).slice(0, 10) : '';
}

// يمنع تنفيذ خلية تبدأ بـ = + - @ كصيغة عند فتح الملف في Excel
function csvCell(value) {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

// ملف المريض: عرض كامل للبيانات، ويُطبع عند الطلب
function PatientFile({ record, autoPrint }) {
  const { t } = useLang();
  const f = t.patients.file;

  useEffect(() => {
    if (!autoPrint) return undefined;
    const timer = setTimeout(() => window.print(), 150);
    return () => clearTimeout(timer);
  }, [autoPrint]);

  const rows = [
    [f.code, record.code],
    [f.name, fullName(record)],
    [f.birthDate, formatDate(record.birth_date)],
    [f.gender, record.gender_name],
    [f.maritalStatus, record.marital_status_name],
    [f.nationalId, record.national_id],
    [f.passportNo, record.passport_no],
    [f.nationality, record.nationality_name],
    [f.jobTitle, record.job_title_name],
    [f.branch, record.branch_name],
    [f.status, record.status_name],
    [f.registered, formatDate(record.created_at)],
    [f.mobile, record.mobile],
    [f.whatsapp, record.whatsapp_mobile],
    [f.additionalMobile, record.additional_mobile],
    [f.email, record.email],
    [f.address, record.address],
    [f.salesEmployee, record.sales_employee_name],
    [f.emergencyName, record.emergency_contact_name],
    [f.emergencyPhone, record.emergency_contact_phone],
    [f.notes, record.notes]
  ];

  return (
    <div className="print-file">
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
        <Avatar photo={record.photo_path} female={record.gender_code === 'Female'} alt={t.patients.photoAlt} />
        <div>
          <div style={{ fontWeight: 700, fontSize: 16 }}>{fullName(record)}</div>
          <span className="code-badge">{record.code}</span>
        </div>
      </div>
      <div className="file-grid">
        {rows.map(([label, value]) => (
          <div key={label} className="file-row">
            <span>{label}</span>
            <strong>{value || t.common.none}</strong>
          </div>
        ))}
      </div>
      <div className="no-print" style={{ marginTop: 16 }}>
        <button type="button" onClick={() => window.print()}>{f.print}</button>
      </div>
    </div>
  );
}

function PatientsPage() {
  const { t } = useLang();
  const p = t.patients;
  const [branches, setBranches] = useState([]);
  const [lookups, setLookups] = useState({
    genders: [], maritalStatuses: [], nationalities: [], jobTitles: [], employees: []
  });
  const [patients, setPatients] = useState([]);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [branchId, setBranchId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [query, setQuery] = useState('');
  const [showDeleted, setShowDeleted] = useState(false);
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [pendingAction, setPendingAction] = useState(null);
  const [editing, setEditing] = useState(null);
  const [fileView, setFileView] = useState(null);

  async function fetchPatient(id) {
    const res = await fetch(`${API_BASE}/patients/${id}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || res.status);
    return data;
  }

  async function openEdit(pt) {
    try {
      const rec = await fetchPatient(pt.id);
      setEditing({ id: pt.id, form: toForm(rec) });
      setWizardOpen(true);
    } catch (err) {
      setError(p.actionError(err.message));
    }
  }

  async function openFile(pt, autoPrint) {
    try {
      const rec = await fetchPatient(pt.id);
      setFileView({ record: rec, autoPrint });
    } catch (err) {
      setError(p.actionError(err.message));
    }
  }

  function openNew() {
    setEditing(null);
    setWizardOpen(true);
  }

  function closeWizard() {
    setWizardOpen(false);
    setEditing(null);
  }

  async function loadPatients() {
    const params = new URLSearchParams();
    if (branchId) params.set('branch_id', branchId);
    if (dateFrom) params.set('date_from', dateFrom);
    if (dateTo) params.set('date_to', dateTo);
    if (query) params.set('q', query);
    if (showDeleted) params.set('include_deleted', '1');
    try {
      const res = await fetch(`${API_BASE}/patients?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.status);
      setPatients(data);
      setError('');
    } catch (err) {
      setPatients([]);
      setError(p.loadError(err.message));
    }
  }

  useEffect(() => {
    (async () => {
      const [branchesRes, lookupsRes] = await Promise.all([
        fetch(`${API_BASE}/branches`),
        fetch(`${API_BASE}/lookups`)
      ]);
      setBranches(await branchesRes.json());
      setLookups(await lookupsRes.json());
    })();
  }, []);

  useEffect(() => {
    loadPatients();
    setPage(1);
  }, [branchId, dateFrom, dateTo, query, showDeleted]);

  const pages = Math.max(1, Math.ceil(patients.length / pageSize));
  const currentPage = Math.min(page, pages);
  const pageRows = patients.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  function handleSaved(code) {
    const wasEditing = Boolean(editing);
    closeWizard();
    setMessage(wasEditing ? p.updatedMessage(code) : p.savedMessage(code));
    loadPatients();
  }

  function submitSearch(e) {
    e.preventDefault();
    setQuery(searchDraft.trim());
  }

  async function runPendingAction() {
    const { patient, kind } = pendingAction;
    setPendingAction(null);
    try {
      const res = await fetch(
        kind === 'delete' ? `${API_BASE}/patients/${patient.id}` : `${API_BASE}/patients/${patient.id}/restore`,
        { method: kind === 'delete' ? 'DELETE' : 'POST' }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || res.status);
      }
      setMessage('');
      loadPatients();
    } catch (err) {
      setError(p.actionError(err.message));
    }
  }

  function exportCsv() {
    const rows = patients.map((pt) => [
      pt.code, fullName(pt), pt.national_id, pt.mobile, pt.branch_name, formatDate(pt.created_at), pt.status_name
    ]);
    const csv = [p.csvHeaders, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${p.csvName}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const lastCol = p.headers.length - 1;

  return (
    <div className="patients-page">
      <div className="card patients-card">
        <div className="filter-bar no-print">
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label={p.allBranches}>
            <option value="">{p.allBranches}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
          </select>
          <label className="filter-date">
            <span>{p.dateFrom}</span>
            <input type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => setDateFrom(e.target.value)} />
          </label>
          <label className="filter-date">
            <span>{p.dateTo}</span>
            <input type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} />
          </label>
          <form className="filter-search" onSubmit={submitSearch}>
            <input
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder={p.searchPlaceholder}
            />
            <button type="submit" aria-label={p.search} title={p.search}>{icons.search}</button>
          </form>
        </div>

        <div className="action-bar no-print">
          <button type="button" onClick={openNew}>{p.addButton}</button>
          <button type="button" className="secondary" onClick={exportCsv}>{p.excel}</button>
          <button type="button" className="secondary" onClick={() => window.print()}>{p.print}</button>
          <button
            type="button"
            className={showDeleted ? 'toggle-on' : 'secondary'}
            onClick={() => setShowDeleted((v) => !v)}
          >
            {showDeleted ? p.showActive : p.showDeleted}
          </button>
          <label className="page-size">
            <span>{p.pageSize}</span>
            <select
              value={pageSize}
              onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}
            >
              {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        </div>

        {message && <p className="no-print" style={{ color: 'var(--color-success)', margin: '0 16px 12px' }}>{message}</p>}
        {error && <p className="no-print" style={{ color: 'var(--color-danger)', margin: '0 16px 12px' }}>{error}</p>}

        <div className="table-scroll print-area">
          <table className="patients-table">
            <thead>
              <tr>
                {p.headers.map((h, i) => (
                  <th key={h} className={i === lastCol ? 'no-print' : undefined}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((pt) => (
                <tr key={pt.id}>
                  <td>
                    <Avatar photo={pt.photo_path} female={pt.gender_code === 'Female'} alt={p.photoAlt} />
                  </td>
                  <td><span className="code-badge">{pt.code}</span></td>
                  <td>{fullName(pt)}</td>
                  <td>{pt.national_id || t.common.none}</td>
                  <td>{pt.mobile || t.common.none}</td>
                  <td>{pt.branch_name}</td>
                  <td>{formatDate(pt.created_at)}</td>
                  <td>
                    <span className={`badge ${pt.status_code === 'Active' ? 'badge-success' : 'badge-neutral'}`}>
                      {pt.status_name}
                    </span>
                  </td>
                  <td>{t.common.none}</td>
                  <td className="no-print">
                    <div className="row-actions">
                      {showDeleted ? (
                        <button type="button" className="icon-btn" title={p.restoreTitle} aria-label={p.restoreTitle}
                          onClick={() => setPendingAction({ kind: 'restore', patient: pt })}>{icons.restore}</button>
                      ) : (
                        <button type="button" className="icon-btn icon-btn-danger" title={p.deleteTitle} aria-label={p.deleteTitle}
                          onClick={() => setPendingAction({ kind: 'delete', patient: pt })}>{icons.trash}</button>
                      )}
                      <button type="button" className="icon-btn" title={p.editTitle} aria-label={p.editTitle}
                        disabled={showDeleted} onClick={() => openEdit(pt)}>{icons.edit}</button>
                      <button type="button" className="icon-btn" title={p.cardTitle} aria-label={p.cardTitle}
                        onClick={() => openFile(pt, false)}>{icons.card}</button>
                      <button type="button" className="icon-btn" title={p.printRowTitle} aria-label={p.printRowTitle}
                        onClick={() => openFile(pt, true)}>{icons.print}</button>
                    </div>
                  </td>
                </tr>
              ))}
              {pageRows.length === 0 && (
                <tr><td colSpan={p.headers.length} style={{ textAlign: 'center', color: 'var(--color-ink-soft)' }}>{p.empty}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination no-print">
          <button type="button" className="secondary" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>{p.prev}</button>
          <span>{p.pageInfo(currentPage, pages, patients.length)}</span>
          <button type="button" className="secondary" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>{p.next}</button>
        </div>
      </div>

      {wizardOpen && (
        <Modal title={editing ? p.editModalTitle : p.modalTitle} onClose={closeWizard}>
          <PatientWizard
            key={editing ? `edit-${editing.id}` : 'new'}
            branches={branches}
            lookups={lookups}
            onSaved={handleSaved}
            onClose={closeWizard}
            initial={editing?.form}
            patientId={editing?.id}
          />
        </Modal>
      )}

      {fileView && (
        <Modal title={p.fileTitle} width={680} className="print-file-modal" onClose={() => setFileView(null)}>
          <PatientFile record={fileView.record} autoPrint={fileView.autoPrint} />
        </Modal>
      )}

      {pendingAction && (
        <Modal
          title={pendingAction.kind === 'delete' ? p.deleteTitle : p.restoreTitle}
          width={360}
          onClose={() => setPendingAction(null)}
        >
          <p style={{ marginTop: 0 }}>
            {pendingAction.kind === 'delete'
              ? p.confirmDelete(pendingAction.patient.code)
              : p.confirmRestore(pendingAction.patient.code)}
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className={pendingAction.kind === 'delete' ? 'danger' : ''} onClick={runPendingAction}>{p.confirmYes}</button>
            <button type="button" className="secondary" onClick={() => setPendingAction(null)}>{p.confirmNo}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function App() {
  const { t, dir } = useLang();
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('gp2_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [page, setPage] = useState('patients');
  // الزيارة المفتوحة في شاشة الاستشارة (تُفتح من صفحة العيادة)
  const [consultationVisitId, setConsultationVisitId] = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  function handleLogin(user) {
    setCurrentUser(user);
    try {
      localStorage.setItem('gp2_user', JSON.stringify(user));
    } catch {
      // تجاهل: المتصفح قد يمنع التخزين المحلي
    }
  }

  function handleLogout() {
    setCurrentUser(null);
    try {
      localStorage.removeItem('gp2_user');
    } catch {
      // تجاهل
    }
  }

  if (!currentUser) {
    return <Login onLogin={handleLogin} />;
  }

  const activeLabel = t.nav[page] || '';
  const isPatients = PATIENTS_LAYOUT_PAGES.includes(page);

  return (
    <div dir={dir} style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar page={page} setPage={setPage} collapsed={isPatients && sidebarCollapsed} />

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {isPatients ? (
          <PatientsTopbar
            title={activeLabel}
            currentUser={currentUser}
            onLogout={handleLogout}
            onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
          />
        ) : (
          <Topbar title={activeLabel} currentUser={currentUser} onLogout={handleLogout} />
        )}

        <main style={{ padding: 24, maxWidth: isPatients ? 'none' : 820 }}>
          {page === 'patients' && <PatientsPage />}
          {page === 'appointments' && <AppointmentsPage />}
          {page === 'visits' && <VisitsPage currentUser={currentUser} />}
          {page === 'sales-leads' && <SalesLeadsPage currentUser={currentUser} />}
          {page === 'sales' && <SalesCasesPage currentUser={currentUser} />}
          {page === 'legal' && <LegalCasesPage currentUser={currentUser} />}
          {page === 'clinic' && (
            <ClinicPage onOpenConsultation={(visitId) => { setConsultationVisitId(visitId); setPage('consultation'); }} />
          )}
          {page === 'consultation' && consultationVisitId && (
            <ConsultationPage
              key={consultationVisitId}
              visitId={consultationVisitId}
              currentUser={currentUser}
              onBack={() => setPage('clinic')}
            />
          )}
          {page === 'procedures-tooth' && <ProceduresPage level="tooth" />}
          {page === 'procedures-other' && <ProceduresPage level="other" />}
          {!isPatients && <TablePage resource={page} />}
        </main>
      </div>
    </div>
  );
}
