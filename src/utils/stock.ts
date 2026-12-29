import type { FrequencyType, MedicineRecord } from '../types';

export type StockStatus = 'out' | 'low' | 'ok' | 'as_needed';

export interface StockEstimate {
  consumedSinceAnchor: number;
  estimatedRemaining: number;
  daysLeft: number | null;
  runoutDate: string | null; // YYYY-MM-DD
  status: StockStatus;
  percentRemaining: number;
  dailyAverageUsage: number;
  packDays: number | null;
  scheduleLabel: string;
}

function parseYMD(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayYMD(): string {
  return formatYMD(new Date());
}

/**
 * Returns dose consumed on a specific calendar date based on medicine schedule.
 * dayOffsetFromAnchor = 0 for anchorDate, 1 for anchorDate + 1 day, etc.
 */
function doseOnDate(
  date: Date,
  dayOffsetFromAnchor: number,
  frequencyType: FrequencyType,
  perDoseDay: number,
): number {
  switch (frequencyType) {
    case 'daily':
      return perDoseDay;
    case 'weekdays': {
      // JS getDay(): 0 = Sun, 1 = Mon ... 5 = Fri, 6 = Sat
      const dow = date.getDay();
      return dow >= 1 && dow <= 5 ? perDoseDay : 0;
    }
    case 'alternate_day':
      return dayOffsetFromAnchor % 2 === 0 ? perDoseDay : 0;
    case 'weekly':
      return dayOffsetFromAnchor % 7 === 0 ? perDoseDay : 0;
    case 'as_needed':
      return 0;
  }
}

export function getScheduleLabel(med: MedicineRecord): string {
  const doseStr = `${med.dose_per_intake} ${med.unit_label}`;
  const times = med.times_per_day || 1;
  switch (med.frequency_type) {
    case 'daily':
      return times === 1 ? `${doseStr} · once daily` : `${doseStr} × ${times}/day`;
    case 'weekdays':
      return times === 1 ? `${doseStr} · Mon–Fri` : `${doseStr} × ${times} · Mon–Fri`;
    case 'alternate_day':
      return times === 1 ? `${doseStr} · alternate days` : `${doseStr} × ${times} · alt. days`;
    case 'weekly':
      return times === 1 ? `${doseStr} · weekly` : `${doseStr} × ${times} · weekly`;
    case 'as_needed':
      return `${doseStr} · as needed`;
  }
}

export function getDailyAverageUsage(med: MedicineRecord): number {
  const perDay = Math.max(0, med.dose_per_intake) * Math.max(1, med.times_per_day || 1);
  switch (med.frequency_type) {
    case 'daily':
      return perDay;
    case 'weekdays':
      return (perDay * 5) / 7;
    case 'alternate_day':
      return perDay / 2;
    case 'weekly':
      return perDay / 7;
    case 'as_needed':
      return 0;
  }
}

/**
 * Simulates Option A formula-based stock consumption from stock_anchor_date to today.
 * Handles Mon–Fri schedules (like Cabozantinib) accurately calendar-day by calendar-day.
 */
export function calculateStock(med: MedicineRecord, referenceYMD?: string): StockEstimate {
  const todayStr = referenceYMD ?? todayYMD();
  const anchorDate = parseYMD(med.stock_anchor_date || todayStr);
  const todayDate = parseYMD(todayStr);

  const perDoseDay = Math.max(0, med.dose_per_intake) * Math.max(1, med.times_per_day || 1);
  const dailyAvg = getDailyAverageUsage(med);
  const packDays =
    med.pack_size && dailyAvg > 0 ? Math.floor(med.pack_size / dailyAvg) : null;
  const scheduleLabel = getScheduleLabel(med);

  if (med.frequency_type === 'as_needed') {
    const remaining = Math.max(0, roundQty(med.stock_on_hand));
    const status: StockStatus = remaining <= 0 ? 'out' : 'as_needed';
    const refCap = med.pack_size || Math.max(remaining, 1);
    return {
      consumedSinceAnchor: 0,
      estimatedRemaining: remaining,
      daysLeft: null,
      runoutDate: null,
      status,
      percentRemaining: remaining <= 0 ? 0 : Math.min(100, Math.round((remaining / refCap) * 100)),
      dailyAverageUsage: 0,
      packDays: null,
      scheduleLabel,
    };
  }

  // Elapsed full days strictly before today (from anchorDate up to yesterday)
  const msPerDay = 86400000;
  const elapsedDays = Math.max(
    0,
    Math.floor((todayDate.getTime() - anchorDate.getTime()) / msPerDay),
  );

  let consumed = 0;
  const cursor = new Date(anchorDate);
  const maxLoop = Math.min(elapsedDays, 3650);
  for (let i = 0; i < maxLoop; i++) {
    consumed += doseOnDate(cursor, i, med.frequency_type, perDoseDay);
    cursor.setDate(cursor.getDate() + 1);
  }

  const remaining = Math.max(0, roundQty(med.stock_on_hand - consumed));

  if (remaining <= 0 || perDoseDay <= 0) {
    return {
      consumedSinceAnchor: roundQty(consumed),
      estimatedRemaining: 0,
      daysLeft: 0,
      runoutDate: remaining <= 0 ? todayStr : null,
      status: 'out',
      percentRemaining: 0,
      dailyAverageUsage: dailyAvg,
      packDays,
      scheduleLabel,
    };
  }

  // Project forward day-by-day to find exact calendar run-out date
  let left = remaining;
  let daysLeft = 0;
  const proj = new Date(todayDate);
  const startOffset = elapsedDays;
  const MAX_DAYS = 730;
  let runoutDate: string | null = null;

  for (let i = 0; i < MAX_DAYS; i++) {
    const need = doseOnDate(proj, startOffset + i, med.frequency_type, perDoseDay);
    if (need > 0) {
      if (left < need) {
        // Not enough for a full dose on this day
        runoutDate = formatYMD(proj);
        break;
      }
      left -= need;
      if (left <= 0) {
        daysLeft = i + 1;
        runoutDate = formatYMD(proj);
        break;
      }
    }
    daysLeft = i + 1;
    proj.setDate(proj.getDate() + 1);
  }

  const threshold = med.low_stock_days || 7;
  const status: StockStatus = daysLeft <= threshold ? 'low' : 'ok';

  // Progress bar relative to a reasonable visual cap (pack_size or stock_on_hand or 30d supply)
  const cap = Math.max(
    med.pack_size ?? 0,
    med.stock_on_hand,
    dailyAvg * 14,
    1,
  );
  const percentRemaining = Math.max(0, Math.min(100, Math.round((remaining / cap) * 100)));

  return {
    consumedSinceAnchor: roundQty(consumed),
    estimatedRemaining: remaining,
    daysLeft,
    runoutDate,
    status,
    percentRemaining,
    dailyAverageUsage: dailyAvg,
    packDays,
    scheduleLabel,
  };
}

export function roundQty(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatQty(n: number, unit: string): string {
  const val = Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
  if (unit === 'ml') return `${val} ml`;
  if (unit === 'tab') return `${val} ${n === 1 ? 'tab' : 'tabs'}`;
  if (unit === 'cap') return `${val} ${n === 1 ? 'cap' : 'caps'}`;
  return `${val} ${unit}`;
}
