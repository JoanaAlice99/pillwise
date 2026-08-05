import * as SQLite from 'expo-sqlite';
import { Medication } from '../models/Medication';

let db: SQLite.SQLiteDatabase | null = null;

interface ProfileData {
  firstName?: string;
  secondName?: string;
  lastName?: string;
  birthdate?: string;
  notes?: string;
}

interface DoseLogRow {
  id: number;
  medicationId: number;
  timestamp: string;
  date: string;
}

interface CountRow {
  count: number;
}

async function getDB(): Promise<SQLite.SQLiteDatabase> {
  if (db) return db;
  db = await SQLite.openDatabaseAsync('pillwise.db');
  await db.execAsync(
    `CREATE TABLE IF NOT EXISTS medications (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      milligramStrength REAL,
      pillsPerBox INTEGER,
      boxCount INTEGER,
      extraPills INTEGER DEFAULT 0,
      dailyDosage REAL,
      dosageIntervalDays INTEGER DEFAULT 1,
      dosesPerInterval INTEGER DEFAULT 1,
      lowStockThresholdDays INTEGER DEFAULT 30,
      notes TEXT,
      createdAt TEXT,
      updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS doseLogs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      medicationId INTEGER,
      timestamp TEXT,
      date TEXT
    );
    CREATE TABLE IF NOT EXISTS userProfile (
      id TEXT PRIMARY KEY,
      firstName TEXT,
      secondName TEXT,
      lastName TEXT,
      birthdate TEXT,
      notes TEXT,
      updatedAt TEXT
    );`
  );
  try { await db.execAsync(`ALTER TABLE medications ADD COLUMN dosageIntervalDays INTEGER DEFAULT 1`); } catch {}
  try { await db.execAsync(`ALTER TABLE medications ADD COLUMN periodStart TEXT DEFAULT ''`); } catch {}
  try { await db.execAsync(`ALTER TABLE userProfile DROP COLUMN sex`); } catch {}
  try { await db.execAsync(`ALTER TABLE userProfile DROP COLUMN pronouns`); } catch {}
  try { await db.execAsync(`ALTER TABLE medications ADD COLUMN strengthUnit TEXT DEFAULT 'mg'`); } catch {}
  try { await db.execAsync(`ALTER TABLE medications ADD COLUMN medicationType TEXT DEFAULT ''`); } catch {}
  try { await db.execAsync(`ALTER TABLE medications ADD COLUMN dosesPerInterval INTEGER DEFAULT 1`); } catch {}
  return db;
}

export async function getAllMedications(): Promise<Medication[]> {
  const d = await getDB();
  const rows = await d.getAllAsync('SELECT * FROM medications ORDER BY name');
  return (rows as any[]).map(r => new Medication(r));
}

export async function getMedication(id: number): Promise<Medication | null> {
  const d = await getDB();
  const row = await d.getFirstAsync('SELECT * FROM medications WHERE id = ?', id);
  return row ? new Medication(row as any) : null;
}

export async function saveMedication(med: Medication): Promise<void> {
  const d = await getDB();
  const now = new Date().toISOString();
  const esc = (s: string) => `'${s.replace(/'/g, "''")}'`;
  const v = (n: number) => String(n);
  let boxCount = med.boxCount;
  let extraPills = med.extraPills || 0;
  if (med.pillsPerBox > 0 && extraPills >= med.pillsPerBox) {
    const extraBoxes = Math.floor(extraPills / med.pillsPerBox);
    boxCount += extraBoxes;
    extraPills %= med.pillsPerBox;
  }
  await d.execAsync(
    `INSERT OR REPLACE INTO medications (id, name, medicationType, milligramStrength, strengthUnit, pillsPerBox, boxCount, extraPills, dailyDosage, dosageIntervalDays, dosesPerInterval, lowStockThresholdDays, notes, createdAt, updatedAt, periodStart) VALUES (` +
    `${v(med.id)}, ${esc(med.name)}, ${esc(med.medicationType || '')}, ${v(med.milligramStrength)}, ${esc(med.strengthUnit || 'mg')}, ${v(med.pillsPerBox)}, ${v(boxCount)}, ${v(extraPills)}, ` +
    `${v(med.dailyDosage)}, ${v(med.dosageIntervalDays)}, ${v(med.dosesPerInterval)}, ${v(med.lowStockThresholdDays)}, ${esc(med.notes)}, ${esc(med.createdAt)}, ${esc(now)}, ${esc(med.periodStart || '')})`
  );
}

export async function deleteMedication(id: number): Promise<void> {
  const d = await getDB();
  await d.execAsync(`DELETE FROM medications WHERE id = ${id}`);
  await d.execAsync(`DELETE FROM doseLogs WHERE medicationId = ${id}`);
}

export async function logDose(medicationId: number): Promise<void> {
  const d = await getDB();
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  await d.execAsync(
    `INSERT INTO doseLogs (medicationId, timestamp, date) VALUES (${medicationId}, '${now.toISOString()}', '${dateStr}')`
  );
}

export async function getTodayDoseCount(medicationId: number): Promise<number> {
  const d = await getDB();
  const dateStr = new Date().toISOString().slice(0, 10);
  const row = await d.getFirstAsync<CountRow>(
    'SELECT COUNT(*) as count FROM doseLogs WHERE medicationId = ? AND date = ?',
    [medicationId, dateStr]
  );
  return row?.count || 0;
}

export async function getDoseCountInInterval(medicationId: number, intervalDays: number): Promise<number> {
  const d = await getDB();
  if (intervalDays === 1) {
    const dateStr = new Date().toISOString().slice(0, 10);
    const row = await d.getFirstAsync<CountRow>(
      'SELECT COUNT(*) as count FROM doseLogs WHERE medicationId = ? AND date = ?',
      [medicationId, dateStr]
    );
    return row?.count || 0;
  }
  const since = new Date(Date.now() - intervalDays * 86400000).toISOString();
  const row = await d.getFirstAsync<CountRow>(
    'SELECT COUNT(*) as count FROM doseLogs WHERE medicationId = ? AND timestamp >= ?',
    [medicationId, since]
  );
  return row?.count || 0;
}

export async function getDoseCountSince(medicationId: number, since: string): Promise<number> {
  const d = await getDB();
  const row = await d.getFirstAsync<CountRow>(
    'SELECT COUNT(*) as count FROM doseLogs WHERE medicationId = ? AND timestamp >= ?',
    [medicationId, since]
  );
  return row?.count || 0;
}

export async function getTotalPillsTaken(medicationId: number): Promise<number> {
  const d = await getDB();
  const row = await d.getFirstAsync<CountRow>(
    'SELECT COUNT(*) as count FROM doseLogs WHERE medicationId = ?',
    medicationId
  );
  return row?.count || 0;
}

export async function getRecentDoses(medicationId: number, limit = 50): Promise<DoseLogRow[]> {
  const d = await getDB();
  return await d.getAllAsync<DoseLogRow>(
    'SELECT * FROM doseLogs WHERE medicationId = ? ORDER BY timestamp DESC LIMIT ?',
    [medicationId, limit]
  );
}

export async function getRecentDosesSince(medicationId: number, since: string, limit = 50): Promise<DoseLogRow[]> {
  const d = await getDB();
  return await d.getAllAsync<DoseLogRow>(
    'SELECT * FROM doseLogs WHERE medicationId = ? AND timestamp >= ? ORDER BY timestamp DESC LIMIT ?',
    [medicationId, since, limit]
  );
}

function getYesterdayStartISO(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

export async function purgeOldDoseLogs(): Promise<void> {
  const d = await getDB();
  const cutoff = getYesterdayStartISO();
  await d.execAsync(
    `DELETE FROM doseLogs WHERE timestamp < '${cutoff}' AND (
      (SELECT periodStart FROM medications WHERE id = doseLogs.medicationId) = ''
      OR
      timestamp < (SELECT periodStart FROM medications WHERE id = doseLogs.medicationId)
    )`
  );
}

export async function getLastDoseTimestamp(medicationId: number): Promise<string | null> {
  const d = await getDB();
  const row = await d.getFirstAsync<DoseLogRow>(
    'SELECT * FROM doseLogs WHERE medicationId = ? ORDER BY timestamp DESC LIMIT 1',
    [medicationId]
  );
  return row ? row.timestamp : null;
}

export async function deleteDoseLog(id: number): Promise<void> {
  const d = await getDB();
  await d.execAsync(`DELETE FROM doseLogs WHERE id = ${id}`);
}

export async function getUserProfile(): Promise<ProfileData | null> {
  const d = await getDB();
  return await d.getFirstAsync<ProfileData>('SELECT * FROM userProfile WHERE id = ?', 'main');
}

export async function saveUserProfile(data: ProfileData): Promise<void> {
  const d = await getDB();
  const esc = (s: string) => `'${s.replace(/'/g, "''")}'`;
  await d.execAsync(
    `INSERT OR REPLACE INTO userProfile (id, firstName, secondName, lastName, birthdate, notes, updatedAt) VALUES (` +
    `${esc('main')}, ${esc(data.firstName || '')}, ${esc(data.secondName || '')}, ${esc(data.lastName || '')}, ` +
    `${esc(data.birthdate || '')}, ${esc(data.notes || '')}, ${esc(new Date().toISOString())})`
  );
}

export async function clearDatabase(): Promise<void> {
  const d = await getDB();
  await d.execAsync(
    'DROP TABLE IF EXISTS medications; DROP TABLE IF EXISTS doseLogs; DROP TABLE IF EXISTS userProfile;'
  );
  db = null;
}

export async function exportAllMedications(): Promise<string> {
  const d = await getDB();
  const rows = await d.getAllAsync<any>('SELECT * FROM medications ORDER BY id');
  return JSON.stringify({
    version: 2,
    exportedAt: new Date().toISOString(),
    medications: rows.map(r => ({
      id: r.id,
      name: r.name,
      milligramStrength: r.milligramStrength,
      pillsPerBox: r.pillsPerBox,
      boxCount: r.boxCount,
      extraPills: r.extraPills,
      dailyDosage: r.dailyDosage,
      dosageIntervalDays: r.dosageIntervalDays,
      dosesPerInterval: r.dosesPerInterval,
      lowStockThresholdDays: r.lowStockThresholdDays,
      notes: r.notes,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      periodStart: r.periodStart || null,
    })),
  }, null, 2);
}

export async function importMedications(medications: any[]): Promise<void> {
  const d = await getDB();
  await d.execAsync('DELETE FROM doseLogs');
  await d.execAsync('DELETE FROM medications');
  for (const m of medications) {
    await d.runAsync(
      `INSERT INTO medications (id, name, medicationType, milligramStrength, strengthUnit, pillsPerBox, boxCount, extraPills, dailyDosage, dosageIntervalDays, dosesPerInterval, lowStockThresholdDays, notes, createdAt, updatedAt, periodStart) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        m.id ?? Date.now(),
        m.name || '',
        m.medicationType || '',
        m.milligramStrength || 0,
        m.strengthUnit || 'mg',
        m.pillsPerBox || 0,
        m.boxCount || 0,
        m.extraPills ?? 0,
        m.dailyDosage || 1,
        m.dosageIntervalDays || 1,
        m.dosesPerInterval || 1,
        m.lowStockThresholdDays || 30,
        m.notes || '',
        m.createdAt || new Date().toISOString(),
        m.updatedAt || new Date().toISOString(),
        m.periodStart || '',
      ]
    );
  }
}
