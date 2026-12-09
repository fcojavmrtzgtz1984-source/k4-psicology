import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CloudOff,
  Download,
  HardDrive,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { Patient } from '../domain/types';
import { UnlockedSession } from '../infrastructure/auth/authService';
import {
  exportEncryptedBackupZip,
  GoogleDriveBackupProviderStub,
  inspectEncryptedBackupZip,
  LocalFileBackupProvider,
  restoreEncryptedBackupZip,
} from '../infrastructure/backup/backupService';

interface BackupPageProps {
  session: UnlockedSession;
  patients: Patient[];
  onDataRestored: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const localProvider = new LocalFileBackupProvider();
const driveStub = new GoogleDriveBackupProviderStub();

export const BackupPage: React.FC<BackupPageProps> = ({
  session,
  patients,
  onDataRestored,
  onNotify,
}) => {
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [storageInfo, setStorageInfo] = useState<{
    persisted: boolean | null;
    usageMb: string | null;
  }>({ persisted: null, usageMb: null });

  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [inspectSummary, setInspectSummary] = useState<string | null>(null);
  const [inspectError, setInspectError] = useState<string | null>(null);

  useEffect(() => {
    async function checkStorage() {
      let persisted: boolean | null = null;
      let usageMb: string | null = null;
      if (navigator.storage?.persisted) {
        persisted = await navigator.storage.persisted().catch(() => null);
      }
      if (navigator.storage?.estimate) {
        const est = await navigator.storage.estimate().catch(() => null);
        if (est?.usage !== undefined) {
          usageMb = (est.usage / (1024 * 1024)).toFixed(2);
        }
      }
      setStorageInfo({ persisted, usageMb });
    }
    checkStorage();
  }, []);

  const handleExportFull = async () => {
    setBusy(true);
    try {
      const { blob, filename, manifest } = await exportEncryptedBackupZip(session);
      await localProvider.saveBackup(filename, blob);
      onNotify(`Respaldo cifrado descargado (${manifest.patientCount} expedientes · SHA-256 verificado).`);
    } finally {
      setBusy(false);
    }
  };

  const handleExportSingle = async () => {
    if (!selectedPatientId) {
      onNotify('Selecciona un paciente para exportar su expediente cifrado.');
      return;
    }
    setBusy(true);
    try {
      const { blob, filename } = await exportEncryptedBackupZip(session, selectedPatientId);
      await localProvider.saveBackup(filename, blob);
      onNotify('Respaldo individual cifrado descargado.');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setInspectError(null);
    setInspectSummary(null);
    setPendingFile(null);
    if (!file) return;

    try {
      const { manifest } = await inspectEncryptedBackupZip(file);
      setPendingFile(file);
      setInspectSummary(
        `Respaldo cifrado íntegro (${new Date(manifest.exportedAt).toLocaleString('es-MX')}): ${manifest.patientCount} expediente(s). SHA-256: ${manifest.payloadSha256Hex.slice(0, 16)}...`
      );
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Archivo de respaldo inválido.');
    }
    e.target.value = '';
  };

  const handleConfirmRestore = async () => {
    if (!pendingFile) return;
    setBusy(true);
    try {
      const res = await restoreEncryptedBackupZip(session, pendingFile);
      await onDataRestored();
      setPendingFile(null);
      setInspectSummary(null);
      onNotify(
        `Restauración cifrada completada: ${res.patientsRestored} expediente(s) y ${res.docsRestored} documento(s).`
      );
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Error al restaurar respaldo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="eyebrow">Portabilidad cifrada AES-256-GCM</span>
          <h1 className="page-header__title">Respaldos cifrados y restauración</h1>
          <p className="page-lead" style={{ marginTop: '4px' }}>
            Los archivos exportados no contienen datos clínicos legibles. Solo el doctor autorizado con sus credenciales y claves privadas puede descifrarlos al restaurar.
          </p>
        </div>
      </div>

      <div className="grid-2">
        <section className="card card--lavender-accent" style={{ display: 'grid', gap: '16px' }}>
          <div>
            <span className="eyebrow">Opción 01 · {localProvider.label}</span>
            <h2 className="font-serif" style={{ fontSize: '1.4rem', marginTop: '2px' }}>
              Exportar respaldo cifrado (.zip)
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              Incluye manifiesto de integridad SHA-256 y bóvedas cifradas AES-256-GCM con permisos RSA-OAEP.
            </p>
          </div>

          <button type="button" className="btn btn--primary" disabled={busy} onClick={handleExportFull}>
            <Download size={16} /> Exportar respaldo general cifrado
          </button>

          <div style={{ paddingTop: '14px', borderTop: '1px solid var(--border-subtle)', display: 'grid', gap: '10px' }}>
            <label className="field-label">O exportar un expediente específico</label>
            <select className="select" value={selectedPatientId} onChange={(e) => setSelectedPatientId(e.target.value)}>
              <option value="">Seleccionar paciente...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName} ({p.code})
                </option>
              ))}
            </select>
            <button type="button" className="btn btn--secondary" disabled={busy || !selectedPatientId} onClick={handleExportSingle}>
              <Download size={15} /> Exportar expediente cifrado
            </button>
          </div>
        </section>

        <section className="card card--rose-accent" style={{ display: 'grid', gap: '16px' }}>
          <div>
            <span className="eyebrow">Verificación SHA-256 previa</span>
            <h2 className="font-serif" style={{ fontSize: '1.4rem', marginTop: '2px' }}>
              Restaurar respaldo cifrado
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              Verifica la huella SHA-256 del paquete antes de sobrescribir información y valida tus permisos criptográficos.
            </p>
          </div>

          <label className="btn btn--secondary" style={{ cursor: 'pointer' }}>
            <Upload size={16} /> Seleccionar archivo .zip cifrado
            <input type="file" accept=".zip,application/zip" style={{ display: 'none' }} onChange={handleSelectImportFile} />
          </label>

          {inspectError && (
            <div className="card" style={{ background: 'var(--status-danger-bg)', color: 'var(--status-danger-text)', padding: '12px' }}>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', fontWeight: 600 }}>
                <AlertCircle size={16} /> {inspectError}
              </div>
            </div>
          )}

          {inspectSummary && (
            <div className="card" style={{ background: 'var(--bg-surface-subtle)', display: 'grid', gap: '10px' }}>
              <p style={{ fontSize: '0.88rem' }}>{inspectSummary}</p>
              <button type="button" className="btn btn--primary" disabled={busy} onClick={handleConfirmRestore}>
                Confirmar y restaurar localmente
              </button>
            </div>
          )}

          <div style={{ paddingTop: '12px', borderTop: '1px solid var(--border-subtle)', fontSize: '0.82rem', color: 'var(--text-muted)', display: 'grid', gap: '4px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <HardDrive size={14} /> Almacenamiento local utilizado:{' '}
              <strong>{storageInfo.usageMb ? `${storageInfo.usageMb} MB` : 'Disponible en IndexedDB'}</strong>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ShieldCheck size={14} /> Persistencia del navegador:{' '}
              <strong>{storageInfo.persisted ? 'Protegida (persistente)' : 'Estándar'}</strong>
            </div>
          </div>
        </section>
      </div>

      {/* Google Drive futuro */}
      <section className="card card--plum-accent" style={{ marginTop: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div style={{ maxWidth: '64ch' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CloudOff size={18} style={{ color: 'var(--accent-primary)' }} />
            <span className="eyebrow">{driveStub.label}</span>
          </div>
          <h2 className="font-serif" style={{ fontSize: '1.35rem', marginTop: '4px' }}>
            Subir a la nube (Google Drive en etapa posterior)
          </h2>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            La interfaz `IBackupStorageProvider` está lista para conectar Google Drive más adelante enviando únicamente paquetes cifrados.
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => onNotify('Servicio de nube aún no configurado. Google Drive se integrará en la siguiente etapa.')}
          >
            <CloudOff size={15} /> Subir a la nube
          </button>
          <span className="badge badge--rose">Estado: Servicio de nube aún no configurado</span>
        </div>
      </section>
    </div>
  );
};
