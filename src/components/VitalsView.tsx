import { useMemo, useState } from 'react';
import {
  Activity,
  FileSpreadsheet,
  Pencil,
  Plus,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import type { SugarContext } from '../types';
import {
  SUGAR_LABELS,
  evaluateBP,
  evaluatePulse,
  evaluateSpO2,
  evaluateSugar,
  formatDateTime,
} from '../utils/format';
import { DoctorSummaryModal } from './DoctorSummaryModal';

export function VitalsView() {
  const { activeVitals, db, openModal, deleteVital } = useApp();
  const [subTab, setSubTab] = useState<'history' | 'trends'>('history');
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(30);
  const [sugarFilter, setSugarFilter] = useState<'all' | SugarContext>('all');
  const [showSummary, setShowSummary] = useState(false);

  const t = db.settings.thresholds;

  const chartData = useMemo(() => {
    const cutoff = Date.now() - rangeDays * 86400000;
    return [...activeVitals]
      .filter((v) => new Date(v.recorded_at).getTime() >= cutoff)
      .sort((a, b) => new Date(a.recorded_at).getTime() - new Date(b.recorded_at).getTime())
      .map((v) => {
        const d = new Date(v.recorded_at);
        const label = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        return {
          label,
          fullTime: formatDateTime(v.recorded_at),
          sys: v.bp_systolic,
          dia: v.bp_diastolic,
          pulse: v.pulse,
          sugar:
            v.sugar_level !== null &&
            (sugarFilter === 'all' || v.sugar_context === sugarFilter)
              ? v.sugar_level
              : null,
          spo2: v.spo2,
          weight: v.weight_kg,
        };
      });
  }, [activeVitals, rangeDays, sugarFilter]);

  const hasAnyBP = chartData.some((d) => d.sys !== null || d.dia !== null);
  const hasAnyPulse = chartData.some((d) => d.pulse !== null);
  const hasAnySugar = chartData.some((d) => d.sugar !== null);
  const hasAnySpO2 = chartData.some((d) => d.spo2 !== null);
  const hasAnyWeight = chartData.some((d) => d.weight !== null);

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Vitals</h1>
          <p>Blood pressure, pulse, sugar, SpO2 &amp; weight records</p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowSummary(true)}
            id="vitals-doctor-summary-btn"
          >
            <FileSpreadsheet size={16} /> Doctor Summary
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => openModal({ kind: 'vital' })}
            id="vitals-add-btn"
          >
            <Plus size={16} /> Log Vitals
          </button>
        </div>
      </div>

      <div className="flex-between" style={{ flexWrap: 'wrap' }}>
        <div className="segmented">
          <button
            type="button"
            className={subTab === 'history' ? 'active' : ''}
            onClick={() => setSubTab('history')}
            id="vitals-tab-history"
          >
            History ({activeVitals.length})
          </button>
          <button
            type="button"
            className={subTab === 'trends' ? 'active' : ''}
            onClick={() => setSubTab('trends')}
            id="vitals-tab-trends"
          >
            Trends
          </button>
        </div>

        {subTab === 'trends' && (
          <div className="chip-row">
            {([7, 30, 90] as const).map((d) => (
              <button
                key={d}
                type="button"
                className={`chip ${rangeDays === d ? 'active' : ''}`}
                onClick={() => setRangeDays(d)}
              >
                {d}D
              </button>
            ))}
          </div>
        )}
      </div>

      {subTab === 'history' ? (
        activeVitals.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">
              <Activity size={24} />
            </div>
            <h3>No vitals logged yet</h3>
            <p>
              Tap <strong>Log Vitals</strong> to record BP, pulse, sugar, SpO2, or weight. You can enter any one or all measurements and edit the date &amp; time.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => openModal({ kind: 'vital' })}
            >
              <Plus size={16} /> Log First Reading
            </button>
          </div>
        ) : (
          <div className="list-stack">
            {activeVitals.map((v) => {
              const bpTone = evaluateBP(v.bp_systolic, v.bp_diastolic, t);
              const pulseTone = evaluatePulse(v.pulse, t);
              const sugarTone = evaluateSugar(v.sugar_level, v.sugar_context, t);
              const spo2Tone = evaluateSpO2(v.spo2, t);
              return (
                <article key={v.id} className="vital-record-card">
                  <div className="vital-record-top">
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                        {formatDateTime(v.recorded_at)}
                      </div>
                      {v.logged_by && (
                        <div className="field-hint">Logged by {v.logged_by}</div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        className="icon-btn ghost sm"
                        onClick={() => openModal({ kind: 'vital', vital: v })}
                        aria-label="Edit vital record"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn ghost sm danger"
                        onClick={() => {
                          if (window.confirm('Delete this vital reading?')) {
                            void deleteVital(v.id);
                          }
                        }}
                        aria-label="Delete vital record"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  <div className="vital-metrics-row">
                    {(v.bp_systolic !== null || v.bp_diastolic !== null) && (
                      <div className="vital-metric">
                        <span className="vital-metric-label">BP</span>
                        <span className={`vital-metric-val ${bpTone}`}>
                          {v.bp_systolic ?? '—'}/{v.bp_diastolic ?? '—'}
                        </span>
                      </div>
                    )}
                    {v.pulse !== null && (
                      <div className="vital-metric">
                        <span className="vital-metric-label">Pulse</span>
                        <span className={`vital-metric-val ${pulseTone}`}>{v.pulse} bpm</span>
                      </div>
                    )}
                    {v.sugar_level !== null && (
                      <div className="vital-metric">
                        <span className="vital-metric-label">
                          Sugar{v.sugar_context ? ` · ${SUGAR_LABELS[v.sugar_context]}` : ''}
                        </span>
                        <span className={`vital-metric-val ${sugarTone}`}>{v.sugar_level}</span>
                      </div>
                    )}
                    {v.spo2 !== null && (
                      <div className="vital-metric">
                        <span className="vital-metric-label">SpO2</span>
                        <span className={`vital-metric-val ${spo2Tone}`}>{v.spo2}%</span>
                      </div>
                    )}
                    {v.weight_kg !== null && (
                      <div className="vital-metric">
                        <span className="vital-metric-label">Weight</span>
                        <span className="vital-metric-val">{v.weight_kg} kg</span>
                      </div>
                    )}
                  </div>

                  {v.notes && (
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', borderTop: '1px solid var(--border)', paddingTop: 8 }}>
                      {v.notes}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="list-stack" style={{ gap: 16 }}>
          {!hasAnyBP && !hasAnyPulse && !hasAnySugar && !hasAnySpO2 && !hasAnyWeight ? (
            <div className="empty-state">
              <div className="empty-state-icon">
                <TrendingUp size={24} />
              </div>
              <h3>No trend data in the last {rangeDays} days</h3>
              <p>Log a few readings and interactive charts will appear here automatically.</p>
            </div>
          ) : (
            <div className="chart-grid">
              {hasAnyBP && (
                <div className="card">
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">Blood Pressure (mmHg)</h3>
                      <p className="card-subtitle">Systolic &amp; Diastolic trend</p>
                    </div>
                  </div>
                  <div className="chart-wrap">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE5" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6C7C76' }} />
                        <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11, fill: '#6C7C76' }} />
                        <Tooltip
                          contentStyle={{ borderRadius: 12, border: '1px solid #DFE5DF', fontSize: 12 }}
                          labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTime || ''}
                        />
                        <ReferenceLine y={t.bp_sys_max} stroke="#C87A19" strokeDasharray="4 4" />
                        <Line type="monotone" dataKey="sys" name="Systolic" stroke="#136F63" strokeWidth={2.5} dot={{ r: 4 }} connectNulls />
                        <Line type="monotone" dataKey="dia" name="Diastolic" stroke="#2D629C" strokeWidth={2.5} dot={{ r: 4 }} connectNulls />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {hasAnySugar && (
                <div className="card">
                  <div className="card-header" style={{ flexWrap: 'wrap' }}>
                    <div>
                      <h3 className="card-title">Blood Sugar (mg/dL)</h3>
                      <p className="card-subtitle">Filter by meal context</p>
                    </div>
                    <div className="chip-row">
                      {(['all', 'fasting', 'post_meal', 'random'] as const).map((ctx) => (
                        <button
                          key={ctx}
                          type="button"
                          className={`chip ${sugarFilter === ctx ? 'active' : ''}`}
                          style={{ height: 28, fontSize: '0.72rem', padding: '0 9px' }}
                          onClick={() => setSugarFilter(ctx)}
                        >
                          {ctx === 'all' ? 'All' : SUGAR_LABELS[ctx]}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="chart-wrap">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE5" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6C7C76' }} />
                        <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11, fill: '#6C7C76' }} />
                        <Tooltip
                          contentStyle={{ borderRadius: 12, border: '1px solid #DFE5DF', fontSize: 12 }}
                          labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTime || ''}
                        />
                        <Line type="monotone" dataKey="sugar" name="Sugar" stroke="#B86E0C" strokeWidth={2.5} dot={{ r: 4 }} connectNulls />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {hasAnyPulse && (
                <div className="card">
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">Pulse (bpm)</h3>
                      <p className="card-subtitle">Heart rate over time</p>
                    </div>
                  </div>
                  <div className="chart-wrap">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE5" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6C7C76' }} />
                        <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11, fill: '#6C7C76' }} />
                        <Tooltip
                          contentStyle={{ borderRadius: 12, border: '1px solid #DFE5DF', fontSize: 12 }}
                          labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTime || ''}
                        />
                        <Line type="monotone" dataKey="pulse" name="Pulse" stroke="#C24141" strokeWidth={2.5} dot={{ r: 4 }} connectNulls />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {hasAnySpO2 && (
                <div className="card">
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">SpO2 (%)</h3>
                      <p className="card-subtitle">Oxygen saturation</p>
                    </div>
                  </div>
                  <div className="chart-wrap">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE5" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6C7C76' }} />
                        <YAxis domain={[88, 100]} tick={{ fontSize: 11, fill: '#6C7C76' }} />
                        <Tooltip
                          contentStyle={{ borderRadius: 12, border: '1px solid #DFE5DF', fontSize: 12 }}
                          labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTime || ''}
                        />
                        <ReferenceLine y={t.spo2_min} stroke="#C24141" strokeDasharray="4 4" />
                        <Line type="monotone" dataKey="spo2" name="SpO2 %" stroke="#1D7F54" strokeWidth={2.5} dot={{ r: 4 }} connectNulls />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {hasAnyWeight && (
                <div className="card">
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">Weight (kg)</h3>
                      <p className="card-subtitle">Body weight tracking</p>
                    </div>
                  </div>
                  <div className="chart-wrap">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE5" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6C7C76' }} />
                        <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11, fill: '#6C7C76' }} />
                        <Tooltip
                          contentStyle={{ borderRadius: 12, border: '1px solid #DFE5DF', fontSize: 12 }}
                          labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTime || ''}
                        />
                        <Line type="monotone" dataKey="weight" name="Weight (kg)" stroke="#2D629C" strokeWidth={2.5} dot={{ r: 4 }} connectNulls />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {showSummary && <DoctorSummaryModal onClose={() => setShowSummary(false)} />}
    </div>
  );
}
