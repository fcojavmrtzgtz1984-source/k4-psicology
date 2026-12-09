import React from 'react';
import {
  Activity,
  BookOpen,
  Compass,
  FolderArchive,
  LayoutGrid,
  LogOut,
  Moon,
  PenTool,
  Shield,
  Sun,
  Users,
  Wrench,
} from 'lucide-react';
import { ThemeMode, UserRole } from '../domain/types';
import { BRAND_ASSETS } from '../config/assets';

export type NavRoute =
  | 'dashboard'
  | 'patients'
  | 'record'
  | 'library'
  | 'tools'
  | 'backup'
  | 'profile'
  | 'admin';

interface LayoutShellProps {
  currentRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  isOnline: boolean;
  userRole: UserRole;
  userDisplayName: string;
  isDemo?: boolean;
  onSwitchDemoRole?: (role: UserRole) => void;
  onLogout: () => void;
  activePatientName?: string;
  children: React.ReactNode;
}

const DOCTOR_NAV: Array<{ id: NavRoute; label: string; shortLabel: string; icon: React.ReactNode }> = [
  { id: 'dashboard', label: 'Inicio', shortLabel: 'Inicio', icon: <LayoutGrid size={17} /> },
  { id: 'patients', label: 'Pacientes', shortLabel: 'Pacientes', icon: <Users size={17} /> },
  { id: 'record', label: 'Expediente', shortLabel: 'Expediente', icon: <Compass size={17} /> },
  { id: 'library', label: 'Biblioteca', shortLabel: 'Biblioteca', icon: <BookOpen size={17} /> },
  { id: 'tools', label: 'Herramientas TCC', shortLabel: 'TCC', icon: <Wrench size={17} /> },
  { id: 'backup', label: 'Respaldo', shortLabel: 'Respaldo', icon: <FolderArchive size={17} /> },
  { id: 'profile', label: 'Firma y Claves', shortLabel: 'Firma', icon: <PenTool size={17} /> },
];

const ADMIN_NAV: Array<{ id: NavRoute; label: string; shortLabel: string; icon: React.ReactNode }> = [
  { id: 'admin', label: 'Administración y Seguridad', shortLabel: 'Admin', icon: <Shield size={17} /> },
];

export const LayoutShell: React.FC<LayoutShellProps> = ({
  currentRoute,
  onNavigate,
  theme,
  onToggleTheme,
  isOnline,
  userRole,
  userDisplayName,
  isDemo = false,
  onSwitchDemoRole,
  onLogout,
  activePatientName,
  children,
}) => {
  const isotipoSrc = BRAND_ASSETS.brandIsotipoPrincipal.src;
  const navItems = userRole === 'admin' ? ADMIN_NAV : DOCTOR_NAV;

  return (
    <div className="app-shell">
      {isDemo && (
        <div
          role="note"
          style={{
            background: '#51405F',
            color: '#FAF7F2',
            padding: '7px 16px',
            fontSize: '0.74rem',
            fontWeight: 600,
            letterSpacing: '0.04em',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <span>
            ENTORNO DE DEMOSTRACIÓN — DATOS FICTICIOS — NO UTILIZAR PARA ATENCIÓN CLÍNICA REAL
          </span>
          {onSwitchDemoRole && (
            <button
              type="button"
              onClick={() => onSwitchDemoRole(userRole === 'admin' ? 'doctor' : 'admin')}
              style={{
                background: '#B9A6D3',
                color: '#29272D',
                padding: '3px 10px',
                borderRadius: '999px',
                fontSize: '0.72rem',
                fontWeight: 700,
              }}
            >
              {userRole === 'admin' ? 'Cambiar a Doctor Demo' : 'Cambiar a Admin Demo'}
            </button>
          )}
        </div>
      )}
      <header className="topbar">
        <div
          className="topbar__brand"
          onClick={() => onNavigate(userRole === 'admin' ? 'admin' : 'dashboard')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && onNavigate(userRole === 'admin' ? 'admin' : 'dashboard')}
        >
          <div className="topbar__emblem" style={{ background: 'rgba(250, 247, 242, 0.94)', padding: '3px' }}>
            {isotipoSrc ? (
              <img src={isotipoSrc} alt="Isotipo K4 Psychology" style={{ objectFit: 'contain' }} />
            ) : (
              <Activity size={18} />
            )}
          </div>
          <div className="topbar__titles">
            <span className="topbar__title">K4 Psychology</span>
            <span className="topbar__subtitle">
              {userRole === 'admin'
                ? `Admin · ${userDisplayName}`
                : activePatientName
                ? `Expediente · ${activePatientName}`
                : `${userDisplayName}`}
            </span>
          </div>
        </div>

        <nav className="topbar__nav" aria-label="Navegación principal">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`topbar__nav-item ${
                currentRoute === item.id ? 'topbar__nav-item--active' : ''
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="topbar__actions">
          <div
            className="status-pill"
            title={
              isOnline
                ? 'Datos cifrados localmente en este dispositivo'
                : 'Modo sin conexión activo — bóveda local disponible'
            }
          >
            <span
              className={`status-pill__dot ${!isOnline ? 'status-pill__dot--offline' : ''}`}
            />
            <span>{isOnline ? 'cifrado · local' : 'sin conexión'}</span>
          </div>

          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'light' ? 'Activar modo oscuro' : 'Activar modo claro'}
            title={theme === 'light' ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'}
          >
            {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={onLogout}
            aria-label="Cerrar sesión segura"
            title="Cerrar sesión y limpiar claves de memoria"
          >
            <LogOut size={16} />
          </button>
        </div>
      </header>

      <main className="main-content">{children}</main>

      <nav
        className="mobile-nav"
        aria-label="Navegación móvil"
        style={{ gridTemplateColumns: `repeat(${navItems.length}, 1fr)` }}
      >
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`mobile-nav__item ${
              currentRoute === item.id ? 'mobile-nav__item--active' : ''
            }`}
          >
            {item.icon}
            <span>{item.shortLabel}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};
