import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  HardDrive,
  Laptop,
  Shield,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  AuditLogEntry,
  DeviceRegistration,
  SecuritySettings,
  UserAccount,
} from '../domain/types';
import {
  createDoctorAccountRecord,
  UnlockedSession,
} from '../infrastructure/auth/authService';
import {
  appendAuditLog,
  getAllEncryptedPatients,
  getSecureDb,
  getSecuritySettings,
  listAuditLogs,
  listDevices,
  listUsers,
  saveSecuritySettings,
} from '../infrastructure/storage/secureDb';

interface AdminConsolePageProps {
  session: UnlockedSession;
  initialTab?: 'overview' | 'doctors' | 'devices' | 'security' | 'audit';
  onNotify: (msg: string) => void;
}

export const AdminConsolePage: React.FC<AdminConsolePageProps> = ({
  session,
  initialTab = 'overview',
  onNotify,
}) => {
  const [tab, setTab] = useState(initialTab);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [devices, setDevices] = useState<DeviceRegistration[]>([]);
  const [settings, setSettings] = useState<SecuritySettings | null>(null);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [encryptedPatientCount, setEncryptedPatientCount] = useState(0);
  const [storageUsageMb, setStorageUsageMb] = useState<string>('N/D');

  // Registro de nuevo doctor
  const [docModal, setDocModal] = useState(false);
  const [docForm, setDocForm] = useState({
    username: '',
    displayName: '',
    professionalLicense: '',
    specialty: 'Psicología Clínica',
    institution: '',
    password: '',
  });
  const [newRecoveryCode, setNewRecoveryCode] = useState<string | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadAdminData = async () => {
    const [u, d, s, a, encP] = await Promise.all([
      listUsers(),
      listDevices(),
      getSecuritySettings(),
      listAuditLogs(120),
      getAllEncryptedPatients(),
    ]);
    setUsers(u);
    setDevices(d);
    setSettings(s);
    setLogs(a);
    setEncryptedPatientCount(encP.length);
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate().catch(() => null);
      if (est?.usage !== undefined) setStorageUsageMb(`${(est.usage / (1024 * 1024)).toFixed(2)} MB`);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const doctors = users.filter((u) => u.role === 'doctor');

  const handleRegisterDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (docForm.password.length < 8) {
      onNotify('La contraseña del doctor debe tener al menos 8 caracteres.');
      return;
    }
    const db = await getSecureDb();
    const { doctor, recoveryCode } = await createDoctorAccountRecord(docForm);
    await db.put('users', doctor);
    await appendAuditLog({
      actorId: session.user.id,
      actorRole: 'admin',
      actorUsername: session.user.username,
      action: 'DOCTOR_REGISTER',
      targetRef: doctor.id,
      deviceId: session.deviceId,
      outcome: 'ok',
      detail: `Cuenta profesional creada: ${doctor.username}`,
    });
    setNewRecoveryCode(recoveryCode);
    setDocForm({
      username: '',
      displayName: '',
      professionalLicense: '',
      specialty: 'Psicología Clínica',
      institution: '',
      password: '',
    });
    await loadAdminData();
    onNotify('Doctor registrado con claves individuales.');
  };

  const handleToggleDoctorActive = async (doc: UserAccount) => {
    const db = await getSecureDb();
    const next = !doc.isActive;
    await db.put('users', { ...doc, isActive: next, updatedAt: new Date().toISOString() });
    await appendAuditLog({
      actorId: session.user.id,
      actorRole: 'admin',
      actorUsername: session.user.username,
      action: 'DOCTOR_STATUS_CHANGE',
      targetRef: doc.id,
      deviceId: session.deviceId,
      outcome: 'ok',
      detail: next ? 'Cuenta reactivada' : 'Cuenta desactivada',
    });
    await loadAdminData();
    onNotify(next ? 'Doctor reactivado.' : 'Doctor desactivado.');
  };

  const handleToggleDevice = async (dev: DeviceRegistration) => {
    const db = await getSecureDb();
    const nextAuth = !dev.authorized;
    const now = new Date().toISOString();
    await db.put('devices', {
      ...dev,
      authorized: nextAuth,
      revokedAt: nextAuth ? undefined : now,
      authorizedBy: nextAuth ? session.user.username : undefined,
    });
    await appendAuditLog({
      actorId: session.user.id,
      actorRole: 'admin',
      actorUsername: session.user.username,
      action: nextAuth ? 'DEVICE_AUTHORIZE' : 'DEVICE_REVOKE',
      targetRef: dev.deviceId,
      deviceId: session.deviceId,
      outcome: 'ok',
    });
    await loadAdminData();
    onNotify(nextAuth ? 'Dispositivo autorizado.' : 'Dispositivo revocado.');
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    await saveSecuritySettings(settings);
    await appendAuditLog({
      actorId: session.user.id,
      actorRole: 'admin',
      actorUsername: session.user.username,
      action: 'SETTINGS_UPDATE',
      deviceId: session.deviceId,
      outcome: 'ok',
    });
    onNotify('Parámetros de seguridad actualizados.');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="eyebrow">Consola técnica del sistema · Sin acceso clínico</span>
          <h1 className="page-header__title">Administración y Seguridad</h1>
          <p className="page-lead" style={{ marginTop: '4px' }}>
            Esta cuenta gestiona doctores, dispositivos, parámetros y auditoría técnica. No posee claves criptográficas para leer expedientes, nombres de pacientes ni notas clínicas.
          </p>
        </div>
      </div>

      <div className="pill-tabs">
        <button type="button" className={`pill-tab ${tab === 'overview' ? 'pill-tab--active' : ''}`} onClick={() => setTab('overview')}>
          Estado técnico
        </button>
        <button type="button" className={`pill-tab ${tab === 'doctors' ? 'pill-tab--active' : ''}`} onClick={() => setTab('doctors')}>
          Doctores ({doctors.length})
        </button>
        <button type="button" className={`pill-tab ${tab === 'devices' ? 'pill-tab--active' : ''}`} onClick={() => setTab('devices')}>
          Dispositivos ({devices.length})
        </button>
        <button type="button" className={`pill-tab ${tab === 'security' ? 'pill-tab--active' : ''}`} onClick={() => setTab('security')}>
          Parámetros de seguridad
        </button>
        <button type="button" className={`pill-tab ${tab === 'audit' ? 'pill-tab--active' : ''}`} onClick={() => setTab('audit')}>
          Auditoría ({logs.length})
        </button>
      </div>

      {tab === 'overview' && (
        <div className="grid-3">
          <div className="card card--lavender-accent">
            <span className="eyebrow">Cuentas profesionales</span>
            <h2 className="font-serif" style={{ fontSize: '2rem', marginTop: '4px' }}>{doctors.length}</h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              {doctors.filter((d) => d.isActive).length} activo(s) con claves RSA-OAEP y ECDSA P-256.
            </p>
          </div>
          <div className="card card--rose-accent">
            <span className="eyebrow">Bóvedas cifradas</span>
            <h2 className="font-serif" style={{ fontSize: '2rem', marginTop: '4px' }}>{encryptedPatientCount}</h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Expedientes AES-256-GCM ilegibles para el administrador. Uso local: {storageUsageMb}.
            </p>
          </div>
          <div className="card card--plum-accent">
            <span className="eyebrow">Dispositivos autorizados</span>
            <h2 className="font-serif" style={{ fontSize: '2rem', marginTop: '4px' }}>
              {devices.filter((d) => d.authorized).length} / {devices.length}
            </h2>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Control de acceso por dispositivo activo.
            </p>
          </div>
        </div>
      )}

      {tab === 'doctors' && (
        <div style={{ display: 'grid', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 className="font-serif" style={{ fontSize: '1.35rem' }}>Cuentas de doctores</h2>
            <button type="button" className="btn btn--primary" onClick={() => { setNewRecoveryCode(null); setDocModal(true); }}>
              <UserPlus size={15} /> Registrar doctor
            </button>
          </div>
          <div className="grid-2">
            {doctors.map((d) => (
              <div key={d.id} className="card card--elevated" style={{ display: 'grid', gap: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <span className="eyebrow">@{d.username}</span>
                    <h3 className="font-serif" style={{ fontSize: '1.25rem' }}>{d.displayName}</h3>
                  </div>
                  <span className={`badge ${d.isActive ? 'badge--plum' : 'badge--rose'}`}>
                    {d.isActive ? 'Activo' : 'Desactivado'}
                  </span>
                </div>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  Cédula: {d.doctorProfile?.professionalLicense} · {d.doctorProfile?.specialty}
                </p>
                <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                  Claves v{d.doctorProfile?.keys.keyVersion} · Rotación: {new Date(d.doctorProfile?.keys.rotatedAt || d.updatedAt).toLocaleDateString('es-MX')}
                </p>
                <div style={{ paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleToggleDoctorActive(d)}>
                    <Users size={14} /> {d.isActive ? 'Desactivar cuenta' : 'Reactivar cuenta'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'devices' && (
        <div style={{ display: 'grid', gap: '12px' }}>
          {devices.map((dev) => (
            <div key={dev.deviceId} className="card card--elevated" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Laptop size={16} />
                  <strong>{dev.label}</strong>
                  <span className={`badge ${dev.authorized ? 'badge--lavender' : 'badge--rose'}`}>
                    {dev.authorized ? 'Autorizado' : 'Revocado / Pendiente'}
                  </span>
                  {dev.deviceId === session.deviceId && <span className="badge badge--plum">Este dispositivo</span>}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  ID: {dev.deviceId} · Último acceso: {new Date(dev.lastSeenAt).toLocaleString('es-MX')}
                </div>
              </div>
              <button
                type="button"
                className={`btn btn--sm ${dev.authorized ? 'btn--danger' : 'btn--primary'}`}
                onClick={() => handleToggleDevice(dev)}
              >
                {dev.authorized ? 'Revocar dispositivo' : 'Autorizar dispositivo'}
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === 'security' && settings && (
        <form onSubmit={handleSaveSettings} className="card card--lavender-accent" style={{ maxWidth: '560px', display: 'grid', gap: '14px' }}>
          <h2 className="font-serif" style={{ fontSize: '1.35rem' }}>Parámetros de seguridad local</h2>
          <div>
            <label className="field-label">Bloqueo automático por inactividad (minutos)</label>
            <input
              type="number"
              min={1}
              max={120}
              className="input"
              value={settings.inactivityTimeoutMinutes}
              onChange={(e) => setSettings({ ...settings, inactivityTimeoutMinutes: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="field-label">Intentos fallidos antes de bloqueo temporal</label>
            <input
              type="number"
              min={3}
              max={10}
              className="input"
              value={settings.maxFailedLoginAttempts}
              onChange={(e) => setSettings({ ...settings, maxFailedLoginAttempts: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="field-label">Duración del bloqueo temporal (segundos)</label>
            <input
              type="number"
              min={15}
              max={600}
              className="input"
              value={settings.lockoutDurationSeconds}
              onChange={(e) => setSettings({ ...settings, lockoutDurationSeconds: Number(e.target.value) })}
            />
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem' }}>
            <input
              type="checkbox"
              checked={settings.requireDeviceAuthorization}
              onChange={(e) => setSettings({ ...settings, requireDeviceAuthorization: e.target.checked })}
            />
            Exigir autorización previa para dispositivos nuevos
          </label>
          <button type="submit" className="btn btn--primary">
            <Shield size={15} /> Guardar parámetros
          </button>
        </form>
      )}

      {tab === 'audit' && (
        <div className="card" style={{ display: 'grid', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <ShieldAlert size={16} style={{ color: 'var(--accent-primary)' }} />
            <span className="eyebrow">Registro técnico de auditoría (sin contenido clínico)</span>
          </div>
          {logs.map((l) => (
            <div
              key={l.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: '12px',
                padding: '8px 0',
                borderBottom: '1px solid var(--border-subtle)',
                fontSize: '0.84rem',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <span className="badge" style={{ marginRight: '8px' }}>{l.action}</span>
                <strong>{l.actorUsername}</strong> ({l.actorRole})
                {l.targetRef ? ` · Ref: ${l.targetRef}` : ''}
                {l.detail ? ` · ${l.detail}` : ''}
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                <span className={`badge ${l.outcome === 'ok' ? 'badge--lavender' : 'badge--rose'}`} style={{ marginRight: '8px' }}>
                  {l.outcome}
                </span>
                {new Date(l.timestamp).toLocaleString('es-MX')}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Registrar Doctor */}
      {docModal && (
        <div className="modal-backdrop" onClick={() => setDocModal(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            {!newRecoveryCode ? (
              <>
                <span className="eyebrow">Nueva cuenta profesional</span>
                <h2 className="font-serif" style={{ fontSize: '1.45rem', marginBottom: '14px' }}>
                  Registrar doctor con claves propias
                </h2>
                <form onSubmit={handleRegisterDoctor} style={{ display: 'grid', gap: '12px' }}>
                  <div className="form-grid">
                    <div>
                      <label className="field-label">Usuario *</label>
                      <input required className="input" value={docForm.username} onChange={(e) => setDocForm({ ...docForm, username: e.target.value })} />
                    </div>
                    <div>
                      <label className="field-label">Nombre profesional *</label>
                      <input required className="input" value={docForm.displayName} onChange={(e) => setDocForm({ ...docForm, displayName: e.target.value })} />
                    </div>
                    <div>
                      <label className="field-label">Cédula profesional *</label>
                      <input required className="input" value={docForm.professionalLicense} onChange={(e) => setDocForm({ ...docForm, professionalLicense: e.target.value })} />
                    </div>
                    <div>
                      <label className="field-label">Especialidad *</label>
                      <input required className="input" value={docForm.specialty} onChange={(e) => setDocForm({ ...docForm, specialty: e.target.value })} />
                    </div>
                  </div>
                  <div>
                    <label className="field-label">Contraseña inicial (mín. 8 caracteres) *</label>
                    <input required type="password" className="input" value={docForm.password} onChange={(e) => setDocForm({ ...docForm, password: e.target.value })} />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                    <button type="button" className="btn btn--ghost" onClick={() => setDocModal(false)}>Cancelar</button>
                    <button type="submit" className="btn btn--primary">Crear cuenta y generar claves</button>
                  </div>
                </form>
              </>
            ) : (
              <div style={{ display: 'grid', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={18} style={{ color: 'var(--accent-primary)' }} />
                  <h2 className="font-serif" style={{ fontSize: '1.4rem' }}>Código de recuperación del doctor</h2>
                </div>
                <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                  Entrega este código al doctor y recomienda que cambie su contraseña al iniciar sesión. El sistema no guarda copias legibles.
                </p>
                <div className="card" style={{ background: 'var(--bg-surface-subtle)', fontFamily: 'monospace', wordBreak: 'break-all' }}>
                  {newRecoveryCode}
                </div>
                <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn--secondary" onClick={() => navigator.clipboard?.writeText(newRecoveryCode)}>
                    <Copy size={14} /> Copiar
                  </button>
                  <button type="button" className="btn btn--primary" onClick={() => setDocModal(false)}>
                    Cerrar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div style={{ marginTop: '18px', fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
        <HardDrive size={14} /> Separación de privilegios activa: el administrador no posee claves de descifrado clínico.
      </div>
    </div>
  );
};
