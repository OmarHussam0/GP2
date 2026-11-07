import React, { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import { useLang } from './i18n.jsx';

const API_BASE = 'http://localhost:4000/api';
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
  search: <Icon><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></Icon>,
  cancel: <Icon><circle cx="12" cy="12" r="9" /><path d="M5.6 5.6l12.8 12.8" /></Icon>,
  edit: <Icon><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></Icon>,
  view: <Icon><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" /><circle cx="12" cy="12" r="3" /></Icon>
};

// أول يوم وآخر يوم من الشهر الحالي (القيمة الافتراضية للفلتر)
function monthRange() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return {
    from: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`,
    to: `${last.getFullYear()}-${pad(last.getMonth() + 1)}-${pad(last.getDate())}`
  };
}

// scheduled_local بصيغة YYYY-MM-DDTHH:mm:ss (من الخادم، بدون تحويل منطقة زمنية)
function splitDateTime(local) {
  if (!local) return { date: '', time: '' };
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}

function isHalfHourTime(time) {
  return /^\d{2}:(00|30)$/.test(time || '');
}

function statusBadge(code) {
  if (code === 'Cancelled') return 'badge-danger';
  if (code === 'Scheduled') return 'badge-warning';
  return 'badge-success';
}

// يمنع تنفيذ خلية تبدأ بـ = + - @ كصيغة عند فتح الملف في Excel
function csvCell(value) {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

function AppointmentView({ row }) {
  const { t } = useLang();
  const a = t.appts;
  const { date, time } = splitDateTime(row.scheduled_local);
  const rows = [
    [a.appointmentNo, row.appointment_no],
    [a.patient, row.patient_name],
    [a.patientCode, row.patient_code],
    [a.doctor, row.doctor_name],
    [a.date, date],
    [a.time, time],
    [a.branch, row.branch_name],
    [a.status, row.status_name],
    [a.source, row.source === 'ai' ? a.sourceAi : a.sourceManual],
    [a.notes, row.notes],
    [a.cancelReasonLabel, row.cancel_reason]
  ];
  return (
    <div className="print-file">
      <div className="file-grid">
        {rows.map(([label, value]) => (
          <div key={label} className="file-row">
            <span>{label}</span>
            <strong>{value || t.common.none}</strong>
          </div>
        ))}
      </div>
      <div className="no-print" style={{ marginTop: 16 }}>
        <button type="button" onClick={() => window.print()}>{a.print}</button>
      </div>
    </div>
  );
}

export default function AppointmentsPage() {
  const { t } = useLang();
  const a = t.appts;
  const [branches, setBranches] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [rows, setRows] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [branchId, setBranchId] = useState('');
  const [patientId, setPatientId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [dateFrom, setDateFrom] = useState(() => monthRange().from);
  const [dateTo, setDateTo] = useState(() => monthRange().to);
  const [searchDraft, setSearchDraft] = useState('');
  const [query, setQuery] = useState('');
  const [onlyCancelled, setOnlyCancelled] = useState(false);
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);

  const [form, setForm] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [viewRow, setViewRow] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [branchesRes, lookupsRes] = await Promise.all([
          fetch(`${API_BASE}/branches`),
          fetch(`${API_BASE}/extra-lookups`)
        ]);
        const lookups = await lookupsRes.json();
        setBranches(await branchesRes.json());
        setDoctors(lookups.doctors);
        setPatients(lookups.patients);
      } catch (err) {
        setError(a.loadError(err.message));
      }
    })();
  }, []);

  async function loadRows() {
    const params = new URLSearchParams();
    if (branchId) params.set('branch_id', branchId);
    if (patientId) params.set('patient_id', patientId);
    if (doctorId) params.set('doctor_id', doctorId);
    if (dateFrom) params.set('date_from', dateFrom);
    if (dateTo) params.set('date_to', dateTo);
    if (query) params.set('q', query);
    if (onlyCancelled) params.set('only_cancelled', '1');
    try {
      const res = await fetch(`${API_BASE}/appointments?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.status);
      setRows(data);
      setError('');
    } catch (err) {
      setRows([]);
      setError(a.loadError(err.message));
    }
  }

  useEffect(() => {
    loadRows();
    setPage(1);
  }, [branchId, patientId, doctorId, dateFrom, dateTo, query, onlyCancelled]);

  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pages);
  const pageRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  function openCreate() {
    setForm({ mode: 'create', id: null, patient_id: '', patientName: '', doctor_id: '', date: '', time: '', notes: '' });
  }

  function openEdit(r) {
    const s = splitDateTime(r.scheduled_local);
    setForm({
      mode: 'edit',
      id: r.id,
      patient_id: r.patient_id,
      patientName: r.patient_name,
      doctor_id: String(r.doctor_id),
      date: s.date,
      time: s.time,
      notes: r.notes || ''
    });
  }

  async function saveForm() {
    const isEdit = form.mode === 'edit';
    if (!form.doctor_id || !form.date || !form.time || (!isEdit && !form.patient_id)) {
      setError(a.required);
      return;
    }
    if (!isHalfHourTime(form.time)) {
      setError(a.halfHourError);
      return;
    }
    const scheduled_start = `${form.date}T${form.time}`;
    const body = isEdit
      ? { doctor_id: form.doctor_id, scheduled_start, notes: form.notes }
      : { patient_id: form.patient_id, doctor_id: form.doctor_id, scheduled_start, notes: form.notes };

    setSaving(true);
    try {
      const res = await fetch(isEdit ? `${API_BASE}/appointments/${form.id}` : `${API_BASE}/appointments`, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.status);
      setMessage(isEdit ? a.updatedMessage(form.id) : a.savedMessage(data.appointment_no));
      setError('');
      setForm(null);
      loadRows();
    } catch (err) {
      setError(a.actionError(err.message));
    } finally {
      setSaving(false);
    }
  }

  async function confirmCancel() {
    const reason = cancelTarget.reason.trim();
    if (!reason) {
      setError(a.cancelRequired);
      return;
    }
    const row = cancelTarget.row;
    try {
      const res = await fetch(`${API_BASE}/appointments/${row.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.status);
      setCancelTarget(null);
      setMessage(a.cancelledMessage(row.appointment_no));
      setError('');
      loadRows();
    } catch (err) {
      setError(a.actionError(err.message));
    }
  }

  function submitSearch(e) {
    e.preventDefault();
    setQuery(searchDraft.trim());
  }

  function exportCsv() {
    const data = rows.map((r) => {
      const { date, time } = splitDateTime(r.scheduled_local);
      return [r.patient_name, r.doctor_name, r.status_name, date, time, r.branch_name, r.notes];
    });
    const csv = [a.csvHeaders, ...data].map((r) => r.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${a.csvName}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const tabs = [
    { key: 'list', label: a.tabs.list, enabled: true },
    { key: 'agenda', label: a.tabs.agenda, enabled: false },
    { key: 'dashboard', label: a.tabs.dashboard, enabled: false },
    { key: 'log', label: a.tabs.log, enabled: false }
  ];

  return (
    <div className="patients-page">
      <div className="card patients-card">
        <div className="no-print" style={{ display: 'flex', gap: 4, padding: '0 16px', borderBottom: '1px solid var(--color-border)' }}>
          {tabs.map((tab) => {
            const active = tab.key === 'list';
            return (
              <button
                key={tab.key}
                type="button"
                disabled={!tab.enabled}
                title={tab.enabled ? undefined : a.soon}
                className="secondary"
                style={{
                  border: 'none',
                  borderBottom: active ? '2px solid var(--color-primary)' : '2px solid transparent',
                  borderRadius: 0,
                  background: 'transparent',
                  padding: '12px 14px',
                  color: active ? 'var(--color-primary-dark)' : 'var(--color-ink-soft)',
                  fontWeight: active ? 700 : 500,
                  opacity: tab.enabled ? 1 : 0.5
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="filter-bar no-print">
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label={a.allBranches}>
            <option value="">{a.allBranches}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
          </select>
          <select value={patientId} onChange={(e) => setPatientId(e.target.value)} aria-label={a.allPatients}>
            <option value="">{a.allPatients}</option>
            {patients.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.first_name_ar}</option>)}
          </select>
          <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} aria-label={a.allDoctors}>
            <option value="">{a.allDoctors}</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.display_name_ar}</option>)}
          </select>
          <label className="filter-date">
            <span>{a.dateFrom}</span>
            <input type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => setDateFrom(e.target.value)} />
          </label>
          <label className="filter-date">
            <span>{a.dateTo}</span>
            <input type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} />
          </label>
          <form className="filter-search" onSubmit={submitSearch}>
            <input value={searchDraft} onChange={(e) => setSearchDraft(e.target.value)} placeholder={a.searchPlaceholder} />
            <button type="submit" aria-label={a.search} title={a.search}>{icons.search}</button>
          </form>
        </div>

        <div className="action-bar no-print">
          <button type="button" onClick={openCreate}>{a.addButton}</button>
          <button type="button" className="secondary" onClick={exportCsv}>{a.excel}</button>
          <button type="button" className="secondary" onClick={() => window.print()}>{a.print}</button>
          <button type="button" className={onlyCancelled ? 'toggle-on' : 'secondary'} onClick={() => setOnlyCancelled((v) => !v)}>
            {onlyCancelled ? a.showAll : a.onlyCancelled}
          </button>
          <label className="page-size">
            <span>{a.pageSize}</span>
            <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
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
                {a.headers.map((h, i) => (
                  <th key={h} className={i === a.headers.length - 1 ? 'no-print' : undefined}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((r) => {
                const { date, time } = splitDateTime(r.scheduled_local);
                const cancelled = r.status_code === 'Cancelled';
                return (
                  <tr key={r.id}>
                    <td>
                      <span>{r.patient_name}</span>{' '}
                      <span className="code-badge">{r.patient_code}</span>
                    </td>
                    <td>{r.doctor_name}</td>
                    <td><span className={`badge ${statusBadge(r.status_code)}`}>{r.status_name}</span></td>
                    <td>{date} {time}</td>
                    <td>{r.branch_name}</td>
                    <td>{r.notes || t.common.none}</td>
                    <td className="no-print">
                      <div className="row-actions">
                        <button type="button" className="icon-btn icon-btn-danger" title={a.cancelTitle} aria-label={a.cancelTitle}
                          disabled={cancelled} onClick={() => setCancelTarget({ row: r, reason: '' })}>{icons.cancel}</button>
                        <button type="button" className="icon-btn" title={a.editTitle} aria-label={a.editTitle}
                          disabled={cancelled} onClick={() => openEdit(r)}>{icons.edit}</button>
                        <button type="button" className="icon-btn" title={a.viewTitle} aria-label={a.viewTitle}
                          onClick={() => setViewRow(r)}>{icons.view}</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {pageRows.length === 0 && (
                <tr><td colSpan={a.headers.length} style={{ textAlign: 'center', color: 'var(--color-ink-soft)' }}>{a.empty}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination no-print">
          <button type="button" className="secondary" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>{a.prev}</button>
          <span>{a.pageInfo(currentPage, pages, rows.length)}</span>
          <button type="button" className="secondary" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>{a.next}</button>
        </div>
      </div>

      {form && (
        <Modal title={form.mode === 'edit' ? a.editTitle : a.modalTitle} onClose={() => setForm(null)}>
          <div style={{ display: 'grid', gap: 10 }}>
            {form.mode === 'create' ? (
              <select value={form.patient_id} onChange={(e) => setForm({ ...form, patient_id: e.target.value })}>
                <option value="">{a.selectPatient}</option>
                {patients.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.first_name_ar}</option>)}
              </select>
            ) : (
              <div style={{ fontSize: 14 }}>{a.patient}: <strong>{form.patientName}</strong></div>
            )}
            <select value={form.doctor_id} onChange={(e) => setForm({ ...form, doctor_id: e.target.value })}>
              <option value="">{a.selectDoctor}</option>
              {doctors.map((d) => <option key={d.id} value={d.id}>{d.display_name_ar}</option>)}
            </select>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} aria-label={a.date} />
              <input type="time" step="1800" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} aria-label={a.time} />
            </div>
            <textarea rows={3} maxLength={500} value={form.notes} placeholder={a.notesPlaceholder}
              onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="secondary" onClick={() => setForm(null)}>{a.close}</button>
              <button type="button" disabled={saving} onClick={saveForm}>{a.save}</button>
            </div>
          </div>
        </Modal>
      )}

      {cancelTarget && (
        <Modal title={a.cancelTitle} width={380} onClose={() => setCancelTarget(null)}>
          <div style={{ display: 'grid', gap: 10 }}>
            <p style={{ margin: 0 }}>{a.confirmCancelQ(cancelTarget.row.appointment_no)}</p>
            <textarea rows={3} maxLength={300} value={cancelTarget.reason} placeholder={a.cancelReasonPlaceholder}
              onChange={(e) => setCancelTarget({ ...cancelTarget, reason: e.target.value })} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="secondary" onClick={() => setCancelTarget(null)}>{a.close}</button>
              <button type="button" className="danger" onClick={confirmCancel}>{a.cancelConfirm}</button>
            </div>
          </div>
        </Modal>
      )}

      {viewRow && (
        <Modal title={a.viewTitle} width={680} className="print-file-modal" onClose={() => setViewRow(null)}>
          <AppointmentView row={viewRow} />
        </Modal>
      )}
    </div>
  );
}
