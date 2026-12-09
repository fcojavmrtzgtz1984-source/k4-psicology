import React, { useCallback, useEffect, useState } from 'react';
import { LayoutShell, NavRoute } from './components/LayoutShell';
import {
  ActivityFeedItem,
  LibraryResource,
  Patient,
  SessionRecord,
  ThemeMode,
} from './domain/types';
import {
  isSystemInitialized,
  UnlockedSession,
} from './infrastructure/auth/authService';
import {
  enterDemoMode,
  exitDemoToRealMode,
} from './infrastructure/demo/demoService';
import {
  createEncryptedPatient,
  listAuthorizedPatients,
  listEncryptedSessions,
  saveEncryptedPatient,
} from './infrastructure/storage/clinicalVaultService';
import {
  appendAuditLog,
  getSecuritySettings,
  listAuditLogs,
  listLibraryResources,
  saveLibraryResource,
} from './infrastructure/storage/secureDb';
import { AuthGatePage } from './pages/AuthGatePage';
import { AdminConsolePage } from './pages/AdminConsolePage';
import { DashboardPage } from './pages/DashboardPage';
import { PatientsPage } from './pages/PatientsPage';
import { PatientRecordPage } from './pages/PatientRecordPage';
import { LibraryPage } from './pages/LibraryPage';
import { ToolsPage } from './pages/ToolsPage';
import { BackupPage } from './pages/BackupPage';
import { DoctorSignaturePad } from './components/DoctorSignaturePad';

export const App: React.FC = () => {
  const [booting, setBooting] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [session, setSession] = useState<UnlockedSession | null>(null);

  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('k4-theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);

  const [patients, setPatients] = useState<Patient[]>([]);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [library, setLibrary] = useState<LibraryResource[]>([]);
  const [activity, setActivity] = useState<ActivityFeedItem[]>([]);
  const [activePatientId, setActivePatientId] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [inactivityMinutes, setInactivityMinutes] = useState(15);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 3800);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('k4-theme', theme);
  }, [theme]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const checkInit = useCallback(async () => {
    if (navigator.storage?.persist) {
      navigator.storage.persist().catch(() => {});
    }
    const init = await isSystemInitialized();
    const settings = await getSecuritySettings();
    setInactivityMinutes(settings.inactivityTimeoutMinutes || 15);
    setInitialized(init);
    setBooting(false);
  }, []);

  useEffect(() => {
    checkInit();
  }, [checkInit]);

  const refreshDoctorWorkspace = useCallback(async (activeSession: UnlockedSession) => {
    if (activeSession.user.role !== 'doctor') return;
    const [pts, lib, logs] = await Promise.all([
      listAuthorizedPatients(activeSession),
      listLibraryResources(),
      listAuditLogs(10),
    ]);
    const allSes: SessionRecord[] = [];
    for (const p of pts) {
      allSes.push(...(await listEncryptedSessions(activeSession, p.id)));
    }
    setPatients(pts);
    setSessions(allSes);
    setLibrary(lib);
    setActivity(
      logs
        .filter((l) => l.actorId === activeSession.user.id)
        .map((l) => ({
          id: l.id,
          timestamp: l.timestamp,
          type: l.action.includes('BACKUP') ? 'backup' : l.action.includes('DOCUMENT') ? 'document' : 'patient',
          title: l.action,
          detail: l.detail || l.targetRef || 'Operación registrada',
        }))
    );
    setActivePatientId((prev) => (pts.some((p) => p.id === prev) ? prev : pts[0]?.id || ''));
  }, []);

  const handleLockOrLogout = useCallback(
    async (reason: 'LOGOUT' | 'AUTO_LOCK') => {
      const wasDemo = Boolean(session?.isDemo);
      if (session) {
        await appendAuditLog({
          actorId: session.user.id,
          actorRole: session.user.role,
          actorUsername: session.user.username,
          action: reason,
          deviceId: session.deviceId,
          outcome: 'ok',
        });
        session.patientDeks.clear();
        session.doctorEncryptionPrivateKey = undefined;
        session.doctorSigningPrivateKey = undefined;
      }
      if (wasDemo) {
        exitDemoToRealMode();
      }
      setSession(null);
      setPatients([]);
      setSessions([]);
      setActivePatientId('');
      if (reason === 'AUTO_LOCK') {
        notify('Sesión bloqueada automáticamente por inactividad.');
      }
    },
    [session, notify]
  );

  // Bloqueo automático por inactividad
  useEffect(() => {
    if (!session) return;
    const ms = Math.max(1, inactivityMinutes) * 60 * 1000;
    let timer = window.setTimeout(() => {
      handleLockOrLogout('AUTO_LOCK');
    }, ms);

    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        handleLockOrLogout('AUTO_LOCK');
      }, ms);
    };

    window.addEventListener('pointerdown', reset);
    window.addEventListener('keydown', reset);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', reset);
      window.removeEventListener('keydown', reset);
    };
  }, [session, inactivityMinutes, handleLockOrLogout]);

  const handleAuthenticated = async (unlocked: UnlockedSession) => {
    setSession(unlocked);
    const settings = await getSecuritySettings();
    setInactivityMinutes(settings.inactivityTimeoutMinutes || 15);
    if (unlocked.user.role === 'admin') {
      setRoute('admin');
    } else {
      setRoute('dashboard');
      await refreshDoctorWorkspace(unlocked);
    }
  };

  if (booting) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          background: '#F5F0E8',
          color: '#29272D',
        }}
      >
        <div style={{ textAlign: 'center', padding: '24px' }}>
          <img
            src="./brand/brand-logotipo-vertical.png"
            alt="K4 Psychology"
            style={{ width: '180px', height: '180px', objectFit: 'contain', margin: '0 auto 12px' }}
          />
          <p className="eyebrow" style={{ color: '#51405F' }}>
            Inicializando bóveda clínica local...
          </p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <AuthGatePage
        initialized={initialized}
        onAuthenticated={handleAuthenticated}
        onBootstrapDone={() => checkInit()}
      />
    );
  }

  const activePatient = patients.find((p) => p.id === activePatientId) || patients[0];

  const handleOpenPatient = (patientId: string) => {
    setActivePatientId(patientId);
    setRoute('record');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSavePatient = async (
    data: Omit<Patient, 'id' | 'code' | 'ownerDoctorId' | 'authorizedDoctorIds' | 'createdAt' | 'updatedAt'>,
    editing: Patient | null
  ) => {
    if (!editing) {
      const created = await createEncryptedPatient(session, data, patients);
      await refreshDoctorWorkspace(session);
      setActivePatientId(created.id);
      setRoute('record');
      notify(`Expediente ${created.code} creado y cifrado localmente.`);
    } else {
      const updated: Patient = {
        ...editing,
        ...data,
        updatedAt: new Date().toISOString(),
      };
      await saveEncryptedPatient(session, updated);
      await refreshDoctorWorkspace(session);
      notify('Datos actualizados y cifrados.');
    }
  };

  const handleToggleArchive = async (patient: Patient) => {
    const nextStatus = patient.status === 'archivado' ? 'activo' : 'archivado';
    await saveEncryptedPatient(session, {
      ...patient,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });
    await refreshDoctorWorkspace(session);
    notify(nextStatus === 'archivado' ? 'Paciente archivado.' : 'Paciente reactivado.');
  };

  const handleSaveLibrary = async (resource: LibraryResource) => {
    await saveLibraryResource(resource);
    setLibrary(await listLibraryResources());
  };

  const handleToggleFavorite = async (resource: LibraryResource) => {
    await saveLibraryResource({ ...resource, isFavorite: !resource.isFavorite });
    setLibrary(await listLibraryResources());
  };

  return (
    <LayoutShell
      currentRoute={route}
      onNavigate={(r) => {
        setRoute(r);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
      isOnline={isOnline}
      userRole={session.user.role}
      userDisplayName={session.user.displayName}
      isDemo={Boolean(session.isDemo)}
      onSwitchDemoRole={
        session.isDemo
          ? async (nextRole) => {
              const nextSession = await enterDemoMode(nextRole);
              await handleAuthenticated(nextSession);
            }
          : undefined
      }
      onLogout={() => handleLockOrLogout('LOGOUT')}
      activePatientName={route === 'record' ? activePatient?.preferredName || activePatient?.fullName : undefined}
    >
      {session.user.role === 'admin' && (
        <AdminConsolePage session={session} onNotify={notify} />
      )}

      {session.user.role === 'doctor' && (
        <>
          {route === 'dashboard' && (
            <DashboardPage
              patients={patients}
              sessions={sessions}
              library={library}
              activity={activity}
              onNavigate={setRoute}
              onOpenPatient={handleOpenPatient}
              onNewPatient={() => setRoute('patients')}
            />
          )}

          {route === 'patients' && (
            <PatientsPage
              patients={patients}
              onOpenPatient={handleOpenPatient}
              onSavePatient={handleSavePatient}
              onToggleArchive={handleToggleArchive}
            />
          )}

          {route === 'record' && activePatient && (
            <PatientRecordPage
              session={session}
              patient={activePatient}
              onPatientUpdated={() => refreshDoctorWorkspace(session)}
              onBack={() => setRoute('patients')}
              onNotify={notify}
              onGoToTools={(pid) => {
                setActivePatientId(pid);
                setRoute('tools');
              }}
            />
          )}

          {route === 'record' && !activePatient && (
            <div className="empty-state">
              <div className="empty-state__title">Ningún expediente autorizado seleccionado</div>
              <p className="empty-state__desc">
                Crea o selecciona un paciente en tu directorio para descifrar y abrir su expediente.
              </p>
              <button type="button" className="btn btn--primary" onClick={() => setRoute('patients')}>
                Ir a Pacientes
              </button>
            </div>
          )}

          {route === 'library' && (
            <LibraryPage
              resources={library}
              onSaveResource={handleSaveLibrary}
              onToggleFavorite={handleToggleFavorite}
              onNotify={notify}
            />
          )}

          {route === 'tools' && (
            <ToolsPage
              session={session}
              patients={patients}
              preselectedPatientId={activePatientId}
              onNotify={notify}
            />
          )}

          {route === 'backup' && (
            <BackupPage
              session={session}
              patients={patients}
              onDataRestored={() => refreshDoctorWorkspace(session)}
              onNotify={notify}
            />
          )}

          {route === 'profile' && (
            <DoctorSignaturePad
              session={session}
              onSessionUpdated={(s) => setSession(s)}
              onNotify={notify}
            />
          )}
        </>
      )}

      {toastMsg && (
        <div className="toast" role="status">
          {toastMsg}
        </div>
      )}
    </LayoutShell>
  );
};

export default App;
