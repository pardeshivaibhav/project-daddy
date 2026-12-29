import type {
  BillRecord,
  DatabaseState,
  IncidentRecord,
  LocalProfile,
  MedicineOrderRecord,
  MedicineRecord,
  SharedSettings,
  SyncTable,
  VitalRecord,
} from '../types';
import { DEFAULT_SETTINGS } from '../storage/db';

interface SyncChangesPayload {
  Vitals: VitalRecord[];
  Bills: BillRecord[];
  Incidents: IncidentRecord[];
  Medicines: MedicineRecord[];
  Medicine_Orders: MedicineOrderRecord[];
  Settings: { key: string; value: string; updated_at: string }[];
}

interface SyncResponse {
  ok: boolean;
  error?: string;
  serverTime?: string;
  data?: {
    Vitals?: Record<string, unknown>[];
    Bills?: Record<string, unknown>[];
    Incidents?: Record<string, unknown>[];
    Medicines?: Record<string, unknown>[];
    Medicine_Orders?: Record<string, unknown>[];
    Settings?: Record<string, unknown>[];
  };
}

function toBool(v: unknown): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.toLowerCase() === 'true' || v === '1';
  return Boolean(v);
}

function toNullableNum(v: unknown): number | null {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function toStr(v: unknown): string {
  if (v === null || v === undefined) return '';
  return String(v);
}

function parseVital(row: Record<string, unknown>): VitalRecord {
  return {
    id: toStr(row.id),
    recorded_at: toStr(row.recorded_at) || new Date().toISOString(),
    bp_systolic: toNullableNum(row.bp_systolic),
    bp_diastolic: toNullableNum(row.bp_diastolic),
    pulse: toNullableNum(row.pulse),
    sugar_level: toNullableNum(row.sugar_level),
    sugar_context: (toStr(row.sugar_context) as VitalRecord['sugar_context']) || '',
    spo2: toNullableNum(row.spo2),
    weight_kg: toNullableNum(row.weight_kg),
    notes: toStr(row.notes),
    logged_by: toStr(row.logged_by),
    updated_at: toStr(row.updated_at) || new Date().toISOString(),
    is_deleted: toBool(row.is_deleted),
  };
}

function parseBill(row: Record<string, unknown>): BillRecord {
  return {
    id: toStr(row.id),
    bill_date: toStr(row.bill_date).slice(0, 10),
    paid_by: toStr(row.paid_by),
    category: (toStr(row.category) as BillRecord['category']) || 'other',
    purpose: toStr(row.purpose),
    amount_inr: Number(row.amount_inr) || 0,
    attachment_url: toStr(row.attachment_url),
    logged_by: toStr(row.logged_by),
    updated_at: toStr(row.updated_at) || new Date().toISOString(),
    is_deleted: toBool(row.is_deleted),
  };
}

function parseIncident(row: Record<string, unknown>): IncidentRecord {
  return {
    id: toStr(row.id),
    occurred_at: toStr(row.occurred_at) || new Date().toISOString(),
    type: (toStr(row.type) as IncidentRecord['type']) || 'symptom',
    title: toStr(row.title),
    details: toStr(row.details),
    follow_up_date: toStr(row.follow_up_date).slice(0, 10),
    attachment_url: toStr(row.attachment_url),
    logged_by: toStr(row.logged_by),
    updated_at: toStr(row.updated_at) || new Date().toISOString(),
    is_deleted: toBool(row.is_deleted),
  };
}

function parseMedicine(row: Record<string, unknown>): MedicineRecord {
  return {
    id: toStr(row.id),
    name: toStr(row.name),
    strength: toStr(row.strength),
    form: (toStr(row.form) as MedicineRecord['form']) || 'tablet',
    unit_label: toStr(row.unit_label) || 'tab',
    pack_size: toNullableNum(row.pack_size),
    dose_per_intake: Number(row.dose_per_intake) || 1,
    frequency_type: (toStr(row.frequency_type) as MedicineRecord['frequency_type']) || 'daily',
    times_per_day: Number(row.times_per_day) || 1,
    timing_note: toStr(row.timing_note),
    low_stock_days: Number(row.low_stock_days) || 7,
    stock_on_hand: Number(row.stock_on_hand) || 0,
    stock_anchor_date: toStr(row.stock_anchor_date).slice(0, 10),
    active: row.active === '' || row.active === undefined ? true : toBool(row.active),
    notes: toStr(row.notes),
    logged_by: toStr(row.logged_by),
    updated_at: toStr(row.updated_at) || new Date().toISOString(),
    is_deleted: toBool(row.is_deleted),
  };
}

function parseOrder(row: Record<string, unknown>): MedicineOrderRecord {
  return {
    id: toStr(row.id),
    medicine_id: toStr(row.medicine_id),
    medicine_name: toStr(row.medicine_name),
    order_date: toStr(row.order_date).slice(0, 10),
    quantity_added: Number(row.quantity_added) || 0,
    cost_inr: toNullableNum(row.cost_inr),
    paid_by: toStr(row.paid_by),
    bill_id: toStr(row.bill_id),
    notes: toStr(row.notes),
    logged_by: toStr(row.logged_by),
    updated_at: toStr(row.updated_at) || new Date().toISOString(),
    is_deleted: toBool(row.is_deleted),
  };
}

function mergeById<T extends { id: string; updated_at: string }>(
  local: T[],
  remote: T[],
): T[] {
  const map = new Map<string, T>();
  for (const item of local) {
    if (item.id) map.set(item.id, item);
  }
  for (const r of remote) {
    if (!r.id) continue;
    const prev = map.get(r.id);
    if (!prev || new Date(r.updated_at).getTime() >= new Date(prev.updated_at).getTime()) {
      map.set(r.id, r);
    }
  }
  return Array.from(map.values());
}

function buildChangesPayload(db: DatabaseState): SyncChangesPayload {
  const want = (table: SyncTable) =>
    new Set(db.pending.filter((p) => p.table === table).map((p) => p.id));

  const vSet = want('Vitals');
  const bSet = want('Bills');
  const iSet = want('Incidents');
  const mSet = want('Medicines');
  const oSet = want('Medicine_Orders');
  const sDirty = db.pending.some((p) => p.table === 'Settings');

  return {
    Vitals: db.vitals.filter((r) => vSet.has(r.id)),
    Bills: db.bills.filter((r) => bSet.has(r.id)),
    Incidents: db.incidents.filter((r) => iSet.has(r.id)),
    Medicines: db.medicines.filter((r) => mSet.has(r.id)),
    Medicine_Orders: db.medicine_orders.filter((r) => oSet.has(r.id)),
    Settings: sDirty
      ? [
          {
            key: 'shared_settings',
            value: JSON.stringify(db.settings),
            updated_at: db.settings.updated_at,
          },
        ]
      : [],
  };
}

/**
 * Posts JSON as text/plain to Google Apps Script Web App to avoid CORS preflight OPTIONS requests
 * which Apps Script does not natively answer.
 */
async function postToAppsScript(url: string, body: unknown): Promise<SyncResponse> {
  const res = await fetch(url.trim(), {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
    redirect: 'follow',
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: Could not reach Google Sheet endpoint`);
  }
  const text = await res.text();
  try {
    return JSON.parse(text) as SyncResponse;
  } catch {
    throw new Error('Unexpected response from Apps Script. Check deployment URL & access settings.');
  }
}

export async function pingGoogleSheet(scriptUrl: string, token: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const resp = await postToAppsScript(scriptUrl, {
      action: 'ping',
      token: token.trim(),
    });
    if (!resp.ok) {
      return { ok: false, error: resp.error || 'Connection rejected by Apps Script' };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error testing connection',
    };
  }
}

export async function syncWithGoogleSheet(
  db: DatabaseState,
  profile: LocalProfile,
): Promise<{ nextDb: DatabaseState; serverTime: string }> {
  if (!profile.script_url.trim() || !profile.sync_token.trim()) {
    throw new Error('Google Sheet URL and family passcode are required.');
  }

  const changes = buildChangesPayload(db);
  const resp = await postToAppsScript(profile.script_url, {
    action: 'sync',
    token: profile.sync_token.trim(),
    changes,
  });

  if (!resp.ok) {
    throw new Error(resp.error || 'Sync rejected by Google Apps Script.');
  }

  const remote = resp.data || {};
  const remoteVitals = (remote.Vitals || []).map(parseVital);
  const remoteBills = (remote.Bills || []).map(parseBill);
  const remoteIncidents = (remote.Incidents || []).map(parseIncident);
  const remoteMedicines = (remote.Medicines || []).map(parseMedicine);
  const remoteOrders = (remote.Medicine_Orders || []).map(parseOrder);

  let nextSettings: SharedSettings = db.settings;
  const settingsRows = remote.Settings || [];
  const sharedRow = settingsRows.find((r) => toStr(r.key) === 'shared_settings');
  if (sharedRow && sharedRow.value) {
    const remoteUpdated = toStr(sharedRow.updated_at);
    if (
      !nextSettings.updated_at ||
      new Date(remoteUpdated).getTime() >= new Date(nextSettings.updated_at).getTime()
    ) {
      try {
        const parsed = JSON.parse(toStr(sharedRow.value)) as Partial<SharedSettings>;
        nextSettings = {
          ...DEFAULT_SETTINGS,
          ...parsed,
          thresholds: {
            ...DEFAULT_SETTINGS.thresholds,
            ...(parsed.thresholds || {}),
          },
          updated_at: remoteUpdated || nextSettings.updated_at,
        };
      } catch {
        // Keep local settings if remote JSON is malformed
      }
    }
  }

  // Note: If the remote Sheet was completely empty, pushing seed medicines happens automatically
  // when we mark local-only medicines? Better: if remote had zero medicines, keep local seed
  // AND queue them on next push if user hasn't synced yet.
  const hadNoRemoteMeds = remoteMedicines.length === 0 && db.medicines.length > 0;
  const nextPending = hadNoRemoteMeds
    ? db.medicines.map((m) => ({
        table: 'Medicines' as const,
        id: m.id,
        updated_at: m.updated_at,
      }))
    : [];

  const nextDb: DatabaseState = {
    vitals: mergeById(db.vitals, remoteVitals),
    bills: mergeById(db.bills, remoteBills),
    incidents: mergeById(db.incidents, remoteIncidents),
    medicines: mergeById(db.medicines, remoteMedicines),
    medicine_orders: mergeById(db.medicine_orders, remoteOrders),
    settings: nextSettings,
    pending: nextPending,
  };

  return {
    nextDb,
    serverTime: resp.serverTime || new Date().toISOString(),
  };
}

export function buildSetupShareLink(scriptUrl: string, syncToken: string): string {
  const payload = JSON.stringify({ u: scriptUrl.trim(), t: syncToken.trim() });
  const encoded = btoa(unescape(encodeURIComponent(payload)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const base = window.location.origin + window.location.pathname;
  return `${base}#setup=${encoded}`;
}

export function parseSetupFromHash(): { scriptUrl: string; syncToken: string } | null {
  try {
    const hash = window.location.hash;
    if (!hash || !hash.includes('setup=')) return null;
    const raw = hash.split('setup=')[1].split('&')[0];
    if (!raw) return null;
    const padded = raw.replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(escape(atob(padded)));
    const parsed = JSON.parse(json) as { u?: string; t?: string };
    if (parsed.u && parsed.t) {
      return { scriptUrl: parsed.u, syncToken: parsed.t };
    }
    return null;
  } catch {
    return null;
  }
}
