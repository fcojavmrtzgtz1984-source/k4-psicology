import React, { useState } from 'react';
import { Copy, KeyRound, Lock, Play, Shield, ShieldCheck, UserCheck } from 'lucide-react';
import { UserRole } from '../domain/types';
import {
  authenticateUser,
  bootstrapPlatform,
  detectDeviceLabel,
  getOrCreateLocalDeviceId,
  recoverDoctorAccountWithCode,
  UnlockedSession,
} from '../infrastructure/auth/authService';
import { enterDemoMode } from '../infrastructure/demo/demoService';

interface AuthGatePageProps {
  initialized: boolean;
  onAuthenticated: (session: UnlockedSession) => void;
  onBootstrapDone: () => void;
}

export const AuthGatePage: React.FC<AuthGatePageProps> = ({
  initialized,
  onAuthenticated,
  onBootstrapDone,
}) => {
  const [mode, setMode] = useState<'login' | 'recover'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Bootstrap form
  const [adminUser, setAdminUser] = useState('admin');
  const [adminName, setAdminName] = useState('Administrador Técnico');
  const [adminPass, setAdminPass] = useState('');
  const [docUser, setDocUser] = useState('');
  const [docName, setDocName] = useState('');
  const [docLicense, setDocLicense] = useState('');
  const [docSpecialty, setDocSpecialty] = useState('Psicología Clínica');
  const [docPass, setDocPass] = useState('');
  const [migrateDemo, setMigrateDemo] = useState(true);
  const [generatedRecovery, setGeneratedRecovery] = useState<string | null>(null);

  const deviceId = getOrCreateLocalDeviceId();
  const deviceLabel = detectDeviceLabel();

  const handleEnterDemo = async (role: UserRole) => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const demoSession = await enterDemoMode(role);
      onAuthenticated(demoSession);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No fue posible iniciar la demostración.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const session = await authenticateUser(username, password);
      setPassword('');
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de autenticación.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (newPassword.length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    setBusy(true);
    try {
      await recoverDoctorAccountWithCode(username, recoveryCode, newPassword);
      setInfo('Claves recuperadas y contraseña actualizada. Ya puedes iniciar sesión.');
      setMode('login');
      setRecoveryCode('');
      setNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No fue posible recuperar la cuenta.');
    } finally {
      setBusy(false);
    }
  };

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (adminPass.length < 8 || docPass.length < 8) {
      setError('Ambas contraseñas deben tener al menos 8 caracteres.');
      return;
    }
    if (adminUser.trim().toLowerCase() === docUser.trim().toLowerCase()) {
      setError('El usuario del administrador y del doctor deben ser distintos.');
      return;
    }
    setBusy(true);
    try {
      const res = await bootstrapPlatform({
        adminUsername: adminUser,
        adminDisplayName: adminName,
        adminPassword: adminPass,
        doctorUsername: docUser,
        doctorDisplayName: docName,
        doctorLicense: docLicense,
        doctorSpecialty: docSpecialty,
        doctorPassword: docPass,
        migrateDemoData: migrateDemo,
      });
      setGeneratedRecovery(res.doctorRecoveryCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al inicializar la plataforma.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'grid',
        placeItems: 'center',
        padding: '24px 16px',
        background: 'var(--bg-canvas)',
      }}
    >
      <div style={{ width: '100%', maxWidth: initialized ? '480px' : '780px' }}>
        <div
          className="card"
          style={{
            background: '#FAF7F2',
            color: '#29272D',
            textAlign: 'center',
            marginBottom: '16px',
            padding: '16px 20px',
          }}
        >
          <img
            src="./brand/brand-logotipo-horizontal.png"
            alt="K4 Psychology"
            style={{ maxHeight: '54px', width: 'auto', margin: '0 auto', objectFit: 'contain' }}
          />
          <p style={{ fontSize: '0.78rem', color: '#51405F', marginTop: '6px', fontWeight: 600 }}>
            Plataforma Clínica Local-First · Cifrado AES-256-GCM & Argon2id
          </p>
        </div>

        {/* Acceso directo a Demostración Pública (aislada de la bóveda clínica real) */}
        <section
          className="card card--lavender-accent"
          style={{
            marginBottom: '16px',
            display: 'grid',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <span className="eyebrow">Presentación pública · Sin registro</span>
              <h2 className="font-serif" style={{ fontSize: '1.3rem', marginTop: '2px' }}>
                Explorar demostración interactiva
              </h2>
            </div>
            <span className="badge badge--rose">Datos 100% ficticios</span>
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Consulta los 4 expedientes de ejemplo, sesiones, anotaciones, herramientas TCC, biblioteca y firma documental en un entorno aislado dentro de tu propio navegador.
          </p>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={() => handleEnterDemo('doctor')}
            >
              <Play size={15} /> {busy ? 'Preparando demostración...' : 'Explorar demostración'}
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              disabled={busy}
              onClick={() => handleEnterDemo('admin')}
            >
              <Shield size={15} /> Vista de Administrador (Demo)
            </button>
          </div>
        </section>

        {!initialized && !generatedRecovery && (
          <section className="card card--elevated card--plum-accent">
            <span className="eyebrow">Configuración inicial de seguridad (Fase única)</span>
            <h1 className="font-serif" style={{ fontSize: '1.65rem', marginTop: '4px' }}>
              Separación de privilegios y generación de claves
            </h1>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginTop: '6px', marginBottom: '18px' }}>
              El administrador gestiona usuarios y dispositivos pero <strong>nunca</strong> posee claves para descifrar expedientes. El doctor recibe claves criptográficas individuales protegidas por su contraseña.
            </p>

            {error && (
              <div className="card" style={{ background: 'var(--status-danger-bg)', color: 'var(--status-danger-text)', marginBottom: '14px', padding: '12px' }}>
                {error}
              </div>
            )}

            <form onSubmit={handleBootstrap} style={{ display: 'grid', gap: '18px' }}>
              <div className="grid-2">
                <div className="card" style={{ background: 'var(--bg-surface-subtle)', display: 'grid', gap: '10px' }}>
                  <span className="eyebrow">1. Administrador del sistema (Sin acceso clínico)</span>
                  <div>
                    <label className="field-label">Usuario administrador *</label>
                    <input required className="input" value={adminUser} onChange={(e) => setAdminUser(e.target.value)} />
                  </div>
                  <div>
                    <label className="field-label">Nombre visible *</label>
                    <input required className="input" value={adminName} onChange={(e) => setAdminName(e.target.value)} />
                  </div>
                  <div>
                    <label className="field-label">Contraseña (mín. 8 caracteres) *</label>
                    <input required type="password" className="input" value={adminPass} onChange={(e) => setAdminPass(e.target.value)} />
                  </div>
                </div>

                <div className="card" style={{ background: 'var(--bg-surface-subtle)', display: 'grid', gap: '10px' }}>
                  <span className="eyebrow">2. Primer Doctor (Propietario clínico)</span>
                  <div>
                    <label className="field-label">Usuario doctor *</label>
                    <input required className="input" placeholder="Ej. dra.martinez" value={docUser} onChange={(e) => setDocUser(e.target.value)} />
                  </div>
                  <div>
                    <label className="field-label">Nombre profesional *</label>
                    <input required className="input" placeholder="Ej. Dra. Laura Martínez" value={docName} onChange={(e) => setDocName(e.target.value)} />
                  </div>
                  <div className="form-grid">
                    <div>
                      <label className="field-label">Cédula profesional *</label>
                      <input required className="input" placeholder="Ej. 8492014" value={docLicense} onChange={(e) => setDocLicense(e.target.value)} />
                    </div>
                    <div>
                      <label className="field-label">Especialidad *</label>
                      <input required className="input" value={docSpecialty} onChange={(e) => setDocSpecialty(e.target.value)} />
                    </div>
                  </div>
                  <div>
                    <label className="field-label">Contraseña clínica (mín. 8 caracteres) *</label>
                    <input required type="password" className="input" value={docPass} onChange={(e) => setDocPass(e.target.value)} />
                  </div>
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.88rem' }}>
                <input type="checkbox" checked={migrateDemo} onChange={(e) => setMigrateDemo(e.target.checked)} />
                Cifrar y migrar los 4 expedientes de demostración hacia la bóveda del primer doctor
              </label>

              <button type="submit" className="btn btn--primary" disabled={busy}>
                <ShieldCheck size={16} /> {busy ? 'Generando claves Argon2id + RSA/ECDSA...' : 'Inicializar plataforma segura'}
              </button>
            </form>
          </section>
        )}

        {!initialized && generatedRecovery && (
          <section className="card card--elevated card--lavender-accent" style={{ display: 'grid', gap: '14px' }}>
            <span className="eyebrow">Respaldo de emergencia del doctor</span>
            <h2 className="font-serif" style={{ fontSize: '1.5rem' }}>
              Guarda tu código único de recuperación
            </h2>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              El administrador <strong>no</strong> tiene puerta trasera para descifrar tus expedientes. Si olvidas tu contraseña clínica, solo este código permite recuperar tus claves privadas.
            </p>
            <div className="card" style={{ background: 'var(--bg-surface-subtle)', fontFamily: 'monospace', fontSize: '0.95rem', wordBreak: 'break-all' }}>
              {generatedRecovery}
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => navigator.clipboard?.writeText(generatedRecovery)}
              >
                <Copy size={15} /> Copiar código
              </button>
              <button type="button" className="btn btn--primary" onClick={onBootstrapDone}>
                Ya lo guardé · Ir al inicio de sesión
              </button>
            </div>
          </section>
        )}

        {initialized && (
          <section className="card card--elevated card--lavender-accent">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '8px', flexWrap: 'wrap' }}>
              <div>
                <span className="eyebrow">Acceso autenticado local</span>
                <h1 className="font-serif" style={{ fontSize: '1.55rem' }}>
                  {mode === 'login' ? 'Iniciar sesión' : 'Recuperar cuenta de doctor'}
                </h1>
              </div>
              <span className="badge badge--lavender" title={deviceId}>
                {deviceLabel}
              </span>
            </div>

            {error && (
              <div className="card" style={{ background: 'var(--status-danger-bg)', color: 'var(--status-danger-text)', marginBottom: '12px', padding: '10px 12px', fontSize: '0.88rem' }}>
                {error}
              </div>
            )}
            {info && (
              <div className="card" style={{ background: 'var(--status-ok-bg)', color: 'var(--status-ok-text)', marginBottom: '12px', padding: '10px 12px', fontSize: '0.88rem' }}>
                {info}
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLogin} style={{ display: 'grid', gap: '14px' }}>
                <div>
                  <label className="field-label">Usuario</label>
                  <input
                    required
                    autoComplete="username"
                    className="input"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Usuario de administrador o doctor"
                  />
                </div>
                <div>
                  <label className="field-label">Contraseña</label>
                  <input
                    required
                    type="password"
                    autoComplete="current-password"
                    className="input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn--primary" disabled={busy}>
                  <Lock size={15} /> {busy ? 'Verificando Argon2id y descifrando claves...' : 'Entrar'}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => {
                    setError(null);
                    setMode('recover');
                  }}
                >
                  <KeyRound size={14} /> Recuperar cuenta de doctor con código
                </button>
              </form>
            ) : (
              <form onSubmit={handleRecover} style={{ display: 'grid', gap: '12px' }}>
                <div>
                  <label className="field-label">Usuario de doctor</label>
                  <input required className="input" value={username} onChange={(e) => setUsername(e.target.value)} />
                </div>
                <div>
                  <label className="field-label">Código de recuperación (K4REC-...)</label>
                  <input required className="input" value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} />
                </div>
                <div>
                  <label className="field-label">Nueva contraseña (mín. 8 caracteres)</label>
                  <input required type="password" className="input" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                </div>
                <button type="submit" className="btn btn--primary" disabled={busy}>
                  <UserCheck size={15} /> {busy ? 'Recuperando claves...' : 'Restablecer acceso'}
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setMode('login')}>
                  Volver al inicio de sesión
                </button>
              </form>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
