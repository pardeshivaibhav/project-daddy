import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Receipt,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { BillCategory } from '../types';
import {
  BILL_CATEGORY_LABELS,
  currentMonthKey,
  formatDateYMD,
  formatINR,
  formatMonthLabel,
  getMonthKey,
  shiftMonthKey,
} from '../utils/format';

export function BillsView() {
  const { activeBills, openModal, deleteBill } = useApp();
  const [month, setMonth] = useState(currentMonthKey());
  const [payerFilter, setPayerFilter] = useState<string>('all');
  const [catFilter, setCatFilter] = useState<'all' | BillCategory>('all');

  const monthBills = useMemo(
    () => activeBills.filter((b) => getMonthKey(b.bill_date) === month),
    [activeBills, month],
  );

  const monthTotal = useMemo(
    () => monthBills.reduce((sum, b) => sum + b.amount_inr, 0),
    [monthBills],
  );

  const byPayer = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of monthBills) {
      const name = b.paid_by.trim() || 'Unspecified';
      map.set(name, (map.get(name) || 0) + b.amount_inr);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [monthBills]);

  const filtered = useMemo(
    () =>
      monthBills.filter((b) => {
        if (payerFilter !== 'all' && (b.paid_by.trim() || 'Unspecified') !== payerFilter) {
          return false;
        }
        if (catFilter !== 'all' && b.category !== catFilter) return false;
        return true;
      }),
    [monthBills, payerFilter, catFilter],
  );

  const filteredTotal = useMemo(
    () => filtered.reduce((sum, b) => sum + b.amount_inr, 0),
    [filtered],
  );

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Bills &amp; Spends</h1>
          <p>Monthly medical expenses &amp; who paid how much (₹)</p>
        </div>
        <div className="header-actions">
          <div className="month-switcher">
            <button
              type="button"
              className="icon-btn ghost sm"
              onClick={() => {
                setMonth(shiftMonthKey(month, -1));
                setPayerFilter('all');
              }}
              aria-label="Previous month"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="month-switcher-label">{formatMonthLabel(month)}</span>
            <button
              type="button"
              className="icon-btn ghost sm"
              onClick={() => {
                setMonth(shiftMonthKey(month, 1));
                setPayerFilter('all');
              }}
              aria-label="Next month"
            >
              <ChevronRight size={16} />
            </button>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => openModal({ kind: 'bill' })}
            id="bills-add-btn"
          >
            <Plus size={16} /> Add Bill
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="summary-grid">
        <div className="card">
          <span className="section-label">Total Spend · {formatMonthLabel(month)}</span>
          <div className="total-spend-value">{formatINR(monthTotal)}</div>
          <p className="field-hint" style={{ marginTop: 6 }}>
            {monthBills.length} bill{monthBills.length === 1 ? '' : 's'} recorded this month
            {(payerFilter !== 'all' || catFilter !== 'all') && (
              <> · Showing {formatINR(filteredTotal)}</>
            )}
          </p>
        </div>

        <div className="card">
          <div className="card-header" style={{ marginBottom: 10 }}>
            <span className="section-label">Paid By Breakdown</span>
            {payerFilter !== 'all' && (
              <button
                type="button"
                className="field-hint"
                style={{ color: 'var(--primary)', fontWeight: 700 }}
                onClick={() => setPayerFilter('all')}
              >
                Show all
              </button>
            )}
          </div>
          {byPayer.length === 0 ? (
            <p className="field-hint">
              Add a bill with any person&apos;s name to see the family spend split automatically.
            </p>
          ) : (
            <div className="payer-bar-list">
              {byPayer.map(([name, amt]) => {
                const pct = monthTotal > 0 ? Math.round((amt / monthTotal) * 100) : 0;
                return (
                  <button
                    key={name}
                    type="button"
                    className="payer-bar-item"
                    style={{ textAlign: 'left', opacity: payerFilter === 'all' || payerFilter === name ? 1 : 0.45 }}
                    onClick={() => setPayerFilter(payerFilter === name ? 'all' : name)}
                  >
                    <div className="payer-bar-head">
                      <span>{name}</span>
                      <span className="mono">
                        {formatINR(amt)} <span className="field-hint">({pct}%)</span>
                      </span>
                    </div>
                    <div className="payer-bar-track">
                      <div className="payer-bar-fill" style={{ width: `${Math.max(4, pct)}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Category Filter */}
      <div className="chip-row">
        <button
          type="button"
          className={`chip ${catFilter === 'all' ? 'active' : ''}`}
          onClick={() => setCatFilter('all')}
        >
          All Categories
        </button>
        {(Object.keys(BILL_CATEGORY_LABELS) as BillCategory[]).map((cat) => (
          <button
            key={cat}
            type="button"
            className={`chip ${catFilter === cat ? 'active' : ''}`}
            onClick={() => setCatFilter(cat)}
          >
            {BILL_CATEGORY_LABELS[cat]}
          </button>
        ))}
      </div>

      {/* Expense List */}
      {filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <Receipt size={24} />
          </div>
          <h3>No bills for {formatMonthLabel(month)}</h3>
          <p>
            Record medicines, lab tests, doctor consultations, or equipment expenses—and type any family member&apos;s name under &ldquo;Paid by&rdquo;.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => openModal({ kind: 'bill' })}
          >
            <Plus size={16} /> Add First Bill
          </button>
        </div>
      ) : (
        <div className="card card-compact">
          {filtered.map((b) => (
            <div key={b.id} className="row-item">
              <div className="row-left">
                <div className="row-icon">
                  <Receipt size={16} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div className="row-title">{b.purpose}</div>
                  <div className="row-meta">
                    {formatDateYMD(b.bill_date)} · Paid by <strong>{b.paid_by}</strong> ·{' '}
                    {BILL_CATEGORY_LABELS[b.category]}
                  </div>
                </div>
              </div>
              <div className="row-right">
                <span className="mono" style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--text)' }}>
                  {formatINR(b.amount_inr)}
                </span>
                <div style={{ display: 'flex', gap: 2 }}>
                  <button
                    type="button"
                    className="icon-btn ghost sm"
                    onClick={() => openModal({ kind: 'bill', bill: b })}
                    aria-label="Edit bill"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn ghost sm danger"
                    onClick={() => {
                      if (window.confirm('Delete this bill?')) {
                        void deleteBill(b.id);
                      }
                    }}
                    aria-label="Delete bill"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
