import React, { useState } from 'react';
import Modal from './Modal.jsx';
import { useLang } from './i18n.jsx';
import { DEFAULT_THEME, PRIMARY_SWATCHES, applyTheme, loadTheme, saveTheme } from './theme.js';

const API_BASE = 'http://localhost:4000/api';

// نافذة تخصيص المظهر: اللون الرئيسي + فاتح/داكن + إعادة الضبط
export function ThemeModal({ onClose }) {
  const { t } = useLang();
  const th = t.theme;
  const [theme, setTheme] = useState(loadTheme);

  function change(next) {
    setTheme(next);
    applyTheme(next);
    saveTheme(next);
  }

  return (
    <Modal title={th.title} width={340} onClose={onClose}>
      <div style={{ display: 'grid', gap: 16 }}>
        <div>
          <div style={{ marginBottom: 8, fontWeight: 600 }}>{th.primary}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            {PRIMARY_SWATCHES.map((hex) => {
              const selected = theme.primary.toLowerCase() === hex;
              return (
                <button
                  key={hex} type="button" aria-label={hex} aria-pressed={selected}
                  onClick={() => change({ ...theme, primary: hex })}
                  style={{
                    height: 40, padding: 0, background: hex,
                    border: selected ? '3px solid var(--color-ink)' : '3px solid transparent',
                    boxShadow: selected ? '0 0 0 2px var(--color-surface) inset' : 'none'
                  }}
                />
              );
            })}
          </div>
        </div>

        <div>
          <div style={{ marginBottom: 8, fontWeight: 600 }}>{th.mode}</div>
          <div style={{ display: 'flex', gap: 8 }}>
            {[['light', th.light], ['dark', th.dark]].map(([mode, label]) => (
              <button
                key={mode} type="button" style={{ flex: 1 }}
                className={theme.mode === mode ? '' : 'secondary'}
                onClick={() => change({ ...theme, mode })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="secondary" onClick={() => change({ ...DEFAULT_THEME })}>{th.reset}</button>
          <button type="button" className="secondary" onClick={onClose}>{th.close}</button>
        </div>
      </div>
    </Modal>
  );
}

// نافذة تغيير كلمة المرور
export function ChangePasswordModal({ currentUser, onClose, onChanged }) {
  const { t } = useLang();
  const p = t.password;
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!current || !next || !confirm) return setError(p.required);
    if (next.length < 4) return setError(p.tooShort);
    if (next !== confirm) return setError(p.mismatch);
    if (next === current) return setError(p.sameAsCurrent);
    setError('');
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/me/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: currentUser.id, current_password: current, new_password: next })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || res.status);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const field = (label, value, setter, auto) => (
    <label className="visit-field">
      <span>{label}</span>
      <input type="password" autoFocus={auto} autoComplete="off" value={value} onChange={(e) => setter(e.target.value)} />
    </label>
  );

  return (
    <Modal title={p.title} width={400} onClose={onClose}>
      <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
        {field(p.current, current, setCurrent, true)}
        {field(p.next, next, setNext)}
        {field(p.confirm, confirm, setConfirm)}
        {error && <p style={{ color: 'var(--color-danger)', margin: 0 }}>{error}</p>}
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="submit" disabled={saving}>{p.save}</button>
          <button type="button" className="secondary" onClick={onClose}>{p.cancel}</button>
        </div>
      </form>
    </Modal>
  );
}
