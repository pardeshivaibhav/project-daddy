import type {
  BillCategory,
  IncidentType,
  SugarContext,
  VitalRecord,
  VitalThresholds,
} from '../types';

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: safe % 1 === 0 ? 0 : 2,
  }).format(safe);
}

export function toDatetimeLocalValue(iso: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return toDatetimeLocalValue(new Date().toISOString());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${hh}:${mm}`;
}

export function fromDatetimeLocalValue(val: string): string {
  if (!val) return new Date().toISOString();
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatShortDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const today = new Date();
  const isToday = d.toDateString() === today.toDateString();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const isYesterday = d.toDateString() === yesterday.toDateString();

  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  if (isToday) return `Today, ${time}`;
  if (isYesterday) return `Yesterday, ${time}`;
  const day = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return `${day}, ${time}`;
}

export function formatDateYMD(ymd: string): string {
  if (!ymd) return '—';
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatShortYMD(ymd: string): string {
  if (!ymd) return '—';
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function formatRelativeTime(iso: string): string {
  if (!iso) return 'Never';
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return formatShortDateTime(iso);
}

export function getMonthKey(ymd: string): string {
  return (ymd || '').slice(0, 7); // YYYY-MM
}

export function currentMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export type LevelTone = 'normal' | 'warning' | 'alert' | 'none';

export function evaluateBP(
  sys: number | null,
  dia: number | null,
  t: VitalThresholds,
): LevelTone {
  if (sys === null && dia === null) return 'none';
  if (
    (sys !== null && (sys >= t.bp_sys_max + 20 || sys < t.bp_sys_min - 10)) ||
    (dia !== null && (dia >= t.bp_dia_max + 15 || dia < t.bp_dia_min - 10))
  ) {
    return 'alert';
  }
  if (
    (sys !== null && (sys > t.bp_sys_max || sys < t.bp_sys_min)) ||
    (dia !== null && (dia > t.bp_dia_max || dia < t.bp_dia_min))
  ) {
    return 'warning';
  }
  return 'normal';
}

export function evaluatePulse(pulse: number | null, t: VitalThresholds): LevelTone {
  if (pulse === null) return 'none';
  if (pulse > t.pulse_max + 20 || pulse < t.pulse_min - 12) return 'alert';
  if (pulse > t.pulse_max || pulse < t.pulse_min) return 'warning';
  return 'normal';
}

export function evaluateSugar(
  sugar: number | null,
  ctx: SugarContext | '',
  t: VitalThresholds,
): LevelTone {
  if (sugar === null) return 'none';
  if (sugar < 70) return 'alert';
  const max =
    ctx === 'fasting'
      ? t.sugar_fasting_max
      : ctx === 'post_meal'
        ? t.sugar_pp_max
        : t.sugar_random_max;
  if (sugar >= max + 50) return 'alert';
  if (sugar > max) return 'warning';
  return 'normal';
}

export function evaluateSpO2(spo2: number | null, t: VitalThresholds): LevelTone {
  if (spo2 === null) return 'none';
  if (spo2 < t.spo2_min - 3) return 'alert';
  if (spo2 < t.spo2_min) return 'warning';
  return 'normal';
}

export function isVitalOutOfRange(v: VitalRecord, t: VitalThresholds): string[] {
  const issues: string[] = [];
  const bpTone = evaluateBP(v.bp_systolic, v.bp_diastolic, t);
  if (bpTone !== 'normal' && bpTone !== 'none') {
    issues.push(`BP ${v.bp_systolic ?? '—'}/${v.bp_diastolic ?? '—'} mmHg`);
  }
  const pulseTone = evaluatePulse(v.pulse, t);
  if (pulseTone !== 'normal' && pulseTone !== 'none') {
    issues.push(`Pulse ${v.pulse} bpm`);
  }
  const sugarTone = evaluateSugar(v.sugar_level, v.sugar_context, t);
  if (sugarTone !== 'normal' && sugarTone !== 'none') {
    const label = v.sugar_context ? ` (${SUGAR_LABELS[v.sugar_context]})` : '';
    issues.push(`Sugar ${v.sugar_level} mg/dL${label}`);
  }
  const spo2Tone = evaluateSpO2(v.spo2, t);
  if (spo2Tone !== 'normal' && spo2Tone !== 'none') {
    issues.push(`SpO2 ${v.spo2}%`);
  }
  return issues;
}

export const SUGAR_LABELS: Record<SugarContext, string> = {
  fasting: 'Fasting',
  post_meal: 'After Meal',
  random: 'Random',
};

export const BILL_CATEGORY_LABELS: Record<BillCategory, string> = {
  medicines: 'Medicines',
  doctor: 'Doctor',
  lab_tests: 'Lab Tests',
  hospital: 'Hospital',
  equipment: 'Equipment',
  other: 'Other',
};

export const INCIDENT_TYPE_LABELS: Record<IncidentType, string> = {
  doctor_advice: 'Doctor Advice',
  symptom: 'Symptom',
  vital_change: 'Vital Change',
  medication_change: 'Med Change',
  lab_result: 'Lab Result',
  emergency: 'Emergency',
};

export function createId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function downloadCSV(filename: string, headers: string[], rows: (string | number | boolean | null | undefined)[][]): void {
  const escape = (cell: string | number | boolean | null | undefined) => {
    const s = cell === null || cell === undefined ? '' : String(cell);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
