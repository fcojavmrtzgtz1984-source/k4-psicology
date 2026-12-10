import React, { useState } from 'react';
import {
  Copy,
  FileCheck2,
  KeyRound,
  Lock,
  Play,
  Shield,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { UserRole } from '../domain/types';
import { BRAND_ASSETS } from '../config/assets';
import {
  authenticateUser,
  bootstrapPlatform,
  detectDeviceLabel,
  getOrCreateLocalDeviceId,
  recoverDoctorAccountWithCode,
  UnlockedSession,
} from '../infrastructure/auth/authService';
import { enterDemoMode } from '../infrastructure/demo/demoService';
import { Alert } from '../components/ui';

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
  const [docSpecialty, setDocSpecialty] = useState('Pedagogía Psicoexpresiva Humanista');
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
    <div className="auth">
      {/* Columna de identidad */}
      <aside className="auth__brand">
        <div className="auth__logo-row">
          <div className="sidebar__emblem">
            <img src={BRAND_ASSETS.brandIsotipoPrincipal.src || './brand/isotipo-128.png'} alt="K4 Psychology" />
          </div>
          <div className="sidebar__brand-text">
            <span className="sidebar__brand-name">K4 Psychology</span>
            <span className="sidebar__brand-tag">K4 Code Studio · Local-First</span>
          </div>
        </div>

        <div className="auth__orb" aria-hidden="true">
          <img src={BRAND_ASSETS.brandIsotipoPrincipal.src || './brand/brand-isotipo-principal.png'} alt="" />
        </div>

        <div>
          <h1 className="auth__claim">
            Pedagogía Psicoexpresiva. <em>Corriente Humanista.</em>
          </h1>
          <p className="auth__sub">
            Plataforma local-first para acompañar procesos personales, expresión humana y aprendizaje con cifrado individual por registro y separación estricta de privilegios.
          </p>
        </div>

        <div className="auth__features">
          <div className="auth__feature">
            <span className="auth__feature-icon"><Lock size={15} /></span>
            <span>Bóveda cifrada AES-256-GCM en IndexedDB y derivación Argon2id.</span>
          </div>
          <div className="auth__feature">
            <span className="auth__feature-icon"><ShieldCheck size={15} /></span>
            <span>El administrador gestiona dispositivos sin poder descifrar registros de expresantes.</span>
          </div>
          <div className="auth__feature">
            <span className="auth__feature-icon"><FileCheck2 size={15} /></span>
            <span>Documentos de acompañamiento firmados con ECDSA P-256 e integridad SHA-256.</span>
          </div>
        </div>
      </aside>

      {/* Panel interactivo */}
      <main className="auth__panel">
        <div className={`auth__panel-inner ${!initialized && !generatedRecovery ? 'auth__panel-inner--wide' : ''}`}>
          {/* Acceso rápido a Demostración */}
          <section className="demo-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span className="eyebrow">Presentación pública · Sin registro</span>
              <span className="badge badge--rose">ENTORNO DE DEMOSTRACIÓN — DATOS FICTICIOS</span>
            </div>
            <h2 className="font-serif" style={{ fontSize: '1.35rem', marginTop: '6px' }}>
              Explorar demostración interactiva
            </h2>
            <p style={{ fontSize: '0.84rem', color: '#4B4454', marginTop: '4px', marginBottom: '14px' }}>
              Explora los 4 registros ficticios de expresantes, encuentros, anotaciones, biblioteca, herramientas expresivas y firma documental dentro de tu navegador.
            </p>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn--primary"
                disabled={busy}
                onClick={() => handleEnterDemo('doctor')}
              >
                <Play size={15} /> {busy ? 'Preparando...' : 'Explorar demostración'}
              </button>
              <button
                type="button"
                className="btn btn--secondary"
                disabled={busy}
                onClick={() => handleEnterDemo('admin')}
              >
                <Shield size={15} /> Vista Administrador (Demo)
              </button>
            </div>
          </section>

          <div className="or-divider">o accede a tu bóveda local</div>

          {!initialized && !generatedRecovery && (
            <section className="card card--elevated card--plum-accent">
              <span className="eyebrow">Configuración inicial</span>
              <h2 className="font-serif" style={{ fontSize: '1.45rem', marginTop: '4px' }}>
                Separación de privilegios y generación de claves
              </h2>
              <p className="text-sm muted" style={{ marginTop: '6px', marginBottom: '16px' }}>
                El administrador gestiona cuentas y dispositivos sin llaves de acceso a los procesos. El profesional recibe su par asimétrico propio protegido por contraseña.
              </p>

              {error && <Alert variant="danger" className="mb-3">{error}</Alert>}

              <form onSubmit={handleBootstrap} style={{ display: 'grid', gap: '16px', marginTop: '12px' }}>
                <div className="grid-2">
                  <div className="surface-sunken" style={{ display: 'grid', gap: '10px' }}>
                    <span className="eyebrow">1. Administrador (Sin acceso a registros)</span>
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

                  <div className="surface-sunken" style={{ display: 'grid', gap: '10px' }}>
                    <span className="eyebrow">2. Profesional Acompañante</span>
                    <div>
                      <label className="field-label">Usuario profesional *</label>
                      <input required className="input" placeholder="Ej. fer.psicoexp" value={docUser} onChange={(e) => setDocUser(e.target.value)} />
                    </div>
                    <div>
                      <label className="field-label">Nombre profesional *</label>
                      <input required className="input" placeholder="Ej. Fernanda ..." value={docName} onChange={(e) => setDocName(e.target.value)} />
                    </div>
                    <div className="form-grid">
                      <div>
                        <label className="field-label">Identificación / Cédula</label>
                        <input required className="input" placeholder="Opcional / Folio" value={docLicense} onChange={(e) => setDocLicense(e.target.value)} />
                      </div>
                      <div>
                        <label className="field-label">Enfoque *</label>
                        <input required className="input" value={docSpecialty} onChange={(e) => setDocSpecialty(e.target.value)} />
                      </div>
                    </div>
                    <div>
                      <label className="field-label">Contraseña personal (mín. 8) *</label>
                      <input required type="password" className="input" value={docPass} onChange={(e) => setDocPass(e.target.value)} />
                    </div>
                  </div>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem' }}>
                  <input type="checkbox" checked={migrateDemo} onChange={(e) => setMigrateDemo(e.target.checked)} />
                  Cifrar y migrar los 4 registros de expresantes de ejemplo hacia la bóveda inicial
                </label>

                <button type="submit" className="btn btn--primary btn--lg" disabled={busy}>
                  <ShieldCheck size={16} /> {busy ? 'Generando claves Argon2id + RSA/ECDSA...' : 'Inicializar plataforma segura'}
                </button>
              </form>
            </section>
          )}

          {!initialized && generatedRecovery && (
            <section className="card card--elevated card--lavender-accent" style={{ display: 'grid', gap: '14px' }}>
              <span className="eyebrow">Respaldo de emergencia del doctor</span>
              <h2 className="font-serif" style={{ fontSize: '1.45rem' }}>
                Guarda tu código único de recuperación
              </h2>
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                El administrador <strong>no</strong> tiene puerta trasera. Si olvidas tu contraseña, solo este código recupera tus claves privadas.
              </p>
              <div className="surface-sunken" style={{ fontFamily: 'var(--font-mono)', fontSize: '0.92rem', wordBreak: 'break-all' }}>
                {generatedRecovery}
              </div>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn--secondary" onClick={() => navigator.clipboard?.writeText(generatedRecovery)}>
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
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', gap: '8px', flexWrap: 'wrap' }}>
                <div>
                  <span className="eyebrow">Acceso autenticado local</span>
                  <h2 className="font-serif" style={{ fontSize: '1.5rem', marginTop: '2px' }}>
                    {mode === 'login' ? 'Iniciar sesión' : 'Recuperar cuenta de doctor'}
                  </h2>
                </div>
                <span className="badge badge--lavender" title={deviceId}>
                  {deviceLabel}
                </span>
              </div>

              {error && <Alert variant="danger">{error}</Alert>}
              {info && <Alert variant="success">{info}</Alert>}

              {mode === 'login' ? (
                <form onSubmit={handleLogin} style={{ display: 'grid', gap: '14px', marginTop: '12px' }}>
                  <div>
                    <label className="field-label">Usuario</label>
                    <input
                      required
                      autoComplete="username"
                      className="input"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Usuario de administrador o acompañante"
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
                  <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={busy}>
                    <Lock size={15} /> {busy ? 'Verificando Argon2id...' : 'Entrar'}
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
                <form onSubmit={handleRecover} style={{ display: 'grid', gap: '12px', marginTop: '12px' }}>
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
                  <button type="submit" className="btn btn--primary btn--lg" disabled={busy}>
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
      </main>
    </div>
  );
};
