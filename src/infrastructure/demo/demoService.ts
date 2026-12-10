import { deleteDB } from 'idb';
import { FormalClinicalDocument, UserRole } from '../../domain/types';
import { bytesToBase64, randomBytes } from '../crypto/cryptoService';
import {
  authenticateUser,
  bootstrapPlatform,
  getOrCreateLocalDeviceId,
  isSystemInitialized,
  UnlockedSession,
} from '../auth/authService';
import {
  listAuthorizedPatients,
  saveDoctorGraphicSignature,
  saveFormalClinicalDocument,
} from '../storage/clinicalVaultService';
import {
  DEMO_DB_NAME,
  resetSecureDbConnection,
  SECURE_DB_NAME,
  setActiveDbName,
} from '../storage/secureDb';

const DEMO_EPHEMERAL_KEY = 'k4_demo_ephemeral_pass_v1';
const DEMO_KDF_PARAMS = { memorySize: 4096, iterations: 1, parallelism: 1 };

const DEMO_GRAPHIC_SIGNATURE_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="72" viewBox="0 0 260 72" fill="none">
      <path d="M18 48 C34 18, 48 16, 46 46 C44 62, 66 22, 84 36 C96 46, 108 26, 128 38 C148 50, 178 28, 224 34" stroke="#51405F" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M24 56 L210 52" stroke="#B9A6D3" stroke-width="1.4" stroke-linecap="round"/>
    </svg>`
  );

let memoryDemoPass: string | null = null;

function getOrCreateDemoPassphrase(): string {
  if (typeof sessionStorage !== 'undefined') {
    let pass = sessionStorage.getItem(DEMO_EPHEMERAL_KEY);
    if (!pass) {
      pass = `Demo-${bytesToBase64(randomBytes(18))}`;
      sessionStorage.setItem(DEMO_EPHEMERAL_KEY, pass);
    }
    return pass;
  }
  if (!memoryDemoPass) {
    memoryDemoPass = `Demo-${bytesToBase64(randomBytes(18))}`;
  }
  return memoryDemoPass;
}

export async function enterDemoMode(role: UserRole = 'doctor'): Promise<UnlockedSession> {
  setActiveDbName(DEMO_DB_NAME);
  const deviceId = getOrCreateLocalDeviceId();
  let pass = getOrCreateDemoPassphrase();
  const initialized = await isSystemInitialized();

  if (!initialized) {
    await bootstrapPlatform({
      adminUsername: 'admin_demo',
      adminDisplayName: 'Administrador Demo',
      adminPassword: pass,
      doctorUsername: 'dra_demo',
      doctorDisplayName: 'Elena Vargas (Demo)',
      doctorLicense: 'DEMO-PSICOEXP-K4',
      doctorSpecialty: 'Pedagogía Psicoexpresiva · Enfoque Humanista',
      doctorPassword: pass,
      migrateDemoData: true,
      kdfParams: DEMO_KDF_PARAMS,
    });

    // Sembrar firma gráfica de ejemplo y un documento formal firmado para el primer expresante ficticio
    const docSession = await authenticateUser('dra_demo', pass, deviceId);
    await saveDoctorGraphicSignature(docSession, DEMO_GRAPHIC_SIGNATURE_SVG);
    const demoPatients = await listAuthorizedPatients(docSession);
    if (demoPatients[0]) {
      const p = demoPatients[0];
      const sampleDoc: FormalClinicalDocument = {
        id: 'fdoc-demo-001',
        patientId: p.id,
        doctorId: docSession.user.id,
        doctorName: docSession.user.displayName,
        doctorLicense: 'DEMO-PSICOEXP-K4',
        patientCode: p.code,
        patientName: p.fullName,
        type: 'recomendaciones',
        title: 'Orientaciones de cierre de jornada y respiración consciente (Ejemplo)',
        content:
          '1. Establecer un ritual breve de cierre al terminar la jornada laboral.\n2. Practicar 5 minutos de respiración consciente 4-2-6 antes de descansar.\n3. Anotar en tu bitácora expresiva los pensamientos que surjan para conversarlos en el próximo encuentro.',
        issuedDate: '2026-12-04',
        status: 'borrador',
        version: 1,
        versionHistory: [],
        createdAt: '2026-12-04T18:40:00Z',
        updatedAt: '2026-12-04T18:40:00Z',
      };
      await saveFormalClinicalDocument(docSession, sampleDoc, true);
    }
    if (role === 'doctor') {
      docSession.isDemo = true;
      return docSession;
    }
  }

  try {
    const username = role === 'admin' ? 'admin_demo' : 'dra_demo';
    const session = await authenticateUser(username, pass, deviceId);
    session.isDemo = true;
    return session;
  } catch {
    // Si la DB demo existía de una sesión previa con otro passphrase efímero, regenerar demo limpia
    await resetDemoDatabase();
    pass = getOrCreateDemoPassphrase();
    return enterDemoMode(role);
  }
}

export async function resetDemoDatabase(): Promise<void> {
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(DEMO_EPHEMERAL_KEY);
  }
  memoryDemoPass = null;
  resetSecureDbConnection();
  await deleteDB(DEMO_DB_NAME);
}

export function exitDemoToRealMode(): void {
  setActiveDbName(SECURE_DB_NAME);
}
