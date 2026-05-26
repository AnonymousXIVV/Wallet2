import React, { useState, useEffect, useCallback } from 'react';
import { listDepositRequests, approveDepositRequest, rejectDepositRequest } from '../../adminApi';
import MessageReasonPicker from '../MessageReasonPicker/MessageReasonPicker';
import {
  DEPOSIT_REJECTION_REASONS,
  DEPOSIT_APPROVAL_MESSAGES,
} from '../../data/messageCatalogs';
import './deposit-modal.css';

const REJECTION_REASONS = DEPOSIT_REJECTION_REASONS;
const APPROVAL_MESSAGES = DEPOSIT_APPROVAL_MESSAGES;
const REJECTION_CATEGORIES  = Object.keys(REJECTION_REASONS);
const APPROVAL_CATEGORIES   = Object.keys(APPROVAL_MESSAGES);

const STATUS_COLORS = {
  Pending:  { bg: 'rgba(240,185,11,0.12)',  color: '#F0B90B',  border: 'rgba(240,185,11,0.3)'  },
  Approved: { bg: 'rgba(14,203,129,0.1)',   color: '#0ECB81',  border: 'rgba(14,203,129,0.3)'  },
  Rejected: { bg: 'rgba(246,70,93,0.1)',    color: '#F6465D',  border: 'rgba(246,70,93,0.3)'   },
  Cancelled:{ bg: 'rgba(132,142,156,0.12)', color: '#848E9C',  border: 'rgba(132,142,156,0.3)' },
};

function StatusBadge({ status }) {
  const s = STATUS_COLORS[status] || STATUS_COLORS.Cancelled;
  return (
    <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 20,
      background: s.bg, color: s.color, border: `1px solid ${s.border}`, letterSpacing: 0.4 }}>
      {status}
    </span>
  );
}

function fmtAmt(n, asset) {
  const v = parseFloat(n || 0);
  const decimals = asset === 'BTC' ? 8 : asset === 'ETH' ? 6 : 2;
  return v.toFixed(decimals).replace(/\.?0+$/, '') + ' ' + (asset || '');
}

function timeAgo(iso) {
  if (!iso) return '—';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export default function DepositRequests() {
  const [items, setItems]             = useState([]);
  const [total, setTotal]             = useState(0);
  const [loading, setLoading]         = useState(true);
  const [statusFilter, setStatusFilter] = useState('Pending');
  const [offset, setOffset]           = useState(0);
  const limit = 20;

  const [actionItem, setActionItem]   = useState(null);
  const [actionNote, setActionNote]   = useState('');
  const [selectedReason, setSelectedReason] = useState(null);
  const [useCustomReason, setUseCustomReason] = useState(false);
  const [actionBusy, setActionBusy]   = useState(false);
  const [actionError, setActionError] = useState('');
  const [toast, setToast]             = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { items: rows, total: t } = await listDepositRequests({ status: statusFilter, limit, offset });
      setItems(rows);
      setTotal(t);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, offset]);

  useEffect(() => { load(); }, [load]);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(''), 3500); };

  const openAction = (item, mode) => {
    setActionItem({ item, mode });
    setActionNote('');
    setSelectedReason(null);
    setUseCustomReason(false);
    setActionError('');
  };

  const handleSelectReason = (r) => {
    setSelectedReason(r);
    setActionNote(r.message);
    setUseCustomReason(false);
  };

  const handleAction = async () => {
    if (!actionItem) return;
    if (actionItem.mode === 'reject' && !actionNote.trim()) {
      setActionError('Please select or enter a rejection reason.');
      return;
    }
    setActionBusy(true);
    setActionError('');
    try {
      if (actionItem.mode === 'approve') {
        await approveDepositRequest(actionItem.item.id, actionNote);
        showToast(`✅ Deposit approved — ${fmtAmt(actionItem.item.amountDisplay, actionItem.item.asset)} credited to ${actionItem.item.userName}`);
      } else {
        await rejectDepositRequest(actionItem.item.id, {
          reason: actionNote,
          code: selectedReason?.code || '',
        });
        showToast(`❌ Deposit rejected — client notified`);
      }
      setActionItem(null);
      load();
    } catch (e) {
      setActionError(e.message || 'Action failed');
    } finally {
      setActionBusy(false);
    }
  };

  const isApprove = actionItem?.mode === 'approve';

  return (
    <div style={{ padding: 24 }}>
      {toast && (
        <div style={{ position: 'fixed', top: 20, right: 20, zIndex: 9999, background: '#1E2329', border: '1px solid #2B3139',
          borderRadius: 10, padding: '12px 20px', color: '#EAECEF', fontSize: 14, boxShadow: '0 4px 20px rgba(0,0,0,0.5)' }}>
          {toast}
        </div>
      )}

      {/* Action Modal */}
      {actionItem && (
        <div className="dr-modal-overlay" onClick={() => !actionBusy && setActionItem(null)}>
          <div className="dr-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="dr-modal__header">
              <h3 className="dr-modal__title">
                {isApprove ? 'Approve deposit' : 'Reject deposit'}
              </h3>
              <p className="dr-modal__subtitle">
                {fmtAmt(actionItem.item.amountDisplay, actionItem.item.asset)} — {actionItem.item.userName}
              </p>
            </div>

            <div className="dr-modal__body">
              <div className="dr-modal-summary">
                {[
                  ['Client', `${actionItem.item.userName} · ${actionItem.item.userEmail}`, ''],
                  ['Amount', fmtAmt(actionItem.item.amountDisplay, actionItem.item.asset), 'amount'],
                  ['Address', actionItem.item.address || '—', 'mono'],
                  actionItem.item.network ? ['Network', actionItem.item.network, ''] : null,
                ].filter(Boolean).map(([k, v, variant]) => (
                  <div key={k} className="dr-modal-summary__row">
                    <span className="dr-modal-summary__key">{k}</span>
                    <span className={`dr-modal-summary__val${variant === 'amount' ? ' dr-modal-summary__val--amount' : ''}${variant === 'mono' ? ' dr-modal-summary__val--mono' : ''}`}>
                      {v}
                    </span>
                  </div>
                ))}
              </div>

              <p className="dr-modal-section-label">
                {isApprove ? 'Select approval message' : 'Select rejection reason'}
              </p>

              {!useCustomReason && (
                <div className="dr-modal-picker-wrap">
                  <MessageReasonPicker
                    catalog={isApprove ? APPROVAL_MESSAGES : REJECTION_REASONS}
                    categories={isApprove ? APPROVAL_CATEGORIES : REJECTION_CATEGORIES}
                    onSelect={handleSelectReason}
                    selectedCode={selectedReason?.code}
                  />
                </div>
              )}

              <label className="dr-modal-check">
                <input
                  type="checkbox"
                  checked={useCustomReason}
                  onChange={(e) => {
                    setUseCustomReason(e.target.checked);
                    if (e.target.checked) { setSelectedReason(null); setActionNote(''); }
                    else setActionNote(selectedReason?.message || '');
                  }}
                />
                <span>Write a custom message instead</span>
              </label>

              {selectedReason && !useCustomReason && (
                <div className={`dr-modal-preview ${isApprove ? 'dr-modal-preview--approve' : 'dr-modal-preview--reject'}`}>
                  <div className={`dr-modal-preview__title${isApprove ? ' dr-modal-preview__title--approve' : ''}`}>
                    {selectedReason.label}
                    <span style={{ color: '#848e9c', fontWeight: 400 }}> ({selectedReason.code})</span>
                  </div>
                  <div className="dr-modal-preview__body">{selectedReason.message}</div>
                </div>
              )}

              <label className="dr-modal__label">
                {useCustomReason
                  ? 'Custom message (sent to client)'
                  : selectedReason
                    ? 'Message preview (sent to client)'
                    : isApprove ? 'Internal note (optional)' : 'Message (sent to client)'}
              </label>
              <textarea
                className="dr-modal__textarea"
                value={actionNote}
                onChange={(e) => setActionNote(e.target.value)}
                placeholder={isApprove
                  ? 'Select an approval message above, or write a custom note…'
                  : 'Select a rejection reason above, or write a custom message…'}
                readOnly={!useCustomReason && !!selectedReason}
              />
            </div>

            <div className="dr-modal__footer">
              {actionError && <div className="dr-modal__error">{actionError}</div>}
              <div className="dr-modal__actions">
                <button type="button" className="dr-modal__btn dr-modal__btn--ghost" onClick={() => setActionItem(null)} disabled={actionBusy}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={`dr-modal__btn ${isApprove ? 'dr-modal__btn--approve' : 'dr-modal__btn--reject'}`}
                  onClick={handleAction}
                  disabled={actionBusy || (!isApprove && !actionNote.trim())}
                >
                  {actionBusy ? 'Processing…' : isApprove ? 'Confirm & credit balance' : 'Reject & notify client'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: 0, color: '#EAECEF', fontSize: 20 }}>📥 Deposit Requests</h2>
          <p style={{ margin: '4px 0 0', color: '#848E9C', fontSize: 13 }}>
            Review client-reported deposits and credit balances upon verification. 30+ categorized messages for both approval and rejection.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {(['Pending', 'Approved', 'Rejected', '']).map(s => (
            <button key={s} onClick={() => { setStatusFilter(s); setOffset(0); }}
              style={{ padding: '6px 14px', borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                background: statusFilter === s ? '#F0B90B' : 'transparent',
                color: statusFilter === s ? '#1A1D23' : '#848E9C',
                border: `1px solid ${statusFilter === s ? '#F0B90B' : '#2B3139'}` }}>
              {s || 'All'}
            </button>
          ))}
          <button onClick={load}
            style={{ padding: '6px 12px', borderRadius: 8, background: 'transparent',
              border: '1px solid #2B3139', color: '#848E9C', cursor: 'pointer', fontSize: 13 }}>
            <i className="fas fa-sync-alt" style={{ marginRight: 4 }} />Refresh
          </button>
        </div>
      </div>

      {/* Table */}
      <div style={{ background: '#1E2329', border: '1px solid #2B3139', borderRadius: 12, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#848E9C' }}>
            <i className="fas fa-spinner fa-spin" style={{ fontSize: 20, marginBottom: 10, display: 'block' }} />
            Loading deposit requests…
          </div>
        ) : items.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center', color: '#848E9C' }}>
            <i className="fas fa-inbox" style={{ fontSize: 32, marginBottom: 12, display: 'block', opacity: 0.4 }} />
            <div style={{ fontWeight: 600, marginBottom: 4 }}>No deposit requests</div>
            <div style={{ fontSize: 13 }}>
              {statusFilter ? `No ${statusFilter.toLowerCase()} deposit requests found.` : 'No deposit requests yet.'}
            </div>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #2B3139' }}>
                {['Client', 'Asset / Amount', 'Address', 'Network', 'Status', 'Submitted', 'Actions'].map(h => (
                  <th key={h} style={{ padding: '12px 16px', textAlign: 'left', color: '#848E9C',
                    fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((item, i) => (
                <tr key={item.id}
                  style={{ borderBottom: i < items.length - 1 ? '1px solid #2B3139' : 'none',
                    background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.01)' }}>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ fontWeight: 600, color: '#EAECEF' }}>{item.userName}</div>
                    <div style={{ fontSize: 11, color: '#848E9C' }}>{item.userEmail}</div>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ fontWeight: 700, color: '#F0B90B', fontSize: 15 }}>
                      {fmtAmt(item.amountDisplay, item.asset)}
                    </div>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ fontFamily: 'monospace', fontSize: 11, color: '#848E9C',
                      background: '#0B0E11', padding: '2px 6px', borderRadius: 4 }}>
                      {item.address?.slice(0, 16)}…
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px', color: '#848E9C' }}>
                    {item.network || <span style={{ opacity: 0.4 }}>—</span>}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <StatusBadge status={item.status} />
                    {item.status === 'Approved' && item.decidedByName && (
                      <div style={{ fontSize: 10, color: '#848E9C', marginTop: 3 }}>by {item.decidedByName}</div>
                    )}
                  </td>
                  <td style={{ padding: '12px 16px', color: '#848E9C', whiteSpace: 'nowrap' }}>
                    {timeAgo(item.createdAt)}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    {item.status === 'Pending' ? (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button onClick={() => openAction(item, 'approve')}
                          style={{ padding: '5px 12px', background: 'rgba(14,203,129,0.12)',
                            border: '1px solid rgba(14,203,129,0.3)', borderRadius: 6,
                            color: '#0ECB81', cursor: 'pointer', fontWeight: 600, fontSize: 12 }}>
                          Approve
                        </button>
                        <button onClick={() => openAction(item, 'reject')}
                          style={{ padding: '5px 12px', background: 'rgba(246,70,93,0.1)',
                            border: '1px solid rgba(246,70,93,0.3)', borderRadius: 6,
                            color: '#F6465D', cursor: 'pointer', fontWeight: 600, fontSize: 12 }}>
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span style={{ color: '#848E9C', fontSize: 12 }}>
                        {item.status === 'Approved' ? '✓ Processed' : '✗ Declined'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {total > limit && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 12, marginTop: 16 }}>
          <button onClick={() => setOffset(Math.max(0, offset - limit))} disabled={offset === 0}
            style={{ padding: '6px 16px', background: 'transparent', border: '1px solid #2B3139',
              borderRadius: 8, color: '#848E9C', cursor: offset === 0 ? 'not-allowed' : 'pointer', fontSize: 13 }}>
            ← Previous
          </button>
          <span style={{ fontSize: 13, color: '#848E9C' }}>
            {offset + 1}–{Math.min(offset + limit, total)} of {total}
          </span>
          <button onClick={() => setOffset(offset + limit)} disabled={offset + limit >= total}
            style={{ padding: '6px 16px', background: 'transparent', border: '1px solid #2B3139',
              borderRadius: 8, color: '#848E9C', cursor: offset + limit >= total ? 'not-allowed' : 'pointer', fontSize: 13 }}>
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
