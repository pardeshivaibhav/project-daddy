import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  ActiveTab,
  BillRecord,
  DatabaseState,
  IncidentRecord,
  LocalProfile,
  MedicineOrderRecord,
  MedicineRecord,
  QuickAddKind,
  SharedSettings,
  SyncStatus,
  VitalRecord,
} from '../types';
import {
  DEFAULT_PROFILE,
  createInitialDatabase,
  enqueuePending,
  loadDatabase,
  loadProfile,
  saveDatabase,
  saveProfile,
} from '../storage/db';
import { parseSetupFromHash, syncWithGoogleSheet } from '../sync/sheetsSync';
import { createId, isVitalOutOfRange } from '../utils/format';
import { calculateStock, roundQty, todayYMD } from '../utils/stock';

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'default' | 'success' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

export interface ModalRequest {
  kind: QuickAddKind;
  vital?: VitalRecord;
  bill?: BillRecord;
  incident?: IncidentRecord;
  medicine?: MedicineRecord;
  prefillIncidentTitle?: string;
  prefillIncidentDetails?: string;
  prefillIncidentType?: IncidentRecord['type'];
}

interface AppContextValue {
  ready: boolean;
  db: DatabaseState;
  profile: LocalProfile;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  syncStatus: SyncStatus;
  syncError: string;
  pendingCount: number;
  knownNames: string[];
  activeVitals: VitalRecord[];
  activeBills: BillRecord[];
  activeIncidents: IncidentRecord[];
  activeMedicines: MedicineRecord[];
  activeOrders: MedicineOrderRecord[];
  outOfStockCount: number;
  lowStockCount: number;
  modalRequest: ModalRequest | null;
  openModal: (req: ModalRequest) => void;
  closeModal: () => void;
  pickerOpen: boolean;
  setPickerOpen: (open: boolean) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  showToast: (text: string, opts?: Omit<ToastMessage, 'id' | 'text'>) => void;
  syncNow: (silent?: boolean) => Promise<void>;
  updateProfile: (patch: Partial<LocalProfile>) => Promise<void>;
  updateSettings: (patch: Partial<SharedSettings>) => Promise<void>;
  saveVital: (input: Omit<VitalRecord, 'id' | 'updated_at' | 'is_deleted' | 'logged_by'> & { id?: string; logged_by?: string }) => Promise<void>;
  deleteVital: (id: string) => Promise<void>;
  saveBill: (input: Omit<BillRecord, 'id' | 'updated_at' | 'is_deleted' | 'logged_by' | 'attachment_url'> & { id?: string; logged_by?: string }) => Promise<void>;
  deleteBill: (id: string) => Promise<void>;
  saveIncident: (input: Omit<IncidentRecord, 'id' | 'updated_at' | 'is_deleted' | 'logged_by' | 'attachment_url'> & { id?: string; logged_by?: string }) => Promise<void>;
  deleteIncident: (id: string) => Promise<void>;
  saveMedicine: (input: Omit<MedicineRecord, 'id' | 'updated_at' | 'is_deleted' | 'logged_by'> & { id?: string; logged_by?: string }) => Promise<void>;
  deleteMedicine: (id: string) => Promise<void>;
  adjustMedicineStock: (medicineId: string, newStock: number, anchorDate: string, note?: string) => Promise<void>;
  restockMedicine: (input: {
    medicineId: string;
    orderDate: string;
    quantityAdded: number;
    costInr: number | null;
    paidBy: string;
    notes: string;
    alsoLogBill: boolean;
  }) => Promise<void>;
  resetLocalDatabase: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [db, setDb] = useState<DatabaseState>(() => createInitialDatabase());
  const [profile, setProfile] = useState<LocalProfile>(DEFAULT_PROFILE);
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('unconfigured');
  const [syncError, setSyncError] = useState('');
  const [modalRequest, setModalRequest] = useState<ModalRequest | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dbRef = useRef(db);
  const profileRef = useRef(profile);
  const syncingRef = useRef(false);
  dbRef.current = db;
  profileRef.current = profile;

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (text: string, opts?: Omit<ToastMessage, 'id' | 'text'>) => {
      const id = createId('toast');
      setToasts((prev) => [...prev.slice(-2), { id, text, ...opts }]);
      const duration = opts?.onAction ? 6500 : 3400;
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    },
    [],
  );

  const commitDb = useCallback(async (updater: (prev: DatabaseState) => DatabaseState) => {
    const next = updater(dbRef.current);
    dbRef.current = next;
    setDb(next);
    await saveDatabase(next);
    return next;
  }, []);

  const syncNow = useCallback(
    async (silent = false) => {
      const prof = profileRef.current;
      if (!prof.script_url.trim() || !prof.sync_token.trim()) {
        setSyncStatus('unconfigured');
        if (!silent) {
          showToast('Connect your Google Sheet in Settings first', { tone: 'error' });
        }
        return;
      }
      if (!navigator.onLine) {
        setSyncStatus('offline');
        if (!silent) {
          showToast('You are offline — changes are saved on this phone', { tone: 'error' });
        }
        return;
      }
      if (syncingRef.current) return;
      syncingRef.current = true;
      setSyncStatus('syncing');
      setSyncError('');

      try {
        const result = await syncWithGoogleSheet(dbRef.current, prof);
        let finalDb = result.nextDb;
        let finalServerTime = result.serverTime;

        // If the remote Sheet was empty and starter medicines were queued, push them right away
        if (finalDb.pending.length > 0 && finalDb.pending.every((p) => p.table === 'Medicines')) {
          const second = await syncWithGoogleSheet(finalDb, prof);
          finalDb = second.nextDb;
          finalServerTime = second.serverTime;
        }

        dbRef.current = finalDb;
        setDb(finalDb);
        await saveDatabase(finalDb);

        const nextProf = { ...profileRef.current, last_synced_at: finalServerTime };
        profileRef.current = nextProf;
        setProfile(nextProf);
        await saveProfile(nextProf);

        setSyncStatus('synced');
        if (!silent) {
          showToast('Synced with Google Sheet', { tone: 'success' });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sync failed';
        setSyncError(msg);
        setSyncStatus('error');
        if (!silent) {
          showToast(msg, { tone: 'error' });
        }
      } finally {
        syncingRef.current = false;
      }
    },
    [showToast],
  );

  // Schedule a gentle debounced auto-sync after local edits
  const autoSyncTimerRef = useRef<number | null>(null);
  const triggerAutoSync = useCallback(() => {
    const prof = profileRef.current;
    if (!prof.auto_sync || !prof.script_url.trim() || !prof.sync_token.trim()) return;
    if (autoSyncTimerRef.current) window.clearTimeout(autoSyncTimerRef.current);
    autoSyncTimerRef.current = window.setTimeout(() => {
      void syncNow(true);
    }, 1200);
  }, [syncNow]);

  // Boot: load IndexedDB + check URL #setup= link for one-tap family onboarding
  useEffect(() => {
    let alive = true;
    (async () => {
      const [loadedDb, loadedProf] = await Promise.all([loadDatabase(), loadProfile()]);
      let nextProf = loadedProf;

      const fromHash = parseSetupFromHash();
      if (fromHash) {
        nextProf = {
          ...nextProf,
          script_url: fromHash.scriptUrl,
          sync_token: fromHash.syncToken,
          auto_sync: true,
        };
        await saveProfile(nextProf);
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }

      if (!alive) return;
      dbRef.current = loadedDb;
      profileRef.current = nextProf;
      setDb(loadedDb);
      setProfile(nextProf);
      setSyncStatus(
        nextProf.script_url && nextProf.sync_token
          ? navigator.onLine
            ? 'idle'
            : 'offline'
          : 'unconfigured',
      );
      setReady(true);

      if (fromHash) {
        showToast('Google Sheet link imported — syncing now...', { tone: 'success' });
      }
      if (nextProf.script_url && nextProf.sync_token && nextProf.auto_sync && navigator.onLine) {
        window.setTimeout(() => {
          void syncNow(true);
        }, 300);
      }
    })();

    return () => {
      alive = false;
    };
  }, [showToast, syncNow]);

  // Re-sync when device comes back online or tab becomes visible
  useEffect(() => {
    const onOnline = () => {
      if (profileRef.current.script_url && profileRef.current.sync_token) {
        void syncNow(true);
      }
    };
    const onOffline = () => {
      if (profileRef.current.script_url && profileRef.current.sync_token) {
        setSyncStatus('offline');
      }
    };
    const onVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        profileRef.current.auto_sync &&
        profileRef.current.script_url &&
        profileRef.current.sync_token &&
        navigator.onLine
      ) {
        void syncNow(true);
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [syncNow]);

  const updateProfile = useCallback(async (patch: Partial<LocalProfile>) => {
    const next = { ...profileRef.current, ...patch };
    profileRef.current = next;
    setProfile(next);
    await saveProfile(next);
    if (!next.script_url.trim() || !next.sync_token.trim()) {
      setSyncStatus('unconfigured');
    } else if (syncStatus === 'unconfigured') {
      setSyncStatus('idle');
    }
  }, [syncStatus]);

  const updateSettings = useCallback(
    async (patch: Partial<SharedSettings>) => {
      const now = new Date().toISOString();
      await commitDb((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ...patch,
          thresholds: {
            ...prev.settings.thresholds,
            ...(patch.thresholds || {}),
          },
          updated_at: now,
        },
        pending: enqueuePending(prev.pending, 'Settings', 'shared_settings', now),
      }));
      showToast('Settings saved', { tone: 'success' });
      triggerAutoSync();
    },
    [commitDb, showToast, triggerAutoSync],
  );

  const openModal = useCallback((req: ModalRequest) => {
    setPickerOpen(false);
    setModalRequest(req);
  }, []);

  const closeModal = useCallback(() => {
    setModalRequest(null);
  }, []);

  // --- CRUD: Vitals ---
  const saveVital = useCallback(
    async (
      input: Omit<VitalRecord, 'id' | 'updated_at' | 'is_deleted' | 'logged_by'> & {
        id?: string;
        logged_by?: string;
      },
    ) => {
      const now = new Date().toISOString();
      const id = input.id || createId('vit');
      const rec: VitalRecord = {
        ...input,
        id,
        logged_by: input.logged_by ?? profileRef.current.display_name.trim(),
        updated_at: now,
        is_deleted: false,
      };
      await commitDb((prev) => {
        const exists = prev.vitals.some((v) => v.id === id);
        return {
          ...prev,
          vitals: exists ? prev.vitals.map((v) => (v.id === id ? rec : v)) : [rec, ...prev.vitals],
          pending: enqueuePending(prev.pending, 'Vitals', id, now),
        };
      });

      const issues = isVitalOutOfRange(rec, dbRef.current.settings.thresholds);
      if (issues.length > 0 && !input.id) {
        showToast(`Vital saved — ${issues[0]} is outside target range`, {
          actionLabel: 'Log Incident',
          onAction: () => {
            openModal({
              kind: 'incident',
              prefillIncidentType: 'vital_change',
              prefillIncidentTitle: `Abnormal reading: ${issues.join(', ')}`,
              prefillIncidentDetails: rec.notes || `Recorded vitals outside target range (${issues.join(', ')}).`,
            });
          },
        });
      } else {
        showToast(input.id ? 'Vital updated' : 'Vital saved', { tone: 'success' });
      }
      triggerAutoSync();
    },
    [commitDb, openModal, showToast, triggerAutoSync],
  );

  const deleteVital = useCallback(
    async (id: string) => {
      const now = new Date().toISOString();
      await commitDb((prev) => ({
        ...prev,
        vitals: prev.vitals.map((v) => (v.id === id ? { ...v, is_deleted: true, updated_at: now } : v)),
        pending: enqueuePending(prev.pending, 'Vitals', id, now),
      }));
      showToast('Vital removed');
      triggerAutoSync();
    },
    [commitDb, showToast, triggerAutoSync],
  );

  // --- CRUD: Bills ---
  const saveBill = useCallback(
    async (
      input: Omit<BillRecord, 'id' | 'updated_at' | 'is_deleted' | 'logged_by' | 'attachment_url'> & {
        id?: string;
        logged_by?: string;
      },
    ) => {
      const now = new Date().toISOString();
      const id = input.id || createId('bill');
      const rec: BillRecord = {
        ...input,
        id,
        paid_by: input.paid_by.trim(),
        purpose: input.purpose.trim(),
        attachment_url: '',
        logged_by: input.logged_by ?? profileRef.current.display_name.trim(),
        updated_at: now,
        is_deleted: false,
      };
      await commitDb((prev) => {
        const exists = prev.bills.some((b) => b.id === id);
        return {
          ...prev,
          bills: exists ? prev.bills.map((b) => (b.id === id ? rec : b)) : [rec, ...prev.bills],
          pending: enqueuePending(prev.pending, 'Bills', id, now),
        };
      });
      showToast(input.id ? 'Bill updated' : 'Bill saved', { tone: 'success' });
      triggerAutoSync();
    },
    [commitDb, showToast, triggerAutoSync],
  );

  const deleteBill = useCallback(
    async (id: string) => {
      const now = new Date().toISOString();
      await commitDb((prev) => ({
        ...prev,
        bills: prev.bills.map((b) => (b.id === id ? { ...b, is_deleted: true, updated_at: now } : b)),
        pending: enqueuePending(prev.pending, 'Bills', id, now),
      }));
      showToast('Bill removed');
      triggerAutoSync();
    },
    [commitDb, showToast, triggerAutoSync],
  );

  // --- CRUD: Incidents ---
  const saveIncident = useCallback(
    async (
      input: Omit<
        IncidentRecord,
        'id' | 'updated_at' | 'is_deleted' | 'logged_by' | 'attachment_url'
      > & { id?: string; logged_by?: string },
    ) => {
      const now = new Date().toISOString();
      const id = input.id || createId('inc');
      const rec: IncidentRecord = {
        ...input,
        id,
        title: input.title.trim(),
        details: input.details.trim(),
        attachment_url: '',
        logged_by: input.logged_by ?? profileRef.current.display_name.trim(),
        updated_at: now,
        is_deleted: false,
      };
      await commitDb((prev) => {
        const exists = prev.incidents.some((i) => i.id === id);
        return {
          ...prev,
          incidents: exists
            ? prev.incidents.map((i) => (i.id === id ? rec : i))
            : [rec, ...prev.incidents],
          pending: enqueuePending(prev.pending, 'Incidents', id, now),
        };
      });
      showToast(input.id ? 'Incident updated' : 'Incident logged', { tone: 'success' });
      triggerAutoSync();
    },
    [commitDb, showToast, triggerAutoSync],
  );

  const deleteIncident = useCallback(
    async (id: string) => {
      const now = new Date().toISOString();
      await commitDb((prev) => ({
        ...prev,
        incidents: prev.incidents.map((i) =>
          i.id === id ? { ...i, is_deleted: true, updated_at: now } : i,
        ),
        pending: enqueuePending(prev.pending, 'Incidents', id, now),
      }));
      showToast('Incident removed');
      triggerAutoSync();
    },
    [commitDb, showToast, triggerAutoSync],
  );

  // --- CRUD: Medicines ---
  const saveMedicine = useCallback(
    async (
      input: Omit<MedicineRecord, 'id' | 'updated_at' | 'is_deleted' | 'logged_by'> & {
        id?: string;
        logged_by?: string;
      },
    ) => {
      const now = new Date().toISOString();
      const id = input.id || createId('med');
      const rec: MedicineRecord = {
        ...input,
        id,
        name: input.name.trim(),
        strength: input.strength.trim(),
        logged_by: input.logged_by ?? profileRef.current.display_name.trim(),
        updated_at: now,
        is_deleted: false,
      };
      await commitDb((prev) => {
        const exists = prev.medicines.some((m) => m.id === id);
        return {
          ...prev,
          medicines: exists
            ? prev.medicines.map((m) => (m.id === id ? rec : m))
            : [...prev.medicines, rec],
          pending: enqueuePending(prev.pending, 'Medicines', id, now),
        };
      });
      showToast(input.id ? 'Medicine updated' : 'Medicine added', { tone: 'success' });
      triggerAutoSync();
    },
    [commitDb, showToast, triggerAutoSync],
  );

  const deleteMedicine = useCallback(
    async (id: string) => {
      const now = new Date().toISOString();
      await commitDb((prev) => ({
        ...prev,
        medicines: prev.medicines.map((m) =>
          m.id === id ? { ...m, is_deleted: true, updated_at: now } : m,
        ),
        pending: enqueuePending(prev.pending, 'Medicines', id, now),
      }));
      showToast('Medicine removed');
      triggerAutoSync();
    },
    [commitDb, showToast, triggerAutoSync],
  );

  const adjustMedicineStock = useCallback(
    async (medicineId: string, newStock: number, anchorDate: string, note?: string) => {
      const now = new Date().toISOString();
      await commitDb((prev) => ({
        ...prev,
        medicines: prev.medicines.map((m) =>
          m.id === medicineId
            ? {
                ...m,
                stock_on_hand: Math.max(0, roundQty(newStock)),
                stock_anchor_date: anchorDate,
                notes: note !== undefined ? note : m.notes,
                updated_at: now,
                logged_by: profileRef.current.display_name.trim() || m.logged_by,
              }
            : m,
        ),
        pending: enqueuePending(prev.pending, 'Medicines', medicineId, now),
      }));
      showToast('Stock count updated', { tone: 'success' });
      triggerAutoSync();
    },
    [commitDb, showToast, triggerAutoSync],
  );

  const restockMedicine = useCallback(
    async (input: {
      medicineId: string;
      orderDate: string;
      quantityAdded: number;
      costInr: number | null;
      paidBy: string;
      notes: string;
      alsoLogBill: boolean;
    }) => {
      const now = new Date().toISOString();
      const target = dbRef.current.medicines.find((m) => m.id === input.medicineId);
      if (!target) return;

      const todayStr = todayYMD();
      // Compute what remains as of the order date (or today if orderDate <= today)
      const baseRefDate = input.orderDate > todayStr ? todayStr : input.orderDate;
      const est = calculateStock(target, baseRefDate);
      const newStock = roundQty(est.estimatedRemaining + input.quantityAdded);
      const anchor = input.orderDate > todayStr ? input.orderDate : baseRefDate;

      let billId = '';
      let nextBill: BillRecord | null = null;
      if (input.alsoLogBill && input.costInr !== null && input.costInr > 0) {
        billId = createId('bill');
        nextBill = {
          id: billId,
          bill_date: input.orderDate,
          paid_by: input.paidBy.trim(),
          category: 'medicines',
          purpose: `${target.name}${target.strength ? ` ${target.strength}` : ''} (+${input.quantityAdded} ${target.unit_label})`,
          amount_inr: input.costInr,
          attachment_url: '',
          logged_by: profileRef.current.display_name.trim(),
          updated_at: now,
          is_deleted: false,
        };
      }

      const orderId = createId('ord');
      const order: MedicineOrderRecord = {
        id: orderId,
        medicine_id: target.id,
        medicine_name: `${target.name}${target.strength ? ` ${target.strength}` : ''}`,
        order_date: input.orderDate,
        quantity_added: input.quantityAdded,
        cost_inr: input.costInr,
        paid_by: input.paidBy.trim(),
        bill_id: billId,
        notes: input.notes.trim(),
        logged_by: profileRef.current.display_name.trim(),
        updated_at: now,
        is_deleted: false,
      };

      const cleanedNotes = target.notes
        .replace(/\s*Awaiting initial shipment\.?/gi, '')
        .trim();

      await commitDb((prev) => {
        let pending = enqueuePending(prev.pending, 'Medicines', target.id, now);
        pending = enqueuePending(pending, 'Medicine_Orders', orderId, now);
        if (nextBill) {
          pending = enqueuePending(pending, 'Bills', nextBill.id, now);
        }
        return {
          ...prev,
          medicines: prev.medicines.map((m) =>
            m.id === target.id
              ? {
                  ...m,
                  stock_on_hand: newStock,
                  stock_anchor_date: anchor,
                  notes: cleanedNotes,
                  updated_at: now,
                  logged_by: profileRef.current.display_name.trim() || m.logged_by,
                }
              : m,
          ),
          medicine_orders: [order, ...prev.medicine_orders],
          bills: nextBill ? [nextBill, ...prev.bills] : prev.bills,
          pending,
        };
      });

      showToast(
        nextBill
          ? `Restocked ${target.name} & logged bill`
          : `Restocked ${target.name}`,
        { tone: 'success' },
      );
      triggerAutoSync();
    },
    [commitDb, showToast, triggerAutoSync],
  );

  const resetLocalDatabase = useCallback(async () => {
    const fresh = createInitialDatabase();
    dbRef.current = fresh;
    setDb(fresh);
    await saveDatabase(fresh);
    showToast('Local data reset to starter medicine list');
  }, [showToast]);

  // --- Derived active sorted collections ---
  const activeVitals = useMemo(
    () =>
      db.vitals
        .filter((v) => !v.is_deleted)
        .sort((a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime()),
    [db.vitals],
  );

  const activeBills = useMemo(
    () =>
      db.bills
        .filter((b) => !b.is_deleted)
        .sort((a, b) => {
          const cmp = b.bill_date.localeCompare(a.bill_date);
          return cmp !== 0 ? cmp : b.updated_at.localeCompare(a.updated_at);
        }),
    [db.bills],
  );

  const activeIncidents = useMemo(
    () =>
      db.incidents
        .filter((i) => !i.is_deleted)
        .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime()),
    [db.incidents],
  );

  const activeMedicines = useMemo(
    () => db.medicines.filter((m) => !m.is_deleted),
    [db.medicines],
  );

  const activeOrders = useMemo(
    () =>
      db.medicine_orders
        .filter((o) => !o.is_deleted)
        .sort((a, b) => {
          const cmp = b.order_date.localeCompare(a.order_date);
          return cmp !== 0 ? cmp : b.updated_at.localeCompare(a.updated_at);
        }),
    [db.medicine_orders],
  );

  // Dynamically collected names — starts completely blank, remembers every name entered
  const knownNames = useMemo(() => {
    const set = new Set<string>();
    if (profile.display_name.trim()) set.add(profile.display_name.trim());
    for (const b of activeBills) if (b.paid_by.trim()) set.add(b.paid_by.trim());
    for (const o of activeOrders) if (o.paid_by.trim()) set.add(o.paid_by.trim());
    for (const v of activeVitals) if (v.logged_by.trim()) set.add(v.logged_by.trim());
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activeBills, activeOrders, activeVitals, profile.display_name]);

  const { outOfStockCount, lowStockCount } = useMemo(() => {
    let out = 0;
    let low = 0;
    for (const m of activeMedicines) {
      if (!m.active) continue;
      const est = calculateStock(m);
      if (est.status === 'out') out += 1;
      else if (est.status === 'low') low += 1;
    }
    return { outOfStockCount: out, lowStockCount: low };
  }, [activeMedicines]);

  const value: AppContextValue = {
    ready,
    db,
    profile,
    activeTab,
    setActiveTab,
    syncStatus,
    syncError,
    pendingCount: db.pending.length,
    knownNames,
    activeVitals,
    activeBills,
    activeIncidents,
    activeMedicines,
    activeOrders,
    outOfStockCount,
    lowStockCount,
    modalRequest,
    openModal,
    closeModal,
    pickerOpen,
    setPickerOpen,
    toasts,
    dismissToast,
    showToast,
    syncNow,
    updateProfile,
    updateSettings,
    saveVital,
    deleteVital,
    saveBill,
    deleteBill,
    saveIncident,
    deleteIncident,
    saveMedicine,
    deleteMedicine,
    adjustMedicineStock,
    restockMedicine,
    resetLocalDatabase,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
