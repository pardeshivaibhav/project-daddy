import { useMemo, useState } from 'react';
import { Copy, Printer } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  INCIDENT_TYPE_LABELS,
  SUGAR_LABELS,
  formatDateTime,
  formatShortDateTime,
} from '../utils/format';
import { calculateStock, formatQty } from '../utils/stock';
import { Modal } from './Modal';

export function DoctorSummaryModal({ onClose }: { onClose: () => void }) {
  const { activeVitals, activeIncidents, activeMedicines, db, showToast } = useApp();
  const [days, setDays] = useState<7 | 30>(7);

  const cutoff = useMemo(() => Date.now() - days * 86400000, [days]);

  const vitals = useMemo(
    () => activeVitals.filter((v) => new Date(v.recorded_at).getTime() >= cutoff),
    [activeVitals, cutoff],
  );

  const incidents = useMemo(
    () => activeIncidents.filter((i) => new Date(i.occurred_at).getTime() >= cutoff),
    [activeIncidents, cutoff],
  );

  const buildPlainText = () => {
    const lines: string[] = [
      `${db.settings.app_title} — Doctor Summary (Last ${days} Days)`,
      `Generated: ${formatDateTime(new Date().toISOString())}`,
      '',
      `VITALS (${vitals.length} entries)`,
    ];
    if (vitals.length === 0) {
      lines.push('- No vitals recorded in this period.');
    } else {
      for (const v of vitals) {
        const parts: string[] = [];
        if (v.bp_systolic !== null || v.bp_diastolic !== null) {
          parts.push(`BP ${v.bp_systolic ?? '—'}/${v.bp_diastolic ?? '—'}`);
        }
        if (v.pulse !== null) parts.push(`Pulse ${v.pulse}`);
        if (v.sugar_level !== null) {
          parts.push(
            `Sugar ${v.sugar_level}${v.sugar_context ? ` (${SUGAR_LABELS[v.sugar_context]})` : ''}`,
          );
        }
        if (v.spo2 !== null) parts.push(`SpO2 ${v.spo2}%`);
        if (v.weight_kg !== null) parts.push(`Wt ${v.weight_kg} kg`);
        lines.push(`- ${formatShortDateTime(v.recorded_at)}: ${parts.join(', ')}${v.notes ? ` — ${v.notes}` : ''}`);
      }
    }

    lines.push('', `INCIDENTS & ADVICE (${incidents.length} entries)`);
    if (incidents.length === 0) {
      lines.push('- No incidents recorded in this period.');
    } else {
      for (const inc of incidents) {
        lines.push(
          `- ${formatShortDateTime(inc.occurred_at)} [${INCIDENT_TYPE_LABELS[inc.type]}] ${inc.title}${inc.details ? `: ${inc.details}` : ''}`,
        );
      }
    }

    lines.push('', `ACTIVE MEDICINES (${activeMedicines.filter((m) => m.active).length})`);
    for (const m of activeMedicines.filter((m) => m.active)) {
      const est = calculateStock(m);
      lines.push(
        `- ${m.name}${m.strength ? ` ${m.strength}` : ''}: ${est.scheduleLabel} (Est. stock: ${formatQty(est.estimatedRemaining, m.unit_label)})`,
      );
    }

    return lines.join('\n');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainText());
      showToast('Doctor summary copied — ready to paste in WhatsApp', { tone: 'success' });
    } catch {
      showToast('Could not copy automatically', { tone: 'error' });
    }
  };

  return (
    <Modal
      title="Doctor Summary"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={handleCopy}>
            <Copy size={16} /> Copy Text
          </button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            <Printer size={16} /> Print / PDF
          </button>
        </>
      }
    >
      <div className="form-grid">
        <div className="flex-between no-print">
          <span className="section-label">Report Range</span>
          <div className="segmented">
            <button type="button" className={days === 7 ? 'active' : ''} onClick={() => setDays(7)}>
              Last 7 days
            </button>
            <button type="button" className={days === 30 ? 'active' : ''} onClick={() => setDays(30)}>
              Last 30 days
            </button>
          </div>
        </div>

        <div>
          <h3 style={{ fontSize: '1.08rem', fontWeight: 800 }}>
            {db.settings.app_title} — Last {days} Days
          </h3>
          <p className="field-hint">Generated {formatDateTime(new Date().toISOString())}</p>
        </div>

        <div className="divider" />

        <div>
          <div className="section-label" style={{ marginBottom: 8 }}>
            Vitals ({vitals.length})
          </div>
          {vitals.length === 0 ? (
            <p className="field-hint">No vitals recorded in the last {days} days.</p>
          ) : (
            <div className="list-stack" style={{ gap: 6 }}>
              {vitals.map((v) => (
                <div key={v.id} style={{ fontSize: '0.84rem', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ fontWeight: 700 }}>{formatShortDateTime(v.recorded_at)}</div>
                  <div className="mono" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                    {v.bp_systolic !== null || v.bp_diastolic !== null
                      ? `BP ${v.bp_systolic ?? '—'}/${v.bp_diastolic ?? '—'}  `
                      : ''}
                    {v.pulse !== null ? `Pulse ${v.pulse}  ` : ''}
                    {v.sugar_level !== null
                      ? `Sugar ${v.sugar_level}${v.sugar_context ? ` (${SUGAR_LABELS[v.sugar_context]})` : ''}  `
                      : ''}
                    {v.spo2 !== null ? `SpO2 ${v.spo2}%  ` : ''}
                    {v.weight_kg !== null ? `Wt ${v.weight_kg} kg` : ''}
                  </div>
                  {v.notes && <div className="field-hint">{v.notes}</div>}
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="section-label" style={{ marginBottom: 8 }}>
            Incidents &amp; Doctor Advice ({incidents.length})
          </div>
          {incidents.length === 0 ? (
            <p className="field-hint">No incidents logged in the last {days} days.</p>
          ) : (
            <div className="list-stack" style={{ gap: 6 }}>
              {incidents.map((inc) => (
                <div key={inc.id} style={{ fontSize: '0.84rem', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ fontWeight: 700 }}>
                    {inc.title}{' '}
                    <span className="field-hint" style={{ fontWeight: 500 }}>
                      · {INCIDENT_TYPE_LABELS[inc.type]} · {formatShortDateTime(inc.occurred_at)}
                    </span>
                  </div>
                  {inc.details && <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>{inc.details}</div>}
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="section-label" style={{ marginBottom: 8 }}>
            Active Medicines ({activeMedicines.filter((m) => m.active).length})
          </div>
          <div className="list-stack" style={{ gap: 4 }}>
            {activeMedicines
              .filter((m) => m.active)
              .map((m) => {
                const est = calculateStock(m);
                return (
                  <div key={m.id} className="flex-between" style={{ fontSize: '0.82rem', padding: '4px 0', borderBottom: '1px solid var(--border)' }}>
                    <span>
                      <strong>{m.name}</strong> {m.strength} — {est.scheduleLabel}
                    </span>
                    <span className="mono" style={{ color: est.status === 'out' ? 'var(--alert)' : 'var(--text-secondary)' }}>
                      {formatQty(est.estimatedRemaining, m.unit_label)}
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </Modal>
  );
}
