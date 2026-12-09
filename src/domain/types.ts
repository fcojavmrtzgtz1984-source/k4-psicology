export type ThemeMode = 'light' | 'dark';

export type PatientStatus = 'activo' | 'seguimiento' | 'archivado';

export type UserRole = 'admin' | 'doctor';

export interface EncryptedEnvelope {
  v: 1;
  alg: 'AES-256-GCM';
  iv: string; // Base64 12 bytes
  ciphertext: string; // Base64
  aad?: string; // Contexto autenticado (ej. patientId)
}

export interface DoctorKeyMaterial {
  /** Clave pública RSA-OAEP (SPKI Base64) para cifrar DEKs de expedientes */
  encryptionPublicKey: string;
  /** Clave privada RSA-OAEP (PKCS8) cifrada con AES-256-GCM usando KEK del doctor */
  encryptedEncryptionPrivateKey: EncryptedEnvelope;
  /** Clave pública ECDSA P-256 (SPKI Base64) para verificar firmas documentales */
  signingPublicKey: string;
  /** Clave privada ECDSA P-256 (PKCS8) cifrada con AES-256-GCM usando KEK del doctor */
  encryptedSigningPrivateKey: EncryptedEnvelope;
  /** Copia de respaldo de claves privadas protegida por la clave de recuperación del doctor */
  recoveryWrappedEncryptionPrivateKey?: EncryptedEnvelope;
  recoveryWrappedSigningPrivateKey?: EncryptedEnvelope;
  keyVersion: number;
  rotatedAt: string;
}

export interface UserAccount {
  id: string;
  username: string;
  role: UserRole;
  displayName: string;
  isActive: boolean;
  /** Salt único Base64 (16 bytes) para Argon2id */
  kdfSalt: string;
  /** Parámetros Argon2id usados para derivación */
  kdfParams: {
    memorySize: number;
    iterations: number;
    parallelism: number;
  };
  /** Verificador SHA-256(domain || masterSecret) — nunca contraseña en texto plano */
  passwordVerifier: string;
  failedAttempts: number;
  lockedUntil?: string;
  createdAt: string;
  updatedAt: string;
  /** Solo presente cuando role === 'doctor'. El administrador NO posee claves clínicas. */
  doctorProfile?: {
    professionalLicense: string; // Cédula profesional
    specialty: string;
    institution?: string;
    /** Firma gráfica en DataURL PNG (elemento visual complementario, cifrado o protegido) */
    graphicSignatureDataUrl?: string;
    keys: DoctorKeyMaterial;
  };
}

export interface DeviceRegistration {
  deviceId: string;
  label: string;
  userAgentSummary: string;
  authorized: boolean;
  registeredAt: string;
  lastSeenAt: string;
  revokedAt?: string;
  authorizedBy?: string;
}

export interface SecuritySettings {
  id: 'global';
  inactivityTimeoutMinutes: number;
  maxFailedLoginAttempts: number;
  lockoutDurationSeconds: number;
  requireDeviceAuthorization: boolean;
  updatedAt: string;
}

export interface PatientKeyGrant {
  id: string; // `${patientId}:${doctorId}`
  patientId: string;
  doctorId: string;
  /** DEK AES-256 del expediente cifrada con la clave pública RSA-OAEP del doctor */
  wrappedDek: string; // Base64
  grantedAt: string;
  grantedByDoctorId: string;
}

export interface PatientCustomField {
  id: string;
  label: string;
  value: string;
}

export interface Patient {
  id: string;
  /** Código único formato FJMG-001-2026 */
  code: string;
  fullName: string;
  preferredName?: string;
  birthDate: string;
  age?: number;
  gender?: string;
  phone?: string;
  email?: string;
  emergencyContact?: string;
  occupation?: string;
  status: PatientStatus;
  tags: string[];
  /** Campos clínicos extensibles definidos por el profesional */
  customFields?: PatientCustomField[];
  ownerDoctorId: string;
  authorizedDoctorIds: string[];
  createdAt: string;
  updatedAt: string;
  lastSessionDate?: string;
}

/** Registro cifrado en IndexedDB: ningún dato identificativo queda legible */
export interface EncryptedPatientRow {
  id: string;
  year: number;
  ownerDoctorId: string;
  updatedAt: string;
  envelope: EncryptedEnvelope;
}

export interface EncryptedChildRow {
  id: string;
  patientId: string;
  updatedAt: string;
  envelope: EncryptedEnvelope;
}

export interface ClinicalRecord {
  patientId: string;
  identificationNotes: string;
  referralSource: string;
  generalInfo: {
    livingSituation: string;
    supportNetwork: string;
    educationLevel: string;
    medicalConditions: string;
    currentMedication: string;
  };
  clinicalHistory: {
    personalHistory: string;
    familyHistory: string;
    previousTreatments: string;
    developmentalNotes: string;
  };
  consultationReason: {
    chiefComplaint: string;
    onsetAndCourse: string;
    precipitatingFactors: string;
  };
  initialEvaluation: {
    mentalStatusSummary: string;
    functioningAreas: string;
    instrumentsApplied: string;
    strengthsAndResources: string;
  };
  hypothesesAndObservations: string;
  therapeuticObjectives: Array<{
    id: string;
    title: string;
    area: string;
    status: 'en_progreso' | 'logrado' | 'pausado';
    targetDate?: string;
  }>;
  treatmentPlan: {
    approach: string;
    frequency: string;
    modality: 'presencial' | 'en_linea' | 'hibrida';
    plannedInterventions: string;
  };
  evolutionSummary: string;
  treatmentHistory: Array<{
    id: string;
    period: string;
    type: string;
    institutionOrSpecialist: string;
    outcome: string;
  }>;
  followUp: {
    nextReviewDate: string;
    maintenancePlan: string;
    relapsePreventionNotes: string;
  };
  updatedAt: string;
}

export interface SessionRecord {
  id: string;
  patientId: string;
  doctorId?: string;
  sessionNumber: number;
  date: string;
  durationMinutes: number;
  modality: 'presencial' | 'en_linea';
  focusTopic: string;
  summary: string;
  interventionsUsed: string;
  patientResponse: string;
  homeworkAssigned: string;
  progressIndicator: 'estable' | 'mejoria' | 'dificultad' | 'crisis';
  linkedToolIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ConsultationDraft {
  id: string; // `draft:${patientId}:${doctorId}`
  patientId: string;
  doctorId: string;
  savedAt: string;
  draftSession: Partial<SessionRecord>;
}

export type ProfessionalNoteCategory =
  | 'observacion_clinica'
  | 'hipotesis_trabajo'
  | 'supervision'
  | 'contratransferencia'
  | 'seguimiento_interno';

export interface NoteEditEntry {
  editedAt: string;
  previousContentPreview: string;
}

export interface ProfessionalNote {
  id: string;
  patientId: string;
  doctorId?: string;
  sessionId?: string;
  date: string;
  category: ProfessionalNoteCategory;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
  editHistory: NoteEditEntry[];
}

export type DocumentCategory =
  | 'consulta_conservacion'
  | 'editable_word'
  | 'asociado_sesion'
  | 'informe_clinico';

export type DocumentFileType = 'pdf' | 'docx' | 'other';

export interface ClinicalDocument {
  id: string;
  patientId: string;
  sessionId?: string;
  name: string;
  mimeType: string;
  fileType: DocumentFileType;
  category: DocumentCategory;
  sizeBytes: number;
  version: number;
  notes?: string;
  blob: Blob;
  uploadedAt: string;
  updatedAt: string;
}

/**
 * Documento clínico estructurado generado y firmado por el doctor
 * (Recetas, Indicaciones, Recomendaciones, Informes, Notas clínicas, Personalizados)
 */
export type FormalDocType =
  | 'receta'
  | 'indicaciones'
  | 'recomendaciones'
  | 'informe'
  | 'nota_clinica'
  | 'personalizado';

export interface DocumentSignatureRecord {
  signerDoctorId: string;
  signerName: string;
  signerLicense: string;
  signedAt: string;
  /** Huella SHA-256 del contenido canónico */
  contentSha256Hex: string;
  /** Firma ECDSA P-256 (Base64) sobre contentSha256Hex */
  ecdsaSignatureBase64: string;
  /** Clave pública ECDSA usada al momento de firmar */
  signerPublicKeyBase64: string;
  graphicSignatureSnapshot?: string;
}

export interface FormalDocumentVersion {
  version: number;
  editedAt: string;
  title: string;
  contentPreview: string;
  wasSigned: boolean;
}

export interface FormalClinicalDocument {
  id: string;
  patientId: string;
  doctorId: string;
  doctorName: string;
  doctorLicense: string;
  patientCode: string;
  patientName: string;
  type: FormalDocType;
  title: string;
  content: string;
  issuedDate: string;
  status: 'borrador' | 'finalizado_firmado';
  version: number;
  versionHistory: FormalDocumentVersion[];
  signature?: DocumentSignatureRecord;
  createdAt: string;
  updatedAt: string;
}

export type LibraryCategory =
  | 'Psicología general'
  | 'Psicología clínica'
  | 'Psicopatología'
  | 'Neuropsicología'
  | 'Psicología del desarrollo'
  | 'Psicología social'
  | 'Evaluación psicológica'
  | 'Terapias psicológicas'
  | 'Terapia cognitivo-conductual'
  | 'Investigación y evidencia científica';

export interface LibraryResource {
  id: string;
  title: string;
  authors: string;
  category: LibraryCategory;
  year: number;
  publisherOrJournal: string;
  doiOrIsbn?: string;
  bibliographicReference: string;
  sourceUrl?: string;
  isOpenAccess: boolean;
  isFavorite: boolean;
  summary: string;
  attachmentName?: string;
  attachmentBlob?: Blob;
  addedAt: string;
}

export type ToolKey =
  | 'thought_record'
  | 'emotion_id'
  | 'cognitive_restructuring'
  | 'behavioral_activation'
  | 'breathing'
  | 'problem_solving'
  | 'activity_log'
  | 'therapeutic_homework'
  | 'goal_tracking'
  | 'emotional_diary';

export interface TherapeuticToolDefinition {
  key: ToolKey;
  name: string;
  approach: string;
  shortDesc: string;
  instructions: string[];
  accentColor: 'lavender' | 'lilac' | 'rose' | 'plum';
  fields: Array<{
    name: string;
    label: string;
    type: 'text' | 'textarea' | 'range' | 'select';
    placeholder?: string;
    options?: string[];
  }>;
}

export interface ToolApplicationRecord {
  id: string;
  toolKey: ToolKey;
  toolName: string;
  patientId: string;
  sessionId?: string;
  appliedAt: string;
  responses: Record<string, string>;
  clinicalSummary: string;
}

export interface ActivityFeedItem {
  id: string;
  timestamp: string;
  type: 'patient' | 'session' | 'note' | 'document' | 'tool' | 'backup';
  title: string;
  detail: string;
  patientId?: string;
}

export type AuditAction =
  | 'BOOTSTRAP_INIT'
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'AUTO_LOCK'
  | 'DOCTOR_REGISTER'
  | 'DOCTOR_STATUS_CHANGE'
  | 'PASSWORD_ROTATE'
  | 'KEY_RECOVERY'
  | 'DEVICE_REGISTER'
  | 'DEVICE_AUTHORIZE'
  | 'DEVICE_REVOKE'
  | 'PATIENT_CREATE'
  | 'RECORD_OPEN'
  | 'CONSULTATION_CLOSE'
  | 'DOCUMENT_CREATE'
  | 'DOCUMENT_SIGN'
  | 'BACKUP_EXPORT'
  | 'BACKUP_RESTORE'
  | 'SETTINGS_UPDATE';

/**
 * Registro de auditoría técnica.
 * PROHIBIDO almacenar nombres de pacientes, diagnósticos o contenido clínico aquí.
 */
export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorRole: UserRole | 'system';
  actorUsername: string;
  action: AuditAction;
  targetRef?: string; // Solo ID opaco o código técnico, nunca datos clínicos
  deviceId: string;
  outcome: 'ok' | 'denied' | 'error';
  detail?: string;
}
