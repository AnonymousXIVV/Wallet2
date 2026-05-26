import React, { useState, useEffect, useCallback } from 'react';
import {
  listAdminNotificationsPage,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
} from '../../adminApi';

export default function AdminNotificationsInbox({ pollMs = 30000 }) {
  const [rows, setRows] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const data = await listAdminNotificationsPage({ limit: 50 });
      setRows(data.notifications || []);
      setUnreadCount(data.unreadCount ?? 0);
      setError('');
    } catch (e) {
      setError(e?.message || 'Could not load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, pollMs);
    return () => clearInterval(id);
  }, [load, pollMs]);

  const handleRead = async (id) => {
    try {
      await markAdminNotificationRead(id);
      setRows((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (_) { /* ignore */ }
  };

  const handleReadAll = async () => {
    try {
      await markAllAdminNotificationsRead();
      setRows((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (_) { /* ignore */ }
  };

  if (loading && rows.length === 0) {
    return <p style={{ color: '#848E9C', fontSize: 13 }}>Loading notifications…</p>;
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <span style={{ fontSize: 12, color: '#848E9C' }}>
          {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
        </span>
        {unreadCount > 0 && (
          <button type="button" className="aax-small-btn" onClick={handleReadAll}>
            Mark all read
          </button>
        )}
      </div>
      {error && <p style={{ color: '#F6465D', fontSize: 13 }}>{error}</p>}
      {rows.length === 0 ? (
        <p style={{ color: '#848E9C', fontSize: 13 }}>No admin alerts yet — withdrawals, KYC, and messages appear here.</p>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {rows.map((n) => (
            <li
              key={n.id}
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: n.read ? 'transparent' : 'rgba(240,185,11,0.08)',
                border: `1px solid ${n.read ? '#2B3139' : 'rgba(240,185,11,0.25)'}`,
                cursor: n.read ? 'default' : 'pointer',
              }}
              onClick={() => !n.read && handleRead(n.id)}
            >
              <div style={{ fontWeight: 600, fontSize: 13, color: '#EAECEF' }}>{n.title || n.kind}</div>
              {n.body && <div style={{ fontSize: 12, color: '#848E9C', marginTop: 4 }}>{n.body}</div>}
              <div style={{ fontSize: 11, color: '#5E6673', marginTop: 6 }}>
                {n.createdAt ? new Date(n.createdAt).toLocaleString() : ''}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
