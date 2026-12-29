import { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  RefreshCw,
  RotateCcw,
  Share2,
  User,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildSetupShareLink, pingGoogleSheet } from '../sync/sheetsSync';
import { downloadCSV, formatRelativeTime } from '../utils/format';

export function SettingsView() {
  const {
    profile,
    db,
    syncStatus,
    syncError,
    pendingCount,
    activeVitals,
    activeBills,
    activeIncidents,
    activeMedicines,
    activeOrders,
    updateProfile,
    updateSettings,
    syncNow,
    resetLocalDatabase,
    showToast,
  } = useApp();

  const [displayName, setDisplayName] = useState(profile.display_name);
  const [scriptUrl, setScriptUrl] = useState(profile.script_url);
  const [syncToken, setSyncToken] = useState(profile.sync_token);
  const [appTitle, setAppTitle] = useState(db.settings.app_title);
  const [lowDays, setLowDays] = useState(String(db.settings.default_low_stock_days));

  const [bpSysMax, setBpSysMax] = useState(String(db.settings.thresholds.bp_sys_max));
  const [bpDiaMax, setBpDiaMax] = useState(String(db.settings.thresholds.bp_dia_max));
  const [sugarFastMax, setSugarFastMax] = useState(String(db.settings.thresholds.sugar_fasting_max));
  const [sugarPpMax, setSugarPpMax] = useState(String(db.settings.thresholds.sugar_pp_max));
  const [spo2Min, setSpo2Min] = useState(String(db.settings.thresholds.spo2_min));

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const handleSaveProfile = async () => {
    await updateProfile({
      display_name: displayName.trim(),
      script_url: scriptUrl.trim(),
      sync_token: syncToken.trim(),
    });
    showToast('Connection & profile saved', { tone: 'success' });
  };

  const handleTest = async () => {
    if (!scriptUrl.trim() || !syncToken.trim()) {
      setTestResult({ ok: false, msg: 'Enter both the Apps Script URL and family passcode.' });
      return;
    }
    setTesting(true);
    setTestResult(null);
    const res = await pingGoogleSheet(scriptUrl, syncToken);
    setTesting(false);
    if (res.ok) {
      setTestResult({ ok: true, msg: 'Connected successfully! Saving settings...' });
      await updateProfile({
        display_name: displayName.trim(),
        script_url: scriptUrl.trim(),
        sync_token: syncToken.trim(),
      });
    } else {
      setTestResult({ ok: false, msg: res.error || 'Could not connect.' });
    }
  };

  const handleShareLink = async () => {
    if (!profile.script_url.trim() || !profile.sync_token.trim()) {
      showToast('Save your Google Sheet URL & passcode first', { tone: 'error' });
      return;
    }
    const url = buildSetupShareLink(profile.script_url, profile.sync_token);
    try {
      await navigator.clipboard.writeText(url);
      showToast('Family setup link copied — share on WhatsApp!', { tone: 'success' });
    } catch {
      window.prompt('Copy this family setup link:', url);
    }
  };

  const handleSaveSharedSettings = async () => {
    await updateSettings({
      app_title: appTitle.trim() || 'Project Daddy',
      default_low_stock_days: Math.max(1, Number(lowDays) || 7),
      thresholds: {
        ...db.settings.thresholds,
        bp_sys_max: Number(bpSysMax) || 130,
        bp_dia_max: Number(bpDiaMax) || 85,
        sugar_fasting_max: Number(sugarFastMax) || 110,
        sugar_pp_max: Number(sugarPpMax) || 160,
        spo2_min: Number(spo2Min) || 95,
      },
    });
  };

  const exportVitalsCSV = () => {
    downloadCSV(
      'project-daddy-vitals.csv',
      ['id', 'recorded_at', 'bp_systolic', 'bp_diastolic', 'pulse', 'sugar_level', 'sugar_context', 'spo2', 'weight_kg', 'notes', 'logged_by'],
      activeVitals.map((v) => [
        v.id, v.recorded_at, v.bp_systolic, v.bp_diastolic, v.pulse, v.sugar_level, v.sugar_context, v.spo2, v.weight_kg, v.notes, v.logged_by,
      ]),
    );
  };

  const exportBillsCSV = () => {
    downloadCSV(
      'project-daddy-bills.csv',
      ['id', 'bill_date', 'paid_by', 'category', 'purpose', 'amount_inr', 'logged_by'],
      activeBills.map((b) => [b.id, b.bill_date, b.paid_by, b.category, b.purpose, b.amount_inr, b.logged_by]),
    );
  };

  const exportIncidentsCSV = () => {
    downloadCSV(
      'project-daddy-incidents.csv',
      ['id', 'occurred_at', 'type', 'title', 'details', 'follow_up_date', 'logged_by'],
      activeIncidents.map((i) => [i.id, i.occurred_at, i.type, i.title, i.details, i.follow_up_date, i.logged_by]),
    );
  };

  const exportMedsCSV = () => {
    downloadCSV(
      'project-daddy-medicines.csv',
      ['id', 'name', 'strength', 'form', 'pack_size', 'dose_per_intake', 'frequency_type', 'times_per_day', 'stock_on_hand', 'stock_anchor_date', 'notes'],
      activeMedicines.map((m) => [
        m.id, m.name, m.strength, m.form, m.pack_size, m.dose_per_intake, m.frequency_type, m.times_per_day, m.stock_on_hand, m.stock_anchor_date, m.notes,
      ]),
    );
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Settings &amp; Sync</h1>
          <p>Google Sheet connection, family sharing, target ranges &amp; CSV backup</p>
        </div>
      </div>

      {/* Your Name */}
      <section className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <User size={18} color="var(--primary)" />
            <div>
              <h2 className="card-title">This Phone&apos;s Profile</h2>
              <p className="card-subtitle">Optional — auto-fills &ldquo;Logged by&rdquo; and &ldquo;Paid by&rdquo; on this phone</p>
            </div>
          </div>
        </div>
        <div className="field">
          <label htmlFor="set-display-name">Your Name</label>
          <input
            id="set-display-name"
            type="text"
            className="input"
            placeholder="Leave blank or type your name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </div>
      </section>

      {/* Google Sheets Sync */}
      <section className="card">
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Cloud size={18} color="var(--primary)" />
            <div>
              <h2 className="card-title">Google Sheets Sync &amp; Backup</h2>
              <p className="card-subtitle">
                Status: <strong>{syncStatus}</strong> · Last synced: {formatRelativeTime(profile.last_synced_at)} · {pendingCount} pending
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => void syncNow(false)}
            disabled={syncStatus === 'syncing'}
            id="settings-sync-now-btn"
          >
            <RefreshCw size={15} className={syncStatus === 'syncing' ? 'spin' : ''} /> Sync Now
          </button>
        </div>

        <div className="form-grid">
          <div className="field">
            <label htmlFor="set-script-url">Google Apps Script Web App URL</label>
            <input
              id="set-script-url"
              type="url"
              className="input input-mono"
              placeholder="https://script.google.com/macros/s/.../exec"
              value={scriptUrl}
              onChange={(e) => setScriptUrl(e.target.value)}
              style={{ fontSize: '0.82rem' }}
            />
          </div>

          <div className="field">
            <label htmlFor="set-sync-token">Shared Family Passcode</label>
            <input
              id="set-sync-token"
              type="text"
              className="input input-mono"
              placeholder="Matches SYNC_TOKEN in Code.gs"
              value={syncToken}
              onChange={(e) => setSyncToken(e.target.value)}
            />
            <span className="field-hint">
              Protects your Google Sheet so only family phones with this passcode can read or write.
            </span>
          </div>

          <div className="toggle-row">
            <div>
              <div style={{ fontSize: '0.88rem', fontWeight: 700 }}>Auto-sync changes</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Automatically pushes edits and pulls family updates when online
              </div>
            </div>
            <button
              type="button"
              className={`switch ${profile.auto_sync ? 'on' : ''}`}
              onClick={() => void updateProfile({ auto_sync: !profile.auto_sync })}
              aria-label="Toggle auto-sync"
            />
          </div>

          {testResult && (
            <div
              className={`badge ${testResult.ok ? 'badge-ok' : 'badge-alert'}`}
              style={{ padding: '8px 12px', borderRadius: 12, whiteSpace: 'normal' }}
            >
              {testResult.ok && <CheckCircle2 size={14} />}
              {testResult.msg}
            </div>
          )}

          {syncError && !testResult && (
            <div
              className="badge badge-alert"
              style={{ padding: '8px 12px', borderRadius: 12, whiteSpace: 'normal' }}
            >
              {syncError}
            </div>
          )}

          <div className="flex-wrap">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleSaveProfile}
              id="settings-save-conn-btn"
            >
              Save Connection
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleTest}
              disabled={testing}
            >
              {testing ? 'Testing...' : 'Test Connection'}
            </button>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={handleShareLink}
            >
              <Share2 size={15} /> Share Family Setup Link
            </button>
          </div>
          <p className="field-hint">
            Once connected on your phone, tap <strong>Share Family Setup Link</strong> and send it to Mom or siblings—opening it on their phone configures sync automatically.
          </p>
        </div>
      </section>

      {/* Shared App & Target Vital Ranges */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">App Title &amp; Target Vital Ranges</h2>
            <p className="card-subtitle">Synced to all family phones · customize with Dad&apos;s doctor targets</p>
          </div>
        </div>

        <div className="form-grid">
          <div className="form-row-2">
            <div className="field">
              <label htmlFor="set-app-title">Header Title</label>
              <input
                id="set-app-title"
                type="text"
                className="input"
                value={appTitle}
                onChange={(e) => setAppTitle(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="set-low-days">Default Low-Stock Alert (days)</label>
              <input
                id="set-low-days"
                type="number"
                className="input input-mono"
                value={lowDays}
                onChange={(e) => setLowDays(e.target.value)}
              />
            </div>
          </div>

          <div className="form-row-3">
            <div className="field">
              <label htmlFor="set-bp-sys">Max BP Systolic</label>
              <input id="set-bp-sys" type="number" className="input input-mono" value={bpSysMax} onChange={(e) => setBpSysMax(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="set-bp-dia">Max BP Diastolic</label>
              <input id="set-bp-dia" type="number" className="input input-mono" value={bpDiaMax} onChange={(e) => setBpDiaMax(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="set-spo2-min">Min SpO2 (%)</label>
              <input id="set-spo2-min" type="number" className="input input-mono" value={spo2Min} onChange={(e) => setSpo2Min(e.target.value)} />
            </div>
          </div>

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="set-sugar-fast">Max Fasting Sugar</label>
              <input id="set-sugar-fast" type="number" className="input input-mono" value={sugarFastMax} onChange={(e) => setSugarFastMax(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="set-sugar-pp">Max After-Meal Sugar</label>
              <input id="set-sugar-pp" type="number" className="input input-mono" value={sugarPpMax} onChange={(e) => setSugarPpMax(e.target.value)} />
            </div>
          </div>

          <div>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveSharedSettings}>
              Save Ranges
            </button>
          </div>
        </div>
      </section>

      {/* Manual CSV Exports */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Export CSV Backups</h2>
            <p className="card-subtitle">Download local copies anytime ({activeOrders.length} medicine orders tracked)</p>
          </div>
        </div>
        <div className="flex-wrap">
          <button type="button" className="btn btn-secondary btn-sm" onClick={exportVitalsCSV}>
            <Download size={15} /> Vitals CSV ({activeVitals.length})
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={exportBillsCSV}>
            <Download size={15} /> Bills CSV ({activeBills.length})
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={exportIncidentsCSV}>
            <Download size={15} /> Incidents CSV ({activeIncidents.length})
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={exportMedsCSV}>
            <Download size={15} /> Medicines CSV ({activeMedicines.length})
          </button>
        </div>
      </section>

      {/* Local Data Reset */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Local Device Storage</h2>
            <p className="card-subtitle">Resets only this phone&apos;s cached data back to the 15 starter medicines (does not delete your Google Sheet)</p>
          </div>
        </div>
        <div className="flex-wrap">
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => {
              if (window.confirm('Reset local cached data on this device? Make sure important changes are synced first.')) {
                void resetLocalDatabase();
              }
            }}
          >
            <RotateCcw size={15} /> Reset Local Cache
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              const info = `Project Daddy PWA\nRecords: ${activeVitals.length} vitals, ${activeBills.length} bills, ${activeIncidents.length} incidents, ${activeMedicines.length} meds`;
              void navigator.clipboard?.writeText(info);
              showToast('App info copied');
            }}
          >
            <Copy size={15} /> Copy Status Info
          </button>
        </div>
      </section>
    </div>
  );
}
