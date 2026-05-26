import React, { useState, useEffect, useCallback } from 'react';
import { listAdminWithdrawals, approveWithdrawal, rejectWithdrawal } from '../../adminApi';
import { assetDivisor } from '../../../shared/assetDivisors';
import '../DepositRequests/deposit-modal.css';

// ============================================================================
// Rejection reason catalog — 6 categories with ~30 coded reasons.
// The message text is sent to the client in their notification.
// ============================================================================
const REJECTION_REASONS = {
  'Regional / Geographic': [
    { code: 'REGION_RESTRICTED',  label: 'Geographic restriction',
      message: 'Your region is currently restricted from this withdrawal service. Please contact our support team for more information.' },
    { code: 'COUNTRY_NOT_SUPPORTED', label: 'Country not supported',
      message: 'Withdrawals to your country of registration are not currently available through this method.' },
    { code: 'CURRENCY_RESTRICTION', label: 'Currency restriction',
      message: 'Your local currency is not supported for this withdrawal corridor at this time.' },
    { code: 'CROSS_BORDER_LIMIT',  label: 'Cross-border limit exceeded',
      message: 'This withdrawal exceeds the permitted cross-border transfer limit for your region.' },
    { code: 'SANCTIONS_MATCH',    label: 'Sanctions screening hold',
      message: 'This transaction has been flagged during our sanctions screening process. Our compliance team will contact you with next steps.' },
  ],
  'Bank / Card Type': [
    { code: 'BANK_NOT_SUPPORTED',  label: 'Bank not in our network',
      message: 'Your bank is not currently part of our supported payment network. Please use an alternative bank account.' },
    { code: 'CARD_TYPE_REJECTED',  label: 'Card type not supported',
      message: 'This card type cannot receive transfers at this time. Please use a debit or credit card from a major network (Visa, Mastercard).' },
    { code: 'ISSUER_DECLINED',     label: 'Card issuer declined',
      message: 'Your card issuer has declined this transfer. Please contact your bank or try a different card.' },
    { code: 'PREPAID_NOT_ALLOWED', label: 'Prepaid / gift card restriction',
      message: 'Prepaid and gift cards are not eligible for withdrawals. Please use a bank-issued card or account.' },
    { code: 'VIRTUAL_CARD_REJECTED', label: 'Virtual card not eligible',
      message: 'Virtual cards cannot receive fiat withdrawals. Please use a physical card or bank account.' },
    { code: 'ROUTING_INVALID',     label: 'Invalid bank details',
      message: 'The provided bank routing number or account details could not be validated. Please check your details and resubmit.' },
    { code: 'IBAN_INVALID',        label: 'IBAN verification failed',
      message: 'The provided IBAN could not be verified by our payment processor. Please check your IBAN and try again.' },
    { code: 'SWIFT_UNSUPPORTED',   label: 'SWIFT not available',
      message: 'SWIFT transfers are not available for your account type at this time. Please use an alternative method.' },
  ],
  'Regulatory / Compliance': [
    { code: 'AML_HOLD',            label: 'AML review hold',
      message: 'Your transaction requires additional anti-money laundering review. Our compliance team will contact you within 1–2 business days.' },
    { code: 'KYC_INSUFFICIENT',    label: 'Additional KYC required',
      message: 'Additional identity verification is required for this withdrawal amount. Please upgrade your verification level in your account settings.' },
    { code: 'COMPLIANCE_REVIEW',   label: 'Account compliance review',
      message: 'Your account is currently under a compliance review. Withdrawals are temporarily suspended pending completion.' },
    { code: 'SOURCE_OF_FUNDS',     label: 'Source of funds required',
      message: 'We require documentation confirming the source of these funds before processing. Please contact our compliance team.' },
    { code: 'TAX_REPORTING',       label: 'Tax documentation required',
      message: 'This transaction requires supporting tax documentation before it can be processed. Please contact support.' },
    { code: 'PEP_SCREENING',       label: 'Enhanced due diligence',
      message: 'This transaction requires enhanced due diligence screening. Our team will contact you with the required steps.' },
  ],
  'Security': [
    { code: 'SUSPICIOUS_ACTIVITY', label: 'Suspicious activity detected',
      message: 'A security hold has been placed on this transaction due to unusual activity patterns. Please contact support to verify your identity.' },
    { code: 'FRAUD_FLAG',          label: 'Fraud prevention hold',
      message: 'This transaction was flagged by our fraud prevention system. For your protection, please contact our security team to complete verification.' },
    { code: 'VELOCITY_LIMIT',      label: 'Transaction velocity limit',
      message: 'Too many withdrawal attempts have been made in a short period. Please wait 24 hours before attempting another withdrawal.' },
    { code: 'DEVICE_MISMATCH',     label: 'Unrecognized device / session',
      message: 'This withdrawal was initiated from an unrecognized device. Please verify your identity through our security process before retrying.' },
    { code: 'IP_MISMATCH',         label: 'Unusual login location',
      message: 'This transaction originated from an unusual location. For your security, please verify your identity with our team.' },
    { code: 'ACCOUNT_REVIEW',      label: 'Account security review',
      message: 'Your account is temporarily under a security review. All withdrawals are suspended pending completion of the review.' },
  ],
  'Technical': [
    { code: 'BANK_TIMEOUT',        label: 'Bank network timeout',
      message: 'The connection to your bank timed out. This is a temporary issue — please retry your withdrawal.' },
    { code: 'NETWORK_ERROR',       label: 'Payment network error',
      message: 'A temporary error occurred with our payment network. Please retry in a few minutes. If the issue persists, contact support.' },
    { code: 'MAINTENANCE',         label: 'Banking partner maintenance',
      message: 'Our banking partner is currently undergoing scheduled maintenance. Please retry in a few hours.' },
    { code: 'PROCESSING_LIMIT',    label: 'Daily processing limit reached',
      message: 'Daily processing limits on our banking partner side have been reached. Please retry tomorrow or contact support.' },
    { code: 'DUPLICATE_DETECTED',  label: 'Duplicate transaction',
      message: 'A similar transaction was recently submitted. Please wait before submitting another withdrawal to prevent duplicates.' },
  ],
  'Amount / Limits': [
    { code: 'MINIMUM_NOT_MET',     label: 'Below minimum threshold',
      message: 'Your withdrawal amount is below the minimum required for this method. Please increase the amount and resubmit.' },
    { code: 'MAXIMUM_EXCEEDED',    label: 'Exceeds account limit',
      message: 'This amount exceeds the maximum withdrawal limit for your account verification tier. Please request a smaller amount or upgrade your account.' },
    { code: 'DAILY_LIMIT_REACHED', label: 'Daily limit reached',
      message: 'You have reached your daily withdrawal limit. Please try again after midnight UTC, or contact support to increase your limit.' },
    { code: 'INSUFFICIENT_LIQUIDITY', label: 'Temporary liquidity constraint',
      message: 'Insufficient liquidity is available at this time for this amount. Please try a smaller amount or contact support.' },
  ],
};

const APPROVAL_MESSAGES = {
  'Standard Release': [
    { code: 'STD_PROCESSED',          label: 'Withdrawal processed successfully',
      message: 'Your withdrawal has been processed and the funds have been dispatched to your specified address. Please allow 1–3 business days for the transfer to reflect.' },
    { code: 'STD_SENT',               label: 'Funds sent to destination',
      message: 'Your withdrawal has been approved and the funds have been sent to your designated destination. A confirmation will be provided once the transfer settles.' },
    { code: 'STD_RELEASED',           label: 'Funds released from account',
      message: 'Your withdrawal request has been reviewed and approved. The requested funds have been released and are en route to your destination address.' },
    { code: 'STD_QUEUED_SETTLEMENT',  label: 'Queued for next settlement batch',
      message: 'Your withdrawal has been approved and queued for the next settlement batch. Funds will be dispatched within 1 business day.' },
  ],
  'Expedited / Priority': [
    { code: 'EXP_PRIORITY',           label: 'Priority-processed withdrawal',
      message: 'Your withdrawal has been priority-processed and the funds are being dispatched immediately to your specified address.' },
    { code: 'EXP_SAME_DAY',           label: 'Same-day processing confirmed',
      message: 'Your withdrawal has been approved for same-day processing. The funds will be dispatched before the close of the current business day.' },
    { code: 'EXP_MANUAL_OVERRIDE',    label: 'Manually expedited by operations team',
      message: 'Your withdrawal has been manually reviewed and expedited by our operations team. The funds are being released as a priority transfer.' },
    { code: 'EXP_VIP',                label: 'VIP client — express dispatch',
      message: 'As a valued client, your withdrawal has been given express handling. Funds have been dispatched and should arrive ahead of standard timelines.' },
  ],
  'Compliance Cleared': [
    { code: 'COMP_AML_CLEARED',       label: 'AML review completed — released',
      message: 'Your withdrawal has completed our anti-money laundering review process. The funds have been cleared and dispatched to your destination.' },
    { code: 'COMP_KYC_CLEARED',       label: 'KYC verification cleared — released',
      message: 'Your identity verification has been confirmed. Your pending withdrawal has been released and the funds are now in transit.' },
    { code: 'COMP_ENHANCED_CLEARED',  label: 'Enhanced due diligence cleared',
      message: 'Your account has successfully passed our enhanced due diligence review. Your withdrawal has been approved and funds dispatched accordingly.' },
    { code: 'COMP_SOURCE_CLEARED',    label: 'Source of funds verified — released',
      message: 'The source of funds documentation has been reviewed and verified. Your withdrawal has been approved and is being processed immediately.' },
  ],
  'Partial / Adjusted': [
    { code: 'PART_FEE_DEDUCTED',      label: 'Approved — network fee deducted',
      message: 'Your withdrawal has been approved. Please note that applicable network fees have been deducted from the sent amount. The net transfer has been dispatched.' },
    { code: 'PART_REDUCED_LIMIT',     label: 'Partial approval — tier limit applied',
      message: 'A partial withdrawal has been approved up to your current account tier limit. The approved amount has been dispatched. Please contact support to upgrade your withdrawal limit.' },
    { code: 'PART_HOLDING',           label: 'Approved with brief holding period',
      message: 'Your withdrawal has been approved. In accordance with our standard policy, a brief holding period applies before the funds are fully dispatched to your destination.' },
  ],
};

const APPROVAL_CATEGORIES = Object.keys(APPROVAL_MESSAGES);
const CATEGORIES = Object.keys(REJECTION_REASONS);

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

function fmtAmt(minorAmt, asset) {
  const divisor = assetDivisor(asset);
  const decimals = asset === 'BTC' ? 8 : asset === 'ETH' ? 6 : 2;
  const v = (Number(minorAmt || 0) / divisor).toFixed(decimals);
  return v.replace(/\.?0+$/, '') + ' ' + (asset || '');
}

function timeAgo(iso) {
  if (!iso) return '—';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function MessagePicker({ catalog, categories, onSelect, selectedCode, accentColor }) {
  const [activeCategory, setActiveCategory] = useState(categories[0]);
  return (
    <div style={{ border: '1px solid #2B3139', borderRadius: 10, overflow: 'hidden' }}>
      <div style={{ display: 'flex', background: '#0B0E11', overflowX: 'auto', borderBottom: '1px solid #2B3139' }}>
        {categories.map(cat => (
          <button key={cat} onClick={() => setActiveCategory(cat)}
            style={{ padding: '8px 14px', background: activeCategory === cat ? '#1E2329' : 'transparent',
              border: 'none', borderBottom: activeCategory === cat ? `2px solid ${accentColor}` : '2px solid transparent',
              color: activeCategory === cat ? accentColor : '#848E9C', cursor: 'pointer',
              fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap', letterSpacing: 0.3 }}>
            {cat}
          </button>
        ))}
      </div>
      <div style={{ maxHeight: 190, overflowY: 'auto', background: '#161A1E' }}>
        {catalog[activeCategory].map(r => (
          <div key={r.code} onClick={() => onSelect(r)}
            style={{ padding: '10px 14px', cursor: 'pointer', borderBottom: '1px solid #1E2329',
              background: selectedCode === r.code ? `rgba(${accentColor === '#0ECB81' ? '14,203,129' : '132,142,156'},0.12)` : 'transparent',
              borderLeft: selectedCode === r.code ? `3px solid ${accentColor}` : '3px solid transparent',
              transition: 'background 0.15s' }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#EAECEF' }}>{r.label}</div>
            <div style={{ fontSize: 11, color: '#848E9C', marginTop: 2, lineHeight: 1.4 }}>
              {r.message.slice(0, 90)}…
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function RejectionPicker({ onSelect, selectedCode }) {
  return <MessagePicker catalog={REJECTION_REASONS} categories={CATEGORIES} onSelect={onSelect} selectedCode={selectedCode} accentColor="#848E9C" />;
}

function ApprovalPicker({ onSelect, selectedCode }) {
  return <MessagePicker catalog={APPROVAL_MESSAGES} categories={APPROVAL_CATEGORIES} onSelect={onSelect} selectedCode={selectedCode} accentColor="#0ECB81" />;
}

export default function WithdrawalQueue() {
  const [items, setItems]             = useState([]);
  const [total, setTotal]             = useState(0);
  const [loading, setLoading]         = useState(true);
  const [statusFilter, setStatusFilter] = useState('Pending');
  const [offset, setOffset]           = useState(0);
  const limit = 20;

  const [actionItem, setActionItem]   = useState(null); // { item, mode: 'approve'|'reject' }
  const [actionNote, setActionNote]   = useState('');
  const [selectedReason, setSelectedReason] = useState(null);
  const [useCustomReason, setUseCustomReason] = useState(false);
  const [actionBusy, setActionBusy]   = useState(false);
  const [actionError, setActionError] = useState('');
  const [toast, setToast]             = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { withdrawals: rows, total: t } = await listAdminWithdrawals({ status: statusFilter, limit, offset });
      setItems(rows ?? []);
      setTotal(t ?? 0);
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
        await approveWithdrawal(actionItem.item.id, actionNote);
        showToast(`✅ Withdrawal approved — ${fmtAmt(actionItem.item.amountMinor, actionItem.item.asset)} released to ${actionItem.item.userName}`);
      } else {
        await rejectWithdrawal(actionItem.item.id, actionNote);
        showToast(`❌ Withdrawal rejected — client notified`);
      }
      setActionItem(null);
      load();
    } catch (e) {
      setActionError(e.message || 'Action failed');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div style={{ padding: 24 }}>
      {toast && (
        <div style={{ position: 'fixed', top: 20, right: 20, zIndex: 9999, background: '#1E2329',
          border: '1px solid #2B3139', borderRadius: 10, padding: '12px 20px', color: '#EAECEF',
          fontSize: 14, boxShadow: '0 4px 20px rgba(0,0,0,0.5)' }}>
          {toast}
        </div>
      )}

      {/* Action Modal */}
      {actionItem && (
        <div className="dr-modal-overlay" onClick={() => !actionBusy && setActionItem(null)}>
          <div className="dr-modal" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">

            <div className="dr-modal__header">
              <h3 className="dr-modal__title">
                {actionItem.mode === 'approve' ? 'Approve withdrawal' : 'Reject withdrawal'}
              </h3>
              <p className="dr-modal__subtitle">
                {fmtAmt(actionItem.item.amountMinor, actionItem.item.asset)} — {actionItem.item.userName}
              </p>
            </div>

            <div className="dr-modal__body">
              {/* Summary */}
              <div className="dr-modal-summary">
                {[
                  ['Client', `${actionItem.item.userName} · ${actionItem.item.userEmail}`, ''],
                  ['Amount', fmtAmt(actionItem.item.amountMinor, actionItem.item.asset), 'amount'],
                  ['Destination', String(actionItem.item.destination || '—'), 'mono'],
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
                {actionItem.mode === 'approve' ? 'Select approval message' : 'Select rejection reason'}
              </p>

              {!useCustomReason && (
                <div className="dr-modal-picker-wrap">
                  {actionItem.mode === 'approve' ? (
                    <ApprovalPicker onSelect={handleSelectReason} selectedCode={selectedReason?.code} />
                  ) : (
                    <RejectionPicker onSelect={handleSelectReason} selectedCode={selectedReason?.code} />
                  )}
                </div>
              )}

              <label className="dr-modal-check">
                <input
                  type="checkbox"
                  checked={useCustomReason}
                  onChange={e => {
                    setUseCustomReason(e.target.checked);
                    if (e.target.checked) { setSelectedReason(null); setActionNote(''); }
                    else setActionNote(selectedReason?.message || '');
                  }}
                />
                <span>Write a custom message instead</span>
              </label>

              {selectedReason && !useCustomReason && (
                <div className={`dr-modal-preview ${actionItem.mode === 'approve' ? 'dr-modal-preview--approve' : 'dr-modal-preview--reject'}`}>
                  <div className={`dr-modal-preview__title${actionItem.mode === 'approve' ? ' dr-modal-preview__title--approve' : ''}`}>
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
                    : actionItem.mode === 'approve' ? 'Internal note (optional)' : 'Message (sent to client)'}
              </label>
              <textarea
                className="dr-modal__textarea"
                value={actionNote}
                onChange={e => setActionNote(e.target.value)}
                placeholder={actionItem.mode === 'approve'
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
                  className={`dr-modal__btn ${actionItem.mode === 'approve' ? 'dr-modal__btn--approve' : 'dr-modal__btn--reject'}`}
                  onClick={handleAction}
                  disabled={actionBusy || (actionItem.mode === 'reject' && !actionNote.trim())}
                >
                  {actionBusy
                    ? <><i className="fas fa-spinner fa-spin" style={{ marginRight: 6 }} />Processing…</>
                    : actionItem.mode === 'approve' ? 'Approve & release funds' : 'Reject & notify client'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: 0, color: '#EAECEF', fontSize: 20 }}>📤 Withdrawal Queue</h2>
          <p style={{ margin: '4px 0 0', color: '#848E9C', fontSize: 13 }}>
            Review and process client withdrawal requests. Declined requests include 30+ categorized reasons.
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
            Loading withdrawal queue…
          </div>
        ) : items.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center', color: '#848E9C' }}>
            <i className="fas fa-check-circle" style={{ fontSize: 32, marginBottom: 12, display: 'block', opacity: 0.4 }} />
            <div style={{ fontWeight: 600, marginBottom: 4 }}>Queue is clear</div>
            <div style={{ fontSize: 13 }}>
              {statusFilter ? `No ${statusFilter.toLowerCase()} withdrawals found.` : 'No withdrawal requests yet.'}
            </div>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #2B3139' }}>
                {['Client', 'Asset / Amount', 'Destination', 'Method', 'Status', 'Submitted', 'Actions'].map(h => (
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
                    <div style={{ fontWeight: 700, color: '#F6465D', fontSize: 15 }}>
                      {fmtAmt(item.amountMinor, item.asset)}
                    </div>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ fontFamily: 'monospace', fontSize: 11, color: '#848E9C',
                      background: '#0B0E11', padding: '2px 6px', borderRadius: 4 }}>
                      {String(item.destination || '').slice(0, 16)}{String(item.destination || '').length > 16 ? '…' : ''}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px', color: '#848E9C' }}>
                    {item.network || item.asset}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <StatusBadge status={item.status} />
                    {item.status === 'Rejected' && item.decidedByName && (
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
