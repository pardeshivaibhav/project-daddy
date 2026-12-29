export type ActiveTab = 'home' | 'vitals' | 'medicines' | 'incidents' | 'bills' | 'settings';

export type SugarContext = 'fasting' | 'post_meal' | 'random';

export type BillCategory =
  | 'medicines'
  | 'doctor'
  | 'lab_tests'
  | 'hospital'
  | 'equipment'
  | 'other';

export type IncidentType =
  | 'symptom'
  | 'vital_change'
  | 'doctor_advice'
  | 'medication_change'
  | 'lab_result'
  | 'emergency';

export type MedicineForm = 'tablet' | 'capsule' | 'syrup' | 'drops' | 'injection' | 'other';

export type FrequencyType = 'daily' | 'weekdays' | 'alternate_day' | 'weekly' | 'as_needed';

export interface BaseRecord {
  id: string;
  logged_by: string;
  updated_at: string; // ISO string
  is_deleted: boolean;
}

export interface VitalRecord extends BaseRecord {
  recorded_at: string; // ISO string
  bp_systolic: number | null;
  bp_diastolic: number | null;
  pulse: number | null;
  sugar_level: number | null;
  sugar_context: SugarContext | '';
  spo2: number | null;
  weight_kg: number | null;
  notes: string;
}

export interface BillRecord extends BaseRecord {
  bill_date: string; // YYYY-MM-DD
  paid_by: string;
  category: BillCategory;
  purpose: string;
  amount_inr: number;
  attachment_url: string; // Reserved for v2 photo uploads
}

export interface IncidentRecord extends BaseRecord {
  occurred_at: string; // ISO string
  type: IncidentType;
  title: string;
  details: string;
  follow_up_date: string; // YYYY-MM-DD or ''
  attachment_url: string; // Reserved for v2 photo uploads
}

export interface MedicineRecord extends BaseRecord {
  name: string;
  strength: string;
  form: MedicineForm;
  unit_label: string; // 'tab', 'cap', 'ml', etc.
  pack_size: number | null; // e.g., 15 for 15s, 120 for 120 ml, null if unknown
  dose_per_intake: number; // e.g., 1 tab or 5 ml
  frequency_type: FrequencyType;
  times_per_day: number; // e.g., 1 or 3
  timing_note: string; // e.g., 'Once daily', 'Mon–Fri once', '5 ml × 3/day'
  low_stock_days: number; // alert threshold in days
  stock_on_hand: number; // qty at stock_anchor_date
  stock_anchor_date: string; // YYYY-MM-DD when stock_on_hand was set/verified
  active: boolean;
  notes: string;
}

export interface MedicineOrderRecord extends BaseRecord {
  medicine_id: string;
  medicine_name: string;
  order_date: string; // YYYY-MM-DD
  quantity_added: number;
  cost_inr: number | null;
  paid_by: string;
  bill_id: string;
  notes: string;
}

export interface VitalThresholds {
  bp_sys_min: number;
  bp_sys_max: number;
  bp_dia_min: number;
  bp_dia_max: number;
  pulse_min: number;
  pulse_max: number;
  sugar_fasting_min: number;
  sugar_fasting_max: number;
  sugar_pp_max: number;
  sugar_random_max: number;
  spo2_min: number;
}

export interface SharedSettings {
  app_title: string;
  default_low_stock_days: number;
  thresholds: VitalThresholds;
  updated_at: string;
}

export interface LocalProfile {
  display_name: string;
  script_url: string;
  sync_token: string;
  last_synced_at: string;
  auto_sync: boolean;
}

export type SyncTable =
  | 'Vitals'
  | 'Bills'
  | 'Incidents'
  | 'Medicines'
  | 'Medicine_Orders'
  | 'Settings';

export interface PendingChange {
  table: SyncTable;
  id: string;
  updated_at: string;
}

export interface DatabaseState {
  vitals: VitalRecord[];
  bills: BillRecord[];
  incidents: IncidentRecord[];
  medicines: MedicineRecord[];
  medicine_orders: MedicineOrderRecord[];
  settings: SharedSettings;
  pending: PendingChange[];
}

export type SyncStatus = 'idle' | 'unconfigured' | 'syncing' | 'synced' | 'offline' | 'error';

export type QuickAddKind = 'vital' | 'bill' | 'incident' | 'restock' | 'medicine';
