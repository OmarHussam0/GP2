import React, { useState } from 'react';
import { useLang } from './i18n.jsx';

const API_BASE = 'http://localhost:4000/api';

export default function Login({ onLogin }) {
  const { t, dir, toggleLang } = useLang();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch(`${API_BASE}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || t.wizard.genericError);
        return;
      }
      onLogin(data);
    } catch (err) {
      setError(t.wizard.connectionError(err.message));
    }
  }

  return (
    <div
      dir={dir}
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--color-bg)',
        position: 'relative'
      }}
    >
      <button
        type="button"
        className="secondary"
        onClick={toggleLang}
        style={{ position: 'absolute', top: 20, insetInlineEnd: 20, padding: '6px 14px' }}
      >
        {t.topbar.langToggle}
      </button>

      <div className="card" style={{ width: 360 }}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <img src="/logo-icon.png" alt="Medical Support" style={{ height: 48, marginBottom: 8 }} />
          <h1 style={{ fontSize: 20, color: 'var(--color-ink)' }}>{t.login.title}</h1>
          <p style={{ color: 'var(--color-ink-soft)', fontSize: 13, margin: '4px 0 0' }}>
            {t.login.subtitle}
          </p>
        </div>
        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 12 }}>
          <label style={{ display: 'grid', gap: 4, fontSize: 14, color: 'var(--color-ink-soft)' }}>
            {t.login.username}
            <input value={username} onChange={(e) => setUsername(e.target.value)} required />
          </label>
          <label style={{ display: 'grid', gap: 4, fontSize: 14, color: 'var(--color-ink-soft)' }}>
            {t.login.password}
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {error && <p style={{ color: 'var(--color-danger)', fontSize: 13, margin: 0 }}>{error}</p>}
          <button type="submit" style={{ marginTop: 4 }}>{t.login.submit}</button>
        </form>
      </div>
    </div>
  );
}
