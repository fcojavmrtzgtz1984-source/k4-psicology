# Documentación Técnica y Evaluación de Amenazas — K4 Psychology

## 1. Arquitectura General
K4 Psychology es una plataforma clínica **local-first** (React 18 + TypeScript + Vite + PWA) diseñada para operar sin conexión y sin servicios externos de pago. Toda la información clínica se cifra en el navegador mediante **Web Crypto API** y **Argon2id (WASM)** antes de persistirse en **IndexedDB** (`k4-psychology-secure-db`).

## 2. Modelo de Usuarios y Separación Estricta de Privilegios
* **Administrador del Sistema (`admin`):**
  * Gestiona doctores, dispositivos autorizados, parámetros de seguridad y registros técnicos de auditoría.
  * **No posee claves criptográficas clínicas.** Incluso si el administrador inspecciona IndexedDB o la consola, los expedientes, nombres de pacientes, códigos `FJMG-001-2026`, notas, sesiones y documentos permanecen cifrados con `AES-256-GCM`.
* **Doctor (`doctor`):**
  * Cuenta individual con cédula profesional, firma gráfica y par de claves asimétricas propias.
  * Solo accede a expedientes para los que posee un `PatientKeyGrant` válido (propios o co-autorizados explícitamente).

## 3. Modelo Criptográfico y Gestión de Claves
* **Derivación de contraseñas:** `Argon2id` (`hash-wasm`, 64 MiB, 3 iteraciones, paralelismo 1, sal aleatoria de 16 bytes por usuario). Se derivan dos llaves por separación de dominio (`SHA-256`): `authVerifier` (almacenado para login) y `KEK` (usada solo en RAM para descifrar claves privadas). Nunca se almacenan contraseñas en texto plano.
* **Claves del doctor:**
  * `RSA-OAEP (2048 bits, SHA-256)` para envolver/desenvolver llaves de expediente (`DEK`).
  * `ECDSA (P-256, SHA-256)` para firma criptográfica de documentos clínicos.
  * Ambas claves privadas (`PKCS8`) se almacenan cifradas con `AES-256-GCM` usando la `KEK` del doctor.
* **Cifrado por expediente (`DEK` independiente):** Cada paciente/expediente genera una llave aleatoria `AES-256-GCM` de 256 bits independiente de su código `FJMG-001-2026`. Las llaves se envuelven individualmente con la clave pública `RSA-OAEP` de cada doctor autorizado.
* **Rotación y recuperación controlada:** El doctor puede rotar su contraseña (re-cifrando sus claves privadas con una nueva `KEK`). Existe un código único de recuperación (`K4REC-...`) entregado al doctor al crearse la cuenta, sin puerta trasera para el administrador.

## 4. Almacenamiento Local (IndexedDB)
Separación en stores independientes dentro de `k4-psychology-secure-db`:
* `users`, `devices`, `settings`, `auditLogs`, `library` (no contienen datos clínicos).
* `patientGrants` (DEKs envueltas con RSA-OAEP).
* `patientsEnc`, `recordsEnc`, `sessionsEnc`, `draftsEnc`, `notesEnc`, `documentsEnc`, `formalDocsEnc`, `toolAppsEnc` (todos cifrados con `AES-256-GCM` + `AAD` del `patientId`).
* Ningún dato clínico legible se guarda en `localStorage`, `sessionStorage`, `console.log` o cachés del Service Worker.

## 5. Firma Documental y Limitaciones Legales
* Los documentos formales (recetas, indicaciones, recomendaciones, informes, notas clínicas y personalizados) calculan una huella `SHA-256` sobre su contenido canónico y se firman con `ECDSA P-256`.
* La firma gráfica dibujada en canvas es un elemento visual complementario.
* **Limitación legal:** Esta firma criptográfica local garantiza integridad y autoría dentro de K4 Psychology, **pero no constituye una firma electrónica avanzada gubernamental (p. ej. e.firma / FIEL) ni sustituye requisitos regulatorios locales**.

## 6. Formato de Respaldos y Recuperación
* Exportación en `.zip` (`k4-encrypted-vault-v2`) con `backup-manifest.json` (metadatos técnicos + `payloadSha256Hex`) y `vault-encrypted.json` (bóvedas `AES-256-GCM` + `patientGrants`).
* Ningún archivo del respaldo contiene texto clínico legible.
* La interfaz `IBackupStorageProvider` deja preparada la integración futura de Google Drive.

---

## 7. Evaluación de Amenazas y Límites del Entorno Local
| Amenaza | Mitigación en K4 Psychology | Límite conocido |
| --- | --- | --- |
| Inspección directa de IndexedDB o robo de archivo `.zip` | Datos cifrados con `AES-256-GCM`; contraseñas con `Argon2id`. | Si la contraseña del doctor es débil, podría ser vulnerable a fuerza bruta offline. |
| Acceso de Administrador o Doctor no autorizado | Separación estricta de claves; el Admin carece de claves clínicas. | Un usuario con acceso físico al navegador **mientras la sesión del doctor está abierta** podría ver datos en pantalla/RAM. |
| Cierre accidental de pestaña durante consulta | Borrador auto-guardado cifrado en `draftsEnc` (nunca en texto plano). | Requiere volver a autenticarse para descifrar y recuperar el borrador. |
| Malware / keylogger / extensión maliciosa en el equipo | Bloqueo automático por inactividad y limpieza de llaves en RAM al cerrar sesión. | **El cifrado en navegador NO protege contra un sistema operativo comprometido, malware activo o modificaciones del código mientras hay sesión abierta.** |
| Evicción de almacenamiento móvil (Android/Pixel) | Solicitud de `navigator.storage.persist()` y respaldos cifrados `.zip`. | Si el usuario borra datos del navegador sin respaldo previo, los datos locales se pierden irreversiblemente. |
