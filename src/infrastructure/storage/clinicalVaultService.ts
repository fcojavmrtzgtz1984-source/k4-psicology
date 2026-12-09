import {
  ClinicalDocument,
  ClinicalRecord,
  ConsultationDraft,
  DocumentSignatureRecord,
  EncryptedChildRow,
  EncryptedEnvelope,
  EncryptedPatientRow,
  FormalClinicalDocument,
  Patient,
  PatientKeyGrant,
  ProfessionalNote,
  SessionRecord,
  ToolApplicationRecord,
  UserAccount,
} from '../../domain/types';
import {
  base64ToBytes,
  buildCanonicalDocumentPayload,
  bytesToBase64,
  decryptBytesAesGcm,
  decryptJsonAesGcm,
  encryptBytesAesGcm,
  encryptJsonAesGcm,
  generateRecordDek,
  signCanonicalDocument,
  verifyCanonicalDocumentSignature,
  wrapDekWithDoctorPublicKey,
} from '../crypto/cryptoService';
import { generateUniquePatientCode, UnlockedSession } from '../auth/authService';
import {
  appendAuditLog,
  getAllEncryptedPatients,
  getEncryptedChildrenByPatient,
  getSecureDb,
} from './secureDb';

function requireClinicalDoctor(session: UnlockedSession): void {
  if (session.user.role !== 'doctor' || !session.doctorEncryptionPrivateKey) {
    throw new Error('Acceso denegado: solo doctores autenticados con claves clínicas pueden acceder a expedientes.');
  }
}

function requirePatientDek(session: UnlockedSession, patientId: string): CryptoKey {
  requireClinicalDoctor(session);
  const dek = session.patientDeks.get(patientId);
  if (!dek) {
    throw new Error('Acceso denegado: no cuentas con autorización criptográfica para este expediente.');
  }
  return dek;
}

export async function listAuthorizedPatients(session: UnlockedSession): Promise<Patient[]> {
  requireClinicalDoctor(session);
  const rows = await getAllEncryptedPatients();
  const result: Patient[] = [];
  for (const row of rows) {
    const dek = session.patientDeks.get(row.id);
    if (!dek) continue;
    const p = await decryptJsonAesGcm<Patient>(dek, row.envelope, row.id);
    result.push(p);
  }
  return result.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function createEncryptedPatient(
  session: UnlockedSession,
  input: Omit<Patient, 'id' | 'code' | 'ownerDoctorId' | 'authorizedDoctorIds' | 'createdAt' | 'updatedAt'>,
  existingPatients: Patient[] = []
): Promise<Patient> {
  requireClinicalDoctor(session);
  const db = await getSecureDb();
  const now = new Date().toISOString();
  const year = new Date().getFullYear();
  const id = `pat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const existingCodes = new Set(existingPatients.map((p) => p.code));
  const code = await generateUniquePatientCode(input.fullName, year, existingCodes);

  const patient: Patient = {
    ...input,
    id,
    code,
    ownerDoctorId: session.user.id,
    authorizedDoctorIds: [session.user.id],
    createdAt: now,
    updatedAt: now,
  };

  const dek = await generateRecordDek();
  session.patientDeks.set(id, dek);

  const pubKey = session.user.doctorProfile!.keys.encryptionPublicKey;
  const wrappedDek = await wrapDekWithDoctorPublicKey(dek, pubKey);
  const grant: PatientKeyGrant = {
    id: `${id}:${session.user.id}`,
    patientId: id,
    doctorId: session.user.id,
    wrappedDek,
    grantedAt: now,
    grantedByDoctorId: session.user.id,
  };
  await db.put('patientGrants', grant);

  const row: EncryptedPatientRow = {
    id,
    year,
    ownerDoctorId: session.user.id,
    updatedAt: now,
    envelope: await encryptJsonAesGcm(dek, patient, id),
  };
  await db.put('patientsEnc', row);

  await appendAuditLog({
    actorId: session.user.id,
    actorRole: 'doctor',
    actorUsername: session.user.username,
    action: 'PATIENT_CREATE',
    targetRef: id,
    deviceId: session.deviceId,
    outcome: 'ok',
  });

  return patient;
}

export async function saveEncryptedPatient(session: UnlockedSession, patient: Patient): Promise<void> {
  const dek = requirePatientDek(session, patient.id);
  const db = await getSecureDb();
  const updated = { ...patient, updatedAt: new Date().toISOString() };
  const row: EncryptedPatientRow = {
    id: updated.id,
    year: new Date(updated.createdAt).getFullYear() || 2026,
    ownerDoctorId: updated.ownerDoctorId,
    updatedAt: updated.updatedAt,
    envelope: await encryptJsonAesGcm(dek, updated, updated.id),
  };
  await db.put('patientsEnc', row);
}

/**
 * Comparte acceso al expediente con otro doctor autorizado sin compartir contraseñas:
 * envuelve la DEK del expediente con la clave pública RSA-OAEP del doctor destino.
 */
export async function grantPatientAccessToDoctor(
  session: UnlockedSession,
  patient: Patient,
  targetDoctor: UserAccount
): Promise<Patient> {
  const dek = requirePatientDek(session, patient.id);
  if (targetDoctor.role !== 'doctor' || !targetDoctor.isActive || !targetDoctor.doctorProfile) {
    throw new Error('El usuario destino no es un doctor activo.');
  }
  const db = await getSecureDb();
  const wrappedDek = await wrapDekWithDoctorPublicKey(
    dek,
    targetDoctor.doctorProfile.keys.encryptionPublicKey
  );
  const now = new Date().toISOString();
  const grant: PatientKeyGrant = {
    id: `${patient.id}:${targetDoctor.id}`,
    patientId: patient.id,
    doctorId: targetDoctor.id,
    wrappedDek,
    grantedAt: now,
    grantedByDoctorId: session.user.id,
  };
  await db.put('patientGrants', grant);

  const nextAuthorized = Array.from(new Set([...patient.authorizedDoctorIds, targetDoctor.id]));
  const updatedPatient = { ...patient, authorizedDoctorIds: nextAuthorized, updatedAt: now };
  await saveEncryptedPatient(session, updatedPatient);
  return updatedPatient;
}

export async function getEncryptedClinicalRecord(
  session: UnlockedSession,
  patientId: string
): Promise<ClinicalRecord | undefined> {
  const dek = requirePatientDek(session, patientId);
  const db = await getSecureDb();
  const row = (await db.get('recordsEnc', patientId)) as EncryptedChildRow | undefined;
  await appendAuditLog({
    actorId: session.user.id,
    actorRole: 'doctor',
    actorUsername: session.user.username,
    action: 'RECORD_OPEN',
    targetRef: patientId,
    deviceId: session.deviceId,
    outcome: 'ok',
  });
  if (!row) return undefined;
  return decryptJsonAesGcm<ClinicalRecord>(dek, row.envelope, patientId);
}

export async function saveEncryptedClinicalRecord(
  session: UnlockedSession,
  record: ClinicalRecord
): Promise<void> {
  const dek = requirePatientDek(session, record.patientId);
  const db = await getSecureDb();
  const updated = { ...record, updatedAt: new Date().toISOString() };
  const row: EncryptedChildRow = {
    id: updated.patientId,
    patientId: updated.patientId,
    updatedAt: updated.updatedAt,
    envelope: await encryptJsonAesGcm(dek, updated, updated.patientId),
  };
  await db.put('recordsEnc', row);
}

export async function listEncryptedSessions(
  session: UnlockedSession,
  patientId: string
): Promise<SessionRecord[]> {
  const dek = requirePatientDek(session, patientId);
  const rows = await getEncryptedChildrenByPatient('sessionsEnc', patientId);
  const list = await Promise.all(
    rows.map((r) => decryptJsonAesGcm<SessionRecord>(dek, r.envelope, patientId))
  );
  return list.sort((a, b) => b.date.localeCompare(a.date) || b.sessionNumber - a.sessionNumber);
}

export async function saveEncryptedSession(
  session: UnlockedSession,
  item: SessionRecord,
  isClosingConsultation = false
): Promise<void> {
  const dek = requirePatientDek(session, item.patientId);
  const db = await getSecureDb();
  const row: EncryptedChildRow = {
    id: item.id,
    patientId: item.patientId,
    updatedAt: item.updatedAt,
    envelope: await encryptJsonAesGcm(dek, { ...item, doctorId: session.user.id }, item.patientId),
  };
  await db.put('sessionsEnc', row);
  if (isClosingConsultation) {
    await appendAuditLog({
      actorId: session.user.id,
      actorRole: 'doctor',
      actorUsername: session.user.username,
      action: 'CONSULTATION_CLOSE',
      targetRef: item.id,
      deviceId: session.deviceId,
      outcome: 'ok',
    });
  }
}

export async function getEncryptedDraft(
  session: UnlockedSession,
  patientId: string
): Promise<ConsultationDraft | undefined> {
  const dek = requirePatientDek(session, patientId);
  const db = await getSecureDb();
  const id = `draft:${patientId}:${session.user.id}`;
  const row = (await db.get('draftsEnc', id)) as EncryptedChildRow | undefined;
  if (!row) return undefined;
  return decryptJsonAesGcm<ConsultationDraft>(dek, row.envelope, patientId);
}

export async function saveEncryptedDraft(
  session: UnlockedSession,
  draft: ConsultationDraft
): Promise<void> {
  const dek = requirePatientDek(session, draft.patientId);
  const db = await getSecureDb();
  const row: EncryptedChildRow = {
    id: draft.id,
    patientId: draft.patientId,
    updatedAt: draft.savedAt,
    envelope: await encryptJsonAesGcm(dek, draft, draft.patientId),
  };
  await db.put('draftsEnc', row);
}

export async function deleteEncryptedDraft(
  session: UnlockedSession,
  patientId: string
): Promise<void> {
  requirePatientDek(session, patientId);
  const db = await getSecureDb();
  await db.delete('draftsEnc', `draft:${patientId}:${session.user.id}`);
}

export async function listEncryptedNotes(
  session: UnlockedSession,
  patientId: string
): Promise<ProfessionalNote[]> {
  const dek = requirePatientDek(session, patientId);
  const rows = await getEncryptedChildrenByPatient('notesEnc', patientId);
  const list = await Promise.all(
    rows.map((r) => decryptJsonAesGcm<ProfessionalNote>(dek, r.envelope, patientId))
  );
  return list.sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveEncryptedNote(
  session: UnlockedSession,
  note: ProfessionalNote
): Promise<void> {
  const dek = requirePatientDek(session, note.patientId);
  const db = await getSecureDb();
  const row: EncryptedChildRow = {
    id: note.id,
    patientId: note.patientId,
    updatedAt: note.updatedAt,
    envelope: await encryptJsonAesGcm(dek, { ...note, doctorId: session.user.id }, note.patientId),
  };
  await db.put('notesEnc', row);
}

interface StoredEncryptedDocPayload extends Omit<ClinicalDocument, 'blob'> {
  base64Data: string;
}

export async function listEncryptedDocuments(
  session: UnlockedSession,
  patientId: string
): Promise<ClinicalDocument[]> {
  const dek = requirePatientDek(session, patientId);
  const rows = await getEncryptedChildrenByPatient('documentsEnc', patientId);
  const docs: ClinicalDocument[] = [];
  for (const r of rows) {
    const dec = await decryptJsonAesGcm<StoredEncryptedDocPayload>(dek, r.envelope, patientId);
    const { base64Data, ...meta } = dec;
    const bytes = base64ToBytes(base64Data);
    docs.push({
      ...meta,
      blob: new Blob([bytes as BlobPart], { type: meta.mimeType }),
    });
  }
  return docs.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export async function saveEncryptedDocument(
  session: UnlockedSession,
  doc: ClinicalDocument
): Promise<void> {
  const dek = requirePatientDek(session, doc.patientId);
  const db = await getSecureDb();
  const bytes = new Uint8Array(await doc.blob.arrayBuffer());
  const { blob: _omit, ...meta } = doc;
  const payload: StoredEncryptedDocPayload = {
    ...meta,
    base64Data: bytesToBase64(bytes),
  };
  const row: EncryptedChildRow = {
    id: doc.id,
    patientId: doc.patientId,
    updatedAt: doc.updatedAt,
    envelope: await encryptJsonAesGcm(dek, payload, doc.patientId),
  };
  await db.put('documentsEnc', row);
}

export async function deleteEncryptedDocument(
  session: UnlockedSession,
  patientId: string,
  docId: string
): Promise<void> {
  requirePatientDek(session, patientId);
  const db = await getSecureDb();
  await db.delete('documentsEnc', docId);
}

export async function listEncryptedFormalDocs(
  session: UnlockedSession,
  patientId: string
): Promise<FormalClinicalDocument[]> {
  const dek = requirePatientDek(session, patientId);
  const rows = await getEncryptedChildrenByPatient('formalDocsEnc', patientId);
  const list = await Promise.all(
    rows.map((r) => decryptJsonAesGcm<FormalClinicalDocument>(dek, r.envelope, patientId))
  );
  return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveFormalClinicalDocument(
  session: UnlockedSession,
  doc: FormalClinicalDocument,
  signNow: boolean
): Promise<FormalClinicalDocument> {
  const dek = requirePatientDek(session, doc.patientId);
  const db = await getSecureDb();
  let finalDoc: FormalClinicalDocument = { ...doc };

  if (signNow) {
    if (!session.doctorSigningPrivateKey || !session.user.doctorProfile) {
      throw new Error('Solo un doctor con clave de firma puede firmar documentos clínicos.');
    }
    const canonical = buildCanonicalDocumentPayload(finalDoc);
    const { contentSha256Hex, ecdsaSignatureBase64 } = await signCanonicalDocument(
      canonical,
      session.doctorSigningPrivateKey
    );
    const signature: DocumentSignatureRecord = {
      signerDoctorId: session.user.id,
      signerName: session.user.displayName,
      signerLicense: session.user.doctorProfile.professionalLicense,
      signedAt: new Date().toISOString(),
      contentSha256Hex,
      ecdsaSignatureBase64,
      signerPublicKeyBase64: session.user.doctorProfile.keys.signingPublicKey,
      graphicSignatureSnapshot: session.user.doctorProfile.graphicSignatureDataUrl,
    };
    finalDoc = {
      ...finalDoc,
      status: 'finalizado_firmado',
      signature,
      updatedAt: new Date().toISOString(),
    };
  } else {
    finalDoc.status = 'borrador';
    finalDoc.signature = undefined;
  }

  const row: EncryptedChildRow = {
    id: finalDoc.id,
    patientId: finalDoc.patientId,
    updatedAt: finalDoc.updatedAt,
    envelope: await encryptJsonAesGcm(dek, finalDoc, finalDoc.patientId),
  };
  await db.put('formalDocsEnc', row);

  await appendAuditLog({
    actorId: session.user.id,
    actorRole: 'doctor',
    actorUsername: session.user.username,
    action: signNow ? 'DOCUMENT_SIGN' : 'DOCUMENT_CREATE',
    targetRef: finalDoc.id,
    deviceId: session.deviceId,
    outcome: 'ok',
  });

  return finalDoc;
}

export async function verifyFormalDocIntegrity(
  doc: FormalClinicalDocument
): Promise<{ valid: boolean; reason?: string }> {
  if (doc.status !== 'finalizado_firmado' || !doc.signature) {
    return { valid: false, reason: 'El documento es un borrador y no cuenta con firma criptográfica.' };
  }
  const canonical = buildCanonicalDocumentPayload(doc);
  return verifyCanonicalDocumentSignature(
    canonical,
    doc.signature.contentSha256Hex,
    doc.signature.ecdsaSignatureBase64,
    doc.signature.signerPublicKeyBase64
  );
}

export async function listEncryptedToolApps(
  session: UnlockedSession,
  patientId: string
): Promise<ToolApplicationRecord[]> {
  const dek = requirePatientDek(session, patientId);
  const rows = await getEncryptedChildrenByPatient('toolAppsEnc', patientId);
  const list = await Promise.all(
    rows.map((r) => decryptJsonAesGcm<ToolApplicationRecord>(dek, r.envelope, patientId))
  );
  return list.sort((a, b) => b.appliedAt.localeCompare(a.appliedAt));
}

export async function saveEncryptedToolApp(
  session: UnlockedSession,
  app: ToolApplicationRecord
): Promise<void> {
  const dek = requirePatientDek(session, app.patientId);
  const db = await getSecureDb();
  const row: EncryptedChildRow = {
    id: app.id,
    patientId: app.patientId,
    updatedAt: app.appliedAt,
    envelope: await encryptJsonAesGcm(dek, app, app.patientId),
  };
  await db.put('toolAppsEnc', row);
}

export async function saveDoctorGraphicSignature(
  session: UnlockedSession,
  dataUrl: string
): Promise<UserAccount> {
  requireClinicalDoctor(session);
  const db = await getSecureDb();
  const updated: UserAccount = {
    ...session.user,
    updatedAt: new Date().toISOString(),
    doctorProfile: {
      ...session.user.doctorProfile!,
      graphicSignatureDataUrl: dataUrl,
    },
  };
  await db.put('users', updated);
  session.user = updated;
  return updated;
}

export async function listEncryptedBackupsForExport(
  session: UnlockedSession,
  patientId?: string
): Promise<{
  grants: PatientKeyGrant[];
  patientsEnc: EncryptedPatientRow[];
  recordsEnc: EncryptedChildRow[];
  sessionsEnc: EncryptedChildRow[];
  notesEnc: EncryptedChildRow[];
  documentsEnc: EncryptedChildRow[];
  formalDocsEnc: EncryptedChildRow[];
  toolAppsEnc: EncryptedChildRow[];
}> {
  requireClinicalDoctor(session);
  const db = await getSecureDb();
  const targetIds = patientId
    ? session.patientDeks.has(patientId)
      ? [patientId]
      : []
    : Array.from(session.patientDeks.keys());

  if (patientId && targetIds.length === 0) {
    throw new Error('Acceso denegado para exportar este expediente.');
  }

  const targetSet = new Set(targetIds);
  const allGrants = (await db.getAll('patientGrants')) as PatientKeyGrant[];
  const allPatients = (await db.getAll('patientsEnc')) as EncryptedPatientRow[];
  const allRecords = (await db.getAll('recordsEnc')) as EncryptedChildRow[];
  const allSessions = (await db.getAll('sessionsEnc')) as EncryptedChildRow[];
  const allNotes = (await db.getAll('notesEnc')) as EncryptedChildRow[];
  const allDocs = (await db.getAll('documentsEnc')) as EncryptedChildRow[];
  const allFormal = (await db.getAll('formalDocsEnc')) as EncryptedChildRow[];
  const allTools = (await db.getAll('toolAppsEnc')) as EncryptedChildRow[];

  return {
    grants: allGrants.filter((g) => targetSet.has(g.patientId)),
    patientsEnc: allPatients.filter((r) => targetSet.has(r.id)),
    recordsEnc: allRecords.filter((r) => targetSet.has(r.patientId)),
    sessionsEnc: allSessions.filter((r) => targetSet.has(r.patientId)),
    notesEnc: allNotes.filter((r) => targetSet.has(r.patientId)),
    documentsEnc: allDocs.filter((r) => targetSet.has(r.patientId)),
    formalDocsEnc: allFormal.filter((r) => targetSet.has(r.patientId)),
    toolAppsEnc: allTools.filter((r) => targetSet.has(r.patientId)),
  };
}

export { encryptBytesAesGcm, decryptBytesAesGcm };
export type { EncryptedEnvelope };
