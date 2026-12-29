import {
  Activity,
  Cloud,
  CloudOff,
  FileText,
  HeartPulse,
  Home,
  Pill,
  Plus,
  Receipt,
  RefreshCw,
  Settings,
} from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import type { ActiveTab } from './types';
import { HomeView } from './components/HomeView';
import { VitalsView } from './components/VitalsView';
import { MedicinesView } from './components/MedicinesView';
import { IncidentsView } from './components/IncidentsView';
import { BillsView } from './components/BillsView';
import { SettingsView } from './components/SettingsView';
import { ActiveFormModal, QuickAddPicker } from './components/QuickAddModal';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'vitals', label: 'Vitals', icon: Activity },
  { id: 'medicines', label: 'Meds', icon: Pill },
  { id: 'incidents', label: 'Log', icon: FileText },
  { id: 'bills', label: 'Bills', icon: Receipt },
];

function SyncChip() {
  const { syncStatus, pendingCount, syncNow, setActiveTab } = useApp();

  const label =
    syncStatus === 'syncing'
      ? 'Syncing…'
      : syncStatus === 'synced'
        ? pendingCount > 0
          ? `${pendingCount} pending`
          : 'Synced'
        : syncStatus === 'offline'
          ? 'Offline'
          : syncStatus === 'error'
            ? 'Sync error'
            : syncStatus === 'unconfigured'
              ? 'Setup Sync'
              : pendingCount > 0
                ? `Sync (${pendingCount})`
                : 'Sync';

  const Icon =
    syncStatus === 'syncing'
      ? RefreshCw
      : syncStatus === 'offline' || syncStatus === 'unconfigured'
        ? CloudOff
        : Cloud;

  return (
    <button
      type="button"
      className={`sync-chip is-${syncStatus}`}
      onClick={() => {
        if (syncStatus === 'unconfigured') setActiveTab('settings');
        else void syncNow(false);
      }}
      title={syncStatus === 'unconfigured' ? 'Configure Google Sheet sync' : 'Tap to sync with Google Sheet'}
      id="sync-status-btn"
    >
      <Icon size={14} className={syncStatus === 'syncing' ? 'spin' : ''} />
      <span>{label}</span>
    </button>
  );
}

function AppShell() {
  const {
    ready,
    db,
    activeTab,
    setActiveTab,
    outOfStockCount,
    lowStockCount,
    setPickerOpen,
    toasts,
    dismissToast,
  } = useApp();

  const medAlertCount = outOfStockCount + lowStockCount;

  if (!ready) {
    return (
      <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}>
        <div style={{ textAlign: 'center' }}>
          <div className="brand-mark" style={{ margin: '0 auto 12px' }}>
            <HeartPulse size={20} />
          </div>
          <p style={{ fontWeight: 600 }}>Loading Project Daddy…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="sidebar-brand">
          <div className="brand-mark">
            <HeartPulse size={20} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="brand-title">{db.settings.app_title}</div>
            <div className="brand-subtitle">Family Health Tracker</div>
          </div>
        </div>

        <button
          type="button"
          className="sidebar-quick-btn"
          onClick={() => setPickerOpen(true)}
          id="sidebar-quick-add-btn"
        >
          <Plus size={18} /> Quick Add
        </button>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                id={`nav-side-${item.id}`}
                className={`sidebar-link ${active ? 'active' : ''}`}
                onClick={() => setActiveTab(item.id)}
              >
                <Icon size={18} />
                <span>{item.label === 'Meds' ? 'Medicines' : item.label === 'Log' ? 'Incidents & Advice' : item.label}</span>
                {item.id === 'medicines' && medAlertCount > 0 && (
                  <span className="sidebar-count">{medAlertCount}</span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            id="nav-side-settings"
            className={`sidebar-link ${activeTab === 'settings' ? 'active' : ''}`}
            onClick={() => setActiveTab('settings')}
          >
            <Settings size={18} />
            <span>Settings &amp; Sync</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <SyncChip />
        </div>
      </aside>

      {/* Main Column */}
      <div className="main-column">
        {/* Mobile Topbar */}
        <header className="topbar">
          <div className="topbar-brand">
            <div className="brand-mark">
              <HeartPulse size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="brand-title">{db.settings.app_title}</div>
              <div className="brand-subtitle">Family Health</div>
            </div>
          </div>
          <div className="topbar-actions">
            <SyncChip />
            <button
              type="button"
              className="icon-btn"
              onClick={() => setActiveTab('settings')}
              aria-label="Open Settings"
              id="topbar-settings-btn"
            >
              <Settings size={18} />
            </button>
          </div>
        </header>

        <main>
          {activeTab === 'home' && <HomeView />}
          {activeTab === 'vitals' && <VitalsView />}
          {activeTab === 'medicines' && <MedicinesView />}
          {activeTab === 'incidents' && <IncidentsView />}
          {activeTab === 'bills' && <BillsView />}
          {activeTab === 'settings' && <SettingsView />}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="bottom-nav" aria-label="Bottom navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              id={`nav-bottom-${item.id}`}
              className={`bottom-nav-item ${active ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              <Icon size={20} />
              <span>{item.label}</span>
              {item.id === 'medicines' && medAlertCount > 0 && (
                <span className="nav-badge">{medAlertCount}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Mobile Floating Action Button */}
      <button
        type="button"
        className="fab"
        onClick={() => setPickerOpen(true)}
        id="mobile-fab-btn"
        aria-label="Quick Add"
      >
        <Plus size={20} /> Add
      </button>

      {/* Modals & Toasts */}
      <QuickAddPicker />
      <ActiveFormModal />

      <div className="toast-container" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.tone || ''}`}>
            <span>{t.text}</span>
            {t.actionLabel && t.onAction && (
              <button
                type="button"
                className="toast-action"
                onClick={() => {
                  t.onAction?.();
                  dismissToast(t.id);
                }}
              >
                {t.actionLabel}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
