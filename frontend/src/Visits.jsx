import React, { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import { useLang } from './i18n.jsx';

const API_BASE = 'http://localhost:4000/api';
const PAGE_SIZES = [10, 25, 50];
const DASH = '—';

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
  trash: <Icon><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6" /></Icon>,
  restore: <Icon><path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5" /></Icon>,
  check: <Icon><path d="M20 6L9 17l-5-5" /></Icon>
};

// القيم المطابقة لحالة الطابور (queue_statuses.code)
function queueBadge(code) {
  if (code === 'Done') return 'badge-success';
  if (code === 'Removed') return 'badge-danger';
  if (code === 'Waiting' || code === 'Called' || code === 'InVisit') return 'badge-warning';
  return 'badge-neutral';
}

// يمنع تنفيذ خلية تبدأ بـ = + - @ كصيغة عند فتح الملف في Excel
function csvCell(value) {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

function splitDateTime(local) {
  if (!local) return { date: '', time: '' };
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}

function RoField({ label, value, hint }) {
  return (
    <label className="visit-field">
      <span>{label}</span>
      <input readOnly value={value || '-'} />
      {hint && <small>{hint}</small>}
    </label>
  );
}

function PatientPicker({ onPick, onClose }) {
  const { t } = useLang();
  const v = t.vis;
  const [draft, setDraft] = useState('');
  const [list, setList] = useState([]);
  const [failed, setFailed] = useState('');

  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (draft.trim()) params.set('q', draft.trim());
        const res = await fetch(`${API_BASE}/patients?${params}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || res.status);
        setList(data);
        setFailed('');
      } catch (err) {
        setList([]);
        setFailed(v.loadError(err.message));
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [draft]);

  return (
    <Modal title={v.pickerTitle} width={520} onClose={onClose}>
      <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={v.pickerSearch} />
      {failed && <p style={{ color: 'var(--color-danger)' }}>{failed}</p>}
      <div style={{ maxHeight: 320, overflowY: 'auto', marginTop: 10 }}>
        {list.map((p) => {
          const name = [p.first_name_ar, p.father_name_ar, p.grandfather_name_ar, p.family_name_ar].filter(Boolean).join(' ');
          return (
            <button
              key={p.id}
              type="button"
              className="secondary"
              onClick={() => onPick({ id: p.id, name, code: p.code, branch_name: p.branch_name })}
              style={{ display: 'flex', width: '100%', justifyContent: 'space-between', gap: 8, marginBottom: 4, textAlign: 'start' }}
            >
              <span>{name}</span>
              <span className="code-badge">{p.code}</span>
            </button>
          );
        })}
        {list.length === 0 && !failed && (
          <p style={{ textAlign: 'center', color: 'var(--color-ink-soft)' }}>{v.pickerEmpty}</p>
        )}
      </div>
    </Modal>
  );
}

function AddVisitModal({ lookups, currentUser, saving, onSave, onClose }) {
  const { t } = useLang();
  const v = t.vis;
  const addTypes = lookups.visitTypes.filter((x) => x.code === 'Regular' || x.code === 'Consultation');
  const defaultType = (addTypes.find((x) => x.code === 'Regular') || {}).id;
  const [patient, setPatient] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [visitTypeId, setVisitTypeId] = useState(defaultType ? String(defaultType) : '');
  const [visitDate, setVisitDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [appointments, setAppointments] = useState([]);
  const [appointmentId, setAppointmentId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setAppointmentId('');
    setAppointments([]);
    if (!patient) return;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/appointments?patient_id=${patient.id}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || res.status);
        setAppointments(data);
      } catch (err) {
        setError(v.loadError(err.message));
      }
    })();
  }, [patient]);

  function submit() {
    if (!patient || !doctorId || !visitTypeId) {
      setError(v.required);
      return;
    }
    setError('');
    onSave({
      patient_id: patient.id,
      doctor_id: doctorId,
      appointment_id: appointmentId || null,
      visit_type_id: visitTypeId,
      visit_date: visitDate,
      description: description.trim() || null
    });
  }

  return (
    <Modal title={v.modalTitle} width={680} onClose={onClose}>
      <div className="visit-form">
        <label className="visit-field visit-full">
          <span>{v.patient} <span style={{ color: 'var(--color-danger)' }}>*</span></span>
          <div style={{ display: 'flex', gap: 8 }}>
            <input readOnly value={patient ? `${patient.name} (${patient.code})` : ''} placeholder={v.patientPlaceholder} />
            <button type="button" onClick={() => setPickerOpen(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
              {icons.search}{v.choose}
            </button>
          </div>
        </label>

        <RoField label={v.patientBranch} value={patient && patient.branch_name} />
        <RoField label={v.sourceBranch} value={currentUser && currentUser.branch_name} hint={v.sourceBranchHint} />

        <label className="visit-field">
          <span>{v.visitType} <span style={{ color: 'var(--color-danger)' }}>*</span></span>
          <select value={visitTypeId} onChange={(e) => setVisitTypeId(e.target.value)}>
            {addTypes.map((vt) => <option key={vt.id} value={vt.id}>{vt.name_ar}</option>)}
          </select>
        </label>
        <RoField label={v.status} value={v.statusUnset} hint={v.statusHint} />

        <label className="visit-field">
          <span>{v.visitDate}</span>
          <input type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} />
        </label>
        <label className="visit-field">
          <span>{v.appointment}</span>
          <select value={appointmentId} disabled={!patient} onChange={(e) => setAppointmentId(e.target.value)}>
            <option value="">{v.noAppointment}</option>
            {appointments.map((a) => (
              <option key={a.id} value={a.id}>
                {a.appointment_no} — {String(a.scheduled_local).replace('T', ' ').slice(0, 16)}
              </option>
            ))}
          </select>
          {!patient && <small>{v.appointmentHint}</small>}
        </label>

        <label className="visit-field">
          <span>{v.doctor} <span style={{ color: 'var(--color-danger)' }}>*</span></span>
          <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
            <option value="">{v.noDoctor}</option>
            {lookups.doctors.map((d) => <option key={d.id} value={d.id}>{d.display_name_ar}</option>)}
          </select>
        </label>
        <RoField label={v.clinic} value="" />

        <label className="visit-field visit-full">
          <span>{v.description}</span>
          <input value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
      </div>

      {error && <p style={{ color: 'var(--color-danger)' }}>{error}</p>}

      <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
        <button type="button" disabled={saving} onClick={submit} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {icons.check}{v.save}
        </button>
        <button type="button" className="secondary" onClick={onClose}>{v.cancel}</button>
      </div>

      {pickerOpen && (
        <PatientPicker
          onClose={() => setPickerOpen(false)}
          onPick={(p) => { setPatient(p); setPickerOpen(false); }}
        />
      )}
    </Modal>
  );
}

export default function VisitsPage({ currentUser }) {
  const { t } = useLang();
  const v = t.vis;
  const [branches, setBranches] = useState([]);
  const [lookups, setLookups] = useState({ patients: [], doctors: [], visitTypes: [], queueStatuses: [] });
  const [rows, setRows] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [scope, setScope] = useState('today');
  const [branchId, setBranchId] = useState('');
  const [patientId, setPatientId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [visitTypeId, setVisitTypeId] = useState('');
  const [queueStatusId, setQueueStatusId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [query, setQuery] = useState('');
  const [showDeleted, setShowDeleted] = useState(false);
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [branchesRes, lookupsRes] = await Promise.all([
          fetch(`${API_BASE}/branches`),
          fetch(`${API_BASE}/extra-lookups`)
        ]);
        setBranches(await branchesRes.json());
        const data = await lookupsRes.json();
        setLookups({
          patients: data.patients,
          doctors: data.doctors,
          visitTypes: data.visitTypes,
          queueStatuses: data.queueStatuses
        });
      } catch (err) {
        setError(v.loadError(err.message));
      }
    })();
  }, []);

  async function loadRows() {
    const params = new URLSearchParams();
    params.set('scope', scope);
    if (branchId) params.set('branch_id', branchId);
    if (patientId) params.set('patient_id', patientId);
    if (doctorId) params.set('doctor_id', doctorId);
    if (visitTypeId) params.set('visit_type_id', visitTypeId);
    if (queueStatusId) params.set('queue_status_id', queueStatusId);
    if (dateFrom) params.set('date_from', dateFrom);
    if (dateTo) params.set('date_to', dateTo);
    if (query) params.set('q', query);
    if (showDeleted) params.set('include_deleted', '1');
    try {
      const res = await fetch(`${API_BASE}/visits?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.status);
      setRows(data);
      setError('');
    } catch (err) {
      setRows([]);
      setError(v.loadError(err.message));
    }
  }

  useEffect(() => {
    loadRows();
    setPage(1);
  }, [scope, branchId, patientId, doctorId, visitTypeId, queueStatusId, dateFrom, dateTo, query, showDeleted]);

  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pages);
  const pageRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  async function saveVisit(newVisit) {
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/visits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newVisit)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.status);
      setMessage(v.savedMessage(data.queue_no));
      setError('');
      setCreateOpen(false);
      loadRows();
    } catch (err) {
      setError(v.actionError(err.message));
    } finally {
      setSaving(false);
    }
  }

  async function runPendingAction() {
    const { kind, row } = pendingAction;
    setPendingAction(null);
    try {
      const res = await fetch(
        kind === 'delete' ? `${API_BASE}/visits/${row.id}` : `${API_BASE}/visits/${row.id}/restore`,
        { method: kind === 'delete' ? 'DELETE' : 'POST' }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || res.status);
      setMessage('');
      setError('');
      loadRows();
    } catch (err) {
      setError(v.actionError(err.message));
    }
  }

  function submitSearch(e) {
    e.preventDefault();
    setQuery(searchDraft.trim());
  }

  function exportCsv() {
    const data = rows.map((r) => {
      const appt = splitDateTime(r.appointment_local);
      return [
        r.patient_name, r.patient_branch_name, r.source_branch_name || DASH, r.visit_type_name,
        r.queue_status_name, r.doctor_name, DASH, String(r.visit_date).slice(0, 10),
        appt.date ? `${appt.date} ${appt.time}` : DASH, DASH
      ];
    });
    const csv = [v.csvHeaders, ...data].map((r) => r.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${v.csvName}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const tabs = [
    { key: 'today', label: v.tabs.today },
    { key: 'past', label: v.tabs.past }
  ];

  return (
    <div className="patients-page">
      <div className="card patients-card">
        <div className="no-print" style={{ display: 'flex', gap: 4, padding: '0 16px', borderBottom: '1px solid var(--color-border)' }}>
          {tabs.map((tab) => {
            const active = scope === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                className="secondary"
                onClick={() => setScope(tab.key)}
                style={{
                  border: 'none',
                  borderBottom: active ? '2px solid var(--color-primary)' : '2px solid transparent',
                  borderRadius: 0,
                  background: 'transparent',
                  padding: '12px 14px',
                  color: active ? 'var(--color-primary-dark)' : 'var(--color-ink-soft)',
                  fontWeight: active ? 700 : 500
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="filter-bar no-print">
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label={v.allBranches}>
            <option value="">{v.allBranches}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
          </select>
          <select value={patientId} onChange={(e) => setPatientId(e.target.value)} aria-label={v.allPatients}>
            <option value="">{v.allPatients}</option>
            {lookups.patients.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.first_name_ar}</option>)}
          </select>
          <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} aria-label={v.allDoctors}>
            <option value="">{v.allDoctors}</option>
            {lookups.doctors.map((d) => <option key={d.id} value={d.id}>{d.display_name_ar}</option>)}
          </select>
          <select value={visitTypeId} onChange={(e) => setVisitTypeId(e.target.value)} aria-label={v.allTypes}>
            <option value="">{v.allTypes}</option>
            {lookups.visitTypes.map((vt) => <option key={vt.id} value={vt.id}>{vt.name_ar}</option>)}
          </select>
          <select value={queueStatusId} onChange={(e) => setQueueStatusId(e.target.value)} aria-label={v.allStatuses}>
            <option value="">{v.allStatuses}</option>
            {lookups.queueStatuses.map((s) => <option key={s.id} value={s.id}>{s.name_ar}</option>)}
          </select>
          <label className="filter-date">
            <span>{v.dateFrom}</span>
            <input type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => setDateFrom(e.target.value)} />
          </label>
          <label className="filter-date">
            <span>{v.dateTo}</span>
            <input type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} />
          </label>
          <form className="filter-search" onSubmit={submitSearch}>
            <input value={searchDraft} onChange={(e) => setSearchDraft(e.target.value)} placeholder={v.searchPlaceholder} />
            <button type="submit" aria-label={v.search} title={v.search}>{icons.search}</button>
          </form>
        </div>

        <div className="action-bar no-print">
          <button type="button" onClick={() => setCreateOpen(true)}>{v.addButton}</button>
          <button type="button" className="secondary" onClick={exportCsv}>{v.excel}</button>
          <button type="button" className="secondary" onClick={() => window.print()}>{v.print}</button>
          <button type="button" className={showDeleted ? 'toggle-on' : 'secondary'} onClick={() => setShowDeleted((x) => !x)}>
            {showDeleted ? v.showActive : v.showDeleted}
          </button>
          <label className="page-size">
            <span>{v.pageSize}</span>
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
                {v.headers.map((h, i) => (
                  <th key={h} className={i === v.headers.length - 1 ? 'no-print' : undefined}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((r) => {
                const appt = splitDateTime(r.appointment_local);
                return (
                  <tr key={r.id}>
                    <td>
                      <span>{r.patient_name}</span>{' '}
                      <span className="code-badge">{r.patient_code}</span>
                    </td>
                    <td>{r.patient_branch_name}</td>
                    <td>{r.source_branch_name || DASH}</td>
                    <td>{r.visit_type_name}</td>
                    <td><span className={`badge ${queueBadge(r.queue_code)}`}>{r.queue_status_name}</span></td>
                    <td>{r.doctor_name}</td>
                    <td>{DASH}</td>
                    <td>{String(r.visit_date).slice(0, 10)}</td>
                    <td>{appt.date ? `${appt.date} ${appt.time}` : DASH}</td>
                    <td>{DASH}</td>
                    <td className="no-print">
                      <div className="row-actions">
                        {showDeleted ? (
                          <button type="button" className="icon-btn" title={v.restoreTitle} aria-label={v.restoreTitle}
                            onClick={() => setPendingAction({ kind: 'restore', row: r })}>{icons.restore}</button>
                        ) : (
                          <button type="button" className="icon-btn icon-btn-danger" title={v.deleteTitle} aria-label={v.deleteTitle}
                            onClick={() => setPendingAction({ kind: 'delete', row: r })}>{icons.trash}</button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {pageRows.length === 0 && (
                <tr><td colSpan={v.headers.length} style={{ textAlign: 'center', color: 'var(--color-ink-soft)' }}>{v.empty}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination no-print">
          <button type="button" className="secondary" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>{v.prev}</button>
          <span>{v.pageInfo(currentPage, pages, rows.length)}</span>
          <button type="button" className="secondary" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>{v.next}</button>
        </div>
      </div>

      {createOpen && (
        <AddVisitModal
          lookups={lookups}
          currentUser={currentUser}
          saving={saving}
          onSave={saveVisit}
          onClose={() => setCreateOpen(false)}
        />
      )}

      {pendingAction && (
        <Modal
          title={pendingAction.kind === 'delete' ? v.deleteTitle : v.restoreTitle}
          width={360}
          onClose={() => setPendingAction(null)}
        >
          <p style={{ marginTop: 0 }}>
            {pendingAction.kind === 'delete'
              ? v.confirmDelete(pendingAction.row.patient_code)
              : v.confirmRestore(pendingAction.row.patient_code)}
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className={pendingAction.kind === 'delete' ? 'danger' : ''} onClick={runPendingAction}>{v.confirmYes}</button>
            <button type="button" className="secondary" onClick={() => setPendingAction(null)}>{v.confirmNo}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
