import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it } from 'vitest';
import { deleteDB } from 'idb';
import {
  authenticateUser,
  bootstrapPlatform,
  createDoctorAccountRecord,
  recoverDoctorAccountWithCode,
  rotateUserPassword,
} from '../src/infrastructure/auth/authService';
import {
  createEncryptedPatient,
  getEncryptedClinicalRecord,
  getEncryptedDraft,
  grantPatientAccessToDoctor,
  listAuthorizedPatients,
  listEncryptedNotes,
  listEncryptedSessions,
  saveEncryptedClinicalRecord,
  saveEncryptedDraft,
  saveEncryptedNote,
  saveEncryptedSession,
  saveFormalClinicalDocument,
  verifyFormalDocIntegrity,
} from '../src/infrastructure/storage/clinicalVaultService';
import {
  exportEncryptedBackupZip,
  inspectEncryptedBackupZip,
  restoreEncryptedBackupZip,
} from '../src/infrastructure/backup/backupService';
import {
  getAllEncryptedPatients,
  getSecureDb,
  getSecuritySettings,
  LEGACY_DB_NAME,
  listAuditLogs,
  listDevices,
  listUsers,
  resetSecureDbConnection,
  saveSecuritySettings,
  SECURE_DB_NAME,
} from '../src/infrastructure/storage/secureDb';

const TEST_KDF_PARAMS = { memorySize: 1024, iterations: 1, parallelism: 1 };

describe('K4 Psychology — Pruebas Reales de Seguridad, Criptografía y Control de Acceso', () => {
  let adminUser = 'admin_sec';
  let adminPass = 'AdminSecure!2026';
  let doc1User = 'dr_primero';
  let doc1Pass = 'DocUnoSecure!2026';
  let doc1Recovery = '';
  let doc2User = 'dr_segundo';
  let doc2Pass = 'DocDosSecure!2026';
  let sharedPatientId = '';
  let exclusivePatientId = '';
  let exportedBackupBlob: Blob;

  beforeAll(async () => {
    await deleteDB(SECURE_DB_NAME);
    await deleteDB(LEGACY_DB_NAME);
    resetSecureDbConnection();

    const boot = await bootstrapPlatform({
      adminUsername: adminUser,
      adminDisplayName: 'Admin Técnico',
      adminPassword: adminPass,
      doctorUsername: doc1User,
      doctorDisplayName: 'Dr. Primero',
      doctorLicense: 'CED-10001',
      doctorSpecialty: 'Psicología Clínica',
      doctorPassword: doc1Pass,
      migrateDemoData: false,
      kdfParams: TEST_KDF_PARAMS,
    });
    doc1Recovery = boot.doctorRecoveryCode;
  });

  it('1. El administrador puede configurar parámetros del sistema y registrar doctores', async () => {
    const adminSession = await authenticateUser(adminUser, adminPass, 'test-device-001');
    expect(adminSession.user.role).toBe('admin');
    expect(adminSession.user.doctorProfile).toBeUndefined();

    const settings = await getSecuritySettings();
    await saveSecuritySettings({ ...settings, inactivityTimeoutMinutes: 10 });
    const updated = await getSecuritySettings();
    expect(updated.inactivityTimeoutMinutes).toBe(10);

    const db = await getSecureDb();
    const { doctor: doc2 } = await createDoctorAccountRecord(
      {
        username: doc2User,
        displayName: 'Dra. Segunda',
        professionalLicense: 'CED-20002',
        specialty: 'Neuropsicología',
        password: doc2Pass,
      },
      TEST_KDF_PARAMS
    );
    await db.put('users', doc2);
    const allUsers = await listUsers();
    expect(allUsers.length).toBe(3);
  });

  it('2. El administrador NO posee claves clínicas y NO puede descifrar ni abrir expedientes', async () => {
    const doc1Session = await authenticateUser(doc1User, doc1Pass, 'test-device-001');
    const created = await createEncryptedPatient(doc1Session, {
      fullName: 'Francisco Javier Morales García',
      birthDate: '1990-04-12',
      status: 'activo',
      tags: ['TCC'],
    });
    exclusivePatientId = created.id;
    expect(created.code).toMatch(/^FJMG-\d{3}-\d{4}$/);

    const adminSession = await authenticateUser(adminUser, adminPass, 'test-device-001');
    expect(adminSession.doctorEncryptionPrivateKey).toBeUndefined();
    await expect(listAuthorizedPatients(adminSession)).rejects.toThrow(/Acceso denegado/);
    await expect(getEncryptedClinicalRecord(adminSession, exclusivePatientId)).rejects.toThrow(/Acceso denegado/);
  });

  it('3 y 4. Un doctor autorizado abre su expediente; un doctor NO autorizado recibe Acceso denegado', async () => {
    const doc1Session = await authenticateUser(doc1User, doc1Pass, 'test-device-001');
    const list1 = await listAuthorizedPatients(doc1Session);
    expect(list1.some((p) => p.id === exclusivePatientId)).toBe(true);

    const doc2Session = await authenticateUser(doc2User, doc2Pass, 'test-device-001');
    const list2 = await listAuthorizedPatients(doc2Session);
    expect(list2.some((p) => p.id === exclusivePatientId)).toBe(false);
    await expect(getEncryptedClinicalRecord(doc2Session, exclusivePatientId)).rejects.toThrow(/Acceso denegado/);

    // Co-autorización criptográfica sin compartir contraseñas
    const sharedPat = await createEncryptedPatient(doc1Session, {
      fullName: 'Sofía Ramírez López',
      birthDate: '1993-09-20',
      status: 'activo',
      tags: ['Compartido'],
    }, list1);
    sharedPatientId = sharedPat.id;

    const users = await listUsers();
    const doc2Account = users.find((u) => u.username === doc2User)!;
    await grantPatientAccessToDoctor(doc1Session, sharedPat, doc2Account);

    const doc2SessionReloaded = await authenticateUser(doc2User, doc2Pass, 'test-device-001');
    const list2After = await listAuthorizedPatients(doc2SessionReloaded);
    expect(list2After.some((p) => p.id === sharedPatientId)).toBe(true);
  });

  it('5 y 6. Contraseñas no se guardan en texto plano y datos clínicos quedan ilegibles en IndexedDB', async () => {
    const users = await listUsers();
    const serializedUsers = JSON.stringify(users);
    expect(serializedUsers).not.toContain(adminPass);
    expect(serializedUsers).not.toContain(doc1Pass);
    expect(serializedUsers).not.toContain(doc2Pass);

    const rawPatients = await getAllEncryptedPatients();
    const rawStr = JSON.stringify(rawPatients);
    expect(rawStr).not.toContain('Francisco Javier Morales García');
    expect(rawStr).not.toContain('FJMG-');
    expect(rawStr).not.toContain('Sofía Ramírez López');
  });

  it('7 y 8. Expedientes y borradores pendientes sobreviven al cierre/reapertura de IndexedDB', async () => {
    const doc1Session = await authenticateUser(doc1User, doc1Pass, 'test-device-001');
    await saveEncryptedClinicalRecord(doc1Session, {
      patientId: exclusivePatientId,
      identificationNotes: 'Nota confidencial cifrada',
      referralSource: 'Directa',
      generalInfo: { livingSituation: '', supportNetwork: '', educationLevel: '', medicalConditions: '', currentMedication: '' },
      clinicalHistory: { personalHistory: 'Antecedente reservado', familyHistory: '', previousTreatments: '', developmentalNotes: '' },
      consultationReason: { chiefComplaint: 'Motivo confidencial', onsetAndCourse: '', precipitatingFactors: '' },
      initialEvaluation: { mentalStatusSummary: '', functioningAreas: '', instrumentsApplied: '', strengthsAndResources: '' },
      hypothesesAndObservations: 'Hipótesis privada',
      therapeuticObjectives: [],
      treatmentPlan: { approach: 'TCC', frequency: 'Semanal', modality: 'presencial', plannedInterventions: '' },
      evolutionSummary: '',
      treatmentHistory: [],
      followUp: { nextReviewDate: '', maintenancePlan: '', relapsePreventionNotes: '' },
      updatedAt: new Date().toISOString(),
    });

    await saveEncryptedNote(doc1Session, {
      id: 'note-sec-1',
      patientId: exclusivePatientId,
      date: '2026-12-09',
      category: 'observacion_clinica',
      title: 'Anotación privada',
      content: 'Contenido clínico reservado',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      editHistory: [],
    });

    await saveEncryptedSession(doc1Session, {
      id: 'ses-sec-1',
      patientId: exclusivePatientId,
      sessionNumber: 1,
      date: '2026-12-09',
      durationMinutes: 50,
      modality: 'presencial',
      focusTopic: 'Sesión inicial',
      summary: 'Resumen de consulta',
      interventionsUsed: 'Entrevista',
      patientResponse: 'Favorable',
      homeworkAssigned: 'Autorregistro',
      progressIndicator: 'estable',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }, true);

    await saveEncryptedDraft(doc1Session, {
      id: `draft:${exclusivePatientId}:${doc1Session.user.id}`,
      patientId: exclusivePatientId,
      doctorId: doc1Session.user.id,
      savedAt: new Date().toISOString(),
      draftSession: { focusTopic: 'Borrador interrumpido', summary: 'Texto recuperable' },
    });

    // Simular cierre y reapertura de la aplicación
    resetSecureDbConnection();
    const reopenedSession = await authenticateUser(doc1User, doc1Pass, 'test-device-001');
    const rec = await getEncryptedClinicalRecord(reopenedSession, exclusivePatientId);
    const notes = await listEncryptedNotes(reopenedSession, exclusivePatientId);
    const sessions = await listEncryptedSessions(reopenedSession, exclusivePatientId);
    const draft = await getEncryptedDraft(reopenedSession, exclusivePatientId);

    expect(rec?.consultationReason.chiefComplaint).toBe('Motivo confidencial');
    expect(notes[0].content).toBe('Contenido clínico reservado');
    expect(sessions[0].focusTopic).toBe('Sesión inicial');
    expect(draft?.draftSession.focusTopic).toBe('Borrador interrumpido');
  });

  it('9 y 10. Documentos firmados con ECDSA se verifican y cualquier alteración invalida la integridad', async () => {
    const doc1Session = await authenticateUser(doc1User, doc1Pass, 'test-device-001');
    const signed = await saveFormalClinicalDocument(
      doc1Session,
      {
        id: 'fdoc-sec-1',
        patientId: exclusivePatientId,
        doctorId: doc1Session.user.id,
        doctorName: doc1Session.user.displayName,
        doctorLicense: 'CED-10001',
        patientCode: 'FJMG-001-2026',
        patientName: 'Francisco Javier Morales García',
        type: 'receta',
        title: 'Indicaciones de regulación',
        content: 'Practicar respiración 4-2-6 dos veces al día.',
        issuedDate: '2026-12-09',
        status: 'borrador',
        version: 1,
        versionHistory: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      true
    );

    const validCheck = await verifyFormalDocIntegrity(signed);
    expect(validCheck.valid).toBe(true);

    // Alterar 1 carácter del contenido tras la firma
    const tampered = { ...signed, content: 'Practicar respiración 4-2-6 tres veces al día.' };
    const tamperedCheck = await verifyFormalDocIntegrity(tampered);
    expect(tamperedCheck.valid).toBe(false);
  });

  it('11. La revocación de un dispositivo impide nuevos accesos desde él', async () => {
    await expect(authenticateUser(doc1User, doc1Pass, 'dev-nuevo-no-autorizado')).rejects.toThrow(/revocado|no está autorizado/);

    const db = await getSecureDb();
    const devs = await listDevices();
    const target = devs.find((d) => d.deviceId === 'test-device-001')!;
    await db.put('devices', { ...target, authorized: false, revokedAt: new Date().toISOString() });

    await expect(authenticateUser(doc1User, doc1Pass, 'test-device-001')).rejects.toThrow(/revocado|no está autorizado/);

    // Reautorizar para pruebas siguientes
    await db.put('devices', { ...target, authorized: true, revokedAt: undefined });
  });

  it('12 y 13. Respaldos exportados no contienen texto clínico legible y su restauración conserva datos y permisos', async () => {
    const doc1Session = await authenticateUser(doc1User, doc1Pass, 'test-device-001');
    const { blob, manifest } = await exportEncryptedBackupZip(doc1Session);
    exportedBackupBlob = blob;

    expect(manifest.patientCount).toBe(2);
    const { payload } = await inspectEncryptedBackupZip(blob);
    const rawBackupStr = JSON.stringify(payload);
    expect(rawBackupStr).not.toContain('Francisco Javier Morales García');
    expect(rawBackupStr).not.toContain('Motivo confidencial');
    expect(rawBackupStr).not.toContain('Contenido clínico reservado');

    // Restaurar en sesión autorizada
    const restoreRes = await restoreEncryptedBackupZip(doc1Session, exportedBackupBlob);
    expect(restoreRes.patientsRestored).toBe(2);
  });

  it('14 y 15. Rotación/recuperación de claves sin puerta trasera y auditoría sin datos clínicos', async () => {
    const users = await listUsers();
    const doc1 = users.find((u) => u.username === doc1User)!;
    const newPass = 'DocUnoRotated!2027';
    await rotateUserPassword(doc1, doc1Pass, newPass);
    const rotatedSession = await authenticateUser(doc1User, newPass, 'test-device-001');
    const patients = await listAuthorizedPatients(rotatedSession);
    expect(patients.length).toBe(2);

    // Recuperación controlada con código
    const recoveredPass = 'DocUnoRecovered!2027';
    await recoverDoctorAccountWithCode(doc1User, doc1Recovery, recoveredPass);
    const recSession = await authenticateUser(doc1User, recoveredPass, 'test-device-001');
    expect((await listAuthorizedPatients(recSession)).length).toBe(2);

    // Auditoría sin nombres de pacientes ni diagnósticos
    const logs = await listAuditLogs(100);
    const logsStr = JSON.stringify(logs);
    expect(logsStr).not.toContain('Francisco Javier Morales García');
    expect(logsStr).not.toContain('Motivo confidencial');
  });
});
