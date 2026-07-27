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
    return med.dailyDosage / Math.max(med.dosageIntervalDays, 1);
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

export function formatInterval(days: number): string {
  const hours = days * 24;
  const roundedHours = Math.round(hours);
  if (Math.abs(hours - roundedHours) < 0.01 && roundedHours < 24) {
    if (roundedHours === 0) {
      const mins = Math.round(hours * 60);
      return `Every ${mins} min`;
    }
    return `Every ${roundedHours} hour${roundedHours !== 1 ? 's' : ''}`;
  }
  if (days === 1) return 'Every day';
  return `Every ${days} day${days !== 1 ? 's' : ''}`;
}