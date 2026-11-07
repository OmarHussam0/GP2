import React from 'react';

export default function Modal({ title, onClose, children, width = 460, className = '' }) {
  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(31, 37, 36, 0.45)',
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        padding: '40px 16px',
        zIndex: 50
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`card ${className}`.trim()}
        style={{ width, maxHeight: '85vh', overflowY: 'auto' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h2 style={{ fontSize: 16 }}>{title}</h2>
          <button type="button" className="secondary" onClick={onClose} style={{ padding: '4px 10px' }}>
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
