import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CloudOff,
  FileText,
  PackagePlus,
  Pill,
  Receipt,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  INCIDENT_TYPE_LABELS,
  SUGAR_LABELS,
  currentMonthKey,
  evaluateBP,
  evaluatePulse,
  evaluateSpO2,
  evaluateSugar,
  formatINR,
  formatShortDateTime,
  formatShortYMD,
  getMonthKey,
} from '../utils/format';
import { calculateStock, formatQty } from '../utils/stock';

export function HomeView() {
  const {
    db,
    profile,
    syncStatus,
    activeVitals,
    activeBills,
    activeIncidents,
    activeMedicines,
    outOfStockCount,
    lowStockCount,
    setActiveTab,
    openModal,
  } = useApp();

  const t = db.settings.thresholds;

  const findLatest = <K extends 'bp_systolic' | 'pulse' | 'sugar_level' | 'spo2' | 'weight_kg'>(
    key: K,
  ) => activeVitals.find((v) => v[key] !== null);

  const latestBP = activeVitals.find((v) => v.bp_systolic !== null || v.bp_diastolic !== null);
  const latestPulse = findLatest('pulse');
  const latestSugar = findLatest('sugar_level');
  const latestSpO2 = findLatest('spo2');
  const latestWeight = findLatest('weight_kg');

  const thisMonth = currentMonthKey();
  const monthSpend = activeBills
    .filter((b) => getMonthKey(b.bill_date) === thisMonth)
    .reduce((sum, b) => sum + b.amount_inr, 0);

  const urgentMeds = activeMedicines
    .filter((m) => m.active)
    .map((m) => ({ med: m, est: calculateStock(m) }))
    .filter(({ est }) => est.status === 'out' || est.status === 'low')
    .sort((a, b) => (a.est.daysLeft ?? 999) - (b.est.daysLeft ?? 999));

  const recentFeed = [
    ...activeVitals.slice(0, 4).map((v) => ({
      id: v.id,
      at: v.recorded_at,
      kind: 'vital' as const,
      title: [
        v.bp_systolic !== null || v.bp_diastolic !== null
          ? `BP ${v.bp_systolic ?? '—'}/${v.bp_diastolic ?? '—'}`
          : '',
        v.pulse !== null ? `Pulse ${v.pulse}` : '',
        v.sugar_level !== null ? `Sugar ${v.sugar_level}` : '',
        v.spo2 !== null ? `SpO2 ${v.spo2}%` : '',
        v.weight_kg !== null ? `${v.weight_kg} kg` : '',
      ]
        .filter(Boolean)
        .join(' · '),
      sub: v.logged_by ? `Vitals · by ${v.logged_by}` : 'Vitals logged',
      onClick: () => openModal({ kind: 'vital', vital: v }),
    })),
    ...activeIncidents.slice(0, 4).map((i) => ({
      id: i.id,
      at: i.occurred_at,
      kind: 'incident' as const,
      title: i.title,
      sub: `${INCIDENT_TYPE_LABELS[i.type]}${i.logged_by ? ` · by ${i.logged_by}` : ''}`,
      onClick: () => openModal({ kind: 'incident', incident: i }),
    })),
    ...activeBills.slice(0, 4).map((b) => ({
      id: b.id,
      at: `${b.bill_date}T12:00:00`,
      kind: 'bill' as const,
      title: b.purpose,
      sub: `${formatINR(b.amount_inr)} · Paid by ${b.paid_by}`,
      onClick: () => openModal({ kind: 'bill', bill: b }),
    })),
  ]
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 6);

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>{db.settings.app_title}</h1>
          <p>
            {profile.display_name
              ? `Signed in as ${profile.display_name} · Family care overview`
              : 'Family health, vitals, bills & medicines in one place'}
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => openModal({ kind: 'vital' })}
            id="home-log-vital-btn"
          >
            <Activity size={16} /> Log Vitals
          </button>
        </div>
      </div>

      {/* Sync nudge when Sheet isn't connected yet */}
      {syncStatus === 'unconfigured' && (
        <div className="alert-banner is-info">
          <div className="alert-banner-left">
            <div className="alert-icon">
              <CloudOff size={18} />
            </div>
            <div>
              <div className="alert-title">Connect Google Sheets to sync across family phones</div>
              <div className="alert-desc">
                Your entries save safely offline right now. Add your Apps Script URL once to enable live backup &amp; sync.
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => setActiveTab('settings')}
            id="home-setup-sync-btn"
          >
            Setup Sync <ArrowRight size={15} />
          </button>
        </div>
      )}

      {/* Refill Alert Banner */}
      {(outOfStockCount > 0 || lowStockCount > 0) && (
        <div className={`alert-banner ${outOfStockCount > 0 ? 'is-alert' : ''}`}>
          <div className="alert-banner-left">
            <div className="alert-icon">
              <AlertTriangle size={18} />
            </div>
            <div>
              <div className="alert-title">
                {outOfStockCount > 0 && `${outOfStockCount} medicine${outOfStockCount === 1 ? '' : 's'} out of stock`}
                {outOfStockCount > 0 && lowStockCount > 0 ? ' · ' : ''}
                {lowStockCount > 0 && `${lowStockCount} running low`}
              </div>
              <div className="alert-desc">
                {outOfStockCount === activeMedicines.filter((m) => m.active).length
                  ? 'All starter medicines are ready for stock update once the initial shipment arrives.'
                  : `Priority: ${urgentMeds
                      .slice(0, 3)
                      .map((u) => u.med.name)
                      .join(', ')}${urgentMeds.length > 3 ? ` +${urgentMeds.length - 3} more` : ''}`}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setActiveTab('medicines')}
            id="home-view-meds-btn"
          >
            View Medicines <ArrowRight size={15} />
          </button>
        </div>
      )}

      {/* Latest Vitals Grid */}
      <section>
        <div className="flex-between" style={{ marginBottom: 10 }}>
          <span className="section-label">Latest Vitals</span>
          <button
            type="button"
            className="field-hint"
            style={{ fontWeight: 700, color: 'var(--primary)' }}
            onClick={() => setActiveTab('vitals')}
          >
            Trends &amp; History →
          </button>
        </div>
        <div className="vitals-grid">
          <button
            type="button"
            className="vital-tile wide-mobile"
            onClick={() => openModal({ kind: 'vital' })}
          >
            <div className="vital-tile-head">
              <span>Blood Pressure</span>
              <span
                className={`status-dot ${
                  latestBP ? evaluateBP(latestBP.bp_systolic, latestBP.bp_diastolic, t) : 'none'
                }`}
              />
            </div>
            <div className={`vital-tile-value ${!latestBP ? 'is-empty' : ''}`}>
              {latestBP
                ? `${latestBP.bp_systolic ?? '—'}/${latestBP.bp_diastolic ?? '—'}`
                : '—/—'}
              <span className="vital-tile-unit">mmHg</span>
            </div>
            <div className="vital-tile-meta">
              {latestBP ? formatShortDateTime(latestBP.recorded_at) : 'Tap to log reading'}
            </div>
          </button>

          <button
            type="button"
            className="vital-tile"
            onClick={() => openModal({ kind: 'vital' })}
          >
            <div className="vital-tile-head">
              <span>Pulse</span>
              <span
                className={`status-dot ${latestPulse ? evaluatePulse(latestPulse.pulse, t) : 'none'}`}
              />
            </div>
            <div className={`vital-tile-value ${!latestPulse ? 'is-empty' : ''}`}>
              {latestPulse?.pulse ?? '—'}
              <span className="vital-tile-unit">bpm</span>
            </div>
            <div className="vital-tile-meta">
              {latestPulse ? formatShortDateTime(latestPulse.recorded_at) : 'No reading yet'}
            </div>
          </button>

          <button
            type="button"
            className="vital-tile"
            onClick={() => openModal({ kind: 'vital' })}
          >
            <div className="vital-tile-head">
              <span>Sugar</span>
              <span
                className={`status-dot ${
                  latestSugar
                    ? evaluateSugar(latestSugar.sugar_level, latestSugar.sugar_context, t)
                    : 'none'
                }`}
              />
            </div>
            <div className={`vital-tile-value ${!latestSugar ? 'is-empty' : ''}`}>
              {latestSugar?.sugar_level ?? '—'}
              <span className="vital-tile-unit">mg/dL</span>
            </div>
            <div className="vital-tile-meta">
              {latestSugar
                ? `${latestSugar.sugar_context ? `${SUGAR_LABELS[latestSugar.sugar_context]} · ` : ''}${formatShortDateTime(latestSugar.recorded_at)}`
                : 'No reading yet'}
            </div>
          </button>

          <button
            type="button"
            className="vital-tile"
            onClick={() => openModal({ kind: 'vital' })}
          >
            <div className="vital-tile-head">
              <span>SpO2</span>
              <span
                className={`status-dot ${latestSpO2 ? evaluateSpO2(latestSpO2.spo2, t) : 'none'}`}
              />
            </div>
            <div className={`vital-tile-value ${!latestSpO2 ? 'is-empty' : ''}`}>
              {latestSpO2?.spo2 ?? '—'}
              <span className="vital-tile-unit">%</span>
            </div>
            <div className="vital-tile-meta">
              {latestSpO2 ? formatShortDateTime(latestSpO2.recorded_at) : 'No reading yet'}
            </div>
          </button>

          <button
            type="button"
            className="vital-tile"
            onClick={() => openModal({ kind: 'vital' })}
          >
            <div className="vital-tile-head">
              <span>Weight</span>
              <span className={`status-dot ${latestWeight ? 'normal' : 'none'}`} />
            </div>
            <div className={`vital-tile-value ${!latestWeight ? 'is-empty' : ''}`}>
              {latestWeight?.weight_kg ?? '—'}
              <span className="vital-tile-unit">kg</span>
            </div>
            <div className="vital-tile-meta">
              {latestWeight ? formatShortDateTime(latestWeight.recorded_at) : 'No reading yet'}
            </div>
          </button>
        </div>
      </section>

      {/* Quick Actions */}
      <section className="quick-grid">
        <button type="button" className="quick-card" onClick={() => openModal({ kind: 'vital' })}>
          <div className="quick-card-icon teal">
            <Activity size={18} />
          </div>
          <div>
            <div className="quick-card-label">Log Vitals</div>
            <div className="quick-card-sub">BP, Sugar, SpO2…</div>
          </div>
        </button>

        <button type="button" className="quick-card" onClick={() => openModal({ kind: 'incident' })}>
          <div className="quick-card-icon blue">
            <FileText size={18} />
          </div>
          <div>
            <div className="quick-card-label">Doctor / Incident</div>
            <div className="quick-card-sub">{activeIncidents.length} logged</div>
          </div>
        </button>

        <button type="button" className="quick-card" onClick={() => openModal({ kind: 'bill' })}>
          <div className="quick-card-icon amber">
            <Receipt size={18} />
          </div>
          <div>
            <div className="quick-card-label">Add Bill</div>
            <div className="quick-card-sub">{formatINR(monthSpend)} this mo</div>
          </div>
        </button>

        <button type="button" className="quick-card" onClick={() => openModal({ kind: 'restock' })}>
          <div className="quick-card-icon green">
            <PackagePlus size={18} />
          </div>
          <div>
            <div className="quick-card-label">Restock Med</div>
            <div className="quick-card-sub">
              {outOfStockCount + lowStockCount > 0
                ? `${outOfStockCount + lowStockCount} need restock`
                : `${activeMedicines.length} tracked`}
            </div>
          </div>
        </button>
      </section>

      {/* Two-Column Activity & Med Snapshot */}
      <div className="home-split">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Recent Activity</h2>
              <p className="card-subtitle">Latest vitals, advice &amp; bills</p>
            </div>
          </div>
          {recentFeed.length === 0 ? (
            <div style={{ padding: '18px 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
              No entries yet. Tap <strong>Log Vitals</strong>, <strong>Add Bill</strong>, or <strong>Doctor / Incident</strong> to get started.
            </div>
          ) : (
            <div>
              {recentFeed.map((item) => {
                const Icon =
                  item.kind === 'vital' ? Activity : item.kind === 'bill' ? Receipt : FileText;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="row-item"
                    style={{ width: '100%', textAlign: 'left' }}
                    onClick={item.onClick}
                  >
                    <div className="row-left">
                      <div className="row-icon">
                        <Icon size={16} />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="row-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.title}
                        </div>
                        <div className="row-meta">{item.sub}</div>
                      </div>
                    </div>
                    <div className="row-right">
                      <span className="row-meta">{formatShortDateTime(item.at)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Medicine Watchlist</h2>
              <p className="card-subtitle">Lowest remaining supply first</p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setActiveTab('medicines')}
            >
              All ({activeMedicines.length})
            </button>
          </div>
          <div>
            {activeMedicines
              .filter((m) => m.active)
              .map((m) => ({ med: m, est: calculateStock(m) }))
              .sort((a, b) => (a.est.daysLeft ?? 999) - (b.est.daysLeft ?? 999))
              .slice(0, 5)
              .map(({ med, est }) => (
                <button
                  key={med.id}
                  type="button"
                  className="row-item"
                  style={{ width: '100%', textAlign: 'left' }}
                  onClick={() => openModal({ kind: 'restock', medicine: med })}
                >
                  <div className="row-left">
                    <div className="row-icon">
                      <Pill size={16} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="row-title">
                        {med.name} {med.strength && <span style={{ fontWeight: 500, color: 'var(--text-muted)' }}>{med.strength}</span>}
                      </div>
                      <div className="row-meta">{est.scheduleLabel}</div>
                    </div>
                  </div>
                  <div className="row-right">
                    <span
                      className={`badge ${
                        est.status === 'out'
                          ? 'badge-alert'
                          : est.status === 'low'
                            ? 'badge-warn'
                            : 'badge-ok'
                      }`}
                    >
                      {est.status === 'out'
                        ? 'Out of stock'
                        : est.daysLeft !== null
                          ? `${est.daysLeft}d left`
                          : formatQty(est.estimatedRemaining, med.unit_label)}
                    </span>
                    {est.runoutDate && est.status !== 'out' && (
                      <span className="row-meta">until {formatShortYMD(est.runoutDate)}</span>
                    )}
                  </div>
                </button>
              ))}
          </div>
        </section>
      </div>
    </div>
  );
}
