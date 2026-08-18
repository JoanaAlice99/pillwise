import { Medication } from '../models/Medication';

export interface MedicationInfo {
  pillsPerBox: number;
  boxCount: number;
  extraPills?: number;
  dailyDosage: number;
  dosageIntervalDays: number;
  lowStockThresholdDays: number;
}

export class StockCalculator {
  static totalPills(med: MedicationInfo): number {
    return med.pillsPerBox * med.boxCount + (med.extraPills || 0);
  }

  static effectiveDailyDosage(med: MedicationInfo): number {
    return med.dailyDosage / Math.max(med.dosageIntervalDays, Number.EPSILON);
  }

  static daysOfSupply(med: MedicationInfo): number {
    const total = this.totalPills(med);
    const eff = this.effectiveDailyDosage(med);
    return eff > 0 ? Math.floor(total / eff) : total;
  }

  static isLowStock(med: MedicationInfo): boolean {
    return this.daysOfSupply(med) <= med.lowStockThresholdDays;
  }

  static stockPercentage(med: MedicationInfo): number {
    const days = this.daysOfSupply(med);
    if (med.lowStockThresholdDays <= 0) return 1;
    return Math.min(days / med.lowStockThresholdDays, 1);
  }

  static totalDailyDosage(meds: MedicationInfo[]): number {
    return meds.reduce((sum, m) => sum + m.dailyDosage, 0);
  }

  static lowStockCount(meds: MedicationInfo[]): number {
    return meds.filter(m => this.isLowStock(m)).length;
  }

  static totalBoxes(meds: MedicationInfo[]): number {
    return meds.reduce((sum, m) => sum + m.boxCount, 0);
  }
}

export function deriveStock(pillsPerBox: number, totalUnits: number): { boxCount: number; extraPills: number } {
  if (pillsPerBox <= 0) return { boxCount: 0, extraPills: Math.max(0, totalUnits) };
  return { boxCount: Math.floor(totalUnits / pillsPerBox), extraPills: totalUnits % pillsPerBox };
}

export const OVERDUE_GRACE_MS = 3600000;

export interface DoseState {
  intakesPer: number;
  expected: number;
  overdue: number;
  overdueMs: number;
  extraIntakes: number;
  periodEnded: boolean;
  done: boolean;
  nextDueTime: number;
  remaining: number;
}

export function getDoseState(med: Medication, count: number, lastDoseTs: string | null = null, now: number = Date.now()): DoseState {
  const intakesPer = med.intakesPerInterval;
  const intervalMs = med.dosageIntervalDays * 86400000;
  const ref = med.periodStart || med.createdAt;
  const refTs = ref ? new Date(ref).getTime() : now;
  const elapsed = Math.max(0, now - refTs);
  const fullIntervals = Math.floor(elapsed / intervalMs);
  const expected = fullIntervals * intakesPer;
  const extraIntakes = Math.max(0, count - expected);
  const periodEnded = med.periodStart ? now >= refTs + intervalMs : true;
  const done = periodEnded ? extraIntakes >= intakesPer : count >= intakesPer;

  const lastTs = lastDoseTs ? Math.max(new Date(lastDoseTs).getTime(), refTs) : refTs;
  const nextDueTime = lastTs + intervalMs;
  const overdueSlots = now >= nextDueTime + OVERDUE_GRACE_MS
    ? Math.floor((now - OVERDUE_GRACE_MS - nextDueTime) / intervalMs) + 1
    : 0;
  const unitsBehind = Math.max(0, expected - count);
  const overdue = overdueSlots > 0 || unitsBehind > 0 ? Math.max(overdueSlots, unitsBehind) : 0;
  const overdueMs = overdue > 0 ? now - nextDueTime : 0;
  const remaining = done ? 0 : Math.round((unitsBehind + Math.max(0, med.dailyDosage - extraIntakes * med.perIntakeDosage)) * 100) / 100;
  return { intakesPer, expected, overdue, overdueMs, extraIntakes, periodEnded, done, nextDueTime, remaining };
}

export const INTERVAL_UNITS = { hour: 1/24, day: 1, week: 7, month: 30, year: 365 } as const;
export type IntervalUnit = keyof typeof INTERVAL_UNITS;
export const INTERVAL_UNIT_LABELS: Record<IntervalUnit, string> = { hour: 'Hour(s)', day: 'Day(s)', week: 'Week(s)', month: 'Month(s)', year: 'Year(s)' };

export function intervalToDays(value: number, unit: IntervalUnit): number {
  return (value || 1) * INTERVAL_UNITS[unit];
}

export function getSupplyInfo(totalPills: number, dailyRate: number, startTime?: number): { days: number; hours: number; date: Date } {
  if (dailyRate <= 0 || totalPills <= 0) return { days: 0, hours: 0, date: new Date(startTime ?? Date.now()) };
  const days = Math.max(0, Math.ceil(totalPills / dailyRate) - 1);
  const hours = Math.max(0, Math.ceil((totalPills / dailyRate) * 24) - 1);
  const base = startTime ?? Date.now();
  const date = new Date(base + (hours < 24 ? hours : days * 24) * 3600000);
  return { days, hours, date };
}

export function daysToInterval(days: number): { value: number; unit: IntervalUnit; preset: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom' } {
  const d = days || 1;
  if (d === 1) return { value: 1, unit: 'day', preset: 'daily' };
  if (d === 7) return { value: 1, unit: 'week', preset: 'weekly' };
  if (d === 30) return { value: 1, unit: 'month', preset: 'monthly' };
  if (d === 365) return { value: 1, unit: 'year', preset: 'yearly' };
  const hours = d * 24;
  const roundedHours = Math.round(hours * 100) / 100;
  if (d < 1 && Math.abs(hours - roundedHours) < 0.001) {
    return { value: roundedHours, unit: 'hour', preset: 'custom' };
  }
  if (d >= 365 && d % 365 === 0) return { value: d / 365, unit: 'year', preset: 'custom' };
  if (d >= 30 && d % 30 === 0) return { value: d / 30, unit: 'month', preset: 'custom' };
  if (d >= 7 && d % 7 === 0) return { value: d / 7, unit: 'week', preset: 'custom' };
  return { value: d, unit: 'day', preset: 'custom' };
}

export function formatInterval(days: number): string {
  const hours = days * 24;
  if (hours < 1) {
    const mins = Math.round(hours * 60);
    return `Every ${mins} min${mins !== 1 ? 's' : ''}`;
  }
  const roundedHours = Math.round(hours);
  if (Math.abs(hours - roundedHours) < 0.01 && roundedHours < 24) {
    return `Every ${roundedHours} hour${roundedHours !== 1 ? 's' : ''}`;
  }
  if (Math.abs(hours - roundedHours) < 0.01) {
    const daysInt = Math.round(hours / 24);
    return daysInt === 1 ? 'Every day' : `Every ${daysInt} day${daysInt !== 1 ? 's' : ''}`;
  }
  if (hours < 24) return `Every ${Math.round(hours * 100) / 100} hours`;
  return `Every ${Math.round(days * 100) / 100} days`;
}