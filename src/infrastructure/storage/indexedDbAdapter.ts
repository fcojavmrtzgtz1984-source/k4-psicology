import { openDB, IDBPDatabase } from 'idb';
import {
  ActivityFeedItem,
  ClinicalDocument,
  ClinicalRecord,
  LibraryResource,
  Patient,
  ProfessionalNote,
  SessionRecord,
  ToolApplicationRecord,
} from '../../domain/types';
import { IClinicalStorage } from './repositories';
import { PassThroughCodec, StorageCodec } from './cryptoHook';
import {
  SEED_ACTIVITY,
  SEED_LIBRARY,
  SEED_NOTES,
  SEED_PATIENTS,
  SEED_RECORDS,
  SEED_SESSIONS,
  SEED_TOOL_APPLICATIONS,
} from './seedData';

const DB_NAME = 'k4-psychology-clinical-db';
const DB_VERSION = 1;

export class IndexedDBAdapter implements IClinicalStorage {
  private db: IDBPDatabase | null = null;
  private codec: StorageCodec;

  constructor(codec: StorageCodec = new PassThroughCodec()) {
    this.codec = codec;
  }

  private async getDb(): Promise<IDBPDatabase> {
    if (this.db) return this.db;
    this.db = await openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('patients')) {
          db.createObjectStore('patients', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('records')) {
          db.createObjectStore('records', { keyPath: 'patientId' });
        }
        if (!db.objectStoreNames.contains('sessions')) {
          const store = db.createObjectStore('sessions', { keyPath: 'id' });
          store.createIndex('by-patient', 'patientId');
        }
        if (!db.objectStoreNames.contains('notes')) {
          const store = db.createObjectStore('notes', { keyPath: 'id' });
          store.createIndex('by-patient', 'patientId');
        }
        if (!db.objectStoreNames.contains('documents')) {
          const store = db.createObjectStore('documents', { keyPath: 'id' });
          store.createIndex('by-patient', 'patientId');
        }
        if (!db.objectStoreNames.contains('library')) {
          db.createObjectStore('library', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('toolApplications')) {
          const store = db.createObjectStore('toolApplications', { keyPath: 'id' });
          store.createIndex('by-patient', 'patientId');
        }
        if (!db.objectStoreNames.contains('activity')) {
          db.createObjectStore('activity', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      },
    });
    return this.db;
  }

  async init(): Promise<void> {
    const db = await this.getDb();
    // Solicitar almacenamiento persistente para proteger expedientes en Android/Desktop
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(() => {});
    }

    const seeded = await db.get('meta', 'seeded_v1');
    if (!seeded) {
      const tx = db.transaction(
        ['patients', 'records', 'sessions', 'notes', 'library', 'toolApplications', 'activity', 'meta'],
        'readwrite'
      );
      for (const p of SEED_PATIENTS) await tx.objectStore('patients').put(await this.codec.encode(p));
      for (const r of SEED_RECORDS) await tx.objectStore('records').put(await this.codec.encode(r));
      for (const s of SEED_SESSIONS) await tx.objectStore('sessions').put(await this.codec.encode(s));
      for (const n of SEED_NOTES) await tx.objectStore('notes').put(await this.codec.encode(n));
      for (const l of SEED_LIBRARY) await tx.objectStore('library').put(l);
      for (const t of SEED_TOOL_APPLICATIONS) await tx.objectStore('toolApplications').put(t);
      for (const a of SEED_ACTIVITY) await tx.objectStore('activity').put(a);
      await tx.objectStore('meta').put({ key: 'seeded_v1', value: new Date().toISOString() });
      await tx.done;
    }
  }

  async listPatients(): Promise<Patient[]> {
    const db = await this.getDb();
    const raw = await db.getAll('patients');
    const decoded = await Promise.all(raw.map((item) => this.codec.decode(item) as Promise<Patient>));
    return decoded.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getPatient(id: string): Promise<Patient | undefined> {
    const db = await this.getDb();
    const raw = await db.get('patients', id);
    return raw ? ((await this.codec.decode(raw)) as Patient) : undefined;
  }

  async savePatient(patient: Patient): Promise<void> {
    const db = await this.getDb();
    await db.put('patients', await this.codec.encode(patient));
  }

  async deletePatientCascade(id: string): Promise<void> {
    const db = await this.getDb();
    const sessions = await this.listSessionsByPatient(id);
    const notes = await this.listNotesByPatient(id);
    const docs = await this.listDocumentsByPatient(id);
    const tools = await this.listToolApplicationsByPatient(id);

    const tx = db.transaction(
      ['patients', 'records', 'sessions', 'notes', 'documents', 'toolApplications'],
      'readwrite'
    );
    await tx.objectStore('patients').delete(id);
    await tx.objectStore('records').delete(id);
    for (const s of sessions) await tx.objectStore('sessions').delete(s.id);
    for (const n of notes) await tx.objectStore('notes').delete(n.id);
    for (const d of docs) await tx.objectStore('documents').delete(d.id);
    for (const t of tools) await tx.objectStore('toolApplications').delete(t.id);
    await tx.done;
  }

  async getClinicalRecord(patientId: string): Promise<ClinicalRecord | undefined> {
    const db = await this.getDb();
    const raw = await db.get('records', patientId);
    return raw ? ((await this.codec.decode(raw)) as ClinicalRecord) : undefined;
  }

  async saveClinicalRecord(record: ClinicalRecord): Promise<void> {
    const db = await this.getDb();
    await db.put('records', await this.codec.encode(record));
  }

  async listSessionsByPatient(patientId: string): Promise<SessionRecord[]> {
    const db = await this.getDb();
    const raw = await db.getAllFromIndex('sessions', 'by-patient', patientId);
    const decoded = await Promise.all(raw.map((s) => this.codec.decode(s) as Promise<SessionRecord>));
    return decoded.sort((a, b) => b.date.localeCompare(a.date) || b.sessionNumber - a.sessionNumber);
  }

  async listAllSessions(): Promise<SessionRecord[]> {
    const db = await this.getDb();
    const raw = await db.getAll('sessions');
    const decoded = await Promise.all(raw.map((s) => this.codec.decode(s) as Promise<SessionRecord>));
    return decoded.sort((a, b) => b.date.localeCompare(a.date));
  }

  async saveSession(session: SessionRecord): Promise<void> {
    const db = await this.getDb();
    await db.put('sessions', await this.codec.encode(session));
  }

  async deleteSession(id: string): Promise<void> {
    const db = await this.getDb();
    await db.delete('sessions', id);
  }

  async listNotesByPatient(patientId: string): Promise<ProfessionalNote[]> {
    const db = await this.getDb();
    const raw = await db.getAllFromIndex('notes', 'by-patient', patientId);
    const decoded = await Promise.all(raw.map((n) => this.codec.decode(n) as Promise<ProfessionalNote>));
    return decoded.sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));
  }

  async saveNote(note: ProfessionalNote): Promise<void> {
    const db = await this.getDb();
    await db.put('notes', await this.codec.encode(note));
  }

  async deleteNote(id: string): Promise<void> {
    const db = await this.getDb();
    await db.delete('notes', id);
  }

  async listDocumentsByPatient(patientId: string): Promise<ClinicalDocument[]> {
    const db = await this.getDb();
    const raw = await db.getAllFromIndex('documents', 'by-patient', patientId);
    return (raw as ClinicalDocument[]).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  }

  async getDocument(id: string): Promise<ClinicalDocument | undefined> {
    const db = await this.getDb();
    return (await db.get('documents', id)) as ClinicalDocument | undefined;
  }

  async saveDocument(doc: ClinicalDocument): Promise<void> {
    const db = await this.getDb();
    await db.put('documents', doc);
  }

  async deleteDocument(id: string): Promise<void> {
    const db = await this.getDb();
    await db.delete('documents', id);
  }

  async listLibrary(): Promise<LibraryResource[]> {
    const db = await this.getDb();
    const items = (await db.getAll('library')) as LibraryResource[];
    return items.sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || b.year - a.year);
  }

  async saveLibraryResource(resource: LibraryResource): Promise<void> {
    const db = await this.getDb();
    await db.put('library', resource);
  }

  async deleteLibraryResource(id: string): Promise<void> {
    const db = await this.getDb();
    await db.delete('library', id);
  }

  async listToolApplicationsByPatient(patientId: string): Promise<ToolApplicationRecord[]> {
    const db = await this.getDb();
    const raw = (await db.getAllFromIndex('toolApplications', 'by-patient', patientId)) as ToolApplicationRecord[];
    return raw.sort((a, b) => b.appliedAt.localeCompare(a.appliedAt));
  }

  async listAllToolApplications(): Promise<ToolApplicationRecord[]> {
    const db = await this.getDb();
    const raw = (await db.getAll('toolApplications')) as ToolApplicationRecord[];
    return raw.sort((a, b) => b.appliedAt.localeCompare(a.appliedAt));
  }

  async saveToolApplication(app: ToolApplicationRecord): Promise<void> {
    const db = await this.getDb();
    await db.put('toolApplications', app);
  }

  async listActivity(limit = 15): Promise<ActivityFeedItem[]> {
    const db = await this.getDb();
    const items = (await db.getAll('activity')) as ActivityFeedItem[];
    return items.sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, limit);
  }

  async pushActivity(item: ActivityFeedItem): Promise<void> {
    const db = await this.getDb();
    await db.put('activity', item);
  }
}

export const clinicalStorage: IClinicalStorage = new IndexedDBAdapter();
