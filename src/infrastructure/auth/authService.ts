import { openDB } from 'idb';
import {
  ClinicalRecord,
  DeviceRegistration,
  Patient,
  PatientKeyGrant,
  ProfessionalNote,
  SessionRecord,
  ToolApplicationRecord,
  UserAccount,
} from '../../domain/types';
import {
  bytesToBase64,
  DEFAULT_ARGON2_PARAMS,
  derivePasswordSecrets,
  deriveRecoveryKek,
  decryptBytesAesGcm,
  encryptBytesAesGcm,
  encryptJsonAesGcm,
  generateDoctorAsymmetricKeys,
  generateRecordDek,
  generateRecoveryCode,
  importAesGcmKey,
  importDoctorEncryptionPrivateKey,
  importDoctorSigningPrivateKey,
  randomBytes,
  unwrapDekWithDoctorPrivateKey,
  wrapDekWithDoctorPublicKey,
} from '../crypto/cryptoService';
import {
  appendAuditLog,
  cleanupLegacyPlaintextDb,
  getSecureDb,
  getSecuritySettings,
  LEGACY_DB_NAME,
  nextPatientConsecutiveForYear,
} from '../storage/secureDb';
import {
  SEED_LIBRARY,
  SEED_NOTES,
  SEED_PATIENTS,
  SEED_RECORDS,
  SEED_SESSIONS,
  SEED_TOOL_APPLICATIONS,
} from '../storage/seedData';

export interface UnlockedSession {
  user: UserAccount;
  deviceId: string;
  isDemo?: boolean;
  doctorEncryptionPrivateKey?: CryptoKey;
  doctorSigningPrivateKey?: CryptoKey;
  patientDeks: Map<string, CryptoKey>;
}

const DEVICE_STORAGE_KEY = 'k4_device_id';

export function getOrCreateLocalDeviceId(): string {
  if (typeof localStorage === 'undefined') return 'test-device-001';
  let id = localStorage.getItem(DEVICE_STORAGE_KEY);
  if (!id) {
    id = `dev-${bytesToBase64(randomBytes(9)).replace(/[^a-zA-Z0-9]/g, '')}`;
    localStorage.setItem(DEVICE_STORAGE_KEY, id);
  }
  return id;
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Entorno de pruebas';
  const ua = navigator.userAgent;
  if (/Pixel/i.test(ua)) return 'Google Pixel (Android)';
  if (/Android/i.test(ua)) return 'Dispositivo Android';
  if (/iPad|Tablet/i.test(ua)) return 'Tablet';
  if (/Windows/i.test(ua)) return 'PC Windows';
  if (/Mac/i.test(ua)) return 'Mac';
  return 'Navegador Web';
}

export async function isSystemInitialized(): Promise<boolean> {
  const db = await getSecureDb();
  const users = (await db.getAll('users')) as UserAccount[];
  return users.some((u) => u.role === 'admin');
}

/**
 * Genera código único con formato FJMG-001-2026
 */
export function extractInitials(fullName: string): string {
  const parts = fullName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'K4PX';
  const letters = parts.map((p) => p[0].toUpperCase()).join('');
  return letters.slice(0, 4).padEnd(2, 'X');
}

export async function generateUniquePatientCode(
  fullName: string,
  year = new Date().getFullYear(),
  existingCodes: Set<string> = new Set()
): Promise<string> {
  const initials = extractInitials(fullName);
  let seq = await nextPatientConsecutiveForYear(year);
  let candidate = `${initials}-${String(seq).padStart(3, '0')}-${year}`;
  while (existingCodes.has(candidate)) {
    seq = await nextPatientConsecutiveForYear(year);
    candidate = `${initials}-${String(seq).padStart(3, '0')}-${year}`;
  }
  return candidate;
}

export interface BootstrapInput {
  adminUsername: string;
  adminDisplayName: string;
  adminPassword: string;
  doctorUsername: string;
  doctorDisplayName: string;
  doctorLicense: string;
  doctorSpecialty: string;
  doctorPassword: string;
  migrateDemoData: boolean;
  kdfParams?: typeof DEFAULT_ARGON2_PARAMS;
}

/**
 * Inicializa la plataforma con separación estricta de privilegios:
 * - Admin: sin claves criptográficas clínicas.
 * - Doctor: par RSA-OAEP + ECDSA P-256 + código de recuperación controlado.
 */
export async function bootstrapPlatform(input: BootstrapInput): Promise<{
  admin: UserAccount;
  doctor: UserAccount;
  doctorRecoveryCode: string;
}> {
  const db = await getSecureDb();
  const existing = (await db.getAll('users')) as UserAccount[];
  if (existing.length > 0) {
    throw new Error('La plataforma ya fue inicializada.');
  }

  const params = input.kdfParams || DEFAULT_ARGON2_PARAMS;
  const now = new Date().toISOString();

  // 1. Crear Administrador (SIN claves clínicas)
  const adminSalt = bytesToBase64(randomBytes(16));
  const adminSecrets = await derivePasswordSecrets(input.adminPassword, adminSalt, params);
  adminSecrets.kekBytes.fill(0);

  const admin: UserAccount = {
    id: `usr-admin-${Date.now()}`,
    username: input.adminUsername.trim().toLowerCase(),
    role: 'admin',
    displayName: input.adminDisplayName.trim(),
    isActive: true,
    kdfSalt: adminSalt,
    kdfParams: params,
    passwordVerifier: adminSecrets.authVerifier,
    failedAttempts: 0,
    createdAt: now,
    updatedAt: now,
  };

  // 2. Crear Primer Doctor con claves asimétricas protegidas
  const { doctor, recoveryCode } = await createDoctorAccountRecord(
    {
      username: input.doctorUsername,
      displayName: input.doctorDisplayName,
      professionalLicense: input.doctorLicense,
      specialty: input.doctorSpecialty,
      password: input.doctorPassword,
    },
    params
  );

  // 3. Registrar y autorizar dispositivo actual
  const deviceId = getOrCreateLocalDeviceId();
  const device: DeviceRegistration = {
    deviceId,
    label: detectDeviceLabel(),
    userAgentSummary: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 90) : 'Vitest',
    authorized: true,
    registeredAt: now,
    lastSeenAt: now,
    authorizedBy: admin.username,
  };

  const tx = db.transaction(['users', 'devices', 'library'], 'readwrite');
  await tx.objectStore('users').put(admin);
  await tx.objectStore('users').put(doctor);
  await tx.objectStore('devices').put(device);
  for (const lib of SEED_LIBRARY) {
    await tx.objectStore('library').put(lib);
  }
  await tx.done;

  await getSecuritySettings();

  // 4. Migrar datos demo / previos cifrándolos con DEKs independientes por paciente
  if (input.migrateDemoData) {
    await migrateDemoOrLegacyPatientsToDoctor(doctor, input.doctorPassword);
  }

  await appendAuditLog({
    actorId: admin.id,
    actorRole: 'admin',
    actorUsername: admin.username,
    action: 'BOOTSTRAP_INIT',
    deviceId,
    outcome: 'ok',
    detail: 'Inicialización de seguridad y cuentas base',
  });

  return { admin, doctor, doctorRecoveryCode: recoveryCode };
}

export async function createDoctorAccountRecord(
  input: {
    username: string;
    displayName: string;
    professionalLicense: string;
    specialty: string;
    institution?: string;
    password: string;
  },
  params = DEFAULT_ARGON2_PARAMS
): Promise<{ doctor: UserAccount; recoveryCode: string }> {
  const now = new Date().toISOString();
  const salt = bytesToBase64(randomBytes(16));
  const { authVerifier, kekBytes } = await derivePasswordSecrets(input.password, salt, params);
  const kekKey = await importAesGcmKey(kekBytes);

  const pair = await generateDoctorAsymmetricKeys();
  const encPriv = await encryptBytesAesGcm(kekKey, pair.encryptionPrivateKeyPkcs8, 'doctor-enc-key');
  const signPriv = await encryptBytesAesGcm(kekKey, pair.signingPrivateKeyPkcs8, 'doctor-sign-key');

  const recoveryCode = generateRecoveryCode();
  const normalizedUsername = input.username.trim().toLowerCase();
  const recKekBytes = await deriveRecoveryKek(recoveryCode, normalizedUsername);
  const recKekKey = await importAesGcmKey(recKekBytes);
  const recEncPriv = await encryptBytesAesGcm(recKekKey, pair.encryptionPrivateKeyPkcs8, 'doctor-enc-recovery');
  const recSignPriv = await encryptBytesAesGcm(recKekKey, pair.signingPrivateKeyPkcs8, 'doctor-sign-recovery');

  pair.encryptionPrivateKeyPkcs8.fill(0);
  pair.signingPrivateKeyPkcs8.fill(0);
  kekBytes.fill(0);
  recKekBytes.fill(0);

  const doctor: UserAccount = {
    id: `usr-doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    username: input.username.trim().toLowerCase(),
    role: 'doctor',
    displayName: input.displayName.trim(),
    isActive: true,
    kdfSalt: salt,
    kdfParams: params,
    passwordVerifier: authVerifier,
    failedAttempts: 0,
    createdAt: now,
    updatedAt: now,
    doctorProfile: {
      professionalLicense: input.professionalLicense.trim(),
      specialty: input.specialty.trim(),
      institution: input.institution?.trim(),
      keys: {
        encryptionPublicKey: pair.encryptionPublicKeyBase64,
        encryptedEncryptionPrivateKey: encPriv,
        signingPublicKey: pair.signingPublicKeyBase64,
        encryptedSigningPrivateKey: signPriv,
        recoveryWrappedEncryptionPrivateKey: recEncPriv,
        recoveryWrappedSigningPrivateKey: recSignPriv,
        keyVersion: 1,
        rotatedAt: now,
      },
    },
  };

  return { doctor, recoveryCode };
}

async function migrateDemoOrLegacyPatientsToDoctor(doctor: UserAccount, _doctorPassword: string): Promise<void> {
  const db = await getSecureDb();
  let patientsToMigrate = SEED_PATIENTS.map((p) => ({
    ...p,
    ownerDoctorId: doctor.id,
    authorizedDoctorIds: [doctor.id],
    customFields: [],
  })) as Patient[];
  let recordsToMigrate: ClinicalRecord[] = SEED_RECORDS;
  let sessionsToMigrate: SessionRecord[] = SEED_SESSIONS;
  let notesToMigrate: ProfessionalNote[] = SEED_NOTES;
  let toolsToMigrate: ToolApplicationRecord[] = SEED_TOOL_APPLICATIONS;

  // Intentar leer DB v1 si existiera para no perder datos previos
  try {
    const legacy = await openDB(LEGACY_DB_NAME, 1);
    if (legacy.objectStoreNames.contains('patients')) {
      const lp = (await legacy.getAll('patients')) as Array<Partial<Patient>>;
      if (lp.length > 0) {
        patientsToMigrate = lp.map((p: Partial<Patient>) => ({
          ...(p as Patient),
          ownerDoctorId: doctor.id,
          authorizedDoctorIds: [doctor.id],
          customFields: p.customFields || [],
        }));
        recordsToMigrate = (await legacy.getAll('records')) as ClinicalRecord[];
        sessionsToMigrate = (await legacy.getAll('sessions')) as SessionRecord[];
        notesToMigrate = (await legacy.getAll('notes')) as ProfessionalNote[];
        toolsToMigrate = (await legacy.getAll('toolApplications')) as ToolApplicationRecord[];
      }
    }
    legacy.close();
  } catch {
    // Usar SEED_* por defecto
  }

  const year = 2026;
  const usedCodes = new Set<string>();
  const docPub = doctor.doctorProfile!.keys.encryptionPublicKey;

  for (const p of patientsToMigrate) {
    const code = await generateUniquePatientCode(p.fullName, year, usedCodes);
    usedCodes.add(code);
    const patientWithCode: Patient = { ...p, code };

    const dek = await generateRecordDek();
    const wrappedDek = await wrapDekWithDoctorPublicKey(dek, docPub);

    const grant: PatientKeyGrant = {
      id: `${patientWithCode.id}:${doctor.id}`,
      patientId: patientWithCode.id,
      doctorId: doctor.id,
      wrappedDek,
      grantedAt: new Date().toISOString(),
      grantedByDoctorId: doctor.id,
    };
    await db.put('patientGrants', grant);

    const patEnv = await encryptJsonAesGcm(dek, patientWithCode, patientWithCode.id);
    await db.put('patientsEnc', {
      id: patientWithCode.id,
      year,
      ownerDoctorId: doctor.id,
      updatedAt: patientWithCode.updatedAt,
      envelope: patEnv,
    });

    const rec = recordsToMigrate.find((r) => r.patientId === p.id);
    if (rec) {
      await db.put('recordsEnc', {
        id: p.id,
        patientId: p.id,
        updatedAt: rec.updatedAt,
        envelope: await encryptJsonAesGcm(dek, rec, p.id),
      });
    }

    for (const s of sessionsToMigrate.filter((x) => x.patientId === p.id)) {
      await db.put('sessionsEnc', {
        id: s.id,
        patientId: p.id,
        updatedAt: s.updatedAt,
        envelope: await encryptJsonAesGcm(dek, { ...s, doctorId: doctor.id }, p.id),
      });
    }

    for (const n of notesToMigrate.filter((x) => x.patientId === p.id)) {
      await db.put('notesEnc', {
        id: n.id,
        patientId: p.id,
        updatedAt: n.updatedAt,
        envelope: await encryptJsonAesGcm(dek, { ...n, doctorId: doctor.id }, p.id),
      });
    }

    for (const t of toolsToMigrate.filter((x) => x.patientId === p.id)) {
      await db.put('toolAppsEnc', {
        id: t.id,
        patientId: p.id,
        updatedAt: t.appliedAt,
        envelope: await encryptJsonAesGcm(dek, t, p.id),
      });
    }
  }

  await cleanupLegacyPlaintextDb();
}

export async function authenticateUser(
  username: string,
  password: string,
  overrideDeviceId?: string
): Promise<UnlockedSession> {
  const db = await getSecureDb();
  const settings = await getSecuritySettings();
  const deviceId = overrideDeviceId || getOrCreateLocalDeviceId();
  const normalized = username.trim().toLowerCase();

  // 1. Verificar dispositivo
  let device = (await db.get('devices', deviceId)) as DeviceRegistration | undefined;
  const now = new Date().toISOString();
  if (!device) {
    device = {
      deviceId,
      label: detectDeviceLabel(),
      userAgentSummary: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 90) : 'Unknown',
      authorized: !settings.requireDeviceAuthorization,
      registeredAt: now,
      lastSeenAt: now,
    };
    await db.put('devices', device);
    await appendAuditLog({
      actorId: 'system',
      actorRole: 'system',
      actorUsername: normalized,
      action: 'DEVICE_REGISTER',
      targetRef: deviceId,
      deviceId,
      outcome: device.authorized ? 'ok' : 'denied',
      detail: 'Dispositivo nuevo detectado',
    });
  }

  if (settings.requireDeviceAuthorization && !device.authorized) {
    await appendAuditLog({
      actorId: 'system',
      actorRole: 'system',
      actorUsername: normalized,
      action: 'LOGIN_FAILED',
      targetRef: deviceId,
      deviceId,
      outcome: 'denied',
      detail: 'Dispositivo no autorizado o revocado',
    });
    throw new Error('Este dispositivo no está autorizado o fue revocado por el administrador.');
  }

  // 2. Buscar usuario
  const user = (await db.getFromIndex('users', 'by-username', normalized)) as UserAccount | undefined;
  if (!user) {
    await appendAuditLog({
      actorId: 'unknown',
      actorRole: 'system',
      actorUsername: normalized,
      action: 'LOGIN_FAILED',
      deviceId,
      outcome: 'denied',
      detail: 'Usuario inexistente',
    });
    throw new Error('Credenciales inválidas.');
  }

  if (!user.isActive) {
    await appendAuditLog({
      actorId: user.id,
      actorRole: user.role,
      actorUsername: user.username,
      action: 'LOGIN_FAILED',
      deviceId,
      outcome: 'denied',
      detail: 'Cuenta desactivada',
    });
    throw new Error('La cuenta se encuentra desactivada.');
  }

  if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
    const secs = Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 1000);
    throw new Error(`Cuenta bloqueada temporalmente por intentos fallidos. Espera ${secs}s.`);
  }

  // 3. Verificar contraseña con Argon2id
  const { authVerifier, kekBytes } = await derivePasswordSecrets(password, user.kdfSalt, user.kdfParams);
  if (authVerifier !== user.passwordVerifier) {
    kekBytes.fill(0);
    const nextFailed = (user.failedAttempts || 0) + 1;
    const lockedUntil =
      nextFailed >= settings.maxFailedLoginAttempts
        ? new Date(Date.now() + settings.lockoutDurationSeconds * 1000).toISOString()
        : undefined;
    await db.put('users', {
      ...user,
      failedAttempts: nextFailed,
      lockedUntil,
      updatedAt: now,
    });
    await appendAuditLog({
      actorId: user.id,
      actorRole: user.role,
      actorUsername: user.username,
      action: 'LOGIN_FAILED',
      deviceId,
      outcome: 'denied',
      detail: lockedUntil ? 'Bloqueo temporal activado' : `Intento fallido #${nextFailed}`,
    });
    throw new Error(
      lockedUntil
        ? `Demasiados intentos fallidos. Cuenta bloqueada por ${settings.lockoutDurationSeconds} segundos.`
        : 'Credenciales inválidas.'
    );
  }

  // 4. Éxito: limpiar intentos fallidos y actualizar dispositivo
  await db.put('users', { ...user, failedAttempts: 0, lockedUntil: undefined, updatedAt: now });
  await db.put('devices', { ...device, lastSeenAt: now });

  const session: UnlockedSession = {
    user: { ...user, failedAttempts: 0, lockedUntil: undefined },
    deviceId,
    patientDeks: new Map(),
  };

  // 5. Si es doctor, descifrar sus claves privadas en memoria (Admin NO tiene claves)
  if (user.role === 'doctor' && user.doctorProfile) {
    const kekKey = await importAesGcmKey(kekBytes);
    const encPrivBytes = await decryptBytesAesGcm(
      kekKey,
      user.doctorProfile.keys.encryptedEncryptionPrivateKey,
      'doctor-enc-key'
    );
    const signPrivBytes = await decryptBytesAesGcm(
      kekKey,
      user.doctorProfile.keys.encryptedSigningPrivateKey,
      'doctor-sign-key'
    );
    session.doctorEncryptionPrivateKey = await importDoctorEncryptionPrivateKey(encPrivBytes);
    session.doctorSigningPrivateKey = await importDoctorSigningPrivateKey(signPrivBytes);
    encPrivBytes.fill(0);
    signPrivBytes.fill(0);

    // Pre-cargar DEKs autorizados para este doctor
    const grants = (await db.getAllFromIndex('patientGrants', 'by-doctor', user.id)) as PatientKeyGrant[];
    for (const g of grants) {
      const dek = await unwrapDekWithDoctorPrivateKey(g.wrappedDek, session.doctorEncryptionPrivateKey);
      session.patientDeks.set(g.patientId, dek);
    }
  }
  kekBytes.fill(0);

  await appendAuditLog({
    actorId: user.id,
    actorRole: user.role,
    actorUsername: user.username,
    action: 'LOGIN_SUCCESS',
    deviceId,
    outcome: 'ok',
  });

  return session;
}

export async function rotateUserPassword(
  user: UserAccount,
  currentPassword: string,
  newPassword: string
): Promise<UserAccount> {
  const db = await getSecureDb();
  const oldSecrets = await derivePasswordSecrets(currentPassword, user.kdfSalt, user.kdfParams);
  if (oldSecrets.authVerifier !== user.passwordVerifier) {
    oldSecrets.kekBytes.fill(0);
    throw new Error('La contraseña actual es incorrecta.');
  }

  const newSalt = bytesToBase64(randomBytes(16));
  const newSecrets = await derivePasswordSecrets(newPassword, newSalt, user.kdfParams);
  const now = new Date().toISOString();

  let updatedDoctorProfile = user.doctorProfile;
  if (user.role === 'doctor' && user.doctorProfile) {
    const oldKek = await importAesGcmKey(oldSecrets.kekBytes);
    const newKek = await importAesGcmKey(newSecrets.kekBytes);

    const encPrivBytes = await decryptBytesAesGcm(
      oldKek,
      user.doctorProfile.keys.encryptedEncryptionPrivateKey,
      'doctor-enc-key'
    );
    const signPrivBytes = await decryptBytesAesGcm(
      oldKek,
      user.doctorProfile.keys.encryptedSigningPrivateKey,
      'doctor-sign-key'
    );

    const reEncPriv = await encryptBytesAesGcm(newKek, encPrivBytes, 'doctor-enc-key');
    const reSignPriv = await encryptBytesAesGcm(newKek, signPrivBytes, 'doctor-sign-key');
    encPrivBytes.fill(0);
    signPrivBytes.fill(0);

    updatedDoctorProfile = {
      ...user.doctorProfile,
      keys: {
        ...user.doctorProfile.keys,
        encryptedEncryptionPrivateKey: reEncPriv,
        encryptedSigningPrivateKey: reSignPriv,
        keyVersion: user.doctorProfile.keys.keyVersion + 1,
        rotatedAt: now,
      },
    };
  }

  oldSecrets.kekBytes.fill(0);
  newSecrets.kekBytes.fill(0);

  const updated: UserAccount = {
    ...user,
    kdfSalt: newSalt,
    passwordVerifier: newSecrets.authVerifier,
    doctorProfile: updatedDoctorProfile,
    updatedAt: now,
  };
  await db.put('users', updated);

  await appendAuditLog({
    actorId: user.id,
    actorRole: user.role,
    actorUsername: user.username,
    action: 'PASSWORD_ROTATE',
    deviceId: getOrCreateLocalDeviceId(),
    outcome: 'ok',
  });

  return updated;
}

/**
 * Procedimiento controlado de recuperación de claves del doctor usando su código de recuperación
 * (sin puerta trasera del administrador).
 */
export async function recoverDoctorAccountWithCode(
  username: string,
  recoveryCode: string,
  newPassword: string
): Promise<UserAccount> {
  const db = await getSecureDb();
  const user = (await db.getFromIndex('users', 'by-username', username.trim().toLowerCase())) as
    | UserAccount
    | undefined;
  if (!user || user.role !== 'doctor' || !user.doctorProfile) {
    throw new Error('Cuenta de doctor no encontrada.');
  }
  const { recoveryWrappedEncryptionPrivateKey, recoveryWrappedSigningPrivateKey } = user.doctorProfile.keys;
  if (!recoveryWrappedEncryptionPrivateKey || !recoveryWrappedSigningPrivateKey) {
    throw new Error('Esta cuenta no dispone de material de recuperación.');
  }

  const recKekBytes = await deriveRecoveryKek(recoveryCode, user.username);
  const recKek = await importAesGcmKey(recKekBytes);
  let encPrivBytes: Uint8Array;
  let signPrivBytes: Uint8Array;
  try {
    encPrivBytes = await decryptBytesAesGcm(recKek, recoveryWrappedEncryptionPrivateKey, 'doctor-enc-recovery');
    signPrivBytes = await decryptBytesAesGcm(recKek, recoveryWrappedSigningPrivateKey, 'doctor-sign-recovery');
  } catch {
    recKekBytes.fill(0);
    throw new Error('Código de recuperación inválido.');
  }
  recKekBytes.fill(0);

  const newSalt = bytesToBase64(randomBytes(16));
  const newSecrets = await derivePasswordSecrets(newPassword, newSalt, user.kdfParams);
  const newKek = await importAesGcmKey(newSecrets.kekBytes);

  const reEncPriv = await encryptBytesAesGcm(newKek, encPrivBytes, 'doctor-enc-key');
  const reSignPriv = await encryptBytesAesGcm(newKek, signPrivBytes, 'doctor-sign-key');

  const recKekBytesNew = await deriveRecoveryKek(recoveryCode, user.username);
  const recKekNew = await importAesGcmKey(recKekBytesNew);
  const reRecEnc = await encryptBytesAesGcm(recKekNew, encPrivBytes, 'doctor-enc-recovery');
  const reRecSign = await encryptBytesAesGcm(recKekNew, signPrivBytes, 'doctor-sign-recovery');

  encPrivBytes.fill(0);
  signPrivBytes.fill(0);
  newSecrets.kekBytes.fill(0);
  recKekBytesNew.fill(0);

  const now = new Date().toISOString();
  const updated: UserAccount = {
    ...user,
    kdfSalt: newSalt,
    passwordVerifier: newSecrets.authVerifier,
    failedAttempts: 0,
    lockedUntil: undefined,
    updatedAt: now,
    doctorProfile: {
      ...user.doctorProfile,
      keys: {
        ...user.doctorProfile.keys,
        encryptedEncryptionPrivateKey: reEncPriv,
        encryptedSigningPrivateKey: reSignPriv,
        recoveryWrappedEncryptionPrivateKey: reRecEnc,
        recoveryWrappedSigningPrivateKey: reRecSign,
        keyVersion: user.doctorProfile.keys.keyVersion + 1,
        rotatedAt: now,
      },
    },
  };
  await db.put('users', updated);

  await appendAuditLog({
    actorId: user.id,
    actorRole: 'doctor',
    actorUsername: user.username,
    action: 'KEY_RECOVERY',
    deviceId: getOrCreateLocalDeviceId(),
    outcome: 'ok',
  });

  return updated;
}
