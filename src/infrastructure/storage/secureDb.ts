import { openDB, deleteDB, IDBPDatabase } from 'idb';
import {
  AuditLogEntry,
  DeviceRegistration,
  EncryptedChildRow,
  EncryptedPatientRow,
  LibraryResource,
  PatientKeyGrant,
  SecuritySettings,
  UserAccount,
} from '../../domain/types';

export const SECURE_DB_NAME = 'k4-psychology-secure-db';
export const DEMO_DB_NAME = 'k4-psychology-demo-db';
export const LEGACY_DB_NAME = 'k4-psychology-clinical-db';
const DB_VERSION = 1;

let activeDbName = SECURE_DB_NAME;
let dbPromise: Promise<IDBPDatabase> | null = null;

export function setActiveDbName(name: string): void {
  if (activeDbName !== name) {
    activeDbName = name;
    dbPromise = null;
  }
}

export function getActiveDbName(): string {
  return activeDbName;
}

export function resetSecureDbConnection(): void {
  dbPromise = null;
}

export async function getSecureDb(): Promise<IDBPDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = openDB(activeDbName, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('users')) {
        const s = db.createObjectStore('users', { keyPath: 'id' });
        s.createIndex('by-username', 'username', { unique: true });
      }
      if (!db.objectStoreNames.contains('devices')) {
        db.createObjectStore('devices', { keyPath: 'deviceId' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('patientGrants')) {
        const s = db.createObjectStore('patientGrants', { keyPath: 'id' });
        s.createIndex('by-patient', 'patientId');
        s.createIndex('by-doctor', 'doctorId');
      }
      if (!db.objectStoreNames.contains('patientsEnc')) {
        db.createObjectStore('patientsEnc', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('recordsEnc')) {
        db.createObjectStore('recordsEnc', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('sessionsEnc')) {
        const s = db.createObjectStore('sessionsEnc', { keyPath: 'id' });
        s.createIndex('by-patient', 'patientId');
      }
      if (!db.objectStoreNames.contains('draftsEnc')) {
        const s = db.createObjectStore('draftsEnc', { keyPath: 'id' });
        s.createIndex('by-patient', 'patientId');
      }
      if (!db.objectStoreNames.contains('notesEnc')) {
        const s = db.createObjectStore('notesEnc', { keyPath: 'id' });
        s.createIndex('by-patient', 'patientId');
      }
      if (!db.objectStoreNames.contains('documentsEnc')) {
        const s = db.createObjectStore('documentsEnc', { keyPath: 'id' });
        s.createIndex('by-patient', 'patientId');
      }
      if (!db.objectStoreNames.contains('formalDocsEnc')) {
        const s = db.createObjectStore('formalDocsEnc', { keyPath: 'id' });
        s.createIndex('by-patient', 'patientId');
      }
      if (!db.objectStoreNames.contains('toolAppsEnc')) {
        const s = db.createObjectStore('toolAppsEnc', { keyPath: 'id' });
        s.createIndex('by-patient', 'patientId');
      }
      if (!db.objectStoreNames.contains('library')) {
        db.createObjectStore('library', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('auditLogs')) {
        db.createObjectStore('auditLogs', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    },
  });
  return dbPromise;
}

export async function getSecuritySettings(): Promise<SecuritySettings> {
  const db = await getSecureDb();
  const existing = (await db.get('settings', 'global')) as SecuritySettings | undefined;
  if (existing) return existing;
  const defaults: SecuritySettings = {
    id: 'global',
    inactivityTimeoutMinutes: 15,
    maxFailedLoginAttempts: 5,
    lockoutDurationSeconds: 60,
    requireDeviceAuthorization: true,
    updatedAt: new Date().toISOString(),
  };
  await db.put('settings', defaults);
  return defaults;
}

export async function saveSecuritySettings(settings: SecuritySettings): Promise<void> {
  const db = await getSecureDb();
  await db.put('settings', { ...settings, updatedAt: new Date().toISOString() });
}

export async function appendAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): Promise<void> {
  const db = await getSecureDb();
  const full: AuditLogEntry = {
    ...entry,
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
  };
  await db.put('auditLogs', full);
}

export async function listAuditLogs(limit = 100): Promise<AuditLogEntry[]> {
  const db = await getSecureDb();
  const all = (await db.getAll('auditLogs')) as AuditLogEntry[];
  return all.sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, limit);
}

export async function listUsers(): Promise<UserAccount[]> {
  const db = await getSecureDb();
  return (await db.getAll('users')) as UserAccount[];
}

export async function listDevices(): Promise<DeviceRegistration[]> {
  const db = await getSecureDb();
  const list = (await db.getAll('devices')) as DeviceRegistration[];
  return list.sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
}

export async function listGrantsForDoctor(doctorId: string): Promise<PatientKeyGrant[]> {
  const db = await getSecureDb();
  return (await db.getAllFromIndex('patientGrants', 'by-doctor', doctorId)) as PatientKeyGrant[];
}

export async function listGrantsForPatient(patientId: string): Promise<PatientKeyGrant[]> {
  const db = await getSecureDb();
  return (await db.getAllFromIndex('patientGrants', 'by-patient', patientId)) as PatientKeyGrant[];
}

export async function getAllEncryptedPatients(): Promise<EncryptedPatientRow[]> {
  const db = await getSecureDb();
  return (await db.getAll('patientsEnc')) as EncryptedPatientRow[];
}

export async function getEncryptedChildrenByPatient(
  storeName: 'sessionsEnc' | 'draftsEnc' | 'notesEnc' | 'documentsEnc' | 'formalDocsEnc' | 'toolAppsEnc',
  patientId: string
): Promise<EncryptedChildRow[]> {
  const db = await getSecureDb();
  return (await db.getAllFromIndex(storeName, 'by-patient', patientId)) as EncryptedChildRow[];
}

export async function listLibraryResources(): Promise<LibraryResource[]> {
  const db = await getSecureDb();
  const items = (await db.getAll('library')) as LibraryResource[];
  return items.sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || b.year - a.year);
}

export async function saveLibraryResource(resource: LibraryResource): Promise<void> {
  const db = await getSecureDb();
  await db.put('library', resource);
}

export async function nextPatientConsecutiveForYear(year: number): Promise<number> {
  const db = await getSecureDb();
  const key = `patient_seq_${year}`;
  const current = (await db.get('meta', key)) as { key: string; value: number } | undefined;
  const next = (current?.value || 0) + 1;
  await db.put('meta', { key, value: next });
  return next;
}

export async function cleanupLegacyPlaintextDb(): Promise<void> {
  try {
    await deleteDB(LEGACY_DB_NAME);
  } catch {
    // Ignorar si no existía
  }
}
