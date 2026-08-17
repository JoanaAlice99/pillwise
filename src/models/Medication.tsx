interface MedicationData {
  id?: number;
  name?: string;
  medicationType?: string;
  milligramStrength?: number;
  strengthUnit?: string;
  pillsPerBox?: number;
  boxCount?: number;
  extraPills?: number;
  dailyDosage?: number;
  dosageIntervalDays?: number;
  dosesPerInterval?: number;
  lowStockThresholdDays?: number;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
  periodStart?: string | null;
}

export class Medication {
  id: number;
  name: string;
  medicationType: string;
  milligramStrength: number;
  strengthUnit: string;
  pillsPerBox: number;
  boxCount: number;
  extraPills: number;
  dailyDosage: number;
  dosageIntervalDays: number;
  dosesPerInterval: number;
  lowStockThresholdDays: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
  periodStart: string | null;

  constructor(data: MedicationData = {}) {
    this.id = data.id || Date.now();
    this.name = data.name || '';
    this.medicationType = data.medicationType || '';
    this.milligramStrength = data.milligramStrength || 0;
    this.strengthUnit = data.strengthUnit || 'mg';
    this.pillsPerBox = data.pillsPerBox || 0;
    this.boxCount = data.boxCount || 0;
    this.extraPills = data.extraPills || 0;
    this.dailyDosage = data.dailyDosage || 0;
    this.dosageIntervalDays = data.dosageIntervalDays || 1;
    this.dosesPerInterval = data.dosesPerInterval || 1;
    this.lowStockThresholdDays = data.lowStockThresholdDays || 30;
    this.notes = data.notes || '';
    this.createdAt = data.createdAt || new Date().toISOString();
    this.updatedAt = data.updatedAt || new Date().toISOString();
    this.periodStart = data.periodStart || null;
  }

  get effectiveDailyDosage(): number {
    return this.dailyDosage / Math.max(this.dosageIntervalDays, Number.EPSILON);
  }

  get intakesPerInterval(): number {
    return Math.max(Math.round(this.dosesPerInterval), 1);
  }

  get perIntakeDosage(): number {
    const n = this.intakesPerInterval;
    return this.dailyDosage > 0 ? this.dailyDosage / n : 0;
  }

  get totalPills(): number {
    return this.pillsPerBox * this.boxCount + (this.extraPills || 0);
  }

  get isLowStock(): boolean {
    return this.daysOfSupply <= this.lowStockThresholdDays;
  }

  get daysOfSupply(): number {
    const eff = this.effectiveDailyDosage;
    return eff > 0 ? Math.floor(this.totalPills / eff) : this.totalPills;
  }

  get stockPercentage(): number {
    if (this.lowStockThresholdDays <= 0) return 1;
    return Math.min(this.daysOfSupply / this.lowStockThresholdDays, 1);
  }
}
