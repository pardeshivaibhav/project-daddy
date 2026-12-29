import { useMemo, useState } from 'react';
import { Calendar, FileText, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { IncidentType } from '../types';
import {
  INCIDENT_TYPE_LABELS,
  formatDateTime,
  formatDateYMD,
} from '../utils/format';

const TYPE_BADGE_MAP: Record<IncidentType, string> = {
  doctor_advice: 'badge-info',
  symptom: 'badge-warn',
  vital_change: 'badge-warn',
  medication_change: 'badge-ok',
  lab_result: 'badge-neutral',
  emergency: 'badge-alert',
};

export function IncidentsView() {
  const { activeIncidents, openModal, deleteIncident } = useApp();
  const [filter, setFilter] = useState<'all' | IncidentType>('all');

  const filtered = useMemo(
    () =>
      filter === 'all'
        ? activeIncidents
        : activeIncidents.filter((i) => i.type === filter),
    [activeIncidents, filter],
  );

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Incidents &amp; Advice</h1>
          <p>Timeline of health parameter changes, symptoms &amp; doctor instructions</p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => openModal({ kind: 'incident' })}
            id="incidents-add-btn"
          >
            <Plus size={16} /> Add Entry
          </button>
        </div>
      </div>

      <div className="chip-row">
        <button
          type="button"
          className={`chip ${filter === 'all' ? 'active' : ''}`}
          onClick={() => setFilter('all')}
        >
          All ({activeIncidents.length})
        </button>
        {(Object.keys(INCIDENT_TYPE_LABELS) as IncidentType[]).map((t) => (
          <button
            key={t}
            type="button"
            className={`chip ${filter === t ? 'active' : ''}`}
            onClick={() => setFilter(t)}
          >
            {INCIDENT_TYPE_LABELS[t]}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <FileText size={24} />
          </div>
          <h3>{filter === 'all' ? 'No incidents logged yet' : 'No entries in this category'}</h3>
          <p>
            Keep a chronological record of symptoms, vital changes, medication updates, or doctor advice for quick reference before visits.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => openModal({ kind: 'incident' })}
          >
            <Plus size={16} /> Log First Entry
          </button>
        </div>
      ) : (
        <div className="timeline">
          {filtered.map((inc) => (
            <article key={inc.id} className="incident-card">
              <div className="incident-head">
                <div className="flex-wrap">
                  <span className={`badge ${TYPE_BADGE_MAP[inc.type]}`}>
                    {INCIDENT_TYPE_LABELS[inc.type]}
                  </span>
                  <span className="field-hint">{formatDateTime(inc.occurred_at)}</span>
                  {inc.logged_by && (
                    <span className="field-hint">· by {inc.logged_by}</span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="icon-btn ghost sm"
                    onClick={() => openModal({ kind: 'incident', incident: inc })}
                    aria-label="Edit incident"
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn ghost sm danger"
                    onClick={() => {
                      if (window.confirm('Delete this incident entry?')) {
                        void deleteIncident(inc.id);
                      }
                    }}
                    aria-label="Delete incident"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              <h3 className="incident-title">{inc.title}</h3>
              {inc.details && <p className="incident-details">{inc.details}</p>}

              {inc.follow_up_date && (
                <div style={{ marginTop: 4 }}>
                  <span className="badge badge-info">
                    <Calendar size={12} /> Follow-up: {formatDateYMD(inc.follow_up_date)}
                  </span>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
