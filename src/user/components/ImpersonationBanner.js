import React from 'react';

export default function ImpersonationBanner({ leadName, onExit }) {
  return (
    <div
      role="status"
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 1200,
        background: 'linear-gradient(90deg, rgba(10,132,255,0.18), rgba(240,185,11,0.12))',
        borderBottom: '1px solid rgba(10,132,255,0.35)',
        padding: '10px 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        fontSize: 13,
        color: '#eaecef',
      }}
    >
      <span>
        <strong style={{ color: '#64b5ff' }}>Preview mode</strong>
        {' — '}
        Viewing {leadName || 'client'} account as admin. Balances and history load from the server when your admin session is active.
      </span>
      {onExit && (
        <button type="button" className="ui-btn ui-btn--secondary" style={{ flexShrink: 0, padding: '6px 12px', fontSize: 12 }} onClick={onExit}>
          Exit preview
        </button>
      )}
    </div>
  );
}
