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
  refresh: <Icon><path d="M21 12a9 9 0 1 1-3-6.7M21 4v5h-5" /></Icon>
};

function queueBadge(code) {
  return code === 'Called' ? 'badge-success' : 'badge-warning';
}

// وقت دخول المريض لقائمة الانتظار (HH:MM) من نص ISO المحلي
function timeOf(local) {
  return local ? String(local).slice(11, 16) : DASH;
}

export default function ClinicPage({ onOpenConsultation }) {
  const { t } = useLang();
  const c = t.clinic;
  const [branches, setBranches] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [rows, setRows] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [branchId, setBranchId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [query, setQuery] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState(null);
  const [viewRow, setViewRow] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [branchesRes, lookupsRes] = await Promise.all([
          fetch(`${API_BASE}/branches`),
          fetch(`${API_BASE}/extra-lookups`)
        ]);
        setBranches(await branchesRes.json());
        const data = await lookupsRes.json();
        setDoctors(data.doctors || []);
      } catch (err) {
        setError(c.loadError(err.message));
      }
    })();
  }, []);

  async function loadRows() {
    const params = new URLSearchParams();
    params.set('scope', 'today');
    // InVisit تبقى ظاهرة ليتمكن الطبيب من العودة إلى الاستشارة المفتوحة
    params.set('queue_codes', 'Waiting,Called,InVisit');
    if (branchId) params.set('branch_id', branchId);
    if (doctorId) params.set('doctor_id', doctorId);
    if (query) params.set('q', query);
    try {
      const res = await fetch(`${API_BASE}/visits?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.status);
      // الأقدم دخولاً أولاً
      data.sort((a, b) => String(a.entered_local).localeCompare(String(b.entered_local)) || a.queue_no - b.queue_no);
      setRows(data);
      setError('');
    } catch (err) {
      setRows([]);
      setError(c.loadError(err.message));
    }
  }

  useEffect(() => {
    loadRows();
    setPage(1);
  }, [branchId, doctorId, query]);

  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pages);
  const pageRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  async function setQueueStatus(row, code) {
    setBusyId(row.id);
    try {
      const res = await fetch(`${API_BASE}/visits/${row.id}/queue-status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || res.status);
      setError('');
      return true;
    } catch (err) {
      setError(c.actionError(err.message));
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function callPatient(row) {
    if (await setQueueStatus(row, 'Called')) {
      setMessage(c.calledMessage(row.queue_no));
      loadRows();
    }
  }

  async function startVisit(row) {
    // الزيارة التي بدأت فعلاً لا تحتاج تغيير حالة؛ فقط نعيد فتح الاستشارة
    if (row.queue_code === 'InVisit' || (await setQueueStatus(row, 'InVisit'))) {
      onOpenConsultation(row.id);
    }
  }

  function submitSearch(e) {
    e.preventDefault();
    setQuery(searchDraft.trim());
  }

  return (
    <div className="patients-page">
      <div className="card patients-card">
        <div className="filter-bar no-print">
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)} aria-label={c.allBranches}>
            <option value="">{c.allBranches}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
          </select>
          <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} aria-label={c.allDoctors}>
            <option value="">{c.allDoctors}</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.display_name_ar}</option>)}
          </select>
          <form className="filter-search" onSubmit={submitSearch}>
            <input value={searchDraft} onChange={(e) => setSearchDraft(e.target.value)} placeholder={c.searchPlaceholder} />
            <button type="submit" aria-label={c.search} title={c.search}>{icons.search}</button>
          </form>
        </div>

        <div className="action-bar no-print">
          <button type="button" className="secondary" onClick={loadRows}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {icons.refresh}{c.refresh}
          </button>
          <label className="page-size">
            <span>{c.pageSize}</span>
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
              <tr>{c.headers.map((h) => <th key={h}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {pageRows.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.queue_no}</strong></td>
                  <td>
                    <span>{r.patient_name}</span>{' '}
                    <span className="code-badge">{r.patient_code}</span>
                  </td>
                  <td>{r.patient_branch_name}</td>
                  <td>{r.visit_type_name}</td>
                  <td>{r.doctor_name}</td>
                  <td>{DASH}</td>
                  <td>{timeOf(r.entered_local)}</td>
                  <td><span className={`badge ${queueBadge(r.queue_code)}`}>{r.queue_status_name}</span></td>
                  <td>
                    <div className="row-actions">
                      {r.queue_code === 'Waiting' && (
                        <button type="button" disabled={busyId === r.id} onClick={() => callPatient(r)}>{c.call}</button>
                      )}
                      <button type="button" className={r.queue_code === 'Called' ? '' : 'secondary'}
                        disabled={busyId === r.id} onClick={() => startVisit(r)}>{r.queue_code === 'InVisit' ? c.resume : c.start}</button>
                      <button type="button" className="secondary" onClick={() => setViewRow(r)}>{c.view}</button>
                    </div>
                  </td>
                </tr>
              ))}
              {pageRows.length === 0 && (
                <tr><td colSpan={c.headers.length} style={{ textAlign: 'center', color: 'var(--color-ink-soft)' }}>{c.empty}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination no-print">
          <button type="button" className="secondary" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>{c.prev}</button>
          <span>{c.pageInfo(currentPage, pages, rows.length)}</span>
          <button type="button" className="secondary" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>{c.next}</button>
        </div>
      </div>

      {viewRow && (
        <Modal title={c.viewTitle} width={460} onClose={() => setViewRow(null)}>
          <div className="file-grid">
            {[
              [c.headers[0], viewRow.queue_no],
              [c.headers[1], `${viewRow.patient_name} (${viewRow.patient_code})`],
              [c.headers[2], viewRow.patient_branch_name],
              [c.headers[3], viewRow.visit_type_name],
              [c.headers[4], viewRow.doctor_name],
              [c.visitDate, String(viewRow.visit_date).slice(0, 10)],
              [c.headers[6], timeOf(viewRow.entered_local)],
              [c.headers[7], viewRow.queue_status_name]
            ].map(([label, value]) => (
              <div key={label} className="file-row">
                <span>{label}</span>
                <strong>{value || DASH}</strong>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 14 }}>
            <button type="button" className="secondary" onClick={() => setViewRow(null)}>{c.close}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
