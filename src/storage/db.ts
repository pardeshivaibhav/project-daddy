import localforage from 'localforage';
import { SEED_MEDICINES } from '../data/seedMedicines';
import type {
  DatabaseState,
  LocalProfile,
  PendingChange,
  SharedSettings,
  SyncTable,
} from '../types';

const DB_KEY = 'project-daddy:db:v1';
const PROFILE_KEY = 'project-daddy:profile:v1';

localforage.config({
  name: 'project-daddy',
  storeName: 'health_tracker',
});

export const DEFAULT_SETTINGS: SharedSettings = {
  app_title: 'Project Daddy',
  default_low_stock_days: 7,
  thresholds: {
    bp_sys_min: 90,
    bp_sys_max: 130,
    bp_dia_min: 60,
    bp_dia_max: 85,
    pulse_min: 60,
    pulse_max: 100,
    sugar_fasting_min: 70,
    sugar_fasting_max: 110,
    sugar_pp_max: 160,
    sugar_random_max: 160,
    spo2_min: 95,
  },
  updated_at: '2026-12-29T00:00:00.000Z',
};

export const DEFAULT_PROFILE: LocalProfile = {
  display_name: '',
  script_url: '',
  sync_token: '',
  last_synced_at: '',
  auto_sync: true,
};

export function createInitialDatabase(): DatabaseState {
  return {
    vitals: [],
    bills: [],
    incidents: [],
    medicines: SEED_MEDICINES.map((m) => ({ ...m })),
    medicine_orders: [],
    settings: {
      ...DEFAULT_SETTINGS,
      thresholds: { ...DEFAULT_SETTINGS.thresholds },
    },
    pending: [],
  };
}

export async function loadDatabase(): Promise<DatabaseState> {
  try {
    const saved = await localforage.getItem<DatabaseState>(DB_KEY);
    if (!saved) {
      const fresh = createInitialDatabase();
      await localforage.setItem(DB_KEY, fresh);
      return fresh;
    }
    // Defensive defaults if schema evolves
    return {
      vitals: Array.isArray(saved.vitals) ? saved.vitals : [],
      bills: Array.isArray(saved.bills) ? saved.bills : [],
      incidents: Array.isArray(saved.incidents) ? saved.incidents : [],
      medicines: Array.isArray(saved.medicines) ? saved.medicines : [],
      medicine_orders: Array.isArray(saved.medicine_orders) ? saved.medicine_orders : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(saved.settings || {}),
        thresholds: {
          ...DEFAULT_SETTINGS.thresholds,
          ...(saved.settings?.thresholds || {}),
        },
      },
      pending: Array.isArray(saved.pending) ? saved.pending : [],
    };
  } catch {
    return createInitialDatabase();
  }
}

export async function saveDatabase(db: DatabaseState): Promise<void> {
  await localforage.setItem(DB_KEY, db);
}

export async function loadProfile(): Promise<LocalProfile> {
  try {
    const saved = await localforage.getItem<LocalProfile>(PROFILE_KEY);
    return { ...DEFAULT_PROFILE, ...(saved || {}) };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export async function saveProfile(profile: LocalProfile): Promise<void> {
  await localforage.setItem(PROFILE_KEY, profile);
}

export function enqueuePending(
  existing: PendingChange[],
  table: SyncTable,
  id: string,
  updated_at: string,
): PendingChange[] {
  const filtered = existing.filter((p) => !(p.table === table && p.id === id));
  return [...filtered, { table, id, updated_at }];
}
