import { useMemo, useState } from 'react';
import {
  History,
  PackagePlus,
  Pencil,
  Pill,
  Plus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDateYMD, formatINR, formatShortYMD } from '../utils/format';
import { calculateStock, formatQty } from '../utils/stock';
import { Modal } from './Modal';

type MedFilter = 'all' | 'out' | 'low' | 'ok' | 'inactive';

export function MedicinesView() {
  const { activeMedicines, activeOrders, outOfStockCount, lowStockCount, openModal } = useApp();
  const [filter, setFilter] = useState<MedFilter>('all');
  const [search, setSearch] = useState('');
  const [showOrders, setShowOrders] = useState(false);

  const enriched = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeMedicines
      .map((med) => ({ med, est: calculateStock(med) }))
      .filter(({ med, est }) => {
        if (q) {
          const hay = `${med.name} ${med.strength} ${med.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (filter === 'all') return med.active;
        if (filter === 'inactive') return !med.active;
        return med.active && est.status === filter;
      })
      .sort((a, b) => {
        const order = { out: 0, low: 1, ok: 2, as_needed: 3 };
        const diff = order[a.est.status] - order[b.est.status];
        if (diff !== 0) return diff;
        return (a.est.daysLeft ?? 9999) - (b.est.daysLeft ?? 9999);
      });
  }, [activeMedicines, filter, search]);

  const activeCount = activeMedicines.filter((m) => m.active).length;

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Medicines</h1>
          <p>Formula-based stock countdown · sorted by runs out soonest</p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowOrders(true)}
            id="meds-order-history-btn"
          >
            <History size={16} /> Orders ({activeOrders.length})
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => openModal({ kind: 'medicine' })}
            id="meds-add-btn"
          >
            <Plus size={16} /> Add Medicine
          </button>
        </div>
      </div>

      {/* Search + Filters */}
      <div className="flex-wrap">
        <div className="search-box">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search medicines..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            id="meds-search-input"
          />
        </div>
        <div className="chip-row">
          <button
            type="button"
            className={`chip ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            Active ({activeCount})
          </button>
          <button
            type="button"
            className={`chip ${filter === 'out' ? 'active' : ''}`}
            onClick={() => setFilter('out')}
          >
            Out of Stock ({outOfStockCount})
          </button>
          <button
            type="button"
            className={`chip ${filter === 'low' ? 'active' : ''}`}
            onClick={() => setFilter('low')}
          >
            Low ({lowStockCount})
          </button>
          <button
            type="button"
            className={`chip ${filter === 'ok' ? 'active' : ''}`}
            onClick={() => setFilter('ok')}
          >
            In Stock
          </button>
          {activeMedicines.some((m) => !m.active) && (
            <button
              type="button"
              className={`chip ${filter === 'inactive' ? 'active' : ''}`}
              onClick={() => setFilter('inactive')}
            >
              Paused
            </button>
          )}
        </div>
      </div>

      {/* Medicine Grid */}
      {enriched.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <Pill size={24} />
          </div>
          <h3>No matching medicines</h3>
          <p>
            {filter === 'all'
              ? 'Add medicines to track stock and refill dates.'
              : 'No medicines currently match this filter.'}
          </p>
        </div>
      ) : (
        <div className="med-grid">
          {enriched.map(({ med, est }) => {
            const badgeClass =
              !med.active
                ? 'badge-neutral'
                : est.status === 'out'
                  ? 'badge-alert'
                  : est.status === 'low'
                    ? 'badge-warn'
                    : est.status === 'as_needed'
                      ? 'badge-info'
                      : 'badge-ok';

            const badgeLabel = !med.active
              ? 'Paused'
              : est.status === 'out'
                ? 'Out of stock'
                : est.status === 'low'
                  ? `Reorder · ${est.daysLeft}d left`
                  : est.status === 'as_needed'
                    ? 'As needed'
                    : `${est.daysLeft}d left`;

            return (
              <article key={med.id} className="med-card">
                <div className="med-card-head">
                  <div>
                    <div className="med-name">
                      {med.name}
                      {med.strength && <span className="med-strength">{med.strength}</span>}
                    </div>
                    <div className="med-schedule">
                      {est.scheduleLabel}
                      {med.pack_size ? ` · pack ${formatQty(med.pack_size, med.unit_label)}` : ''}
                      {est.packDays ? ` (≈${est.packDays}d)` : ''}
                    </div>
                  </div>
                  <span className={`badge ${badgeClass}`}>{badgeLabel}</span>
                </div>

                <div>
                  <div className="med-metrics" style={{ marginBottom: 6 }}>
                    <span>
                      Est. left:{' '}
                      <strong className="mono">
                        {formatQty(est.estimatedRemaining, med.unit_label)}
                      </strong>
                    </span>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                      {est.status === 'out'
                        ? 'Needs restock'
                        : est.runoutDate
                          ? `Runs out ${formatShortYMD(est.runoutDate)}`
                          : 'Tracked manually'}
                    </span>
                  </div>
                  <div className="stock-bar-track">
                    <div
                      className={`stock-bar-fill ${est.status}`}
                      style={{ width: `${est.status === 'out' ? 0 : Math.max(4, est.percentRemaining)}%` }}
                    />
                  </div>
                </div>

                {med.notes && <p className="med-note">{med.notes}</p>}

                <div className="med-actions">
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => openModal({ kind: 'restock', medicine: med })}
                  >
                    <PackagePlus size={15} /> Restock
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => openModal({ kind: 'medicine', medicine: med })}
                    title="Edit dosage, schedule or stock count"
                  >
                    <SlidersHorizontal size={14} /> Edit
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Order History Modal */}
      {showOrders && (
        <Modal title="Medicine Order History" onClose={() => setShowOrders(false)}>
          {activeOrders.length === 0 ? (
            <div className="empty-state" style={{ border: 'none', background: 'transparent' }}>
              <div className="empty-state-icon">
                <Pencil size={22} />
              </div>
              <h3>No orders logged yet</h3>
              <p>When you restock a medicine, its order date, quantity, and cost appear here automatically.</p>
            </div>
          ) : (
            <div className="list-stack" style={{ gap: 0 }}>
              {activeOrders.map((ord) => (
                <div key={ord.id} className="row-item">
                  <div className="row-left">
                    <div className="row-icon">
                      <PackagePlus size={16} />
                    </div>
                    <div>
                      <div className="row-title">{ord.medicine_name}</div>
                      <div className="row-meta">
                        {formatDateYMD(ord.order_date)} · +{ord.quantity_added} units
                        {ord.paid_by ? ` · Paid by ${ord.paid_by}` : ''}
                      </div>
                      {ord.notes && <div className="field-hint">{ord.notes}</div>}
                    </div>
                  </div>
                  <div className="row-right">
                    {ord.cost_inr !== null && ord.cost_inr > 0 && (
                      <span className="mono" style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                        {formatINR(ord.cost_inr)}
                      </span>
                    )}
                    {ord.bill_id && <span className="badge badge-ok">In Bills</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
