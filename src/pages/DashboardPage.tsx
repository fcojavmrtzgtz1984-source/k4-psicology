import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  FileText,
  FolderArchive,
  Plus,
  Search,
  Sparkles,
  Users,
  Wrench,
} from 'lucide-react';
import {
  ActivityFeedItem,
  LibraryResource,
  Patient,
  SessionRecord,
} from '../domain/types';
import { THERAPEUTIC_TOOLS } from '../domain/toolsCatalog';
import { NavRoute } from '../components/LayoutShell';
import { BrandAssetSlot } from '../components/BrandAssetSlot';

interface DashboardPageProps {
  patients: Patient[];
  sessions: SessionRecord[];
  library: LibraryResource[];
  activity: ActivityFeedItem[];
  onNavigate: (route: NavRoute) => void;
  onOpenPatient: (patientId: string) => void;
  onNewPatient: () => void;
}

interface MatrixSlot {
  index: string;
  eyebrow: string;
  title: string;
  footer: string;
  accent: string;
  description: string;
  decisionTitle: string;
  decisionText: string;
  ctaLabel: string;
  action: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  patients,
  sessions,
  library,
  activity,
  onNavigate,
  onOpenPatient,
  onNewPatient,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSlotIdx, setSelectedSlotIdx] = useState(0);

  const activePatients = useMemo(
    () => patients.filter((p) => p.status !== 'archivado'),
    [patients]
  );

  const recentPatients = useMemo(() => activePatients.slice(0, 4), [activePatients]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return null;
    return {
      patients: patients.filter(
        (p) =>
          p.fullName.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q))
      ),
      library: library.filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          r.authors.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q)
      ),
      tools: THERAPEUTIC_TOOLS.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.shortDesc.toLowerCase().includes(q)
      ),
    };
  }, [searchQuery, patients, library]);

  const matrixSlots: MatrixSlot[] = [
    {
      index: '01',
      eyebrow: 'Directorio clínico',
      title: 'Pacientes activos y seguimiento',
      footer: `${activePatients.length} expedientes vigentes`,
      accent: 'var(--k4-lavender)',
      description:
        'Accede directamente a cada expediente psicológico integral, consulta su evolución cronológica y gestiona altas o seguimientos.',
      decisionTitle: 'ACCIÓN INMEDIATA',
      decisionText: 'Abrir el directorio completo o dar de alta un nuevo expediente local.',
      ctaLabel: 'Ir a Pacientes',
      action: () => onNavigate('patients'),
    },
    {
      index: '02',
      eyebrow: 'Consulta reciente',
      title: recentPatients[0] ? recentPatients[0].fullName : 'Sin consultas recientes',
      footer: recentPatients[0]?.lastSessionDate
        ? `Última sesión: ${recentPatients[0].lastSessionDate}`
        : 'Listo para iniciar',
      accent: 'var(--k4-lilac)',
      description: recentPatients[0]
        ? `Código ${recentPatients[0].code} · Enfoque: ${recentPatients[0].tags.join(', ') || 'Evaluación general'}.`
        : 'Crea o selecciona un paciente para abrir su expediente completo.',
      decisionTitle: 'EXPEDIENTE DIRECTO',
      decisionText: 'Abre los 14 apartados clínicos, sesiones y anotaciones profesionales sin pasos intermedios.',
      ctaLabel: recentPatients[0] ? 'Abrir expediente' : 'Nuevo paciente',
      action: () => (recentPatients[0] ? onOpenPatient(recentPatients[0].id) : onNewPatient()),
    },
    {
      index: '03',
      eyebrow: 'Registro clínico',
      title: 'Sesiones y evolución',
      footer: `${sessions.length} sesiones documentadas`,
      accent: 'var(--k4-rose)',
      description:
        'Documenta sesiones cronológicamente, intervenciones aplicadas, respuesta del paciente y tareas terapéuticas vinculadas.',
      decisionTitle: 'CONTINUIDAD CLÍNICA',
      decisionText: 'Selecciona un paciente para añadir una nueva sesión o revisar su evolución.',
      ctaLabel: 'Seleccionar paciente',
      action: () => onNavigate('patients'),
    },
    {
      index: '04',
      eyebrow: 'Espacio reservado',
      title: 'Anotaciones profesionales',
      footer: 'Trazabilidad y privacidad local',
      accent: 'var(--k4-plum)',
      description:
        'Módulo estrictamente diferenciado de los documentos entregables, clasificado por observación, hipótesis, supervisión o seguimiento.',
      decisionTitle: 'CRITERIO PROFESIONAL',
      decisionText: 'Consulta o redacta anotaciones vinculadas a fecha o sesión dentro de cada expediente.',
      ctaLabel: 'Ver expedientes',
      action: () => onNavigate('patients'),
    },
    {
      index: '05',
      eyebrow: 'Conocimiento científico',
      title: 'Biblioteca psicológica',
      footer: `${library.length} referencias en 10 áreas`,
      accent: 'var(--k4-lavender)',
      description:
        'Consulta bibliografía verificada, artículos de acceso abierto, libros de dominio público y agrega nuevos recursos a tu acervo.',
      decisionTitle: 'CONSULTA EDITORIAL',
      decisionText: 'Filtra por disciplina clínica, guarda favoritos y copia referencias bibliográficas.',
      ctaLabel: 'Explorar Biblioteca',
      action: () => onNavigate('library'),
    },
    {
      index: '06',
      eyebrow: 'Intervención práctica',
      title: 'Herramientas terapéuticas TCC',
      footer: `${THERAPEUTIC_TOOLS.length} protocolos interactivos`,
      accent: 'var(--k4-rose)',
      description:
        'Registro de pensamientos, reestructuración cognitiva, activación conductual, respiración 4-2-6 guiada y diario emocional.',
      decisionTitle: 'APLICACIÓN EN CONSULTA',
      decisionText: 'Utiliza cualquier herramienta en sesión y guarda el resultado directamente en el expediente.',
      ctaLabel: 'Abrir Herramientas',
      action: () => onNavigate('tools'),
    },
    {
      index: '07',
      eyebrow: 'Archivo local',
      title: 'Documentos PDF y Word',
      footer: 'Vista previa integrada offline',
      accent: 'var(--k4-lilac)',
      description:
        'Adjunta informes clínicos, PDFs de conservación y documentos Word editables asociados a expedientes o sesiones.',
      decisionTitle: 'CONSERVACIÓN SEGURA',
      decisionText: 'Todos los archivos permanecen en IndexedDB dentro de tu dispositivo.',
      ctaLabel: 'Ir a Expedientes',
      action: () => onNavigate('patients'),
    },
    {
      index: '08',
      eyebrow: 'Portabilidad y resguardo',
      title: 'Respaldos y transferencia',
      footer: 'Exportación .ZIP local',
      accent: 'var(--k4-plum)',
      description:
        'Genera paquetes de respaldo completos o por paciente con todos sus documentos para migrar entre computadora, tablet y Pixel.',
      decisionTitle: 'RESGUARDO LOCAL',
      decisionText: 'Descarga un respaldo completo o restaura uno previo cuando cambies de dispositivo.',
      ctaLabel: 'Gestionar Respaldos',
      action: () => onNavigate('backup'),
    },
  ];

  const activeSlot = matrixSlots[selectedSlotIdx];

  return (
    <div className="dashboard">
      {/* Encabezado editorial con dashboard-hero-banner y texto HTML independiente */}
      <section
        className="card"
        style={{
          position: 'relative',
          overflow: 'hidden',
          background: '#F9F8F3',
          color: '#29272D',
          marginBottom: '20px',
          padding: '26px 28px',
          border: '1px solid rgba(41, 39, 45, 0.12)',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1fr)',
            gap: '20px',
            alignItems: 'center',
          }}
          className="dashboard-hero-grid"
        >
          <div style={{ position: 'relative', zIndex: 2 }}>
            <span className="eyebrow" style={{ color: '#51405F' }}>
              Centro de trabajo clínico · Uso local
            </span>
            <h1 className="page-header__title" style={{ color: '#29272D', marginTop: '4px' }}>
              Estructura clínica, conocimiento y seguimiento en un solo lugar.
            </h1>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '16px' }}>
              <button type="button" className="btn btn--primary" onClick={onNewPatient}>
                <Plus size={16} /> Nuevo paciente
              </button>
              <button
                type="button"
                className="btn btn--secondary"
                style={{ background: '#FAF7F2', color: '#29272D', borderColor: 'rgba(41,39,45,0.18)' }}
                onClick={() => onNavigate('tools')}
              >
                <Wrench size={16} /> Herramienta TCC
              </button>
            </div>
          </div>

          <div
            style={{
              height: '220px',
              borderRadius: 'var(--radius-md)',
              overflow: 'hidden',
              boxShadow: '0 8px 24px rgba(41, 39, 45, 0.08)',
              border: '1px solid rgba(81, 64, 95, 0.12)',
              background: '#F9F8F3',
            }}
          >
            <BrandAssetSlot
              assetKey="dashboardHeroBanner"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: 'center center',
                display: 'block',
              }}
            />
          </div>
        </div>
      </section>

      {/* Buscador principal */}
      <div className="card" style={{ marginBottom: '20px', padding: '14px 18px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Search size={18} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
          <input
            type="search"
            className="input"
            style={{ border: 'none', background: 'transparent', padding: '4px 0', boxShadow: 'none' }}
            placeholder="Buscar paciente por nombre, código o etiqueta, recurso de biblioteca o herramienta TCC..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => setSearchQuery('')}
            >
              Limpiar
            </button>
          )}
        </div>

        {searchResults && (
          <div
            style={{
              marginTop: '14px',
              paddingTop: '14px',
              borderTop: '1px solid var(--border-subtle)',
              display: 'grid',
              gap: '12px',
            }}
          >
            {searchResults.patients.length === 0 &&
            searchResults.library.length === 0 &&
            searchResults.tools.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                No se encontraron coincidencias para "{searchQuery}".
              </p>
            ) : (
              <div className="grid-3">
                {searchResults.patients.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="card card--elevated"
                    style={{ textAlign: 'left', padding: '12px' }}
                    onClick={() => onOpenPatient(p.id)}
                  >
                    <span className="eyebrow">Paciente · {p.code}</span>
                    <div style={{ fontWeight: 600, marginTop: '2px' }}>{p.fullName}</div>
                  </button>
                ))}
                {searchResults.library.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className="card card--elevated"
                    style={{ textAlign: 'left', padding: '12px' }}
                    onClick={() => onNavigate('library')}
                  >
                    <span className="eyebrow">Biblioteca · {r.category}</span>
                    <div style={{ fontWeight: 600, marginTop: '2px' }}>{r.title}</div>
                  </button>
                ))}
                {searchResults.tools.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    className="card card--elevated"
                    style={{ textAlign: 'left', padding: '12px' }}
                    onClick={() => onNavigate('tools')}
                  >
                    <span className="eyebrow">Herramienta · {t.approach}</span>
                    <div style={{ fontWeight: 600, marginTop: '2px' }}>{t.name}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Matriz Editorial (Referencia Visual) */}
      <section aria-label="Mapa de módulos clínicos">
        <div className="editorial-frame">
          <div className="editorial-grid">
            {matrixSlots.map((slot, idx) => {
              const isSelected = idx === selectedSlotIdx;
              return (
                <button
                  key={slot.index}
                  type="button"
                  onClick={() => setSelectedSlotIdx(idx)}
                  onDoubleClick={slot.action}
                  className={`matrix-card ${isSelected ? 'matrix-card--selected' : ''}`}
                  style={{ '--card-accent': slot.accent } as React.CSSProperties}
                >
                  <div>
                    <div className="matrix-card__meta">{slot.eyebrow}</div>
                    <div className="matrix-card__title">{slot.title}</div>
                  </div>
                  <div className="matrix-card__footer">
                    <span>{slot.footer}</span>
                    <ArrowRight size={14} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="spotlight-banner">
          <div className="spotlight-banner__index">{activeSlot.index}</div>
          <div>
            <div className="eyebrow">{activeSlot.eyebrow}</div>
            <h2 className="spotlight-banner__title">{activeSlot.title}</h2>
            <p className="spotlight-banner__desc">{activeSlot.description}</p>
          </div>
          <div className="spotlight-banner__action-col">
            <span className="eyebrow">{activeSlot.decisionTitle}</span>
            <p style={{ fontSize: '0.88rem', fontWeight: 500 }}>{activeSlot.decisionText}</p>
            <div style={{ marginTop: '6px' }}>
              <button type="button" className="btn btn--primary btn--sm" onClick={activeSlot.action}>
                {activeSlot.ctaLabel} <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Segunda fila funcional: Pacientes recientes + Actividad + Espacio gráfico Gemini */}
      <div className="grid-2" style={{ marginTop: '24px' }}>
        <section className="card card--lavender-accent">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '14px',
            }}
          >
            <div>
              <span className="eyebrow">Acceso rápido</span>
              <h2 className="font-serif" style={{ fontSize: '1.35rem' }}>
                Pacientes recientes
              </h2>
            </div>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => onNavigate('patients')}
            >
              Ver todos <ArrowRight size={14} />
            </button>
          </div>

          {recentPatients.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state__title">Sin pacientes activos</div>
              <p className="empty-state__desc">
                Registra un paciente para abrir su expediente psicológico integral.
              </p>
              <button type="button" className="btn btn--primary btn--sm" onClick={onNewPatient}>
                Agregar paciente
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {recentPatients.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onOpenPatient(p.id)}
                  className="card card--elevated"
                  style={{
                    padding: '12px 14px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    textAlign: 'left',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{p.fullName}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {p.code} · {p.occupation || 'Sin ocupación registrada'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="badge badge--lavender">{p.status}</span>
                    <ArrowRight size={15} />
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <div style={{ display: 'grid', gap: '18px' }}>
          <section className="card card--rose-accent">
            <div style={{ marginBottom: '12px' }}>
              <span className="eyebrow">Trazabilidad local</span>
              <h2 className="font-serif" style={{ fontSize: '1.35rem' }}>
                Actividad reciente relevante
              </h2>
            </div>
            {activity.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                Aún no hay movimientos registrados en esta sesión.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: '10px' }}>
                {activity.slice(0, 4).map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '12px',
                      paddingBottom: '8px',
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                      <span style={{ color: 'var(--accent-primary)', marginTop: '2px' }}>
                        {item.type === 'session' ? (
                          <Calendar size={15} />
                        ) : item.type === 'note' ? (
                          <FileText size={15} />
                        ) : item.type === 'backup' ? (
                          <FolderArchive size={15} />
                        ) : item.type === 'tool' ? (
                          <Sparkles size={15} />
                        ) : (
                          <Users size={15} />
                        )}
                      </span>
                      <div>
                        <div style={{ fontSize: '0.86rem', fontWeight: 600 }}>{item.title}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          {item.detail}
                        </div>
                      </div>
                    </div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {new Date(item.timestamp).toLocaleDateString('es-MX')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div
            className="card"
            style={{
              background: '#FAF7F2',
              color: '#29272D',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
              padding: '16px 20px',
            }}
          >
            <BrandAssetSlot
              assetKey="brandLogotipoHorizontal"
              style={{ maxHeight: '58px', width: 'auto', objectFit: 'contain' }}
            />
            <BrandAssetSlot
              assetKey="brandSimboloSecundario"
              style={{ width: '42px', height: '42px', objectFit: 'contain', opacity: 0.85, flexShrink: 0 }}
            />
          </div>
        </div>
      </div>

      {/* Accesos rápidos a Biblioteca y Herramientas */}
      <div className="grid-2" style={{ marginTop: '18px' }}>
        <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '14px' }}>
          <div>
            <span className="eyebrow">Biblioteca psicológica</span>
            <h3 className="font-serif" style={{ fontSize: '1.2rem', marginTop: '2px' }}>
              {library.filter((r) => r.isFavorite).length} favoritos · {library.length} recursos verificados
            </h3>
          </div>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => onNavigate('library')}>
            <BookOpen size={15} /> Consultar
          </button>
        </div>

        <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '14px' }}>
          <div>
            <span className="eyebrow">Herramientas terapéuticas</span>
            <h3 className="font-serif" style={{ fontSize: '1.2rem', marginTop: '2px' }}>
              Protocolos TCC listos para aplicar en sesión
            </h3>
          </div>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => onNavigate('tools')}>
            <Wrench size={15} /> Abrir estudio
          </button>
        </div>
      </div>
    </div>
  );
};
