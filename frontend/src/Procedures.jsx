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
  edit: <Icon><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></Icon>,
  power: <Icon><path d="M12 2v10M18.4 6.6a9 9 0 1 1-12.8 0" /></Icon>,
  check: <Icon><path d="M20 6L9 17l-5-5" /></Icon>
};

const emptyForm = {
  code: '',
  name_ar: '',
  name_en: '',
  procedure_type_id: '',
  measurement_unit_id: '',
  default_price: '',
  is_active: true
};

function toForm(rec) {
  return {
    code: rec.code || '',
    name_ar: rec.name_ar || '',
    name_en: rec.name_en || '',
    procedure_type_id: rec.procedure_type_id == null ? '' : String(rec.procedure_type_id),
    measurement_unit_id: rec.measurement_unit_id == null ? '' : String(rec.measurement_unit_id),
    default_price: rec.default_price == null ? '' : String(rec.default_price),
    is_active: Boolean(rec.is_active)
  };
}

function ProcedureModal({ level, lookups, editing, saving, onSave, onClose }) {
  const { t, lang } = useLang();
  const p = t.proc;
  const [form, setForm] = useState(editing ? toForm(editing) : emptyForm);
  const [error, setError] = useState('');
  const label = (x) => (lang === 'en' && x.name_en) || x.name_ar;

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  function submit() {
    if (!form.name_ar.trim()) {
      setError(p.required);
      return;
    }
    if (form.default_price !== '' && (!Number.isFinite(Number(form.default_price)) || Number(form.default_price) < 0)) {
      setError(p.invalidPrice);
      return;
    }
    setError('');
    onSave({
      code: form.code.trim() || null,
      name_ar: form.name_ar.trim(),
      name_en: form.name_en.trim() || null,
      procedure_type_id: form.procedure_type_id || null,
      measurement_unit_id: form.measurement_unit_id || null,
      default_price: form.default_price === '' ? null : Number(form.default_price),
      is_active: form.is_active,
      level
    });
  }

  return (
    <Modal title={editing ? p.editTitle : p.addTitle} width={560} onClose={onClose}>
      <div className="visit-form">
        <label className="visit-field">
          <span>{p.code}</span>
          <input value={form.code} maxLength={30} onChange={(e) => update('code', e.target.value)} />
        </label>
        <label className="visit-field">
          <span>{p.price}</span>
          <input type="number" min="0" step="0.01" value={form.default_price}
            onChange={(e) => update('default_price', e.target.value)} />
        </label>
        <label className="visit-field">
          <span>{p.nameAr} <span style={{ color: 'var(--color-danger)' }}>*</span></span>
          <input value={form.name_ar} maxLength={100} onChange={(e) => update('name_ar', e.target.value)} />
        </label>
        <label className="visit-field">
          <span>{p.nameEn}</span>
          <input value={form.name_en} maxLength={100} dir="ltr" onChange={(e) => update('name_en', e.target.value)} />
        </label>
        <label className="visit-field">
          <span>{p.type}</span>
          <select value={form.procedure_type_id} onChange={(e) => update('procedure_type_id', e.target.value)}>
            <option value="">{p.none}</option>
            {lookups.procedureTypes.map((x) => <option key={x.id} value={x.id}>{label(x)}</option>)}
          </select>
        </label>
        <label className="visit-field">
          <span>{p.unit}</span>
          <select value={form.measurement_unit_id} onChange={(e) => update('measurement_unit_id', e.target.value)}>
            <option value="">{p.none}</option>
            {lookups.measurementUnits.map((x) => <option key={x.id} value={x.id}>{label(x)}</option>)}
          </select>
        </label>
        <label className="visit-field visit-full" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={form.is_active} onChange={(e) => update('is_active', e.target.checked)} style={{ width: 'auto' }} />
          <span>{p.isActive}</span>
        </label>
      </div>

      {error && <p style={{ color: 'var(--color-danger)' }}>{error}</p>}

      <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
        <button type="button" disabled={saving} onClick={submit} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {icons.check}{p.save}
        </button>
        <button type="button" className="secondary" onClick={onClose}>{p.cancel}</button>
      </div>
    </Modal>
  );
}

export default function ProceduresPage({ level }) {
  const { t, lang } = useLang();
  const p = t.proc;
  const [lookups, setLookups] = useState({ procedureTypes: [], measurementUnits: [] });
  const [rows, setRows] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [typeId, setTypeId] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [query, setQuery] = useState('');
  const [showDeleted, setShowDeleted] = useState(false);
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);

  const [modal, setModal] = useState(null); // { editing: row | null }
  const [saving, setSaving] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);

  const nameOf = (r) => (lang === 'en' && r.name_en) || r.name_ar;
  const typeOf = (r) => (lang === 'en' && r.type_name_en) || r.type_name_ar;
  const unitOf = (r) => (lang === 'en' && r.unit_name_en) || r.unit_name_ar;

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/procedure-lookups`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || res.status);
        setLookups(data);
      } catch (err) {
        setError(p.loadError(err.message));
      }
    })();
  }, []);

  async function loadRows() {
    const params = new URLSearchParams();
    params.set('level', level);
    if (typeId) params.set('procedure_type_id', typeId);
    if (activeFilter) params.set('is_active', activeFilter);
    if (query) params.set('q', query);
    if (showDeleted) params.set('include_deleted', '1');
    try {
      const res = await fetch(`${API_BASE}/procedures?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.status);
      setRows(data);
      setError('');
    } catch (err) {
      setRows([]);
      setError(p.loadError(err.message));
    }
  }

  // نفس المكوّن يخدم المستويين، لذا نعيد التحميل وتصفير الفلاتر عند تغيّر level
  useEffect(() => {
    setTypeId('');
    setActiveFilter('');
    setSearchDraft('');
    setQuery('');
    setShowDeleted(false);
    setMessage('');
  }, [level]);

  useEffect(() => {
    loadRows();
    setPage(1);
  }, [level, typeId, activeFilter, query, showDeleted]);

  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pages);
  const pageRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  async function call(url, method, body) {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.status);
    return data;
  }

  async function saveProcedure(payload) {
    setSaving(true);
    try {
      const editing = modal.editing;
      await call(editing ? `${API_BASE}/procedures/${editing.id}` : `${API_BASE}/procedures`, editing ? 'PUT' : 'POST', payload);
      setMessage(p.saved);
      setError('');
      setModal(null);
      loadRows();
    } catch (err) {
      setError(p.actionError(err.message));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(row) {
    try {
      await call(`${API_BASE}/procedures/${row.id}/toggle-active`, 'POST');
      setMessage('');
      setError('');
      loadRows();
    } catch (err) {
      setError(p.actionError(err.message));
    }
  }

  async function runPendingAction() {
    const { kind, row } = pendingAction;
    setPendingAction(null);
    try {
      await call(
        kind === 'delete' ? `${API_BASE}/procedures/${row.id}` : `${API_BASE}/procedures/${row.id}/restore`,
        kind === 'delete' ? 'DELETE' : 'POST'
      );
      setMessage('');
      setError('');
      loadRows();
    } catch (err) {
      setError(p.actionError(err.message));
    }
  }

  function submitSearch(e) {
    e.preventDefault();
    setQuery(searchDraft.trim());
  }

  const lastCol = p.headers.length - 1;

  return (
    <div className="patients-page">
      <div className="card patients-card">
        <div className="filter-bar no-print">
          <select value={typeId} onChange={(e) => setTypeId(e.target.value)} aria-label={p.allTypes}>
            <option value="">{p.allTypes}</option>
            {lookups.procedureTypes.map((x) => (
              <option key={x.id} value={x.id}>{(lang === 'en' && x.name_en) || x.name_ar}</option>
            ))}
          </select>
          <select value={activeFilter} onChange={(e) => setActiveFilter(e.target.value)} aria-label={p.allStatuses}>
            <option value="">{p.allStatuses}</option>
            <option value="1">{p.active}</option>
            <option value="0">{p.inactive}</option>
          </select>
          <form className="filter-search" onSubmit={submitSearch}>
            <input value={searchDraft} onChange={(e) => setSearchDraft(e.target.value)} placeholder={p.searchPlaceholder} />
            <button type="submit" aria-label={p.search} title={p.search}>{icons.search}</button>
          </form>
        </div>

        <div className="action-bar no-print">
          <button type="button" onClick={() => setModal({ editing: null })}>{p.addButton}</button>
          <button type="button" className={showDeleted ? 'toggle-on' : 'secondary'} onClick={() => setShowDeleted((x) => !x)}>
            {showDeleted ? p.showActive : p.showDeleted}
          </button>
          <label className="page-size">
            <span>{p.pageSize}</span>
            <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
              {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        </div>

        {message && <p className="no-print" style={{ color: 'var(--color-success)', margin: '0 16px 12px' }}>{message}</p>}
        {error && <p className="no-print" style={{ color: 'var(--color-danger)', margin: '0 16px 12px' }}>{error}</p>}

        <div className="table-scroll">
          <table className="patients-table">
            <thead>
              <tr>
                {p.headers.map((h, i) => (
                  <th key={h} className={i === lastCol ? 'no-print' : undefined}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((r, i) => (
                <tr key={r.id}>
                  <td>{(currentPage - 1) * pageSize + i + 1}</td>
                  <td>{r.code ? <span className="code-badge">{r.code}</span> : DASH}</td>
                  <td>{nameOf(r)}</td>
                  <td>{typeOf(r) || DASH}</td>
                  <td>{unitOf(r) || DASH}</td>
                  <td>{r.default_price == null ? DASH : Number(r.default_price).toFixed(2)}</td>
                  <td>
                    <span className={`badge ${r.is_active ? 'badge-success' : 'badge-neutral'}`}>
                      {r.is_active ? p.active : p.inactive}
                    </span>
                  </td>
                  <td className="no-print">
                    <div className="row-actions">
                      {showDeleted ? (
                        <button type="button" className="icon-btn" title={p.restoreTitle} aria-label={p.restoreTitle}
                          onClick={() => setPendingAction({ kind: 'restore', row: r })}>{icons.restore}</button>
                      ) : (
                        <>
                          <button type="button" className="icon-btn" title={p.editAction} aria-label={p.editAction}
                            onClick={() => setModal({ editing: r })}>{icons.edit}</button>
                          <button type="button" className="icon-btn"
                            title={r.is_active ? p.deactivate : p.activate} aria-label={r.is_active ? p.deactivate : p.activate}
                            onClick={() => toggleActive(r)}>{icons.power}</button>
                          <button type="button" className="icon-btn icon-btn-danger" title={p.deleteTitle} aria-label={p.deleteTitle}
                            onClick={() => setPendingAction({ kind: 'delete', row: r })}>{icons.trash}</button>
                        </>
                      )}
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
          <span>{p.pageInfo(currentPage, pages, rows.length)}</span>
          <button type="button" className="secondary" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>{p.next}</button>
        </div>
      </div>

      {modal && (
        <ProcedureModal
          key={modal.editing ? `edit-${modal.editing.id}` : 'new'}
          level={level}
          lookups={lookups}
          editing={modal.editing}
          saving={saving}
          onSave={saveProcedure}
          onClose={() => setModal(null)}
        />
      )}

      {pendingAction && (
        <Modal
          title={pendingAction.kind === 'delete' ? p.deleteTitle : p.restoreTitle}
          width={360}
          onClose={() => setPendingAction(null)}
        >
          <p style={{ marginTop: 0 }}>
            {pendingAction.kind === 'delete'
              ? p.confirmDelete(nameOf(pendingAction.row))
              : p.confirmRestore(nameOf(pendingAction.row))}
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
