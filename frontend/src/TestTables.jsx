import React, { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import { useLang } from './i18n.jsx';
import PhoneInput, { isPhoneOk } from './PhoneInput.jsx';

const API_BASE = 'http://localhost:4000/api';

export default function TablePage({ resource }) {
  const [branches, setBranches] = useState([]);
  const [extra, setExtra] = useState({ specialties: [], leadSources: [], doctors: [], patients: [] });
  const [rows, setRows] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const { t } = useLang();
  const tt = t.tables;

  async function loadStatic() {
    const [b, e] = await Promise.all([
      fetch(`${API_BASE}/branches`).then((r) => r.json()),
      fetch(`${API_BASE}/extra-lookups`).then((r) => r.json())
    ]);
    setBranches(b);
    setExtra(e);
  }

  async function loadRows() {
    const res = await fetch(`${API_BASE}/${resource}`);
    setRows(await res.json());
  }

  useEffect(() => {
    loadStatic();
  }, []);

  useEffect(() => {
    setError('');
    setMessage('');
    loadRows();
  }, [resource]);

  async function submit(body) {
    setError('');
    setMessage('');
    try {
      const res = await fetch(`${API_BASE}/${resource}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || tt.genericError);
        return false;
      }
      setMessage(tt.saveSuccess);
      loadRows();
      loadStatic();
      return true;
    } catch (err) {
      setError(tt.connectionError(err.message));
      return false;
    }
  }

  return (
    <div>
      {error && <p style={{ color: 'var(--color-danger)' }}>{error}</p>}
      {message && <p style={{ color: 'var(--color-success)' }}>{message}</p>}

      {resource === 'employees' && <EmployeesTab branches={branches} rows={rows} onSubmit={submit} />}
      {resource === 'doctors' && <DoctorsTab specialties={extra.specialties} rows={rows} onSubmit={submit} />}
      {resource === 'blacklist' && <BlacklistTab rows={rows} onSubmit={submit} />}
      {resource === 'sales-leads' && (
        <SalesLeadsTab branches={branches} leadSources={extra.leadSources} rows={rows} onSubmit={submit} />
      )}
    </div>
  );
}

function ListWithModal({ addLabel, modalTitle, headers, rows, open, setOpen, children }) {
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'flex-start', marginBottom: 16 }}>
        <button type="button" onClick={() => setOpen(true)}>
          {addLabel}
        </button>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <table>
          <thead>
            <tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr>
          </thead>
          <tbody>{rows}</tbody>
        </table>
      </div>

      {open && (
        <Modal title={modalTitle} onClose={() => setOpen(false)}>
          {children}
        </Modal>
      )}
    </div>
  );
}

function EmployeesTab({ branches, rows, onSubmit }) {
  const { t } = useLang();
  const c = t.tables.employees;
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ branch_id: '', username: '', full_name: '', job_title_ar: '', mobile: '', is_sales: false, password: '' });

  async function save() {
    if (!isPhoneOk(f.mobile, false)) return;
    const ok = await onSubmit(f);
    if (ok) {
      setOpen(false);
      setF({ branch_id: '', username: '', full_name: '', job_title_ar: '', mobile: '', is_sales: false, password: '' });
    }
  }

  return (
    <ListWithModal
      addLabel={c.addButton}
      modalTitle={c.modalTitle}
      headers={c.headers}
      rows={rows.map((r) => (
        <tr key={r.id}><td>{r.name_ar}</td><td>{r.job_title_ar || t.common.none}</td><td>{r.mobile || t.common.none}</td><td>{r.branch_name}</td><td>{r.username}</td></tr>
      ))}
      open={open}
      setOpen={setOpen}
    >
      <div style={{ display: 'grid', gap: 10 }}>
        <select value={f.branch_id} onChange={(e) => setF({ ...f, branch_id: e.target.value })}>
          <option value="">{c.branchPlaceholder}</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
        </select>
        <input placeholder={c.username} value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />
        <input placeholder={c.fullName} value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} />
        <input type="password" placeholder={c.password} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        <input placeholder={c.jobTitle} value={f.job_title_ar} onChange={(e) => setF({ ...f, job_title_ar: e.target.value })} />
        <PhoneInput value={f.mobile} onChange={(v) => setF({ ...f, mobile: v })} />
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
          <input type="checkbox" checked={f.is_sales} onChange={(e) => setF({ ...f, is_sales: e.target.checked })} style={{ width: 'auto' }} /> {c.isSales}
        </label>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="secondary" onClick={() => setOpen(false)}>{t.tables.cancel}</button>
          <button type="button" onClick={save}>{t.tables.save}</button>
        </div>
      </div>
    </ListWithModal>
  );
}

function DoctorsTab({ specialties, rows, onSubmit }) {
  const { t } = useLang();
  const c = t.tables.doctors;
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ display_name_ar: '', specialty_id: '' });

  async function save() {
    const ok = await onSubmit(f);
    if (ok) {
      setOpen(false);
      setF({ display_name_ar: '', specialty_id: '' });
    }
  }

  return (
    <ListWithModal
      addLabel={c.addButton}
      modalTitle={c.modalTitle}
      headers={c.headers}
      rows={rows.map((r) => <tr key={r.id}><td>{r.display_name_ar}</td><td>{r.specialty_name || t.common.none}</td></tr>)}
      open={open}
      setOpen={setOpen}
    >
      <div style={{ display: 'grid', gap: 10 }}>
        <input placeholder={c.name} value={f.display_name_ar} onChange={(e) => setF({ ...f, display_name_ar: e.target.value })} />
        <select value={f.specialty_id} onChange={(e) => setF({ ...f, specialty_id: e.target.value })}>
          <option value="">{c.specialtyPlaceholder}</option>
          {specialties.map((s) => <option key={s.id} value={s.id}>{s.name_ar}</option>)}
        </select>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="secondary" onClick={() => setOpen(false)}>{t.tables.cancel}</button>
          <button type="button" onClick={save}>{t.tables.save}</button>
        </div>
      </div>
    </ListWithModal>
  );
}

function BlacklistTab({ rows, onSubmit }) {
  const { t } = useLang();
  const c = t.tables.blacklist;
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ national_id: '', full_name_ar: '', reason: '' });

  async function save() {
    const ok = await onSubmit(f);
    if (ok) {
      setOpen(false);
      setF({ national_id: '', full_name_ar: '', reason: '' });
    }
  }

  return (
    <ListWithModal
      addLabel={c.addButton}
      modalTitle={c.modalTitle}
      headers={c.headers}
      rows={rows.map((r) => <tr key={r.id}><td>{r.national_id || t.common.none}</td><td>{r.full_name_ar || t.common.none}</td><td>{r.reason}</td></tr>)}
      open={open}
      setOpen={setOpen}
    >
      <div style={{ display: 'grid', gap: 10 }}>
        <input placeholder={c.nationalId} value={f.national_id} onChange={(e) => setF({ ...f, national_id: e.target.value })} />
        <input placeholder={c.name} value={f.full_name_ar} onChange={(e) => setF({ ...f, full_name_ar: e.target.value })} />
        <input placeholder={c.reason} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="secondary" onClick={() => setOpen(false)}>{t.tables.cancel}</button>
          <button type="button" onClick={save}>{t.tables.save}</button>
        </div>
      </div>
    </ListWithModal>
  );
}

function SalesLeadsTab({ branches, leadSources, rows, onSubmit }) {
  const { t } = useLang();
  const c = t.tables['sales-leads'];
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ branch_id: '', first_name_ar: '', mobile: '', lead_source_id: '' });

  async function save() {
    if (!isPhoneOk(f.mobile, true)) return;
    const ok = await onSubmit(f);
    if (ok) {
      setOpen(false);
      setF({ branch_id: '', first_name_ar: '', mobile: '', lead_source_id: '' });
    }
  }

  return (
    <ListWithModal
      addLabel={c.addButton}
      modalTitle={c.modalTitle}
      headers={c.headers}
      rows={rows.map((r) => <tr key={r.id}><td>{r.first_name_ar}</td><td>{r.mobile || t.common.none}</td><td>{r.branch_name}</td><td>{r.source_name || t.common.none}</td></tr>)}
      open={open}
      setOpen={setOpen}
    >
      <div style={{ display: 'grid', gap: 10 }}>
        <select value={f.branch_id} onChange={(e) => setF({ ...f, branch_id: e.target.value })}>
          <option value="">{c.branchPlaceholder}</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
        </select>
        <input placeholder={c.firstName} value={f.first_name_ar} onChange={(e) => setF({ ...f, first_name_ar: e.target.value })} />
        <PhoneInput value={f.mobile} required onChange={(v) => setF({ ...f, mobile: v })} />
        <select value={f.lead_source_id} onChange={(e) => setF({ ...f, lead_source_id: e.target.value })}>
          <option value="">{c.leadSourcePlaceholder}</option>
          {leadSources.map((s) => <option key={s.id} value={s.id}>{s.name_ar}</option>)}
        </select>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="secondary" onClick={() => setOpen(false)}>{t.tables.cancel}</button>
          <button type="button" onClick={save}>{t.tables.save}</button>
        </div>
      </div>
    </ListWithModal>
  );
}
