import React, { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import { useLang } from './i18n.jsx';

const API_BASE = 'http://localhost:4000/api';
const DASH = '—';

const fmt = (n) => (n == null || n === '' || Number.isNaN(Number(n)) ? DASH : Number(n).toFixed(3));
const fmtDate = (v) => (v ? String(v).slice(0, 10) : DASH);
const fmtDateTime = (v) => (v ? String(v).replace('T', ' ').slice(0, 16) : DASH);

// ===================== قوالب المستندات (طباعة / مسودة) =====================
const esc = (v) => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const JAW_AR = { upper: 'الفك العلوي', lower: 'الفك السفلي', full: 'الفكان' };
const CUR = 'د.أ';

function targetLabel(it) {
  if (it.scope === 'tooth') return `سن ${it.tooth_fdi}`;
  if (it.scope === 'jaw') return JAW_AR[it.jaw] || it.jaw || '';
  return it.unit_name_ar || '';
}

const DOC_CSS = `
  @page { size: A4; margin: 16mm; }
  * { box-sizing: border-box; }
  body { font-family: Tahoma, 'Segoe UI', Arial, sans-serif; color: #111; margin: 0; padding: 0; line-height: 1.8; font-size: 14px; }
  .doc { max-width: 780px; margin: 0 auto; padding: 8px; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #222; padding-bottom: 10px; margin-bottom: 16px; }
  .head h2 { margin: 0; font-size: 16px; }
  .head .meta { text-align: left; font-size: 12px; direction: ltr; }
  h1 { text-align: center; font-size: 22px; margin: 8px 0 18px; }
  h3 { font-size: 15px; margin: 18px 0 6px; border-bottom: 1px solid #999; padding-bottom: 2px; }
  p { margin: 6px 0; text-align: justify; }
  table { width: 100%; border-collapse: collapse; margin: 6px 0 10px; }
  th, td { border: 1px solid #444; padding: 4px 8px; text-align: right; font-size: 13px; }
  th { background: #eee; }
  tr.sub td, tr.total td { font-weight: 700; background: #f6f6f6; }
  .kv { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 24px; }
  .kv div span { color: #555; }
  .sign { display: flex; justify-content: space-between; gap: 24px; margin-top: 48px; }
  .sign div { flex: 1; text-align: center; }
  .sign .line { border-top: 1px solid #222; margin-top: 44px; padding-top: 4px; }
  .box { border: 1px solid #444; min-height: 90px; padding: 6px; margin: 6px 0; }
  .num { direction: ltr; unicode-bidi: embed; display: inline-block; }
`;

function partiesBlock(d) {
  return `<div class="kv">
    <div><span>اسم المريض:</span> <strong>${esc(d.patient_name)}</strong></div>
    <div><span>رقم المريض:</span> ${esc(d.patient_code)}</div>
    <div><span>الرقم الوطني:</span> <span class="num">${esc(d.patient_national_id || DASH)}</span></div>
    <div><span>الجوال:</span> <span class="num">${esc(d.patient_mobile || DASH)}</span></div>
    <div><span>الفرع:</span> ${esc(d.branch_name)}</div>
    <div><span>الطبيب المعالج:</span> ${esc(d.doctor_name)}</div>
    <div><span>رقم الفاتورة:</span> <span class="num">${esc(d.invoice_no || DASH)}</span></div>
    <div><span>رقم الاستشارة:</span> <span class="num">${esc(d.consultation_no)}</span></div>
  </div>`;
}

function proceduresTable(d, withDetail) {
  let rows = '';
  d.procedure_groups.forEach((g) => {
    rows += `<tr><th colspan="${withDetail ? 5 : 4}">${esc(g.type_name_ar)}</th></tr>`;
    if (withDetail) {
      g.items.forEach((it) => {
        rows += `<tr><td>${esc(it.procedure_name_ar)}</td><td>${esc(targetLabel(it))}</td><td>${it.qty}</td><td>${fmt(it.unit_price)}</td><td>${fmt(it.line_total)}</td></tr>`;
      });
    } else {
      // دمج الإجراء نفسه بدون تفاصيل السن/الفك
      const merged = new Map();
      g.items.forEach((it) => {
        const k = `${it.procedure_id}|${Number(it.unit_price)}`;
        const m = merged.get(k) || { name: it.procedure_name_ar, qty: 0, price: it.unit_price, total: 0 };
        m.qty += it.qty;
        m.total += Number(it.line_total || 0);
        merged.set(k, m);
      });
      merged.forEach((m) => {
        rows += `<tr><td>${esc(m.name)}</td><td>${m.qty}</td><td>${fmt(m.price)}</td><td>${fmt(m.total)}</td></tr>`;
      });
    }
    rows += `<tr class="sub"><td colspan="${withDetail ? 4 : 3}">مجموع ${esc(g.type_name_ar)}</td><td>${fmt(g.subtotal)}</td></tr>`;
  });
  rows += `<tr class="total"><td colspan="${withDetail ? 4 : 3}">الإجمالي الكلي (${CUR})</td><td>${fmt(d.procedures_total)}</td></tr>`;
  const head = withDetail
    ? '<th>الإجراء</th><th>الأسنان / الوحدة</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th>'
    : '<th>الإجراء</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th>';
  return `<table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

function financeBlock(d) {
  const dl = d.deal;
  if (!dl) return '';
  const inst = dl.payment_type === 'installments';
  return `<div class="kv">
    <div><span>إجمالي العلاج:</span> ${fmt(dl.total_before_discount)} ${CUR}</div>
    <div><span>الخصم:</span> ${fmt(dl.discount)} ${CUR}</div>
    <div><span>المبلغ النهائي:</span> <strong>${fmt(dl.final_amount)} ${CUR}</strong></div>
    <div><span>طريقة الدفع:</span> ${inst ? 'أقساط' : 'نقدًا'}</div>
    ${inst ? `<div><span>الدفعة الأولى (المقدم):</span> ${fmt(dl.down_payment)} ${CUR}</div>
    <div><span>المتبقي:</span> ${fmt(Number(dl.final_amount) - Number(dl.down_payment))} ${CUR}</div>
    <div><span>عدد الأقساط:</span> ${dl.installments_count}</div>
    <div><span>الفترة بين الأقساط:</span> ${dl.period_days} يومًا</div>
    <div><span>تاريخ أول قسط:</span> <span class="num">${esc(dl.first_due_date)}</span></div>` : ''}
  </div>`;
}

function scheduleTable(d) {
  if (!d.installments.length) return '';
  const rows = d.installments.map((r) => `<tr><td>${r.seq_no}</td><td><span class="num">${esc(r.due_date)}</span></td><td>${fmt(r.amount)}</td></tr>`).join('');
  return `<table><thead><tr><th>#</th><th>تاريخ الاستحقاق</th><th>المبلغ (${CUR})</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function guarantorsBlock(d) {
  if (!d.guarantors.length) return '<p>لا يوجد كفلاء.</p>';
  const rows = d.guarantors.map((g, i) => `<tr><td>${i + 1}</td><td>${esc(g.name_ar)}</td><td><span class="num">${esc(g.national_id || DASH)}</span></td><td><span class="num">${esc(g.phone || DASH)}</span></td></tr>`).join('');
  return `<table><thead><tr><th>#</th><th>الاسم</th><th>الرقم الوطني</th><th>الجوال</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function signBlock(labels) {
  return `<div class="sign">${labels.map((l) => `<div>${esc(l)}<div class="line">التوقيع / التاريخ</div></div>`).join('')}</div>`;
}

function docBody(code, d) {
  const patient = esc(d.patient_name);
  const finalAmt = d.deal ? `${fmt(d.deal.final_amount)} ${CUR}` : DASH;
  if (code === 'Agreement') {
    return {
      title: 'اتفاقية علاج',
      html: `
        <p>تم الاتفاق بتاريخ <strong>${esc(fmtDate(new Date().toISOString()))}</strong> بين كل من:</p>
        <p><strong>الطرف الأول:</strong> ${esc(d.branch_name)} (ويُشار إليه فيما بعد بـ «العيادة»).</p>
        <p><strong>الطرف الثاني:</strong> السيد/ة ${patient}، رقم وطني ${esc(d.patient_national_id || DASH)}، (ويُشار إليه فيما بعد بـ «المريض»).</p>
        <h3>أولًا: بيانات الحالة</h3>${partiesBlock(d)}
        <h3>ثانيًا: الخطة العلاجية المتفق عليها</h3>
        <p>يقرّ المريض بأن العيادة قد شرحت له الخطة العلاجية التالية، وبأنه وافق عليها:</p>
        ${proceduresTable(d, true)}
        <h3>ثالثًا: الشروط المالية</h3>${financeBlock(d)}
        ${scheduleTable(d)}
        <h3>رابعًا: الكفلاء</h3>${guarantorsBlock(d)}
        <h3>خامسًا: أحكام عامة</h3>
        <p>1. يلتزم المريض بسداد المبالغ المستحقة عليه في مواعيدها المحددة أعلاه.</p>
        <p>2. يلتزم المريض بمراجعة العيادة وفق المواعيد المحددة والتقيّد بتعليمات الطبيب المعالج.</p>
        <p>3. في حال التأخر عن سداد أي قسط، يحق للعيادة اتخاذ ما يلزم قانونًا لتحصيل المبالغ المستحقة.</p>
        <p>4. حُرّر هذا الاتفاق من نسختين بيد كل طرف نسخة للعمل بموجبها.</p>
        ${signBlock(['الطرف الأول (العيادة)', 'الطرف الثاني (المريض)'])}`
    };
  }
  if (code === 'DebtAcknowledgment') {
    const remaining = d.deal ? Number(d.deal.final_amount) - Number(d.deal.payment_type === 'installments' ? d.deal.down_payment : 0) : null;
    return {
      title: 'إقرار دين',
      html: `
        <p>أنا الموقّع أدناه <strong>${patient}</strong>، رقم وطني <span class="num">${esc(d.patient_national_id || DASH)}</span>، أقرّ إقرارًا نهائيًا لا رجعة فيه وأنا بكامل أهليتي المعتبرة شرعًا وقانونًا بما يلي:</p>
        <p>1. أنني مدين لـ ${esc(d.branch_name)} بمبلغ وقدره <strong>${remaining == null ? DASH : fmt(remaining)} ${CUR}</strong> بدل علاج أسنان مقدَّم لي بموجب الفاتورة رقم <span class="num">${esc(d.invoice_no || DASH)}</span> (إجمالي الفاتورة ${finalAmt}).</p>
        <p>2. أنني ألتزم بسداد هذا المبلغ على ${d.deal && d.deal.payment_type === 'installments' ? `${d.deal.installments_count} قسطًا` : 'دفعة واحدة'} وفق الجدول التالي:</p>
        ${scheduleTable(d)}
        <p>3. أنه في حال تأخري عن سداد أي قسط في موعده يصبح كامل المبلغ المتبقي مستحق الأداء فورًا، ويحق للعيادة مطالبتي به بكافة الطرق القانونية.</p>
        <p>4. أنني اطلعت على هذا الإقرار وفهمت مضمونه ووقّعت عليه طواعية.</p>
        <h3>بيانات المقرّ</h3>${partiesBlock(d)}
        <h3>الكفلاء المتضامنون</h3>${guarantorsBlock(d)}
        ${signBlock(['المقرّ (المريض)', ...(d.guarantors.length ? ['الكفيل / الكفلاء'] : []), 'يعتمد (العيادة)'])}`
    };
  }
  if (code === 'CoverageBook') {
    return {
      title: 'كتاب تغطية التكاليف',
      html: `
        <p>السادة المحترمون،،،</p>
        <p>تحية طيبة وبعد،،</p>
        <p>نفيدكم بأن المريض/ة <strong>${patient}</strong> (رقم المريض ${esc(d.patient_code)}، رقم وطني <span class="num">${esc(d.patient_national_id || DASH)}</span>) سيتلقى العلاج لدى ${esc(d.branch_name)} على يد الطبيب/ة ${esc(d.doctor_name)}، وفق الخطة العلاجية الموضحة أدناه، وذلك بموجب الفاتورة رقم <span class="num">${esc(d.invoice_no || DASH)}</span>:</p>
        ${proceduresTable(d, false)}
        <p>وتبلغ التكلفة النهائية بعد الخصم <strong>${finalAmt}</strong>.</p>
        <p>يرجى التفضل بالعلم وتغطية التكاليف المذكورة أعلاه وفق الأصول.</p>
        <p>وتفضلوا بقبول فائق الاحترام والتقدير،،،</p>
        ${signBlock(['المدير المالي', 'مدير الفرع'])}`
    };
  }
  // InitialDiagnosis
  return {
    title: 'نموذج التشخيص الأولي',
    html: `
      <h3>بيانات المريض</h3>${partiesBlock(d)}
      <div class="kv"><div><span>تاريخ الاستشارة:</span> ${esc(fmtDate(d.consultation_date))}</div><div><span>الخطة المختارة:</span> ${esc((d.deal && d.deal.plan_code) || d.chosen_plan_code || DASH)}</div></div>
      <h3>التشخيص والخطة العلاجية المقترحة</h3>
      ${proceduresTable(d, true)}
      <h3>ملاحظات الطبيب</h3><div class="box"></div>
      <h3>إقرار المريض</h3>
      <p>أقرّ أنا ${patient} بأنني اطلعت على التشخيص الأولي والخطة العلاجية المبينة أعلاه، وأن الطبيب قد شرح لي طبيعة الحالة والإجراءات المقترحة وبدائلها.</p>
      ${signBlock(['الطبيب المعالج', 'المريض'])}`
  };
}

function buildDocHtml(code, doc, d, autoPrint) {
  const b = docBody(code, d);
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(b.title)} — ${esc(doc.doc_no || '')}</title><style>${DOC_CSS}</style></head>
<body><div class="doc">
  <div class="head"><div><h2>${esc(d.branch_name)}</h2><div>${esc(b.title)}</div></div>
  <div class="meta"><div>No: ${esc(doc.doc_no || '')}</div><div>${esc(fmtDate(doc.issued_at || new Date().toISOString()))}</div></div></div>
  <h1>${esc(b.title)}</h1>
  ${b.html}
</div>${autoPrint ? '<script>window.onload=function(){setTimeout(function(){window.print();},300);};</script>' : ''}</body></html>`;
}

// ===================== مكونات مشتركة =====================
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
        title={open ? t.legal.collapse : t.legal.expand}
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
            {t.legal.showMore} ({rows.length - shown})
          </button>
        </div>
      )}
    </>
  );
}

function GuarantorsTable({ list }) {
  const { t } = useLang();
  const l = t.legal;
  if (!list || list.length === 0) return <p style={{ color: 'var(--color-ink-soft)' }}>{l.noGuarantors}</p>;
  return (
    <div className="table-scroll">
      <table className="patients-table">
        <thead><tr><th>{l.gName}</th><th>{l.gNationalId}</th><th>{l.gPhone}</th></tr></thead>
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
    </div>
  );
}

function GuarantorsModal({ row, onClose }) {
  const { t } = useLang();
  const l = t.legal;
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/legal-cases/${row.id}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || res.status);
        setList(data.guarantors);
      } catch (err) {
        setError(l.loadError(err.message));
      }
    })();
  }, [row.id]);
  return (
    <Modal title={`${l.guarantors} — ${row.invoice_no || ''}`} width={560} onClose={onClose}>
      {error && <p style={{ color: 'var(--color-danger)' }}>{error}</p>}
      {list && <GuarantorsTable list={list} />}
    </Modal>
  );
}

function ReasonModal({ onSubmit, onClose, busy }) {
  const { t } = useLang();
  const l = t.legal;
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  function submit(e) {
    e.preventDefault();
    if (!reason.trim()) return setErr(l.reasonRequired);
    onSubmit(reason.trim());
  }
  return (
    <Modal title={l.returnToSales} width={460} onClose={onClose}>
      <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
        <label className="visit-field">
          <span>{l.reasonPrompt}</span>
          <textarea rows={4} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        </label>
        {err && <p style={{ color: 'var(--color-danger)', margin: 0 }}>{err}</p>}
        <div style={{ display: 'flex', gap: 12 }}>
          <button type="submit" disabled={busy}>{l.confirm}</button>
          <button type="button" className="secondary" onClick={onClose}>{l.cancel}</button>
        </div>
      </form>
    </Modal>
  );
}

// ===================== صفحة المراجعة =====================
function ReviewView({ caseId, currentUser, onBack, onChanged }) {
  const { t } = useLang();
  const l = t.legal;
  const [c, setC] = useState(null);
  const [tab, setTab] = useState('details');
  const [showSchedule, setShowSchedule] = useState(false);
  const [showReason, setShowReason] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    try {
      const res = await fetch(`${API_BASE}/legal-cases/${caseId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || res.status);
      setC(data);
      setError('');
    } catch (err) {
      setError(l.loadError(err.message));
    }
  }
  useEffect(() => { load(); }, [caseId]);

  async function post(url, body) {
    const res = await fetch(`${API_BASE}${url}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...(body || {}), acted_by: currentUser && currentUser.full_name })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || res.status);
    return data;
  }

  async function approve() {
    if (!window.confirm(l.approveConfirm)) return;
    setBusy(true);
    try {
      await post(`/legal-cases/${caseId}/approve`);
      onChanged(l.approved);
      onBack();
    } catch (err) {
      setError(l.actionError(err.message));
    } finally {
      setBusy(false);
    }
  }

  async function returnToSales(reason) {
    setBusy(true);
    try {
      await post(`/legal-cases/${caseId}/return-to-sales`, { reason });
      onChanged(l.returned);
      onBack();
    } catch (err) {
      setShowReason(false);
      setError(l.actionError(err.message));
    } finally {
      setBusy(false);
    }
  }

  // يفتح النافذة فورًا (قبل الانتظار) كي لا يحظرها المتصفح، ثم يصدر المستند ويكتب المحتوى
  async function printDoc(doc, mode) {
    let win = null;
    if (mode === 'print') {
      win = window.open('', '_blank');
      if (!win) return setError(l.popupBlocked);
    }
    try {
      const out = await post(`/legal-cases/${caseId}/documents/${doc.code}/issue`);
      setC(out.case);
      if (!out.document.available) { if (win) win.close(); return; }
      if (mode === 'print') {
        win.document.open();
        win.document.write(buildDocHtml(doc.code, out.document, out.case, true));
        win.document.close();
      } else {
        const blob = new Blob([buildDocHtml(doc.code, out.document, out.case, false)], { type: 'text/html;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${doc.code}-${String(out.document.doc_no).replace(/[\\/]/g, '_')}.html`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }
      setError('');
    } catch (err) {
      if (win) win.close();
      setError(l.actionError(err.message));
    }
  }

  if (!c) {
    return (
      <div className="card patients-card" style={{ padding: 16 }}>
        {error ? <p style={{ color: 'var(--color-danger)' }}>{error}</p> : <p>…</p>}
        <button type="button" className="secondary" onClick={onBack}>{l.backToList}</button>
      </div>
    );
  }

  const dl = c.deal;
  const inst = dl && dl.payment_type === 'installments';
  const inLegal = c.stage_code === 'Legal';
  const payLabel = !dl ? DASH : inst ? l.payInstallments : l.payCash;
  const sectionStyle = { border: '1px solid var(--color-border)', borderRadius: 'var(--radius)', padding: 14, display: 'grid', gap: 12 };
  const h3 = { fontSize: 15, margin: 0 };
  const ro = (label, value) => (
    <label className="visit-field"><span>{label}</span><input readOnly value={value == null || value === '' ? DASH : value} /></label>
  );

  return (
    <div className="patients-page">
      <div className="card patients-card" style={{ padding: 16, display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <h2 style={{ fontSize: 17, margin: 0 }}>{l.reviewTitle} {c.consultation_no}</h2>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {inLegal && <button type="button" style={{ background: 'var(--color-success)' }} disabled={busy} onClick={approve}>{l.approve}</button>}
            <button type="button" className="secondary" disabled={busy} onClick={() => setShowReason(true)}>
              {inLegal ? l.returnToSales : l.cancelDecision}
            </button>
            <button type="button" className="secondary" onClick={onBack}>{l.backToList}</button>
          </div>
        </div>

        {message && <p style={{ color: 'var(--color-success)', margin: 0 }}>{message}</p>}
        {error && <p style={{ color: 'var(--color-danger)', margin: 0 }}>{error}</p>}

        <section style={sectionStyle}>
          <div className="visit-form">
            {ro(l.invoiceNo, c.invoice_no)}
            {ro(l.referral, c.case_code)}
            {ro(l.patient, `${c.patient_code} — ${c.patient_name}`)}
            {ro(l.branch, c.branch_name)}
            {ro(l.paymentType, payLabel)}
            {ro(l.discount, dl ? fmt(dl.discount) : null)}
            {ro(l.finalAmount, dl ? fmt(dl.final_amount) : null)}
            {inst && ro(l.downPayment, fmt(dl.down_payment))}
            {inst && ro(l.installmentValue, c.installments.length ? fmt(c.installments[0].amount) : null)}
            {inst && ro(l.period, dl.period_days)}
            {inst && ro(l.firstDue, dl.first_due_date)}
            {inst && ro(l.installmentsCount, dl.installments_count)}
            {ro(l.guarantors, c.guarantors.length)}
            {ro(l.sentBy, c.sent_by)}
            {ro(l.sentAt, fmtDateTime(c.sent_at))}
            {ro(l.status, c.stage_name_ar)}
          </div>
          {inst && (
            <div>
              <button type="button" className="secondary" onClick={() => setShowSchedule(true)}>{l.schedule}</button>
            </div>
          )}
        </section>

        <div role="tablist" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', borderBottom: '1px solid var(--color-border)' }}>
          {[['details', l.tabDetails], ['clinic', l.tabClinic], ['guarantors', l.tabGuarantors], ['audit', l.tabAudit]].map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? '' : 'secondary'}
              style={{ borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }} onClick={() => setTab(k)}>{label}</button>
          ))}
        </div>

        {tab === 'details' && (
          <>
            <section style={sectionStyle}>
              <h3 style={h3}>{l.procedures}</h3>
              <div className="table-scroll">
                <table className="patients-table">
                  <thead><tr><th>{l.procedures}</th><th>{l.procTarget}</th><th>{l.qty}</th><th>{l.unitPrice}</th><th>{l.lineTotal}</th></tr></thead>
                  <tbody>
                    {c.procedure_groups.map((g) => (
                      <React.Fragment key={g.type_id == null ? 'none' : g.type_id}>
                        <tr><th colSpan={5} style={{ textAlign: 'start' }}>{g.type_name_ar}</th></tr>
                        {g.items.map((it) => (
                          <tr key={it.id}>
                            <td>{it.procedure_name_ar}</td>
                            <td>{it.scope === 'tooth' ? `${l.tooth} ${it.tooth_fdi}` : it.scope === 'jaw' ? (l.jaw[it.jaw] || it.jaw) : (it.unit_name_ar || DASH)}</td>
                            <td>{it.qty}</td>
                            <td>{fmt(it.unit_price)}</td>
                            <td>{fmt(it.line_total)}</td>
                          </tr>
                        ))}
                        <tr><td colSpan={4} style={{ fontWeight: 700 }}>{l.subtotal} {g.type_name_ar}</td><td style={{ fontWeight: 700 }}>{fmt(g.subtotal)}</td></tr>
                      </React.Fragment>
                    ))}
                    {c.procedure_groups.length === 0 && (
                      <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--color-ink-soft)' }}>{DASH}</td></tr>
                    )}
                    <tr><td colSpan={4} style={{ fontWeight: 700 }}>{l.grandTotal}</td><td style={{ fontWeight: 700 }}>{fmt(c.procedures_total)}</td></tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section style={sectionStyle}>
              <h3 style={h3}>{l.documents}</h3>
              <div className="table-scroll">
                <table className="patients-table">
                  <thead><tr><th>{l.docName}</th><th>{l.docStatus}</th><th>{l.docActions}</th></tr></thead>
                  <tbody>
                    {c.documents.map((d) => (
                      <tr key={d.code}>
                        <td>{d.name_ar}</td>
                        <td>
                          {!d.available
                            ? <span className="badge badge-neutral">{l.notAvailable}</span>
                            : d.issued
                              ? <span className="badge badge-success">{l.issuedNo(d.doc_no)}</span>
                              : <span className="badge badge-warning">{l.notIssued}</span>}
                        </td>
                        <td>
                          <div className="row-actions">
                            {d.available ? (
                              <>
                                <button type="button" onClick={() => printDoc(d, 'print')}>{l.printDoc}</button>
                                <button type="button" className="secondary" onClick={() => printDoc(d, 'draft')}>{l.draft}</button>
                              </>
                            ) : null}
                            <button type="button" className="secondary" disabled title={l.soon}>{l.attachSigned} ({l.soon})</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {tab === 'clinic' && (
          <section style={sectionStyle}>
            <div className="visit-form">
              {ro(l.branch, c.branch_name)}
              {ro(l.doctor, c.doctor_name)}
              {ro(l.consultationNo, c.consultation_no)}
              {ro(l.consultationDate, fmtDate(c.consultation_date))}
              {ro(l.planChosen, (dl && dl.plan_code) || c.chosen_plan_code)}
            </div>
          </section>
        )}

        {tab === 'guarantors' && <section style={sectionStyle}><GuarantorsTable list={c.guarantors} /></section>}

        {tab === 'audit' && (
          <section style={sectionStyle}>
            <div className="table-scroll">
              <table className="patients-table">
                <thead><tr><th>{l.auditWhen}</th><th>{l.auditAction}</th><th>{l.auditFrom}</th><th>{l.auditTo}</th><th>{l.auditReason}</th><th>{l.auditBy}</th></tr></thead>
                <tbody>
                  {c.events.map((e) => (
                    <tr key={e.id}>
                      <td>{fmtDateTime(e.at)}</td>
                      <td>{l.actions[e.action] || e.action}</td>
                      <td>{e.from_stage_ar || DASH}</td>
                      <td>{e.to_stage_ar || DASH}</td>
                      <td>{e.reason || DASH}</td>
                      <td>{e.by_user || DASH}</td>
                    </tr>
                  ))}
                  {c.events.length === 0 && (
                    <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--color-ink-soft)' }}>{l.noEvents}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      {showSchedule && (
        <Modal title={`${l.schedule} — ${c.invoice_no || ''}`} width={520} onClose={() => setShowSchedule(false)}>
          {c.installments.length === 0
            ? <p style={{ color: 'var(--color-ink-soft)' }}>{l.noSchedule}</p>
            : (
              <div className="table-scroll" style={{ maxHeight: 360, overflowY: 'auto' }}>
                <table className="patients-table">
                  <thead><tr><th>{l.seq}</th><th>{l.dueDate}</th><th>{l.amount}</th></tr></thead>
                  <tbody>
                    {c.installments.map((r) => (
                      <tr key={r.seq_no}><td>{r.seq_no}</td><td>{r.due_date}</td><td>{fmt(r.amount)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </Modal>
      )}
      {showReason && <ReasonModal busy={busy} onSubmit={returnToSales} onClose={() => setShowReason(false)} />}
    </div>
  );
}

// ===================== القائمة =====================
const emptyFilters = { q: '', branch_id: '', doctor_id: '', date_from: '', date_to: '' };
const emptyData = { counts: { awaiting: 0, history: 0 }, awaiting: [], history: [] };

export default function LegalCasesPage({ currentUser }) {
  const { t } = useLang();
  const l = t.legal;
  const [branches, setBranches] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [data, setData] = useState(emptyData);
  const [draft, setDraft] = useState(emptyFilters);
  const [filters, setFilters] = useState(emptyFilters);
  const [reviewId, setReviewId] = useState(null);
  const [guarantorsRow, setGuarantorsRow] = useState(null);
  const [reasonRow, setReasonRow] = useState(null);
  const [busy, setBusy] = useState(false);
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
      const res = await fetch(`${API_BASE}/legal-cases?${params}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || res.status);
      setData(body);
      setError('');
    } catch (err) {
      setData(emptyData);
      setError(l.loadError(err.message));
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

  async function cancelDecision(reason) {
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE}/legal-cases/${reasonRow.id}/return-to-sales`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason, acted_by: currentUser && currentUser.full_name })
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || res.status);
      setMessage(l.returned);
      setReasonRow(null);
      loadRows();
    } catch (err) {
      setReasonRow(null);
      setError(l.actionError(err.message));
    } finally {
      setBusy(false);
    }
  }

  if (reviewId) {
    return (
      <ReviewView
        caseId={reviewId}
        currentUser={currentUser}
        onBack={() => setReviewId(null)}
        onChanged={(msg) => { if (typeof msg === 'string') setMessage(msg); loadRows(); }}
      />
    );
  }

  const patientCells = (r) => (
    <>
      <td>{r.patient_code}</td>
      <td>
        <div>{r.patient_name}</div>
        {r.patient_national_id && <small style={{ color: 'var(--color-ink-soft)' }}>{r.patient_national_id}</small>}
      </td>
    </>
  );
  const guarantorCell = (r) => (
    <td>
      {r.guarantor_count}{' '}
      {r.guarantor_count > 0 && (
        <button type="button" className="secondary" style={{ padding: '2px 8px' }} onClick={() => setGuarantorsRow(r)}>{l.view}</button>
      )}
    </td>
  );

  const renderAwaitingRow = (r) => (
    <tr key={r.id}>
      <td>{r.invoice_no || DASH}</td>
      <td>{r.consultation_no}</td>
      {patientCells(r)}
      <td>{r.plan_code || DASH}</td>
      <td>{fmt(r.final_amount)}</td>
      {guarantorCell(r)}
      <td>{fmtDate(r.date)}</td>
      <td>
        <div className="row-actions">
          <button type="button" style={{ background: 'var(--color-success)' }} onClick={() => setReviewId(r.id)}>{l.review}</button>
        </div>
      </td>
    </tr>
  );

  const renderHistoryRow = (r) => (
    <tr key={r.id}>
      <td>{r.invoice_no || DASH}</td>
      <td>{r.consultation_no}</td>
      {patientCells(r)}
      <td>{r.plan_code || DASH}</td>
      <td>{fmt(r.final_amount)}</td>
      {guarantorCell(r)}
      <td>{fmtDate(r.date)}</td>
      <td><span className="badge badge-success">{r.stage_name_ar}</span></td>
      <td>
        <div className="row-actions">
          <button type="button" className="secondary" onClick={() => setReviewId(r.id)}>{l.view}</button>
          <button type="button" className="secondary" onClick={() => setReviewId(r.id)}>{l.print}</button>
          <button type="button" className="secondary" onClick={() => setReasonRow(r)}>{l.cancelDecision}</button>
        </div>
      </td>
    </tr>
  );

  return (
    <div className="patients-page">
      <div className="card patients-card" style={{ marginBottom: 16 }}>
        <form className="filter-bar no-print" onSubmit={submitSearch}>
          <select value={draft.branch_id} onChange={(e) => setD('branch_id', e.target.value)} aria-label={l.allBranches}>
            <option value="">{l.allBranches}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name_ar}</option>)}
          </select>
          <select value={draft.doctor_id} onChange={(e) => setD('doctor_id', e.target.value)} aria-label={l.allDoctors}>
            <option value="">{l.allDoctors}</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.display_name_ar}</option>)}
          </select>
          <input style={{ width: 260 }} value={draft.q} onChange={(e) => setD('q', e.target.value)} placeholder={l.searchPlaceholder} />
          <label className="filter-date">
            <span>{l.dateFrom}</span>
            <input type="date" value={draft.date_from} max={draft.date_to || undefined} onChange={(e) => setD('date_from', e.target.value)} />
          </label>
          <label className="filter-date">
            <span>{l.dateTo}</span>
            <input type="date" value={draft.date_to} min={draft.date_from || undefined} onChange={(e) => setD('date_to', e.target.value)} />
          </label>
          <button type="submit">{l.search}</button>
          <button type="button" className="secondary" onClick={clearFilters}>{l.clear}</button>
        </form>
        {message && <p style={{ color: 'var(--color-success)', margin: '0 16px 12px' }}>{message}</p>}
        {error && <p style={{ color: 'var(--color-danger)', margin: '0 16px 12px' }}>{error}</p>}
      </div>

      <Section title={l.sectionAwaiting} count={data.counts.awaiting}>
        <CasesTable rows={data.awaiting} headers={l.awaitingHeaders} empty={l.emptyAwaiting} renderRow={renderAwaitingRow} />
      </Section>

      <Section title={l.sectionHistory} count={data.counts.history}>
        <CasesTable rows={data.history} headers={l.historyHeaders} empty={l.emptyHistory} renderRow={renderHistoryRow} />
      </Section>

      {guarantorsRow && <GuarantorsModal row={guarantorsRow} onClose={() => setGuarantorsRow(null)} />}
      {reasonRow && <ReasonModal busy={busy} onSubmit={cancelDecision} onClose={() => setReasonRow(null)} />}
    </div>
  );
}
