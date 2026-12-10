import React from 'react';
import {
  Activity,
  BookOpen,
  ChevronRight,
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
import { Avatar } from './ui';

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

const DOCTOR_CLINICAL_NAV: Array<{ id: NavRoute; label: string; shortLabel: string; icon: React.ReactNode }> = [
  { id: 'dashboard', label: 'Inicio', shortLabel: 'Inicio', icon: <LayoutGrid size={17} /> },
  { id: 'patients', label: 'Expresantes', shortLabel: 'Expresantes', icon: <Users size={17} /> },
  { id: 'record', label: 'Registro', shortLabel: 'Registro', icon: <Compass size={17} /> },
];

const DOCTOR_STUDIO_NAV: Array<{ id: NavRoute; label: string; shortLabel: string; icon: React.ReactNode }> = [
  { id: 'library', label: 'Biblioteca', shortLabel: 'Biblioteca', icon: <BookOpen size={17} /> },
  { id: 'tools', label: 'Herramientas', shortLabel: 'Herram.', icon: <Wrench size={17} /> },
  { id: 'backup', label: 'Respaldos', shortLabel: 'Respaldo', icon: <FolderArchive size={17} /> },
  { id: 'profile', label: 'Firma y Claves', shortLabel: 'Firma', icon: <PenTool size={17} /> },
];

const ADMIN_NAV: Array<{ id: NavRoute; label: string; shortLabel: string; icon: React.ReactNode }> = [
  { id: 'admin', label: 'Administración y Seguridad', shortLabel: 'Admin', icon: <Shield size={17} /> },
];

const ROUTE_TITLES: Record<NavRoute, string> = {
  dashboard: 'Espacio de acompañamiento',
  patients: 'Directorio de expresantes',
  record: 'Registro del expresante',
  library: 'Biblioteca psicoexpresiva',
  tools: 'Herramientas de acompañamiento',
  backup: 'Respaldos cifrados',
  profile: 'Firma profesional y claves',
  admin: 'Consola técnica y seguridad',
};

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
  const allDoctorNav = [...DOCTOR_CLINICAL_NAV, ...DOCTOR_STUDIO_NAV];
  const mobileItems = userRole === 'admin' ? ADMIN_NAV : allDoctorNav;
  const homeRoute: NavRoute = userRole === 'admin' ? 'admin' : 'dashboard';

  return (
    <div className={`app-shell ${isDemo ? 'app-shell--demo' : ''}`}>
      {isDemo && (
        <div className="demo-ribbon" role="note">
          <span className="demo-ribbon__dot" />
          <span className="demo-ribbon__full">
            ENTORNO DE DEMOSTRACIÓN — DATOS FICTICIOS — NO UTILIZAR PARA ATENCIÓN REAL
          </span>
          <span className="demo-ribbon__short">ENTORNO DE DEMOSTRACIÓN — DATOS FICTICIOS</span>
          {onSwitchDemoRole && (
            <button
              type="button"
              className="demo-ribbon__switch"
              onClick={() => onSwitchDemoRole(userRole === 'admin' ? 'doctor' : 'admin')}
            >
              {userRole === 'admin' ? 'Ir a Acompañante Demo' : 'Ver Admin Demo'}
            </button>
          )}
        </div>
      )}

      <div className="shell-body">
        {/* Sidebar escritorio / tablet */}
        <aside className="sidebar" aria-label="Navegación lateral">
          <div
            className="sidebar__brand"
            onClick={() => onNavigate(homeRoute)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onNavigate(homeRoute)}
          >
            <div className="sidebar__emblem">
              {isotipoSrc ? <img src={isotipoSrc} alt="K4 Psychology" /> : <Activity size={18} />}
            </div>
            <div className="sidebar__brand-text">
              <span className="sidebar__brand-name">K4 Psychology</span>
              <span className="sidebar__brand-tag">
                {userRole === 'admin' ? 'Consola Técnica' : 'Pedagogía Psicoexpresiva'}
              </span>
            </div>
          </div>

          {userRole === 'doctor' ? (
            <>
              <div className="sidebar__section">
                <div className="sidebar__section-label">Acompañamiento</div>
                <nav className="sidebar__nav">
                  {DOCTOR_CLINICAL_NAV.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigate(item.id)}
                      className={`sidebar__link ${currentRoute === item.id ? 'sidebar__link--active' : ''}`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  ))}
                </nav>
              </div>

              <div className="sidebar__section">
                <div className="sidebar__section-label">Conocimiento y Resguardo</div>
                <nav className="sidebar__nav">
                  {DOCTOR_STUDIO_NAV.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigate(item.id)}
                      className={`sidebar__link ${currentRoute === item.id ? 'sidebar__link--active' : ''}`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  ))}
                </nav>
              </div>
            </>
          ) : (
            <div className="sidebar__section">
              <div className="sidebar__section-label">Seguridad del Sistema</div>
              <nav className="sidebar__nav">
                {ADMIN_NAV.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className={`sidebar__link ${currentRoute === item.id ? 'sidebar__link--active' : ''}`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </nav>
            </div>
          )}

          <div className="sidebar__footer">
            <div className="user-chip">
              <Avatar name={userDisplayName} size="sm" />
              <div className="user-chip__meta">
                <span className="user-chip__name">{userDisplayName}</span>
                <span className="user-chip__role">
                  {userRole === 'admin' ? 'Administrador técnico' : 'Pedagogía psicoexpresiva'}
                </span>
              </div>
            </div>
            <div className="sidebar__actions">
              <button type="button" className="sidebar__action" onClick={onToggleTheme}>
                {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
                <span>{theme === 'light' ? 'Oscuro' : 'Claro'}</span>
              </button>
              <button type="button" className="sidebar__action" onClick={onLogout}>
                <LogOut size={14} />
                <span>Salir</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Workspace principal */}
        <div className="workspace">
          <header className="topbar">
            <div
              className="topbar__mobile-brand"
              onClick={() => onNavigate(homeRoute)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onNavigate(homeRoute)}
            >
              <div className="sidebar__emblem">
                {isotipoSrc ? <img src={isotipoSrc} alt="K4 Psychology" /> : <Activity size={16} />}
              </div>
              <div className="sidebar__brand-text">
                <span className="sidebar__brand-name">K4 Psychology</span>
              </div>
            </div>

            <div className="breadcrumb" aria-label="Ubicación actual">
              <span>K4</span>
              <ChevronRight size={14} className="breadcrumb__sep" />
              <span className="breadcrumb__current">
                {ROUTE_TITLES[currentRoute]}
                {currentRoute === 'record' && activePatientName ? ` · ${activePatientName}` : ''}
              </span>
            </div>

            <div className="topbar__actions">
              <div
                className="status-pill"
                title={
                  isOnline
                    ? 'Datos cifrados localmente en este dispositivo'
                    : 'Modo sin conexión activo — bóveda local disponible'
                }
              >
                <span className={`status-pill__dot ${!isOnline ? 'status-pill__dot--offline' : ''}`} />
                <span>{isOnline ? 'cifrado · local' : 'sin conexión'}</span>
              </div>

              <button
                type="button"
                className="icon-btn topbar__mobile-only"
                onClick={onToggleTheme}
                aria-label={theme === 'light' ? 'Activar modo oscuro' : 'Activar modo claro'}
              >
                {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
              </button>

              <button
                type="button"
                className="icon-btn topbar__mobile-only"
                onClick={onLogout}
                aria-label="Cerrar sesión segura"
              >
                <LogOut size={16} />
              </button>
            </div>
          </header>

          <main className="main-content">
            <div key={currentRoute} className="view-transition">
              {children}
            </div>
          </main>
        </div>
      </div>

      {/* Navegación móvil */}
      <nav
        className="mobile-nav"
        aria-label="Navegación móvil"
        style={{ gridTemplateColumns: `repeat(${mobileItems.length}, 1fr)` }}
      >
        {mobileItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className={`mobile-nav__item ${currentRoute === item.id ? 'mobile-nav__item--active' : ''}`}
          >
            {item.icon}
            <span>{item.shortLabel}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};
