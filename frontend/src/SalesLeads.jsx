import React, { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import { useLang } from './i18n.jsx';
import PhoneInput, { isPhoneOk } from './PhoneInput.jsx';

const API_BASE = 'http://localhost:4000/api';
const PAGE_SIZES = [10, 25, 50];
const DASH = '—';
const DECISIONS = ['FollowUp', 'Accepted', 'Cancelled'];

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
  edit: <Icon><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></Icon>,
  view: <Icon><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" /><circle cx="12" cy="12" r="3" /></Icon>,
  check: <Icon><path d="M20 6L9 17l-5-5" /></Icon>
};

function decisionBadge(decision) {
  if (decision === 'Accepted') return 'badge-success';
  if (decision === 'Cancelled') return 'badge-danger';
  if (decision === 'FollowUp') return 'badge-warning';
  return 'badge-neutral';
}

// يمنع تنفيذ خلية تبدأ بـ = + - @ كصيغة عند فتح الملف في Excel
function csvCell(value) {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

const emptyFilters = {
  q: '', name: '', mobile: '', note: '', branch_id: '', gender_id: '', sales_employee_id: '', date_from: '', date_to: ''
};

const emptyForm = {
  branch_id: '', gender_id: '',
  first_name_ar: '', second_name_ar: '', third_name_ar: '', fourth_name_ar: '',
  mobile: '', note: '',
  decision: 'FollowUp', sales_employee_id: '', sales_employee_phone: ''
};

function formFromRecord(r) {
  return {
    branch_id: String(r.branch_id ?? ''),
    gender_id: String(r.gender_id ?? ''),
    first_name_ar: r.first_name_ar || '',
    second_name_ar: r.second_name_ar || '',
    third_name_ar: r.third_name_ar || '',
    fourth_name_ar: r.fourth_name_ar || '',
    mobile: r.mobile || '',
    note: r.note || '',
    decision: r.decision || 'FollowUp',
    sales_employee_id: String(r.sales_employee_id ?? ''),
    sales_employee_phone: r.sales_employee_phone || ''
  };
}

function Req() {
  return <span style={{ color: 'var(--color-danger)' }}>*</span>;
}

function LeadModal({ mode, record, branches, lookups, currentUser, saving, onSave, onClose }) {
  const { t } = useLang();
  const s = t.leads;
  const readOnly = mode === 'view';
  const editing = mode === 'edit';
  const [form, setForm] = useState(record ? formFromRecord(record) : emptyForm);
  const [error, setError] = useState('');

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function pickEmployee(id) {
    const emp = lookups.salesEmployees.find((x) => String(x.id) === id);
    setForm((f) => ({ ...f, sales_employee_id: id, sales_employee_phone: emp && emp.mobile ? emp.mobile : f.sales_employee_phone }));
  }

  function submit() {
    if (!form.branch_id) return setError(s.errBranch);
    if (!form.gender_id) return setError(s.errGender);
    if (!form.first_name_ar.trim()) return setError(s.errFirstName);
    if (!form.mobile || !isPhoneOk(form.mobile, true)) return setError(s.errMobile);
    if (editing && !isPhoneOk(form.sales_employee_phone, false)) return setError(`${s.salesPhone}: ${t.common.phoneInvalid}`);
    setError('');
    onSave(
      editing ? { ...form, last_follow_up_by: currentUser && currentUser.full_name } : {
        branch_id: form.branch_id, gender_id: form.gender_id,
        first_name_ar: form.first_name_ar, second_name_ar: form.second_name_ar,
        third_name_ar: form.third_name_ar, fourth_name_ar: form.fourth_name_ar,
        mobile: form.mobile, note: form.note
      }
    );
  }

  const title = mode === 'add' ? s.modalTitle : mode === 'edit' ? s.editTitle : s.viewTitle;

  return (
    <Modal title={title} width={680} onClose={onClose}>
      <div className="visit-form">
        <label className="visit-field">
          <span>{s.branch} {!readOnly && <Req />}</span>
          <select value={form.branch_id} disabled={readOnly} onChange={(e) => update('branch_id', e.target.value)}>
            <option value="">{s.branchPlaceholder}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
          </select>
        </label>
        <label className="visit-field">
          <span>{s.gender} {!readOnly && <Req />}</span>
          <select value={form.gender_id} disabled={readOnly} onChange={(e) => update('gender_id', e.target.value)}>
            <option value="">{s.genderPlaceholder}</option>
            {lookups.genders.map((g) => <option key={g.id} value={g.id}>{g.name_ar}</option>)}
          </select>
        </label>

        <div className="visit-field visit-full">
          <span>{s.customerName}</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
            {[
              ['first_name_ar', s.nameFirst, true],
              ['second_name_ar', s.nameSecond],
              ['third_name_ar', s.nameThird],
              ['fourth_name_ar', s.nameFourth]
            ].map(([field, label, required]) => (
              <label key={field} className="visit-field">
                <small>{label} {required && !readOnly && <Req />}</small>
                <input value={form[field]} readOnly={readOnly} maxLength={50} onChange={(e) => update(field, e.target.value)} />
              </label>
            ))}
          </div>
        </div>

        <label className="visit-field visit-full">
          <span>{s.mobile} {!readOnly && <Req />}</span>
          <PhoneInput value={form.mobile} readOnly={readOnly} required onChange={(v) => update('mobile', v)} />
          {!readOnly && <small>{s.mobileHint}</small>}
        </label>

        {(editing || readOnly) && (
          <>
            <label className="visit-field">
              <span>{s.decision}</span>
              <select value={form.decision} disabled={readOnly} onChange={(e) => update('decision', e.target.value)}>
                {DECISIONS.map((d) => <option key={d} value={d}>{s.decisions[d]}</option>)}
              </select>
            </label>
            <label className="visit-field">
              <span>{s.salesEmployee}</span>
              <select value={form.sales_employee_id} disabled={readOnly} onChange={(e) => pickEmployee(e.target.value)}>
                <option value="">{s.noEmployee}</option>
                {lookups.salesEmployees.map((x) => <option key={x.id} value={x.id}>{x.name_ar}</option>)}
              </select>
            </label>
            <label className="visit-field">
              <span>{s.salesPhone}</span>
              <PhoneInput value={form.sales_employee_phone} readOnly={readOnly}
                onChange={(v) => update('sales_employee_phone', v)} />
            </label>
            {readOnly && (
              <label className="visit-field">
                <span>{s.lastFollowUpBy}</span>
                <input readOnly value={record.last_follow_up_by || DASH} />
              </label>
            )}
          </>
        )}

        <label className="visit-field visit-full">
          <span>{s.noteOptional}</span>
          <textarea rows={3} maxLength={500} value={form.note} readOnly={readOnly} onChange={(e) => update('note', e.target.value)} />
        </label>
      </div>

      {error && <p style={{ color: 'var(--color-danger)' }}>{error}</p>}

      <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
        {!readOnly && (
          <button type="button" disabled={saving} onClick={submit} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {icons.check}{s.save}
          </button>
        )}
        <button type="button" className="secondary" onClick={onClose}>{readOnly ? s.close : s.cancel}</button>
      </div>
    </Modal>
  );
}

export default function SalesLeadsPage({ currentUser }) {
  const { t } = useLang();
  const s = t.leads;
  const [branches, setBranches] = useState([]);
  const [lookups, setLookups] = useState({ genders: [], salesEmployees: [] });
  const [rows, setRows] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [tab, setTab] = useState('');
  const [draft, setDraft] = useState(emptyFilters);
  const [filters, setFilters] = useState(emptyFilters);
  const [showDeleted, setShowDeleted] = useState(false);
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);

  const [modal, setModal] = useState(null);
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
        setLookups({ genders: data.genders || [], salesEmployees: data.salesEmployees || [] });
      } catch (err) {
        setError(s.loadError(err.message));
      }
    })();
  }, []);

  async function loadRows() {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, val]) => { if (val) params.set(k, val); });
    if (tab) params.set('decision', tab);
    if (showDeleted) params.set('include_deleted', '1');
    try {
      const res = await fetch(`${API_BASE}/sales-leads?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.status);
      setRows(data);
      setError('');
    } catch (err) {
      setRows([]);
      setError(s.loadError(err.message));
    }
  }

  useEffect(() => {
    loadRows();
    setPage(1);
  }, [filters, tab, showDeleted]);

  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pages);
  const pageRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  function setDraftField(field, value) {
    setDraft((d) => ({ ...d, [field]: value }));
  }

  function submitSearch(e) {
    e.preventDefault();
    setFilters({ ...draft, q: draft.q.trim(), name: draft.name.trim(), mobile: draft.mobile.trim(), note: draft.note.trim() });
  }

  function clearFilters() {
    setDraft(emptyFilters);
    setFilters(emptyFilters);
  }

  async function openRecord(mode, row) {
    try {
      const res = await fetch(`${API_BASE}/sales-leads/${row.id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.status);
      setModal({ mode, record: data });
    } catch (err) {
      setError(s.actionError(err.message));
    }
  }

  async function saveLead(body) {
    const isEdit = modal.mode === 'edit';
    setSaving(true);
    try {
      const res = await fetch(isEdit ? `${API_BASE}/sales-leads/${modal.record.id}` : `${API_BASE}/sales-leads`, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.status);
      setMessage(isEdit ? s.updatedMessage : s.savedMessage);
      setError('');
      setModal(null);
      loadRows();
    } catch (err) {
      setError(s.actionError(err.message));
    } finally {
      setSaving(false);
    }
  }

  async function runPendingAction() {
    const { kind, row } = pendingAction;
    setPendingAction(null);
    try {
      const res = await fetch(
        kind === 'delete' ? `${API_BASE}/sales-leads/${row.id}` : `${API_BASE}/sales-leads/${row.id}/restore`,
        { method: kind === 'delete' ? 'DELETE' : 'POST' }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || res.status);
      setMessage('');
      setError('');
      loadRows();
    } catch (err) {
      setError(s.actionError(err.message));
    }
  }

  function exportCsv() {
    const data = rows.map((r) => [
      r.id, r.branch_name, r.full_name, r.mobile, r.gender_name, r.sales_employee_name,
      r.sales_employee_phone, s.decisions[r.decision] || r.decision, r.note, r.last_follow_up_by
    ]);
    const csv = [s.csvHeaders, ...data].map((r) => r.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${s.csvName}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const tabs = [{ key: '', label: s.tabs.all }, ...DECISIONS.map((d) => ({ key: d, label: s.tabs[d] }))];
  const lastCol = s.headers.length - 1;

  return (
    <div className="patients-page">
      <div className="card patients-card">
        <div className="no-print" style={{ display: 'flex', gap: 4, padding: '0 16px', borderBottom: '1px solid var(--color-border)' }}>
          {tabs.map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key || 'all'}
                type="button"
                className="secondary"
                onClick={() => setTab(item.key)}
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
                {item.label}
              </button>
            );
          })}
        </div>

        <form className="filter-bar no-print" onSubmit={submitSearch}>
          <input style={{ width: 200 }} value={draft.q} onChange={(e) => setDraftField('q', e.target.value)} placeholder={s.searchPlaceholder} />
          <input style={{ width: 160 }} value={draft.name} onChange={(e) => setDraftField('name', e.target.value)} placeholder={s.customerName} />
          <input style={{ width: 140 }} value={draft.mobile} onChange={(e) => setDraftField('mobile', e.target.value)} placeholder={s.mobile} />
          <select value={draft.branch_id} onChange={(e) => setDraftField('branch_id', e.target.value)} aria-label={s.allBranches}>
            <option value="">{s.allBranches}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
          </select>
          <select value={draft.gender_id} onChange={(e) => setDraftField('gender_id', e.target.value)} aria-label={s.allGenders}>
            <option value="">{s.allGenders}</option>
            {lookups.genders.map((g) => <option key={g.id} value={g.id}>{g.name_ar}</option>)}
          </select>
          <select value={draft.sales_employee_id} onChange={(e) => setDraftField('sales_employee_id', e.target.value)} aria-label={s.allEmployees}>
            <option value="">{s.allEmployees}</option>
            {lookups.salesEmployees.map((x) => <option key={x.id} value={x.id}>{x.name_ar}</option>)}
          </select>
          <label className="filter-date">
            <span>{s.dateFrom}</span>
            <input type="date" value={draft.date_from} max={draft.date_to || undefined} onChange={(e) => setDraftField('date_from', e.target.value)} />
          </label>
          <label className="filter-date">
            <span>{s.dateTo}</span>
            <input type="date" value={draft.date_to} min={draft.date_from || undefined} onChange={(e) => setDraftField('date_to', e.target.value)} />
          </label>
          <input style={{ width: 160 }} value={draft.note} onChange={(e) => setDraftField('note', e.target.value)} placeholder={s.note} />
          <button type="submit" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>{icons.search}{s.search}</button>
          <button type="button" className="secondary" onClick={clearFilters}>{s.clear}</button>
        </form>

        <div className="action-bar no-print">
          <button type="button" onClick={() => setModal({ mode: 'add', record: null })}>{s.addButton}</button>
          <button type="button" className="secondary" onClick={() => window.print()}>{s.print}</button>
          <button type="button" className="secondary" onClick={exportCsv}>{s.excel}</button>
          <button type="button" className={showDeleted ? 'toggle-on' : 'secondary'} onClick={() => setShowDeleted((x) => !x)}>
            {showDeleted ? s.showActive : s.showDeleted}
          </button>
          <label className="page-size">
            <span>{s.pageSize}</span>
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
                {s.headers.map((h, i) => (
                  <th key={h} className={i === lastCol ? 'no-print' : undefined}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((r) => (
                <tr key={r.id}>
                  <td>{r.id}</td>
                  <td>{r.branch_name}</td>
                  <td>{r.full_name}</td>
                  <td style={{ direction: 'ltr', textAlign: 'start' }}>{r.mobile || DASH}</td>
                  <td>{r.gender_name || DASH}</td>
                  <td>{r.sales_employee_name || DASH}</td>
                  <td>{r.sales_employee_phone || DASH}</td>
                  <td><span className={`badge ${decisionBadge(r.decision)}`}>{s.decisions[r.decision] || r.decision}</span></td>
                  <td style={{ whiteSpace: 'normal', maxWidth: 220 }}>{r.note || DASH}</td>
                  <td>{r.last_follow_up_by || DASH}</td>
                  <td className="no-print">
                    <div className="row-actions">
                      <button type="button" className="icon-btn" title={s.viewTitle} aria-label={s.viewTitle}
                        onClick={() => openRecord('view', r)}>{icons.view}</button>
                      {!showDeleted && (
                        <button type="button" className="icon-btn" title={s.editTitle} aria-label={s.editTitle}
                          onClick={() => openRecord('edit', r)}>{icons.edit}</button>
                      )}
                      {showDeleted ? (
                        <button type="button" className="icon-btn" title={s.restoreTitle} aria-label={s.restoreTitle}
                          onClick={() => setPendingAction({ kind: 'restore', row: r })}>{icons.restore}</button>
                      ) : (
                        <button type="button" className="icon-btn icon-btn-danger" title={s.deleteTitle} aria-label={s.deleteTitle}
                          onClick={() => setPendingAction({ kind: 'delete', row: r })}>{icons.trash}</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {pageRows.length === 0 && (
                <tr><td colSpan={s.headers.length} style={{ textAlign: 'center', color: 'var(--color-ink-soft)' }}>{s.empty}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination no-print">
          <button type="button" className="secondary" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>{s.prev}</button>
          <span>{s.pageInfo(currentPage, pages, rows.length)}</span>
          <button type="button" className="secondary" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>{s.next}</button>
        </div>
      </div>

      {modal && (
        <LeadModal
          mode={modal.mode}
          record={modal.record}
          branches={branches}
          lookups={lookups}
          currentUser={currentUser}
          saving={saving}
          onSave={saveLead}
          onClose={() => setModal(null)}
        />
      )}

      {pendingAction && (
        <Modal
          title={pendingAction.kind === 'delete' ? s.deleteTitle : s.restoreTitle}
          width={360}
          onClose={() => setPendingAction(null)}
        >
          <p style={{ marginTop: 0 }}>
            {pendingAction.kind === 'delete'
              ? s.confirmDelete(pendingAction.row.full_name)
              : s.confirmRestore(pendingAction.row.full_name)}
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className={pendingAction.kind === 'delete' ? 'danger' : ''} onClick={runPendingAction}>{s.confirmYes}</button>
            <button type="button" className="secondary" onClick={() => setPendingAction(null)}>{s.confirmNo}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
