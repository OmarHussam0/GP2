import React, { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import { useLang } from './i18n.jsx';

const API_BASE = 'http://localhost:4000/api';
const DASH = '—';

async function api(path, method = 'GET', body) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.status);
  return data;
}

const money = (v) => Number(v || 0).toFixed(3);
const dateOf = (v) => (v ? String(v).slice(0, 10) : DASH);

// حقل كمية يُحفظ عند مغادرة الحقل أو Enter
function QtyInput({ value, onCommit }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  function commit() {
    const n = Number(draft);
    if (!Number.isInteger(n) || n < 1) {
      setDraft(String(value));
      return;
    }
    if (n !== value) onCommit(n);
  }
  return (
    <input
      type="number" min="1" step="1" value={draft} style={{ width: 70 }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
    />
  );
}

// نافذة اختيار إجراء (تضيف فور الضغط على الإجراء)
function ProcedurePicker({ title, procedures, onPick, onClose }) {
  const { t, lang } = useLang();
  const c = t.consult;
  const [q, setQ] = useState('');
  const nameOf = (p) => (lang === 'en' && p.name_en) || p.name_ar;
  const filtered = procedures.filter((p) => {
    const s = q.trim().toLowerCase();
    return !s || [p.code, p.name_ar, p.name_en].some((x) => x && String(x).toLowerCase().includes(s));
  });
  return (
    <Modal title={title} width={520} onClose={onClose}>
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={c.searchProc} />
      <div style={{ maxHeight: 300, overflowY: 'auto', marginTop: 10 }}>
        {filtered.map((p) => (
          <button
            key={p.id} type="button" className="secondary" onClick={() => onPick(p)}
            style={{ display: 'flex', width: '100%', justifyContent: 'space-between', gap: 8, marginBottom: 4, textAlign: 'start' }}
          >
            <span>{nameOf(p)}</span>
            <span>{p.default_price == null ? '' : money(p.default_price)}</span>
          </button>
        ))}
        {filtered.length === 0 && (
          <p style={{ textAlign: 'center', color: 'var(--color-ink-soft)' }}>{c.noProcedures}</p>
        )}
      </div>
    </Modal>
  );
}

function YesNo({ label, value, onChange }) {
  const { t } = useLang();
  const c = t.consult;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
      <span style={{ minWidth: 260 }}>{label}</span>
      {[[true, c.yes], [false, c.no_]].map(([val, text]) => (
        <label key={text} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <input type="radio" checked={value === val} onChange={() => onChange(val)} style={{ width: 'auto' }} />
          {text}
        </label>
      ))}
    </div>
  );
}

const cellBtn = { width: 44, padding: '10px 0', textAlign: 'center' };

// فك واحد داخل خطة: أسنان متعددة الاختيار + إجراء + جدول البنود
function JawSection({ planCode, jaw, teeth, items, total, procedures, busy, onAdd, onRemove }) {
  const { t, lang } = useLang();
  const c = t.consult;
  const [selected, setSelected] = useState([]);
  const [procId, setProcId] = useState('');
  const inPlan = new Set(items.map((it) => it.tooth_fdi));
  const nameOf = (p) => (lang === 'en' && (p.name_en || p.procedure_name_en)) || p.name_ar || p.procedure_name_ar;

  function toggle(fdi) {
    setSelected((s) => (s.includes(fdi) ? s.filter((x) => x !== fdi) : [...s, fdi]));
  }

  async function add() {
    if (!procId || selected.length === 0) return;
    if (await onAdd(planCode, jaw, selected, procId)) {
      setSelected([]);
    }
  }

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <strong>{jaw === 'upper' ? c.upperJaw : c.lowerJaw}</strong>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="secondary" onClick={() => setSelected(teeth.map((x) => x.fdi_code))}>{c.selectAll}</button>
        <button type="button" className="secondary" onClick={() => setSelected([])}>{c.clear}</button>
      </div>
      {/* الترتيب من اليسار لليمين كما في المخطط السريري، حتى في الواجهة العربية */}
      <div dir="ltr" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
        {teeth.map((tooth, i) => {
          const isSel = selected.includes(tooth.fdi_code);
          const isIn = inPlan.has(tooth.fdi_code);
          return (
            <button
              key={tooth.fdi_code} type="button"
              className={isSel ? '' : 'secondary'}
              onClick={() => toggle(tooth.fdi_code)}
              title={`${tooth.fdi_code} — ${isSel ? c.legendSelected : isIn ? c.legendInPlan : c.legendNormal}`}
              style={{
                ...cellBtn,
                marginInlineStart: i === 8 ? 12 : 0,
                border: isIn ? '2px solid var(--color-success)' : undefined,
                background: !isSel && isIn ? 'var(--color-success-tint)' : undefined
              }}
            >
              {tooth.fdi_code}
            </button>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <select value={procId} onChange={(e) => setProcId(e.target.value)} style={{ flex: 1, minWidth: 160 }} aria-label={c.pickProcedure}>
          <option value="">{c.pickProcedure}</option>
          {procedures.map((p) => <option key={p.id} value={p.id}>{nameOf(p)}</option>)}
        </select>
        <button type="button" disabled={busy || !procId || selected.length === 0} onClick={add}>{c.addBtn}</button>
        {selected.length === 0 && <small style={{ color: 'var(--color-ink-soft)' }}>{c.selectTeethHint}</small>}
      </div>

      <strong style={{ fontSize: 13 }}>{jaw === 'upper' ? c.upperProcs : c.lowerProcs}</strong>
      <div className="table-scroll">
        <table className="patients-table">
          <thead><tr>{c.toothHeaders.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={it.id}>
                <td>{it.tooth_fdi}</td>
                <td>{i + 1}. {nameOf(it)}</td>
                <td>{money(it.line_total)}</td>
                <td><button type="button" className="secondary" disabled={busy} onClick={() => onRemove(it)}>{c.remove}</button></td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--color-ink-soft)' }}>{c.noItems}</td></tr>
            )}
          </tbody>
          <tfoot>
            <tr><td colSpan={2}><strong>{c.subtotal}</strong></td><td colSpan={2}><strong>{money(total)}</strong></td></tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function PlanColumn({ code, plan, active, teeth, procs, busy, onAddTeeth, onAddOther, onQty, onRemove }) {
  const { t, lang } = useLang();
  const c = t.consult;
  const [pickOpen, setPickOpen] = useState(false);
  const nameOf = (it) => (lang === 'en' && it.procedure_name_en) || it.procedure_name_ar;
  const upperTeeth = teeth.filter((x) => x.jaw === 'upper');
  const lowerTeeth = teeth.filter((x) => x.jaw === 'lower');
  const grand = plan.upper_total + plan.lower_total + plan.other_total;

  return (
    <div className="card" style={{ padding: 16, display: 'grid', gap: 18, alignContent: 'start' }}>
      <h3
        style={{
          margin: 0, padding: '8px 12px', borderRadius: 'var(--radius-sm)', fontSize: 15,
          background: active ? 'var(--color-primary-tint)' : 'var(--color-bg)',
          color: active ? 'var(--color-primary-dark)' : 'var(--color-ink-soft)'
        }}
      >
        {c.planName(code)}
      </h3>

      <JawSection planCode={code} jaw="upper" teeth={upperTeeth} items={plan.upper_items} total={plan.upper_total}
        procedures={procs.tooth} busy={busy} onAdd={onAddTeeth} onRemove={onRemove} />
      <JawSection planCode={code} jaw="lower" teeth={lowerTeeth} items={plan.lower_items} total={plan.lower_total}
        procedures={procs.tooth} busy={busy} onAdd={onAddTeeth} onRemove={onRemove} />

      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
        <span>{c.planGrandTotal}</span><span>{money(grand)}</span>
      </div>

      <div style={{ display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong>{c.otherProcs}</strong>
          <button type="button" className="secondary" disabled={busy} onClick={() => setPickOpen(true)}>{c.addOther}</button>
        </div>
        <div className="table-scroll">
          <table className="patients-table">
            <thead><tr>{c.otherHeaders.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
            <tbody>
              {plan.other_items.map((it) => (
                <tr key={it.id}>
                  <td>{nameOf(it)}</td>
                  <td><QtyInput value={it.qty} onCommit={(n) => onQty(it, n)} /></td>
                  <td>{(lang === 'en' && it.unit_name_en) || it.unit_name_ar || DASH}</td>
                  <td>{money(it.unit_price)}</td>
                  <td>{money(it.line_total)}</td>
                  <td><button type="button" className="secondary" disabled={busy} onClick={() => onRemove(it)}>{c.remove}</button></td>
                </tr>
              ))}
              {plan.other_items.length === 0 && (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--color-ink-soft)' }}>{c.noItems}</td></tr>
              )}
            </tbody>
            <tfoot>
              <tr><td colSpan={4}><strong>{c.subtotal}</strong></td><td colSpan={2}><strong>{money(plan.other_total)}</strong></td></tr>
            </tfoot>
          </table>
        </div>
      </div>

      {pickOpen && (
        <ProcedurePicker
          title={c.addOther}
          procedures={procs.other}
          onClose={() => setPickOpen(false)}
          onPick={(p) => { setPickOpen(false); onAddOther(code, p); }}
        />
      )}
    </div>
  );
}

export default function ConsultationPage({ visitId, currentUser, onBack }) {
  const { t, lang } = useLang();
  const c = t.consult;
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [conditions, setConditions] = useState([]);
  const [teeth, setTeeth] = useState([]);
  const [procs, setProcs] = useState({ tooth: [], other: [] });
  const [tab, setTab] = useState('health');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function applyForm(rec) {
    setForm({
      condition_ids: rec.condition_ids || [],
      takes_medications: Boolean(rec.takes_medications),
      medications: rec.medications || '',
      is_smoker: Boolean(rec.is_smoker),
      is_pregnant: Boolean(rec.is_pregnant),
      first_dental_visit: Boolean(rec.first_dental_visit),
      health_notes: rec.health_notes || ''
    });
  }

  useEffect(() => {
    (async () => {
      try {
        const opened = await api('/consultations', 'POST', { visit_id: visitId, user_id: currentUser && currentUser.id });
        const [rec, conds, teethRows, toothProcs, otherProcs] = await Promise.all([
          api(`/consultations/${opened.id}`),
          api('/health-conditions'),
          api('/teeth'),
          api('/procedures?level=tooth&is_active=1'),
          api('/procedures?level=other&is_active=1')
        ]);
        setData(rec);
        applyForm(rec);
        setConditions(conds);
        setTeeth(teethRows);
        setProcs({ tooth: toothProcs, other: otherProcs });
      } catch (err) {
        setError(c.loadError(err.message));
      }
    })();
  }, [visitId]);

  // نعيد تحميل الخطط والسجل فقط حتى لا نكتب فوق تعديلات النموذج غير المحفوظة
  async function reloadPlans() {
    const rec = await api(`/consultations/${data.id}`);
    setData((d) => ({ ...d, plans: rec.plans, status: rec.status, history: rec.history }));
  }

  async function run(fn) {
    setBusy(true);
    try {
      await fn();
      setError('');
      return true;
    } catch (err) {
      setError(c.actionError(err.message));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const saveHealth = () => api(`/consultations/${data.id}`, 'PUT', form);

  const handleSave = () => run(async () => {
    await saveHealth();
    await reloadPlans();
    setMessage(c.saved);
  });

  const handleSend = () => run(async () => {
    await saveHealth();
    // TODO: سير عمل المبيعات الحقيقي (الصفقة/إصدارات الخطة) لاحقاً
    await api(`/consultations/${data.id}/send-to-sales`, 'POST');
    await reloadPlans();
    setMessage(c.sentToSales);
  });

  const addTeeth = (planCode, jaw, fdis, procedureId) => run(async () => {
    await api(`/consultations/${data.id}/plans/${planCode}/tooth-items`, 'POST', { tooth_fdis: fdis, jaw, procedure_id: procedureId });
    await reloadPlans();
    setMessage('');
  });

  const addOther = (planCode, proc) => run(async () => {
    await api(`/consultations/${data.id}/plans/${planCode}/other-items`, 'POST', { procedure_id: proc.id, qty: 1 });
    await reloadPlans();
    setMessage('');
  });

  const changeQty = (item, qty) => run(async () => {
    await api(`/plan-items/${item.id}`, 'PUT', { qty });
    await reloadPlans();
  });

  const removeItem = (item) => run(async () => {
    await api(`/plan-items/${item.id}`, 'DELETE');
    await reloadPlans();
  });

  if (!data || !form) {
    return (
      <div className="patients-page">
        <div className="card patients-card" style={{ padding: 16 }}>
          <button type="button" className="secondary" onClick={onBack}>{c.back}</button>
          {error ? <p style={{ color: 'var(--color-danger)' }}>{error}</p> : <p>{c.loading}</p>}
        </div>
      </div>
    );
  }

  const planOf = (code) => data.plans.find((p) => p.plan_code === code);
  const planA = planOf('A');
  const planB = planOf('B');
  const showPregnant = data.gender_code === 'Female' || !data.gender_code;
  const upd = (field, value) => setForm((f) => ({ ...f, [field]: value }));
  const statusText = c.statuses[data.status] || data.status;
  const condName = (x) => (lang === 'en' && x.name_en) || x.name_ar;

  function toggleCondition(id) {
    setForm((f) => ({
      ...f,
      condition_ids: f.condition_ids.includes(id) ? f.condition_ids.filter((x) => x !== id) : [...f.condition_ids, id]
    }));
  }

  const tabs = [
    { key: 'health', label: c.tabs.health },
    { key: 'procedures', label: c.tabs.procedures },
    { key: 'followup', label: c.tabs.followup },
    { key: 'lab', label: c.tabs.lab },
    { key: 'images', label: c.tabs.images }
  ];

  return (
    <div className="patients-page">
      <div className="card patients-card">
        {/* رأس المريض */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', padding: 16, borderBottom: '1px solid var(--color-border)' }}>
          <button type="button" className="secondary no-print" onClick={onBack}>{c.back}</button>
          <strong>
            <span className="code-badge">{data.patient_code}</span> – {data.patient_name}
          </strong>
          {data.patient_national_id && <span>{c.patientId}: {data.patient_national_id}</span>}
        </div>

        {/* سجلات الاستشارات */}
        <div style={{ padding: '12px 16px 0' }}>
          <strong>{c.historyTitle}</strong>
        </div>
        <div className="table-scroll">
          <table className="patients-table">
            <thead><tr>{c.historyHeaders.map((h, i) => <th key={i} className={i === 8 ? 'no-print' : undefined}>{h}</th>)}</tr></thead>
            <tbody>
              {data.history.map((h, i) => (
                <tr key={h.id} style={h.id === data.id ? { background: 'var(--color-primary-tint)' } : undefined}>
                  <td>{data.history.length - i}</td>
                  <td><span className="code-badge">{h.consultation_no}</span></td>
                  <td>{dateOf(h.created_at)}</td>
                  <td>{h.visit_type_name || DASH}</td>
                  <td>{c.statuses[h.status] || h.status}</td>
                  <td>{DASH}</td>
                  <td>{h.doctor_name}</td>
                  <td>{h.description || DASH}</td>
                  <td className="no-print">
                    {/* الطباعة متاحة للاستشارة المفتوحة فقط */}
                    {h.id === data.id
                      ? <button type="button" className="secondary" onClick={() => window.print()}>{c.print}</button>
                      : DASH}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* ملخص للقراءة فقط */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, padding: 16 }}>
          {[
            [c.statusLabel, statusText],
            [c.typeLabel, (data.history.find((h) => h.id === data.id) || {}).visit_type_name || DASH],
            [c.dateLabel, dateOf(data.created_at)],
            [c.planAShort, money(planA && planA.total_amount)],
            [c.planBShort, money(planB && planB.total_amount)],
            [c.activePlan, DASH]
          ].map(([label, value]) => (
            <div key={label}><small style={{ color: 'var(--color-ink-soft)' }}>{label}</small><div><strong>{value}</strong></div></div>
          ))}
        </div>

        {message && <p style={{ color: 'var(--color-success)', margin: '0 16px 12px' }}>{message}</p>}
        {error && <p style={{ color: 'var(--color-danger)', margin: '0 16px 12px' }}>{error}</p>}

        <div style={{ display: 'flex', gap: 16, padding: '0 16px 16px', alignItems: 'flex-start' }}>
          {/* قائمة التبويبات العمودية (أول عنصر = أقصى اليمين في RTL) */}
          <nav className="no-print" style={{ display: 'grid', gap: 4, width: 160, flexShrink: 0 }}>
            {tabs.map((tb) => {
              const active = tab === tb.key;
              return (
                <button
                  key={tb.key} type="button" onClick={() => setTab(tb.key)}
                  className={active ? '' : 'secondary'}
                  style={{
                    textAlign: 'start', border: 'none',
                    borderInlineEnd: active ? '3px solid var(--color-primary-dark)' : '3px solid transparent',
                    borderRadius: 'var(--radius-sm)',
                    background: active ? 'var(--color-primary-tint)' : 'transparent',
                    color: active ? 'var(--color-primary-dark)' : 'var(--color-ink-soft)',
                    fontWeight: active ? 700 : 500
                  }}
                >
                  {tb.label}
                </button>
              );
            })}
          </nav>

          <div style={{ flex: 1, minWidth: 0 }}>
            {tab === 'health' && (
              <div style={{ display: 'grid', gap: 16 }}>
                <h3 style={{ margin: 0, fontSize: 15 }}>{c.conditionsQuestion}</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                  {conditions.map((x) => (
                    <label key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                      <input type="checkbox" checked={form.condition_ids.includes(x.id)}
                        onChange={() => toggleCondition(x.id)} style={{ width: 'auto' }} />
                      {condName(x)}
                    </label>
                  ))}
                </div>

                <YesNo label={c.askMeds} value={form.takes_medications} onChange={(v) => upd('takes_medications', v)} />
                <YesNo label={c.askSmoker} value={form.is_smoker} onChange={(v) => upd('is_smoker', v)} />
                {showPregnant && <YesNo label={c.askPregnant} value={form.is_pregnant} onChange={(v) => upd('is_pregnant', v)} />}
                <YesNo label={c.askFirstVisit} value={form.first_dental_visit} onChange={(v) => upd('first_dental_visit', v)} />

                <label className="visit-field">
                  <span>{c.whichMeds}</span>
                  <input value={form.medications} maxLength={500} disabled={!form.takes_medications}
                    onChange={(e) => upd('medications', e.target.value)} />
                </label>
                <label className="visit-field">
                  <span>{c.notes}</span>
                  <textarea rows={3} value={form.health_notes} maxLength={1000} onChange={(e) => upd('health_notes', e.target.value)} />
                </label>
              </div>
            )}

            {tab === 'procedures' && (
              <div style={{ display: 'grid', gap: 16 }}>
                <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', fontSize: 13 }}>
                  <strong>{c.legendTitle}</strong>
                  <span><span className="badge badge-neutral">{c.legendNormal}</span></span>
                  <span><span className="badge badge-warning" style={{ background: 'var(--color-primary)', color: '#fff' }}>{c.legendSelected}</span></span>
                  <span><span className="badge badge-success">{c.legendInPlan}</span></span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: 16 }}>
                  {[['A', planA], ['B', planB]].map(([code, plan]) => plan && (
                    <PlanColumn
                      key={code} code={code} plan={plan} active={code === 'A'}
                      teeth={teeth} procs={procs} busy={busy}
                      onAddTeeth={addTeeth} onAddOther={addOther} onQty={changeQty} onRemove={removeItem}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* TODO (مرحلة لاحقة): المتابعة */}
            {tab === 'followup' && <p style={{ color: 'var(--color-ink-soft)' }}>{c.underConstruction}</p>}
            {/* TODO (مرحلة لاحقة): طلب المختبر */}
            {tab === 'lab' && <p style={{ color: 'var(--color-ink-soft)' }}>{c.underConstruction}</p>}
            {/* TODO (مرحلة لاحقة): الصور الطبية */}
            {tab === 'images' && <p style={{ color: 'var(--color-ink-soft)' }}>{c.underConstruction}</p>}
          </div>
        </div>

        <div className="no-print" style={{ display: 'flex', gap: 8, padding: '0 16px 16px' }}>
          <button type="button" disabled={busy} onClick={handleSave}>{c.save}</button>
          <button type="button" className="secondary" disabled={busy} onClick={handleSend}>{c.sendToSales}</button>
        </div>
      </div>
    </div>
  );
}
