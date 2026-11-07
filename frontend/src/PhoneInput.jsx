import React, { useState } from 'react';
import { useLang } from './i18n.jsx';

// صيغة الهاتف الموحدة: 9627 + 8 أرقام (12 رقمًا)
export const PHONE_PREFIX = '9627';
export const PHONE_RE = /^9627\d{8}$/;

export const isValidPhone = (v) => PHONE_RE.test(String(v ?? ''));

// فارغ مسموح لغير المطلوب؛ وإلا يجب أن يطابق الصيغة كاملة
export const isPhoneOk = (v, required = false) => {
  const s = String(v ?? '');
  return s === '' ? !required : PHONE_RE.test(s);
};

const digitsOnly = (s) => String(s ?? '').replace(/\D/g, '');

// يستخرج الجزء القابل للتعديل (حتى 8 أرقام) من قيمة مكتوبة أو ملصوقة
function toEditable(raw) {
  let d = digitsOnly(raw);
  if (d.startsWith(PHONE_PREFIX)) d = d.slice(PHONE_PREFIX.length);
  return d.slice(0, 8);
}

/**
 * حقل هاتف موحد: بادئة 9627 ثابتة ويكتب المستخدم 8 أرقام فقط.
 * value / onChange يتعاملان مع القيمة الكاملة (12 رقمًا) أو '' إذا كان الحقل فارغًا.
 * إن كان في السجل رقم قديم لا يبدأ بـ 9627 يُعرض كما هو ويبقى غير صالح حتى يُصحَّح.
 */
export default function PhoneInput({ value, onChange, required = false, readOnly = false, showError, style }) {
  const { t } = useLang();
  const [touched, setTouched] = useState(false);
  const v = String(value ?? '');
  const legacy = v !== '' && !/^9627\d{0,8}$/.test(v);
  const ok = isPhoneOk(v, required);
  const show = showError !== undefined ? showError : (touched || v !== '');
  const invalid = !ok && show;

  const boxStyle = {
    display: 'flex', alignItems: 'center', direction: 'ltr', gap: 0,
    border: `1px solid ${invalid ? 'var(--color-danger)' : 'var(--color-border, #ccc)'}`,
    borderRadius: 'var(--radius-sm, 6px)', overflow: 'hidden', ...style
  };
  const inner = { border: 'none', outline: 'none', flex: 1, minWidth: 0, background: 'transparent', direction: 'ltr', textAlign: 'start' };

  return (
    <>
      <div style={boxStyle}>
        {!legacy && (
          <span
            aria-hidden="true"
            style={{ padding: '0 8px', userSelect: 'none', color: 'var(--color-ink-soft)', background: 'var(--color-bg, #f3f3f3)', alignSelf: 'stretch', display: 'flex', alignItems: 'center', fontWeight: 600 }}
          >
            {PHONE_PREFIX}
          </span>
        )}
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          readOnly={readOnly}
          aria-invalid={invalid || undefined}
          placeholder={legacy ? undefined : 'XXXXXXXX'}
          maxLength={legacy ? 12 : 8}
          value={legacy ? v : v.slice(PHONE_PREFIX.length)}
          style={inner}
          onBlur={() => setTouched(true)}
          onChange={(e) => {
            if (legacy) {
              // رقم قديم: أرقام فقط، وإن بدأ بـ 9627 ينتقل للوضع العادي
              const d = digitsOnly(e.target.value).slice(0, 12);
              onChange(d);
              return;
            }
            const ed = toEditable(e.target.value);
            onChange(ed === '' ? '' : PHONE_PREFIX + ed);
          }}
        />
      </div>
      {invalid && (
        <small role="alert" style={{ color: 'var(--color-danger)' }}>{t.common.phoneInvalid}</small>
      )}
    </>
  );
}
