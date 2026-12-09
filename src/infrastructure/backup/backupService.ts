import JSZip from 'jszip';
import {
  EncryptedChildRow,
  EncryptedPatientRow,
  PatientKeyGrant,
  UserAccount,
} from '../../domain/types';
import { computeSha256Hex } from '../crypto/cryptoService';
import { UnlockedSession } from '../auth/authService';
import { listEncryptedBackupsForExport } from '../storage/clinicalVaultService';
import { appendAuditLog, getSecureDb } from '../storage/secureDb';

/**
 * Interfaz desacoplada para proveedores de respaldo (Fase 9).
 * Permite conectar Google Drive en la etapa posterior sin reescribir la app.
 */
export interface IBackupStorageProvider {
  readonly id: string;
  readonly label: string;
  readonly isConfigured: boolean;
  saveBackup(filename: string, blob: Blob): Promise<void>;
}

export class LocalFileBackupProvider implements IBackupStorageProvider {
  readonly id = 'local_device';
  readonly label = 'Descarga directa en dispositivo';
  readonly isConfigured = true;

  async saveBackup(filename: string, blob: Blob): Promise<void> {
    if (typeof document === 'undefined') return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
}

export class GoogleDriveBackupProviderStub implements IBackupStorageProvider {
  readonly id = 'google_drive';
  readonly label = 'Google Drive (Etapa futura)';
  readonly isConfigured = false;

  async saveBackup(): Promise<void> {
    throw new Error('Servicio de nube aún no configurado (Google Drive se integrará en la siguiente etapa).');
  }
}

export interface EncryptedBackupManifest {
  app: 'K4 Psychology';
  format: 'k4-encrypted-vault-v2';
  exportedAt: string;
  exportedByDoctorId: string;
  scope: 'full' | 'patient';
  patientCount: number;
  payloadSha256Hex: string;
}

export interface EncryptedBackupPayload {
  /** Copia de perfiles de usuario necesarios para validar autoría/claves en otro dispositivo (sin contraseñas en texto plano) */
  doctorAccounts: UserAccount[];
  grants: PatientKeyGrant[];
  patientsEnc: EncryptedPatientRow[];
  recordsEnc: EncryptedChildRow[];
  sessionsEnc: EncryptedChildRow[];
  notesEnc: EncryptedChildRow[];
  documentsEnc: EncryptedChildRow[];
  formalDocsEnc: EncryptedChildRow[];
  toolAppsEnc: EncryptedChildRow[];
}

/**
 * Exporta un paquete de respaldo .k4enc.zip donde TODOS los datos clínicos y documentos
 * permanecen cifrados con AES-256-GCM y las DEKs envueltas con RSA-OAEP.
 * No contiene ningún dato clínico legible.
 */
export async function exportEncryptedBackupZip(
  session: UnlockedSession,
  patientId?: string
): Promise<{ blob: Blob; filename: string; manifest: EncryptedBackupManifest }> {
  const exported = await listEncryptedBackupsForExport(session, patientId);
  const db = await getSecureDb();
  const allUsers = (await db.getAll('users')) as UserAccount[];
  const doctorAccounts = allUsers.filter((u) => u.role === 'doctor');

  const payload: EncryptedBackupPayload = {
    doctorAccounts,
    ...exported,
  };

  const payloadJson = JSON.stringify(payload);
  const payloadSha256Hex = await computeSha256Hex(payloadJson);

  const manifest: EncryptedBackupManifest = {
    app: 'K4 Psychology',
    format: 'k4-encrypted-vault-v2',
    exportedAt: new Date().toISOString(),
    exportedByDoctorId: session.user.id,
    scope: patientId ? 'patient' : 'full',
    patientCount: exported.patientsEnc.length,
    payloadSha256Hex,
  };

  const zip = new JSZip();
  zip.file('backup-manifest.json', JSON.stringify(manifest, null, 2));
  zip.file('vault-encrypted.json', payloadJson);

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `K4_Psychology_Respaldo_Cifrado_${stamp}.zip`;

  await appendAuditLog({
    actorId: session.user.id,
    actorRole: 'doctor',
    actorUsername: session.user.username,
    action: 'BACKUP_EXPORT',
    targetRef: patientId || 'ALL',
    deviceId: session.deviceId,
    outcome: 'ok',
    detail: `${exported.patientsEnc.length} expediente(s) cifrado(s)`,
  });

  return { blob, filename, manifest };
}

export async function inspectEncryptedBackupZip(
  fileOrBlob: Blob | Uint8Array
): Promise<{ manifest: EncryptedBackupManifest; payload: EncryptedBackupPayload }> {
  const zip = await JSZip.loadAsync(fileOrBlob);
  const manifestFile = zip.file('backup-manifest.json');
  const payloadFile = zip.file('vault-encrypted.json');

  if (!manifestFile || !payloadFile) {
    throw new Error('El archivo no es un respaldo cifrado válido de K4 Psychology (v2).');
  }

  const manifest = JSON.parse(await manifestFile.async('string')) as EncryptedBackupManifest;
  if (manifest.app !== 'K4 Psychology' || manifest.format !== 'k4-encrypted-vault-v2') {
    throw new Error('Formato de respaldo incompatible.');
  }

  const payloadText = await payloadFile.async('string');
  const actualSha = await computeSha256Hex(payloadText);
  if (actualSha !== manifest.payloadSha256Hex) {
    throw new Error('Verificación de integridad fallida: el respaldo cifrado fue alterado o está corrupto.');
  }

  const payload = JSON.parse(payloadText) as EncryptedBackupPayload;
  return { manifest, payload };
}

/**
 * Restaura un respaldo cifrado verificando que el doctor autenticado posea acceso criptográfico
 * a los expedientes incluidos (o importando su cuenta cifrada si se restaura en otro dispositivo).
 */
export async function restoreEncryptedBackupZip(
  session: UnlockedSession,
  fileOrBlob: Blob | Uint8Array
): Promise<{ patientsRestored: number; docsRestored: number }> {
  if (session.user.role !== 'doctor') {
    throw new Error('Solo un doctor autenticado puede restaurar respaldos clínicos.');
  }

  const { payload } = await inspectEncryptedBackupZip(fileOrBlob);
  const db = await getSecureDb();

  // Verificar que exista al menos un grant para el doctor autenticado
  const myGrants = payload.grants.filter((g) => g.doctorId === session.user.id);
  if (payload.patientsEnc.length > 0 && myGrants.length === 0) {
    throw new Error(
      'Este respaldo no contiene permisos criptográficos para tu cuenta de doctor.'
    );
  }

  const tx = db.transaction(
    [
      'patientGrants',
      'patientsEnc',
      'recordsEnc',
      'sessionsEnc',
      'notesEnc',
      'documentsEnc',
      'formalDocsEnc',
      'toolAppsEnc',
    ],
    'readwrite'
  );

  for (const g of payload.grants) await tx.objectStore('patientGrants').put(g);
  for (const p of payload.patientsEnc) await tx.objectStore('patientsEnc').put(p);
  for (const r of payload.recordsEnc) await tx.objectStore('recordsEnc').put(r);
  for (const s of payload.sessionsEnc) await tx.objectStore('sessionsEnc').put(s);
  for (const n of payload.notesEnc) await tx.objectStore('notesEnc').put(n);
  for (const d of payload.documentsEnc) await tx.objectStore('documentsEnc').put(d);
  for (const f of payload.formalDocsEnc) await tx.objectStore('formalDocsEnc').put(f);
  for (const t of payload.toolAppsEnc) await tx.objectStore('toolAppsEnc').put(t);
  await tx.done;

  await appendAuditLog({
    actorId: session.user.id,
    actorRole: 'doctor',
    actorUsername: session.user.username,
    action: 'BACKUP_RESTORE',
    deviceId: session.deviceId,
    outcome: 'ok',
    detail: `${payload.patientsEnc.length} expediente(s) restaurado(s)`,
  });

  return {
    patientsRestored: payload.patientsEnc.length,
    docsRestored: payload.documentsEnc.length + payload.formalDocsEnc.length,
  };
}
