import { argon2id } from 'hash-wasm';
import { EncryptedEnvelope } from '../../domain/types';

function getSubtle(): SubtleCrypto {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    return globalThis.crypto.subtle;
  }
  throw new Error('Web Crypto API no está disponible en este entorno.');
}

export function randomBytes(length: number): Uint8Array {
  const buf = new Uint8Array(length);
  globalThis.crypto.getRandomValues(buf);
  return buf;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const DEFAULT_ARGON2_PARAMS = {
  memorySize: 65536, // 64 MiB
  iterations: 3,
  parallelism: 1,
};

/**
 * Deriva un secreto maestro de 32 bytes mediante Argon2id (resistente a fuerza bruta/GPU).
 * Separa por dominio el verificador de autenticación y la KEK (Key Encryption Key).
 */
export async function derivePasswordSecrets(
  password: string,
  saltBase64: string,
  params = DEFAULT_ARGON2_PARAMS
): Promise<{ authVerifier: string; kekBytes: Uint8Array }> {
  const salt = base64ToBytes(saltBase64);
  const masterSecret = await argon2id({
    password,
    salt,
    parallelism: params.parallelism,
    iterations: params.iterations,
    memorySize: params.memorySize,
    hashLength: 32,
    outputType: 'binary',
  });

  const subtle = getSubtle();
  const enc = new TextEncoder();

  const authInput = new Uint8Array([...enc.encode('k4-auth-v1:'), ...masterSecret]);
  const authDigest = new Uint8Array(await subtle.digest('SHA-256', authInput));

  const kekInput = new Uint8Array([...enc.encode('k4-kek-v1:'), ...masterSecret]);
  const kekBytes = new Uint8Array(await subtle.digest('SHA-256', kekInput));

  // Limpiar secreto maestro intermedio de la vista inmediata
  masterSecret.fill(0);

  return {
    authVerifier: bytesToBase64(authDigest),
    kekBytes,
  };
}

export async function computeSha256Hex(input: string | Uint8Array): Promise<string> {
  const subtle = getSubtle();
  const data = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const digest = await subtle.digest('SHA-256', data as BufferSource);
  return bytesToHex(new Uint8Array(digest));
}

export async function importAesGcmKey(rawKeyBytes: Uint8Array): Promise<CryptoKey> {
  return getSubtle().importKey(
    'raw',
    rawKeyBytes as BufferSource,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

export async function generateRecordDek(): Promise<CryptoKey> {
  return getSubtle().generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

export async function exportAesKeyBytes(key: CryptoKey): Promise<Uint8Array> {
  const buf = await getSubtle().exportKey('raw', key);
  return new Uint8Array(buf);
}

export async function encryptBytesAesGcm(
  key: CryptoKey,
  plainBytes: Uint8Array,
  aad?: string
): Promise<EncryptedEnvelope> {
  const iv = randomBytes(12);
  const additionalData = aad ? new TextEncoder().encode(aad) : undefined;
  const encrypted = await getSubtle().encrypt(
    {
      name: 'AES-GCM',
      iv: iv as BufferSource,
      ...(additionalData ? { additionalData: additionalData as BufferSource } : {}),
    },
    key,
    plainBytes as BufferSource
  );
  return {
    v: 1,
    alg: 'AES-256-GCM',
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
    ...(aad ? { aad } : {}),
  };
}

export async function decryptBytesAesGcm(
  key: CryptoKey,
  envelope: EncryptedEnvelope,
  expectedAad?: string
): Promise<Uint8Array> {
  const iv = base64ToBytes(envelope.iv);
  const ct = base64ToBytes(envelope.ciphertext);
  const aadStr = expectedAad ?? envelope.aad;
  const additionalData = aadStr ? new TextEncoder().encode(aadStr) : undefined;
  const plain = await getSubtle().decrypt(
    {
      name: 'AES-GCM',
      iv: iv as BufferSource,
      ...(additionalData ? { additionalData: additionalData as BufferSource } : {}),
    },
    key,
    ct as BufferSource
  );
  return new Uint8Array(plain);
}

export async function encryptJsonAesGcm<T>(
  key: CryptoKey,
  payload: T,
  aad?: string
): Promise<EncryptedEnvelope> {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  return encryptBytesAesGcm(key, bytes, aad);
}

export async function decryptJsonAesGcm<T>(
  key: CryptoKey,
  envelope: EncryptedEnvelope,
  expectedAad?: string
): Promise<T> {
  const bytes = await decryptBytesAesGcm(key, envelope, expectedAad);
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

/**
 * Genera el par asimétrico de cifrado (RSA-OAEP 2048 SHA-256) y
 * el par asimétrico de firma documental (ECDSA P-256 SHA-256) para un doctor.
 */
export async function generateDoctorAsymmetricKeys(): Promise<{
  encryptionPublicKeyBase64: string;
  encryptionPrivateKeyPkcs8: Uint8Array;
  signingPublicKeyBase64: string;
  signingPrivateKeyPkcs8: Uint8Array;
}> {
  const subtle = getSubtle();
  const encPair = await subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['encrypt', 'decrypt']
  );

  const signPair = await subtle.generateKey(
    {
      name: 'ECDSA',
      namedCurve: 'P-256',
    },
    true,
    ['sign', 'verify']
  );

  const encPub = new Uint8Array(await subtle.exportKey('spki', encPair.publicKey));
  const encPriv = new Uint8Array(await subtle.exportKey('pkcs8', encPair.privateKey));
  const signPub = new Uint8Array(await subtle.exportKey('spki', signPair.publicKey));
  const signPriv = new Uint8Array(await subtle.exportKey('pkcs8', signPair.privateKey));

  return {
    encryptionPublicKeyBase64: bytesToBase64(encPub),
    encryptionPrivateKeyPkcs8: encPriv,
    signingPublicKeyBase64: bytesToBase64(signPub),
    signingPrivateKeyPkcs8: signPriv,
  };
}

export async function importDoctorEncryptionPublicKey(spkiBase64: string): Promise<CryptoKey> {
  return getSubtle().importKey(
    'spki',
    base64ToBytes(spkiBase64) as BufferSource,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    true,
    ['encrypt']
  );
}

export async function importDoctorEncryptionPrivateKey(pkcs8Bytes: Uint8Array): Promise<CryptoKey> {
  return getSubtle().importKey(
    'pkcs8',
    pkcs8Bytes as BufferSource,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['decrypt']
  );
}

export async function importDoctorSigningPublicKey(spkiBase64: string): Promise<CryptoKey> {
  return getSubtle().importKey(
    'spki',
    base64ToBytes(spkiBase64) as BufferSource,
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['verify']
  );
}

export async function importDoctorSigningPrivateKey(pkcs8Bytes: Uint8Array): Promise<CryptoKey> {
  return getSubtle().importKey(
    'pkcs8',
    pkcs8Bytes as BufferSource,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
}

export async function wrapDekWithDoctorPublicKey(
  dek: CryptoKey,
  doctorEncryptionPublicKeyBase64: string
): Promise<string> {
  const rawDek = await exportAesKeyBytes(dek);
  const pubKey = await importDoctorEncryptionPublicKey(doctorEncryptionPublicKeyBase64);
  const wrapped = await getSubtle().encrypt({ name: 'RSA-OAEP' }, pubKey, rawDek as BufferSource);
  rawDek.fill(0);
  return bytesToBase64(new Uint8Array(wrapped));
}

export async function unwrapDekWithDoctorPrivateKey(
  wrappedDekBase64: string,
  doctorEncryptionPrivateKey: CryptoKey
): Promise<CryptoKey> {
  const wrappedBytes = base64ToBytes(wrappedDekBase64);
  const rawDek = new Uint8Array(
    await getSubtle().decrypt({ name: 'RSA-OAEP' }, doctorEncryptionPrivateKey, wrappedBytes as BufferSource)
  );
  const dek = await importAesGcmKey(rawDek);
  rawDek.fill(0);
  return dek;
}

export function generateRecoveryCode(): string {
  const bytes = randomBytes(18);
  const hex = bytesToHex(bytes).toUpperCase();
  return `K4REC-${hex.slice(0, 6)}-${hex.slice(6, 12)}-${hex.slice(12, 18)}-${hex.slice(18, 24)}-${hex.slice(24, 30)}-${hex.slice(30, 36)}`;
}

export async function deriveRecoveryKek(recoveryCode: string, saltBase64: string): Promise<Uint8Array> {
  const input = new TextEncoder().encode(`k4-recovery:${recoveryCode.trim()}:${saltBase64}`);
  const digest = await getSubtle().digest('SHA-256', input);
  return new Uint8Array(digest);
}

export function buildCanonicalDocumentPayload(doc: {
  id: string;
  version: number;
  patientCode: string;
  doctorId: string;
  doctorLicense: string;
  type: string;
  title: string;
  content: string;
  issuedDate: string;
}): string {
  return JSON.stringify({
    id: doc.id,
    version: doc.version,
    patientCode: doc.patientCode,
    doctorId: doc.doctorId,
    doctorLicense: doc.doctorLicense,
    type: doc.type,
    title: doc.title,
    content: doc.content,
    issuedDate: doc.issuedDate,
  });
}

export async function signCanonicalDocument(
  canonicalPayload: string,
  signingPrivateKey: CryptoKey
): Promise<{ contentSha256Hex: string; ecdsaSignatureBase64: string }> {
  const contentSha256Hex = await computeSha256Hex(canonicalPayload);
  const sigBuf = await getSubtle().sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    signingPrivateKey,
    new TextEncoder().encode(contentSha256Hex)
  );
  return {
    contentSha256Hex,
    ecdsaSignatureBase64: bytesToBase64(new Uint8Array(sigBuf)),
  };
}

export async function verifyCanonicalDocumentSignature(
  canonicalPayload: string,
  expectedSha256Hex: string,
  ecdsaSignatureBase64: string,
  signingPublicKeyBase64: string
): Promise<{ valid: boolean; reason?: string }> {
  const actualHash = await computeSha256Hex(canonicalPayload);
  if (actualHash !== expectedSha256Hex) {
    return { valid: false, reason: 'El contenido del documento fue modificado después de la firma.' };
  }
  const pubKey = await importDoctorSigningPublicKey(signingPublicKeyBase64);
  const ok = await getSubtle().verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    pubKey,
    base64ToBytes(ecdsaSignatureBase64) as BufferSource,
    new TextEncoder().encode(actualHash)
  );
  return ok
    ? { valid: true }
    : { valid: false, reason: 'La firma criptográfica ECDSA no corresponde con la clave pública del firmante.' };
}
