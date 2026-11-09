import React, { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import PhoneInput, { isPhoneOk } from './PhoneInput.jsx';
import { useLang } from './i18n.jsx';

const API_BASE = 'http://localhost:4000/api';
const PAGE_SIZES = [10, 25, 50];
const DASH = '—';
const PERIODS = [5, 10, 15, 20, 25, 30];

const fmt = (n) => (n == null || n === '' || Number.isNaN(Number(n)) ? DASH : Number(n).toFixed(3));
const toFils = (n) => Math.round(Number(n || 0) * 1000);

// نفس منطق الباك إند: المقدم + مجموع الأقساط = المبلغ النهائي (الباقي على القسط الأخير)
function computeDeal(total, f) {
  const out = { error: '', finalFils: 0, each: 0, last: 0, schedule: [] };
  if (total == null) return out;
  const totalFils = toFils(total);
  const discountFils = toFils(f.discount);
  out.totalFils = totalFils;
  out.discountFils = discountFils;
  out.finalFils = Math.max(0, totalFils - discountFils);
  if (discountFils < 0 || discountFils > totalFils) { out.error = 'discount'; return out; }
  if (f.payment_type !== 'installments') return out;
  const downFils = toFils(f.down_payment);
  if (downFils < 0 || downFils >= out.finalFils) { out.error = 'down'; return out; }
  const count = Number(f.installments_count);
  if (!Number.isInteger(count) || count < 1 || count > 120) { out.error = 'count'; return out; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.first_due_date || '')) { out.error = 'first'; return out; }
  const remaining = out.finalFils - downFils;
  out.each = Math.round(remaining / count);
  out.last = remaining - out.each * (count - 1);
  if (out.last <= 0) { out.error = 'count'; return out; }
  const base = Date.parse(f.first_due_date + 'T00:00:00Z');
  const period = Number(f.period_days);
  for (let seq = 1; seq <= count; seq++) {
    out.schedule.push({
      seq_no: seq,
      due_date: new Date(base + (seq - 1) * period * 86400000).toISOString().slice(0, 10),
      amount: (seq === count ? out.last : out.each) / 1000
    });
  }
  return out;
}

function formFromCase(c) {
  const d = c.deal;
  return {
    plan_code: c.chosen_plan_code || (d && d.plan_code) || '',
    discount: d ? String(Number(d.discount)) : '0',
    payment_type: d ? d.payment_type : 'cash',
    down_payment: d ? String(Number(d.down_payment)) : '0',
    installments_count: d && d.installments_count ? String(d.installments_count) : '12',
    period_days: d && d.period_days ? String(d.period_days) : '30',
    first_due_date: (d && d.first_due_date) || ''
  };
}

function sameDealForm(a, b) {
  const keys = ['plan_code', 'discount', 'payment_type'];
  if (keys.some((k) => String(a[k]) !== String(b[k]))) return false;
  if (a.payment_type === 'installments') {
    return ['down_payment', 'installments_count', 'period_days', 'first_due_date'].every((k) => String(a[k]) === String(b[k]));
  }
  return true;
}

function CaseModal({ caseId, currentUser, onClose, onChanged }) {
  const { t } = useLang();
  const s = t.sales;
  const [c, setC] = useState(null);
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [g, setG] = useState({ name_ar: '', national_id: '', phone: '' });

  function apply(data) {
    setC(data);
    const f = formFromCase(data);
    setForm(f);
    setSaved(data.deal ? f : null);
  }

  async function load() {
    try {
      const res = await fetch(`${API_BASE}/sales-cases/${caseId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.status);
      apply(data);
      setError('');
    } catch (err) {
      setError(s.loadError(err.message));
    }
  }

  useEffect(() => { load(); }, [caseId]);

  async function call(url, method, body) {
    const payload = method === 'GET' ? undefined : { ...(body || {}), acted_by: currentUser && currentUser.full_name };
    const res = await fetch(`${API_BASE}${url}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: payload ? JSON.stringify(payload) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.status);
    return data;
  }

  if (!c || !form) {
    return (
      <Modal title={s.detailTitle} width={920} onClose={onClose}>
        {error ? <p style={{ color: 'var(--color-danger)' }}>{error}</p> : <p>…</p>}
      </Modal>
    );
  }

  const total = form.plan_code ? c.plans[form.plan_code] : null;
  const calc = computeDeal(total, form);
  const dirty = !saved || !sameDealForm(form, saved);
  const inSales = c.stage_code === 'Sales';
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const dealErr = !form.plan_code || !(total > 0)
    ? s.reqPlan
    : calc.error === 'discount' ? s.errDiscount
      : calc.error === 'down' ? s.errDown
        : calc.error === 'count' ? s.errCount
          : calc.error === 'first' ? s.errFirstDue : '';

  const savedInstallments = c.deal && c.deal.payment_type === 'installments';
  const missing = [];
  if (!c.chosen_plan_code) missing.push(s.reqPlan);
  if (!c.deal || dirty) missing.push(s.reqDeal);
  if (!c.ids_verified) missing.push(s.reqIds);
  if (savedInstallments && !c.down_payment_received) missing.push(s.reqDown);
  const canSend = inSales && missing.length === 0 && !busy;

  async function saveDeal() {
    if (dealErr) return setError(dealErr);
    setBusy(true);
    try {
      const body = {
        plan_code: form.plan_code,
        discount: Number(form.discount || 0),
        payment_type: form.payment_type,
        down_payment: form.payment_type === 'installments' ? Number(form.down_payment || 0) : 0,
        installments_count: form.payment_type === 'installments' ? Number(form.installments_count) : 0,
        period_days: Number(form.period_days),
        first_due_date: form.payment_type === 'installments' ? form.first_due_date : null
      };
      const data = await call(`/sales-cases/${c.id}/deal`, 'PUT', body);
      apply(data);
      setError('');
      setMessage(s.dealSaved);
      onChanged();
    } catch (err) {
      setMessage('');
      setError(s.actionError(err.message));
    } finally {
      setBusy(false);
    }
  }

  async function toggleChecklist(key, value) {
    const next = { ids_verified: !!c.ids_verified, down_payment_received: !!c.down_payment_received, [key]: value };
    setC((x) => ({ ...x, ...next }));
    try {
      await call(`/sales-cases/${c.id}/checklist`, 'PUT', next);
      setError('');
    } catch (err) {
      setC((x) => ({ ...x, [key]: !value }));
      setError(s.actionError(err.message));
    }
  }

  async function addGuarantor(e) {
    e.preventDefault();
    if (!g.name_ar.trim()) return setError(s.errGuarantorName);
    if (!isPhoneOk(g.phone, false)) return setError(`${s.gPhone}: ${t.common.phoneInvalid}`);
    try {
      await call(`/sales-cases/${c.id}/guarantors`, 'POST', g);
      setG({ name_ar: '', national_id: '', phone: '' });
      const data = await call(`/sales-cases/${c.id}`, 'GET');
      setC((x) => ({ ...x, guarantors: data.guarantors }));
      setError('');
    } catch (err) {
      setError(s.actionError(err.message));
    }
  }

  async function removeGuarantor(id) {
    try {
      await call(`/case-guarantors/${id}`, 'DELETE');
      setC((x) => ({ ...x, guarantors: x.guarantors.filter((r) => r.id !== id) }));
      setError('');
    } catch (err) {
      setError(s.actionError(err.message));
    }
  }

  async function sendToLegal() {
    setBusy(true);
    try {
      await call(`/sales-cases/${c.id}/send-to-legal`, 'POST');
      onChanged(s.sentLegal);
      onClose();
    } catch (err) {
      setError(s.actionError(err.message));
    } finally {
      setBusy(false);
    }
  }

  const sectionStyle = { border: '1px solid var(--color-border)', borderRadius: 'var(--radius)', padding: 14, display: 'grid', gap: 12 };
  const h3 = { fontSize: 15, margin: 0 };

  return (
    <Modal title={`${s.detailTitle} — ${c.case_code || c.patient_code}`} width={920} onClose={onClose} className="print-file-modal">
      <div className="print-file" style={{ display: 'grid', gap: 16 }}>
        <div className="visit-form">
          <label className="visit-field"><span>{s.patient}</span><input readOnly value={`${c.patient_code} — ${c.patient_name}`} /></label>
          <label className="visit-field"><span>{s.nationalId}</span><input readOnly value={c.patient_national_id || DASH} /></label>
          <label className="visit-field"><span>{s.consultationNo}</span><input readOnly value={c.consultation_no} /></label>
          <label className="visit-field"><span>{s.doctor}</span><input readOnly value={c.doctor_name} /></label>
        </div>

        <section style={sectionStyle}>
          <h3 style={h3}>{s.chosenPlan}</h3>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {['A', 'B'].map((code) => {
              const planTotal = c.plans[code];
              const usable = planTotal != null && planTotal > 0;
              const active = form.plan_code === code;
              return (
                <button
                  key={code}
                  type="button"
                  className={active ? '' : 'secondary'}
                  disabled={!usable || !inSales}
                  onClick={() => set('plan_code', code)}
                  style={{ display: 'grid', gap: 2, minWidth: 180, textAlign: 'start' }}
                  aria-pressed={active}
                >
                  <strong>{s.planName(code)}</strong>
                  <span>{usable ? `${fmt(planTotal)} ${s.currency}` : s.noPlan}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section style={sectionStyle}>
          <h3 style={h3}>{s.dealSection}</h3>
          <div className="visit-form">
            <label className="visit-field">
              <span>{s.totalBefore}</span>
              <input readOnly value={total == null ? DASH : fmt(total)} />
            </label>
            <label className="visit-field">
              <span>{s.discount}</span>
              <input type="number" min="0" step="0.001" value={form.discount} disabled={!inSales}
                onChange={(e) => set('discount', e.target.value)} />
            </label>
            <label className="visit-field">
              <span>{s.paymentType}</span>
              <select value={form.payment_type} disabled={!inSales} onChange={(e) => set('payment_type', e.target.value)}>
                <option value="cash">{s.cash}</option>
                <option value="installments">{s.installments}</option>
              </select>
            </label>
            <label className="visit-field">
              <span>{s.finalAmount}</span>
              <input readOnly value={total == null ? DASH : fmt(calc.finalFils / 1000)} style={{ fontWeight: 700 }} />
            </label>

            {form.payment_type === 'installments' && (
              <>
                <label className="visit-field">
                  <span>{s.downPayment}</span>
                  <input type="number" min="0" step="0.001" value={form.down_payment} disabled={!inSales}
                    onChange={(e) => set('down_payment', e.target.value)} />
                </label>
                <label className="visit-field">
                  <span>{s.installmentsCount}</span>
                  <input type="number" min="1" max="120" step="1" value={form.installments_count} disabled={!inSales}
                    onChange={(e) => set('installments_count', e.target.value)} />
                </label>
                <label className="visit-field">
                  <span>{s.periodDays}</span>
                  <select value={form.period_days} disabled={!inSales} onChange={(e) => set('period_days', e.target.value)}>
                    {PERIODS.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
                <label className="visit-field">
                  <span>{s.firstDueDate}</span>
                  <input type="date" value={form.first_due_date} disabled={!inSales}
                    onChange={(e) => set('first_due_date', e.target.value)} />
                </label>
                <label className="visit-field">
                  <span>{s.installmentValue}</span>
                  <input readOnly value={calc.schedule.length ? fmt(calc.each / 1000) : DASH} />
                  {calc.schedule.length > 0 && calc.last !== calc.each && (
                    <small>{s.lastInstallment}: {fmt(calc.last / 1000)}</small>
                  )}
                </label>
              </>
            )}
          </div>

          {form.payment_type === 'installments' && calc.schedule.length > 0 && (
            <div>
              <strong style={{ fontSize: 14 }}>{s.schedule}</strong>
              <div className="table-scroll" style={{ maxHeight: 220, overflowY: 'auto', marginTop: 6 }}>
                <table className="patients-table">
                  <thead><tr><th>{s.seq}</th><th>{s.dueDate}</th><th>{s.amount}</th></tr></thead>
                  <tbody>
                    {calc.schedule.map((r) => (
                      <tr key={r.seq_no}><td>{r.seq_no}</td><td>{r.due_date}</td><td>{fmt(r.amount)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <button type="button" onClick={saveDeal} disabled={!inSales || busy || !!dealErr}>{s.saveDeal}</button>
            {dirty && c.deal && <small style={{ color: 'var(--color-warning)' }}>{s.unsaved}</small>}
            {dealErr && dirty && <small style={{ color: 'var(--color-danger)' }}>{dealErr}</small>}
          </div>
        </section>

        <section style={sectionStyle}>
          <h3 style={h3}>{s.guarantors}</h3>
          {c.guarantors.length === 0 && <small style={{ color: 'var(--color-ink-soft)' }}>{s.noGuarantors}</small>}
          {c.guarantors.length > 0 && (
            <div className="table-scroll">
              <table className="patients-table">
                <thead><tr><th>{s.gName}</th><th>{s.gNationalId}</th><th>{s.gPhone}</th><th /></tr></thead>
                <tbody>
                  {c.guarantors.map((r) => (
                    <tr key={r.id}>
                      <td>{r.name_ar}</td>
                      <td>{r.national_id || DASH}</td>
                      <td style={{ direction: 'ltr', textAlign: 'start' }}>{r.phone || DASH}</td>
                      <td>
                        {inSales && (
                          <button type="button" className="secondary" onClick={() => removeGuarantor(r.id)}>{s.remove}</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {inSales && (
            <form className="visit-form" onSubmit={addGuarantor}>
              <label className="visit-field">
                <span>{s.gName}</span>
                <input value={g.name_ar} maxLength={150} onChange={(e) => setG({ ...g, name_ar: e.target.value })} />
              </label>
              <label className="visit-field">
                <span>{s.gNationalId}</span>
                <input value={g.national_id} maxLength={30} onChange={(e) => setG({ ...g, national_id: e.target.value })} />
              </label>
              <label className="visit-field">
                <span>{s.gPhone}</span>
                <PhoneInput value={g.phone} onChange={(v) => setG({ ...g, phone: v })} />
              </label>
              <div className="visit-field" style={{ alignSelf: 'end' }}>
                <button type="submit" className="secondary">{s.addGuarantor}</button>
              </div>
            </form>
          )}
        </section>

        <section style={sectionStyle}>
          <h3 style={h3}>{s.checklist}</h3>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={!!c.ids_verified} disabled={!inSales}
              onChange={(e) => toggleChecklist('ids_verified', e.target.checked)} />
            {s.idsVerified}
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={!!c.down_payment_received} disabled={!inSales}
              onChange={(e) => toggleChecklist('down_payment_received', e.target.checked)} />
            {s.downReceived}
          </label>
        </section>

        {message && <p style={{ color: 'var(--color-success)', margin: 0 }}>{message}</p>}
        {error && <p style={{ color: 'var(--color-danger)', margin: 0 }}>{error}</p>}

        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          {inSales && <button type="button" onClick={sendToLegal} disabled={!canSend}>{s.sendLegal}</button>}
          <button type="button" className="secondary no-print" onClick={onClose}>{s.close}</button>
          {!inSales && <button type="button" className="secondary no-print" onClick={() => window.print()}>{s.print}</button>}
          {inSales && missing.length > 0 && (
            <small style={{ color: 'var(--color-ink-soft)' }}>{s.cannotSend} {missing.join('، ')}</small>
          )}
        </div>
      </div>
    </Modal>
  );
}

const fmtDate = (v) => (v ? String(v).slice(0, 10) : DASH);
const fmtDateTime = (v) => (v ? String(v).replace('T', ' ').slice(0, 16) : DASH);

function Section({ title, count, children, defaultOpen = true }) {
  const { t } = useLang();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="card patients-card" style={{ marginBottom: 16 }}>
      <button
        type="button"
        className="secondary"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title={open ? t.sales.collapse : t.sales.expand}
        style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', border: 'none', borderRadius: 0, padding: '12px 16px', textAlign: 'start', fontSize: 15, fontWeight: 700, color: 'var(--color-ink)' }}
      >
        <span style={{ display: 'inline-block', transition: 'transform 0.15s', transform: open ? 'rotate(90deg)' : 'none' }}>›</span>
        <span>{title}</span>
        <span className="badge badge-neutral">{count}</span>
      </button>
      {open && children}
    </section>
  );
}

function CasesTable({ rows, headers, empty, renderRow }) {
  const [shown, setShown] = useState(10);
  const { t } = useLang();
  useEffect(() => { setShown(10); }, [rows]);
  return (
    <>
      <div className="table-scroll" style={{ maxHeight: 420, overflowY: 'auto' }}>
        <table className="patients-table">
          <thead><tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.slice(0, shown).map(renderRow)}
            {rows.length === 0 && (
              <tr><td colSpan={headers.length} style={{ textAlign: 'center', color: 'var(--color-ink-soft)' }}>{empty}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {rows.length > shown && (
        <div style={{ padding: 10, textAlign: 'center' }}>
          <button type="button" className="secondary" onClick={() => setShown((n) => n + 10)}>
            {t.sales.showMore} ({rows.length - shown})
          </button>
        </div>
      )}
    </>
  );
}

function GuarantorsModal({ row, onClose }) {
  const { t } = useLang();
  const s = t.sales;
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/sales-cases/${row.id}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || res.status);
        setList(data.guarantors);
      } catch (err) {
        setError(s.loadError(err.message));
      }
    })();
  }, [row.id]);
  return (
    <Modal title={`${s.guarantors} — ${row.case_code || ''}`} width={560} onClose={onClose}>
      {error && <p style={{ color: 'var(--color-danger)' }}>{error}</p>}
      {list && list.length === 0 && <p style={{ color: 'var(--color-ink-soft)' }}>{s.noGuarantors}</p>}
      {list && list.length > 0 && (
        <table className="patients-table">
          <thead><tr><th>{s.gName}</th><th>{s.gNationalId}</th><th>{s.gPhone}</th></tr></thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id}>
                <td>{r.name_ar}</td>
                <td>{r.national_id || DASH}</td>
                <td style={{ direction: 'ltr', textAlign: 'start' }}>{r.phone || DASH}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  );
}

// سجل المسار: نسخة مبسّطة من بيانات الحالة الحالية (سجل تفصيلي لاحقًا)
function HistoryModal({ row, onClose }) {
  const { t } = useLang();
  const s = t.sales;
  const items = [
    [s.createdAt, fmtDateTime(row.created_at)],
    [s.status, row.stage_name_ar],
    [s.lastAction, `${fmtDateTime(row.last_action_at)} ${row.last_action_by ? `${s.by} ${row.last_action_by}` : ''}`.trim()]
  ];
  return (
    <Modal title={`${s.historyTitle} — ${row.case_code || ''}`} width={460} onClose={onClose}>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
        {items.map(([k, v]) => (
          <li key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, borderBottom: '1px solid var(--color-border)', paddingBottom: 8 }}>
            <span style={{ color: 'var(--color-ink-soft)' }}>{k}</span>
            <strong>{v}</strong>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

const emptyFilters = { q: '', branch_id: '', doctor_id: '', date_from: '', date_to: '' };

export default function SalesCasesPage({ currentUser }) {
  const { t } = useLang();
  const s = t.sales;
  const [branches, setBranches] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [data, setData] = useState({ counts: { pending: 0, manager: 0, completed: 0 }, pending: [], manager: [], completed: [] });
  const [draft, setDraft] = useState(emptyFilters);
  const [filters, setFilters] = useState(emptyFilters);
  const [modal, setModal] = useState(null); // { kind: 'deal'|'guarantors'|'history', row }
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`${API_BASE}/branches`).then((r) => r.json()).then(setBranches).catch(() => {});
    fetch(`${API_BASE}/extra-lookups`).then((r) => r.json()).then((d) => setDoctors(d.doctors || [])).catch(() => {});
  }, []);

  async function loadRows() {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => { if (v) params.set(k, v); });
    try {
      const res = await fetch(`${API_BASE}/sales-cases?${params}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || res.status);
      setData(body);
      setError('');
    } catch (err) {
      setData({ counts: { pending: 0, manager: 0, completed: 0 }, pending: [], manager: [], completed: [] });
      setError(s.loadError(err.message));
    }
  }

  useEffect(() => { loadRows(); }, [filters]);

  function submitSearch(e) {
    e.preventDefault();
    setFilters({ ...draft, q: draft.q.trim() });
  }

  function clearFilters() {
    setDraft(emptyFilters);
    setFilters(emptyFilters);
  }

  const setD = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  const payLabel = (type) => (type === 'cash' ? s.payCash : type === 'installments' ? s.payInstallments : DASH);

  const patientCell = (r) => (
    <td>
      <div>{r.patient_code} — {r.patient_name}</div>
      {r.patient_national_id && <small style={{ color: 'var(--color-ink-soft)' }}>{r.patient_national_id}</small>}
    </td>
  );
  const guarantorCell = (r) => (
    <td>
      {r.guarantor_count}{' '}
      {r.guarantor_count > 0 && (
        <button type="button" className="secondary" style={{ padding: '2px 8px' }} onClick={() => setModal({ kind: 'guarantors', row: r })}>
          {s.view}
        </button>
      )}
    </td>
  );
  const lastActionCell = (r) => (
    <td>
      <div>{r.last_action_by || DASH}</div>
      <small style={{ color: 'var(--color-ink-soft)' }}>{fmtDateTime(r.last_action_at)}</small>
    </td>
  );
  const historyBtn = (r) => (
    <button type="button" className="icon-btn" title={s.history} aria-label={s.history} onClick={() => setModal({ kind: 'history', row: r })}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2" />
      </svg>
    </button>
  );

  const renderPendingRow = (r) => (
    <tr key={r.id}>
      <td>{r.case_code || DASH}</td>
      <td>{r.consultation_no}</td>
      {patientCell(r)}
      <td>{r.doctor_name}</td>
      <td>{r.branch_name}</td>
      <td>{fmt(r.plan_a_total)}</td>
      <td>{fmt(r.plan_b_total)}</td>
      <td>{r.has_deal ? fmt(r.discount) : DASH}</td>
      <td>{r.has_deal ? fmt(r.final_amount) : DASH}</td>
      <td>{r.has_deal ? payLabel(r.payment_type) : DASH}</td>
      <td><span className="badge badge-warning">{r.stage_name_ar}</span></td>
      {guarantorCell(r)}
      {lastActionCell(r)}
      <td>{fmtDate(r.created_at)}</td>
      <td>
        <div className="row-actions">
          <button type="button" style={{ background: 'var(--color-success)' }} onClick={() => setModal({ kind: 'deal', row: r })}>{s.negotiate}</button>
          {historyBtn(r)}
        </div>
      </td>
    </tr>
  );

  const renderCompletedRow = (r) => (
    <tr key={r.id}>
      <td>{r.case_code || DASH}</td>
      <td>{r.consultation_no}</td>
      {patientCell(r)}
      <td>{r.deal_plan_code || r.chosen_plan_code || DASH}</td>
      <td>{r.has_deal ? payLabel(r.payment_type) : DASH}</td>
      <td>{r.has_deal ? fmt(r.discount) : DASH}</td>
      <td>{r.has_deal ? fmt(r.final_amount) : DASH}</td>
      <td><span className="badge badge-success">{r.stage_name_ar}</span></td>
      {guarantorCell(r)}
      {lastActionCell(r)}
      <td>{fmtDate(r.created_at)}</td>
      <td>
        <div className="row-actions">
          <button type="button" className="secondary" onClick={() => setModal({ kind: 'deal', row: r })}>{s.view}</button>
          <button type="button" className="secondary" onClick={() => setModal({ kind: 'deal', row: r })}>{s.print}</button>
          {historyBtn(r)}
        </div>
      </td>
    </tr>
  );

  return (
    <div className="patients-page">
      <div className="card patients-card" style={{ marginBottom: 16 }}>
        <form className="filter-bar no-print" onSubmit={submitSearch}>
          <select value={draft.branch_id} onChange={(e) => setD('branch_id', e.target.value)} aria-label={s.allBranches}>
            <option value="">{s.allBranches}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
          </select>
          <select value={draft.doctor_id} onChange={(e) => setD('doctor_id', e.target.value)} aria-label={s.allDoctors}>
            <option value="">{s.allDoctors}</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.display_name_ar}</option>)}
          </select>
          <input style={{ width: 240 }} value={draft.q} onChange={(e) => setD('q', e.target.value)} placeholder={s.searchPlaceholder} />
          <label className="filter-date">
            <span>{s.dateFrom}</span>
            <input type="date" value={draft.date_from} max={draft.date_to || undefined} onChange={(e) => setD('date_from', e.target.value)} />
          </label>
          <label className="filter-date">
            <span>{s.dateTo}</span>
            <input type="date" value={draft.date_to} min={draft.date_from || undefined} onChange={(e) => setD('date_to', e.target.value)} />
          </label>
          <button type="submit">{s.search}</button>
          <button type="button" className="secondary" onClick={clearFilters}>{s.clear}</button>
        </form>
        {message && <p className="no-print" style={{ color: 'var(--color-success)', margin: '0 16px 12px' }}>{message}</p>}
        {error && <p className="no-print" style={{ color: 'var(--color-danger)', margin: '0 16px 12px' }}>{error}</p>}
      </div>

      <Section title={s.sectionPending} count={data.counts.pending}>
        <CasesTable rows={data.pending} headers={s.pendingHeaders} empty={s.emptyPending} renderRow={renderPendingRow} />
      </Section>

      <Section title={s.sectionManager} count={data.counts.manager}>
        <CasesTable rows={data.manager} headers={s.pendingHeaders} empty={s.emptyManager} renderRow={renderPendingRow} />
      </Section>

      <Section title={s.sectionCompleted} count={data.counts.completed}>
        <CasesTable rows={data.completed} headers={s.completedHeaders} empty={s.emptyCompleted} renderRow={renderCompletedRow} />
      </Section>

      {modal && modal.kind === 'deal' && (
        <CaseModal
          caseId={modal.row.id}
          currentUser={currentUser}
          onClose={() => setModal(null)}
          onChanged={(msg) => { if (typeof msg === 'string') setMessage(msg); loadRows(); }}
        />
      )}
      {modal && modal.kind === 'guarantors' && <GuarantorsModal row={modal.row} onClose={() => setModal(null)} />}
      {modal && modal.kind === 'history' && <HistoryModal row={modal.row} onClose={() => setModal(null)} />}
    </div>
  );
}
