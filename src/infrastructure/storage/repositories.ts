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

/**
 * Contratos de persistencia desacoplados.
 * Permiten sustituir IndexedDBAdapter por un HttpApiAdapter (PostgreSQL)
 * en futuras versiones comerciales sin alterar componentes ni lógica clínica.
 */
export interface IClinicalStorage {
  init(): Promise<void>;

  // Pacientes y expedientes
  listPatients(): Promise<Patient[]>;
  getPatient(id: string): Promise<Patient | undefined>;
  savePatient(patient: Patient): Promise<void>;
  deletePatientCascade(id: string): Promise<void>;

  getClinicalRecord(patientId: string): Promise<ClinicalRecord | undefined>;
  saveClinicalRecord(record: ClinicalRecord): Promise<void>;

  // Sesiones
  listSessionsByPatient(patientId: string): Promise<SessionRecord[]>;
  listAllSessions(): Promise<SessionRecord[]>;
  saveSession(session: SessionRecord): Promise<void>;
  deleteSession(id: string): Promise<void>;

  // Anotaciones profesionales
  listNotesByPatient(patientId: string): Promise<ProfessionalNote[]>;
  saveNote(note: ProfessionalNote): Promise<void>;
  deleteNote(id: string): Promise<void>;

  // Documentos clínicos
  listDocumentsByPatient(patientId: string): Promise<ClinicalDocument[]>;
  getDocument(id: string): Promise<ClinicalDocument | undefined>;
  saveDocument(doc: ClinicalDocument): Promise<void>;
  deleteDocument(id: string): Promise<void>;

  // Biblioteca psicológica
  listLibrary(): Promise<LibraryResource[]>;
  saveLibraryResource(resource: LibraryResource): Promise<void>;
  deleteLibraryResource(id: string): Promise<void>;

  // Herramientas terapéuticas aplicadas
  listToolApplicationsByPatient(patientId: string): Promise<ToolApplicationRecord[]>;
  listAllToolApplications(): Promise<ToolApplicationRecord[]>;
  saveToolApplication(app: ToolApplicationRecord): Promise<void>;

  // Actividad reciente
  listActivity(limit?: number): Promise<ActivityFeedItem[]>;
  pushActivity(item: ActivityFeedItem): Promise<void>;
}
