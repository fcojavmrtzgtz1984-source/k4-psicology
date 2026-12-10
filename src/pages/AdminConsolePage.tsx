import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  HardDrive,
  Laptop,
  Lock,
  Shield,
  ShieldAlert,
  ShieldCheck,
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
import { Avatar } from '../components/ui';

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

  const [docModal, setDocModal] = useState(false);
  const [docForm, setDocForm] = useState({
    username: '',
    displayName: '',
    professionalLicense: '',
    specialty: 'Pedagogía Psicoexpresiva Humanista',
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
      specialty: 'Pedagogía Psicoexpresiva Humanista',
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
      {/* Consola técnica diferenciada del entorno clínico */}
      <section className="admin-hero">
        <span className="eyebrow">Consola técnica del sistema · Sin acceso a procesos</span>
        <h1>Administración y Seguridad</h1>
        <p>
          Gestiona cuentas profesionales, autorización de dispositivos, políticas de bloqueo y auditoría técnica. Esta cuenta no posee claves criptográficas para descifrar registros ni nombres de expresantes.
        </p>
        <div className="shield-chip">
          <ShieldCheck size={15} />
          <span>Separación criptográfica activa · Cero acceso a registros de expresantes</span>
        </div>
      </section>

      <div className="pill-tabs">
        <button type="button" className={`pill-tab ${tab === 'overview' ? 'pill-tab--active' : ''}`} onClick={() => setTab('overview')}>
          Estado técnico
        </button>
        <button type="button" className={`pill-tab ${tab === 'doctors' ? 'pill-tab--active' : ''}`} onClick={() => setTab('doctors')}>
          Profesionales <span className="pill-tab__count">{doctors.length}</span>
        </button>
        <button type="button" className={`pill-tab ${tab === 'devices' ? 'pill-tab--active' : ''}`} onClick={() => setTab('devices')}>
          Dispositivos <span className="pill-tab__count">{devices.length}</span>
        </button>
        <button type="button" className={`pill-tab ${tab === 'security' ? 'pill-tab--active' : ''}`} onClick={() => setTab('security')}>
          Parámetros de seguridad
        </button>
        <button type="button" className={`pill-tab ${tab === 'audit' ? 'pill-tab--active' : ''}`} onClick={() => setTab('audit')}>
          Auditoría <span className="pill-tab__count">{logs.length}</span>
        </button>
      </div>

      {tab === 'overview' && (
        <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          <div className="kpi">
            <div className="kpi__head">
              <span className="eyebrow">Cuentas profesionales</span>
              <span className="kpi__icon"><Users size={15} /></span>
            </div>
            <div className="kpi__value">{doctors.length}</div>
            <div className="kpi__label">
              {doctors.filter((d) => d.isActive).length} activo(s) con RSA-OAEP & ECDSA P-256
            </div>
          </div>

          <div className="kpi">
            <div className="kpi__head">
              <span className="eyebrow">Bóvedas cifradas</span>
              <span className="kpi__icon"><Lock size={15} /></span>
            </div>
            <div className="kpi__value">{encryptedPatientCount}</div>
            <div className="kpi__label">
              AES-256-GCM ilegibles para administración
            </div>
          </div>

          <div className="kpi">
            <div className="kpi__head">
              <span className="eyebrow">Dispositivos</span>
              <span className="kpi__icon"><Laptop size={15} /></span>
            </div>
            <div className="kpi__value">{devices.filter((d) => d.authorized).length}/{devices.length}</div>
            <div className="kpi__label">Autorizados en este entorno</div>
          </div>

          <div className="kpi">
            <div className="kpi__head">
              <span className="eyebrow">Almacenamiento</span>
              <span className="kpi__icon"><HardDrive size={15} /></span>
            </div>
            <div className="kpi__value" style={{ fontSize: '1.6rem' }}>{storageUsageMb}</div>
            <div className="kpi__label">Uso local en IndexedDB</div>
          </div>
        </div>
      )}

      {tab === 'doctors' && (
        <div style={{ display: 'grid', gap: '16px' }}>
          <div className="section-head">
            <h2 className="section-title">Cuentas profesionales</h2>
            <button type="button" className="btn btn--primary" onClick={() => { setNewRecoveryCode(null); setDocModal(true); }}>
              <UserPlus size={15} /> Registrar profesional
            </button>
          </div>
          <div className="grid-2">
            {doctors.map((d) => (
              <div key={d.id} className="card card--elevated" style={{ display: 'grid', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                    <Avatar name={d.displayName} muted={!d.isActive} />
                    <div style={{ minWidth: 0 }}>
                      <span className="eyebrow">@{d.username}</span>
                      <h3 className="font-serif" style={{ fontSize: '1.2rem' }}>{d.displayName}</h3>
                    </div>
                  </div>
                  <span className={`badge ${d.isActive ? 'badge--success' : 'badge--danger'}`}>
                    {d.isActive ? 'Activo' : 'Desactivado'}
                  </span>
                </div>
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                  Cédula: <strong>{d.doctorProfile?.professionalLicense}</strong> · {d.doctorProfile?.specialty}
                </p>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
                  <span className="text-xs muted">
                    Claves v{d.doctorProfile?.keys.keyVersion} · {new Date(d.doctorProfile?.keys.rotatedAt || d.updatedAt).toLocaleDateString('es-MX')}
                  </span>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleToggleDoctorActive(d)}>
                    {d.isActive ? 'Desactivar' : 'Reactivar'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'devices' && (
        <div className="card">
          <table className="data-table">
            <thead>
              <tr>
                <th>Dispositivo</th>
                <th>Identificador</th>
                <th>Último acceso</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {devices.map((dev) => (
                <tr key={dev.deviceId}>
                  <td data-label="Dispositivo">
                    <strong>{dev.label}</strong>
                    {dev.deviceId === session.deviceId && (
                      <span className="badge badge--plum" style={{ marginLeft: '8px' }}>Actual</span>
                    )}
                  </td>
                  <td data-label="ID" className="mono">{dev.deviceId}</td>
                  <td data-label="Último acceso">{new Date(dev.lastSeenAt).toLocaleString('es-MX')}</td>
                  <td data-label="Estado">
                    <span className={`badge ${dev.authorized ? 'badge--success' : 'badge--danger'}`}>
                      {dev.authorized ? 'Autorizado' : 'Revocado'}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      className={`btn btn--sm ${dev.authorized ? 'btn--danger' : 'btn--primary'}`}
                      onClick={() => handleToggleDevice(dev)}
                    >
                      {dev.authorized ? 'Revocar' : 'Autorizar'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'security' && settings && (
        <form onSubmit={handleSaveSettings} className="card card--lavender-accent" style={{ maxWidth: '580px', display: 'grid', gap: '16px' }}>
          <h2 className="section-title">Parámetros de seguridad local</h2>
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
          <div className="form-grid">
            <div>
              <label className="field-label">Intentos fallidos máximos</label>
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
              <label className="field-label">Duración de bloqueo (seg.)</label>
              <input
                type="number"
                min={15}
                max={600}
                className="input"
                value={settings.lockoutDurationSeconds}
                onChange={(e) => setSettings({ ...settings, lockoutDurationSeconds: Number(e.target.value) })}
              />
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem' }}>
            <input
              type="checkbox"
              checked={settings.requireDeviceAuthorization}
              onChange={(e) => setSettings({ ...settings, requireDeviceAuthorization: e.target.checked })}
            />
            Exigir autorización previa para dispositivos nuevos
          </label>
          <div>
            <button type="submit" className="btn btn--primary">
              <Shield size={15} /> Guardar parámetros
            </button>
          </div>
        </form>
      )}

      {tab === 'audit' && (
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
            <ShieldAlert size={16} style={{ color: 'var(--accent-primary)' }} />
            <span className="eyebrow">Registro técnico de auditoría (sin contenido de procesos)</span>
          </div>
          <table className="data-table">
            <thead>
              <tr>
                <th>Evento</th>
                <th>Actor</th>
                <th>Referencia</th>
                <th>Resultado</th>
                <th>Fecha</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td data-label="Evento"><span className="badge">{l.action}</span></td>
                  <td data-label="Actor"><strong>{l.actorUsername}</strong> <span className="muted">({l.actorRole})</span></td>
                  <td data-label="Ref" className="mono">{l.targetRef || l.detail || '—'}</td>
                  <td data-label="Resultado">
                    <span className={`badge ${l.outcome === 'ok' ? 'badge--success' : 'badge--danger'}`}>
                      {l.outcome}
                    </span>
                  </td>
                  <td data-label="Fecha" className="muted">{new Date(l.timestamp).toLocaleString('es-MX')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Registrar Doctor */}
      {docModal && (
        <div className="modal-backdrop" onClick={() => setDocModal(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            {!newRecoveryCode ? (
              <>
                <div className="modal-head">
                  <div>
                    <span className="eyebrow">Nueva cuenta profesional</span>
                    <h2 className="font-serif" style={{ fontSize: '1.45rem' }}>
                      Registrar doctor con claves propias
                    </h2>
                  </div>
                </div>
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
                  <div className="modal-foot">
                    <button type="button" className="btn btn--ghost" onClick={() => setDocModal(false)}>Cancelar</button>
                    <button type="submit" className="btn btn--primary">Crear cuenta y generar claves</button>
                  </div>
                </form>
              </>
            ) : (
              <div style={{ display: 'grid', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle2 size={18} style={{ color: 'var(--success)' }} />
                  <h2 className="font-serif" style={{ fontSize: '1.4rem' }}>Código de recuperación del doctor</h2>
                </div>
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                  Entrega este código al doctor y recomienda cambiar su contraseña al iniciar sesión.
                </p>
                <div className="surface-sunken" style={{ fontFamily: 'var(--font-mono)', wordBreak: 'break-all' }}>
                  {newRecoveryCode}
                </div>
                <div className="modal-foot">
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
    </div>
  );
};
