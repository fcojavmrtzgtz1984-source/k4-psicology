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
import { Avatar, EmptyState } from '../components/ui';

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

  // Visualización útil: sesiones por mes (últimos 6 meses reales en datos)
  const monthlyBars = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of sessions) {
      const ym = s.date.slice(0, 7);
      counts.set(ym, (counts.get(ym) || 0) + 1);
    }
    const entries = Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6);
    if (entries.length === 0) {
      return [{ label: 'Hoy', value: 0, current: true }];
    }
    const max = Math.max(1, ...entries.map((e) => e[1]));
    return entries.map(([ym, value], i) => ({
      label: ym.slice(5),
      value,
      heightPct: Math.max(14, Math.round((value / max) * 100)),
      current: i === entries.length - 1,
    }));
  }, [sessions]);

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
      eyebrow: 'Directorio de expresantes',
      title: 'Expresantes activos y seguimiento',
      footer: `${activePatients.length} registros vigentes`,
      accent: 'var(--k4-lavender)',
      description:
        'Accede directamente al registro de cada expresante, consulta su proceso cronológico y gestiona acompañamientos o cierres.',
      decisionTitle: 'ACCIÓN INMEDIATA',
      decisionText: 'Abrir el directorio completo o dar de alta un nuevo registro local.',
      ctaLabel: 'Ir a Expresantes',
      action: () => onNavigate('patients'),
    },
    {
      index: '02',
      eyebrow: 'Encuentro reciente',
      title: recentPatients[0] ? recentPatients[0].fullName : 'Sin encuentros recientes',
      footer: recentPatients[0]?.lastSessionDate
        ? `Última sesión: ${recentPatients[0].lastSessionDate}`
        : 'Listo para iniciar',
      accent: 'var(--k4-lilac)',
      description: recentPatients[0]
        ? `Código ${recentPatients[0].code} · Enfoque: ${recentPatients[0].tags.join(', ') || 'Acompañamiento general'}.`
        : 'Crea o selecciona un expresante para abrir su registro completo.',
      decisionTitle: 'REGISTRO DIRECTO',
      decisionText: 'Abre los apartados del proceso, encuentros y anotaciones profesionales sin pasos intermedios.',
      ctaLabel: recentPatients[0] ? 'Abrir registro' : 'Nuevo expresante',
      action: () => (recentPatients[0] ? onOpenPatient(recentPatients[0].id) : onNewPatient()),
    },
    {
      index: '03',
      eyebrow: 'Seguimiento del proceso',
      title: 'Encuentros y evolución',
      footer: `${sessions.length} sesiones documentadas`,
      accent: 'var(--k4-rose)',
      description:
        'Documenta encuentros cronológicamente, dinámicas expresivas, resonancia del expresante y acuerdos entre sesiones.',
      decisionTitle: 'CONTINUIDAD DEL PROCESO',
      decisionText: 'Selecciona un expresante para registrar un nuevo encuentro o revisar su avance.',
      ctaLabel: 'Seleccionar expresante',
      action: () => onNavigate('patients'),
    },
    {
      index: '04',
      eyebrow: 'Espacio reservado',
      title: 'Anotaciones del acompañante',
      footer: 'Trazabilidad y privacidad local',
      accent: 'var(--k4-plum)',
      description:
        'Módulo estrictamente diferenciado de los documentos entregables, clasificado por observación del proceso, comprensión, supervisión o seguimiento.',
      decisionTitle: 'CRITERIO PROFESIONAL',
      decisionText: 'Consulta o redacta anotaciones vinculadas a fecha o encuentro dentro de cada registro.',
      ctaLabel: 'Ver expresantes',
      action: () => onNavigate('patients'),
    },
    {
      index: '05',
      eyebrow: 'Acervo humanista',
      title: 'Biblioteca psicoexpresiva',
      footer: `${library.length} referencias en 10 áreas`,
      accent: 'var(--k4-lavender)',
      description:
        'Consulta bibliografía verificada, textos humanistas, artículos de acceso abierto y agrega nuevos recursos a tu acervo.',
      decisionTitle: 'CONSULTA EDITORIAL',
      decisionText: 'Filtra por disciplina, guarda favoritos y copia referencias bibliográficas.',
      ctaLabel: 'Explorar Biblioteca',
      action: () => onNavigate('library'),
    },
    {
      index: '06',
      eyebrow: 'Dinámicas y reflexión',
      title: 'Herramientas de acompañamiento',
      footer: `${THERAPEUTIC_TOOLS.length} guías interactivas`,
      accent: 'var(--k4-rose)',
      description:
        'Bitácora de pensamientos, identificación de emociones, activación personal, respiración consciente 4-2-6 y diario emocional.',
      decisionTitle: 'APLICACIÓN EN ENCUENTRO',
      decisionText: 'Utiliza cualquier herramienta durante la sesión y guarda el resultado directamente en el registro.',
      ctaLabel: 'Abrir Herramientas',
      action: () => onNavigate('tools'),
    },
    {
      index: '07',
      eyebrow: 'Archivo local',
      title: 'Documentos PDF, Word y Firmas',
      footer: 'Integridad ECDSA & SHA-256',
      accent: 'var(--k4-lilac)',
      description:
        'Adjunta documentos PDF/Word y emite orientaciones o síntesis firmadas criptográficamente.',
      decisionTitle: 'CONSERVACIÓN SEGURA',
      decisionText: 'Todos los archivos permanecen cifrados en IndexedDB dentro de tu dispositivo.',
      ctaLabel: 'Ir a Expresantes',
      action: () => onNavigate('patients'),
    },
    {
      index: '08',
      eyebrow: 'Portabilidad y resguardo',
      title: 'Respaldos cifrados',
      footer: 'Exportación .ZIP local',
      accent: 'var(--k4-plum)',
      description:
        'Genera paquetes de respaldo cifrados completos o por expresante para migrar entre computadora, tablet y Pixel.',
      decisionTitle: 'RESGUARDO LOCAL',
      decisionText: 'Descarga un respaldo cifrado o restaura uno previo con verificación SHA-256.',
      ctaLabel: 'Gestionar Respaldos',
      action: () => onNavigate('backup'),
    },
  ];

  const activeSlot = matrixSlots[selectedSlotIdx];

  return (
    <div className="dashboard">
      {/* Cabecera de bienvenida */}
      <div className="welcome">
        <div>
          <span className="eyebrow">Pedagogía Psicoexpresiva · Corriente Humanista</span>
          <h1 className="page-header__title">Espacio de acompañamiento</h1>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn--secondary" onClick={() => onNavigate('tools')}>
            <Wrench size={15} /> Herramientas
          </button>
          <button type="button" className="btn btn--primary" onClick={onNewPatient}>
            <Plus size={15} /> Nuevo expresante
          </button>
        </div>
      </div>

      {/* Hero Editorial con Video + Buscador integrado */}
      <section className="hero" aria-label="Bienvenida y búsqueda rápida">
        <div className="hero__media">
          <BrandAssetSlot assetKey="dashboardHeroBanner" />
        </div>
        <div className="hero__veil" aria-hidden="true" />
        <div className="hero__content">
          <span className="eyebrow">Bóveda local cifrada · AES-256-GCM</span>
          <h2 className="hero__title">
            Acompañamiento psicoexpresivo, aprendizaje y procesos humanos en un solo lugar.
          </h2>
          <div className="hero__search">
            <Search size={17} style={{ color: '#51405F', flexShrink: 0 }} />
            <input
              type="search"
              placeholder="Buscar expresante, código, biblioteca o herramienta..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery ? (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setSearchQuery('')}>
                Limpiar
              </button>
            ) : (
              <span className="kbd">/</span>
            )}
          </div>
        </div>
      </section>

      {/* Resultados de búsqueda rápida */}
      {searchResults && (
        <div className="search-results">
          {searchResults.patients.length === 0 &&
          searchResults.library.length === 0 &&
          searchResults.tools.length === 0 ? (
            <p className="text-sm muted">No se encontraron coincidencias para "{searchQuery}".</p>
          ) : (
            <div className="grid-3">
              {searchResults.patients.map((p) => (
                <button key={p.id} type="button" className="result-row" onClick={() => onOpenPatient(p.id)}>
                  <Avatar name={p.fullName} size="sm" />
                  <div style={{ minWidth: 0 }}>
                    <div className="list-row__title">{p.fullName}</div>
                    <div className="list-row__meta">Expresante · {p.code}</div>
                  </div>
                </button>
              ))}
              {searchResults.library.map((r) => (
                <button key={r.id} type="button" className="result-row" onClick={() => onNavigate('library')}>
                  <span className="kpi__icon"><BookOpen size={14} /></span>
                  <div style={{ minWidth: 0 }}>
                    <div className="list-row__title">{r.title}</div>
                    <div className="list-row__meta">Biblioteca · {r.category}</div>
                  </div>
                </button>
              ))}
              {searchResults.tools.map((t) => (
                <button key={t.key} type="button" className="result-row" onClick={() => onNavigate('tools')}>
                  <span className="kpi__icon"><Wrench size={14} /></span>
                  <div style={{ minWidth: 0 }}>
                    <div className="list-row__title">{t.name}</div>
                    <div className="list-row__meta">{t.approach}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* KPIs sobrios y útiles */}
      <div className="kpi-grid">
        <button type="button" className="kpi" onClick={() => onNavigate('patients')}>
          <div className="kpi__head">
            <span className="eyebrow">Expresantes activos</span>
            <span className="kpi__icon"><Users size={15} /></span>
          </div>
          <div className="kpi__value">{activePatients.length}</div>
          <div className="kpi__label">{patients.length} registros totales</div>
        </button>

        <button type="button" className="kpi" onClick={() => onNavigate('patients')}>
          <div className="kpi__head">
            <span className="eyebrow">Encuentros</span>
            <span className="kpi__icon"><Calendar size={15} /></span>
          </div>
          <div className="kpi__value">{sessions.length}</div>
          <div className="kpi__label">Documentados cronológicamente</div>
        </button>

        <button type="button" className="kpi" onClick={() => onNavigate('library')}>
          <div className="kpi__head">
            <span className="eyebrow">Biblioteca</span>
            <span className="kpi__icon"><BookOpen size={15} /></span>
          </div>
          <div className="kpi__value">{library.length}</div>
          <div className="kpi__label">{library.filter((r) => r.isFavorite).length} favoritos guardados</div>
        </button>

        <button type="button" className="kpi" onClick={() => onNavigate('tools')}>
          <div className="kpi__head">
            <span className="eyebrow">Herramientas</span>
            <span className="kpi__icon"><Wrench size={15} /></span>
          </div>
          <div className="kpi__value">{THERAPEUTIC_TOOLS.length}</div>
          <div className="kpi__label">Recursos para acompañar procesos</div>
        </button>
      </div>

      {/* Matriz Editorial (Referencia Visual) */}
      <section aria-label="Mapa de módulos clínicos" style={{ marginBottom: 'var(--space-8)' }}>
        <div className="section-head">
          <div>
            <span className="eyebrow">Mapa de acompañamiento</span>
            <h2 className="section-title">Módulos de la plataforma</h2>
          </div>
          <span className="text-xs muted">Selecciona una tarjeta para ver detalle y acceso rápido</span>
        </div>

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
                    <div className="matrix-card__index">{slot.index}</div>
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

        <div key={activeSlot.index} className="spotlight-banner">
          <div className="spotlight-banner__index">{activeSlot.index}</div>
          <div>
            <div className="eyebrow">{activeSlot.eyebrow}</div>
            <h3 className="spotlight-banner__title">{activeSlot.title}</h3>
            <p className="spotlight-banner__desc">{activeSlot.description}</p>
          </div>
          <div className="spotlight-banner__action-col">
            <span className="eyebrow">{activeSlot.decisionTitle}</span>
            <p className="text-sm" style={{ fontWeight: 500 }}>{activeSlot.decisionText}</p>
            <div style={{ marginTop: '6px' }}>
              <button type="button" className="btn btn--primary btn--sm" onClick={activeSlot.action}>
                {activeSlot.ctaLabel} <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Segunda fila: Pacientes recientes + Gráfica útil & Actividad */}
      <div className="dash-grid">
        <section className="card card--lavender-accent">
          <div className="section-head">
            <div>
              <span className="eyebrow">Acceso rápido</span>
              <h2 className="section-title">Expresantes recientes</h2>
            </div>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => onNavigate('patients')}>
              Ver todos <ArrowRight size={14} />
            </button>
          </div>

          {recentPatients.length === 0 ? (
            <EmptyState
              title="Sin expresantes activos"
              description="Registra un expresante para abrir su registro de acompañamiento integral."
              action={
                <button type="button" className="btn btn--primary btn--sm" onClick={onNewPatient}>
                  Agregar expresante
                </button>
              }
            />
          ) : (
            <div className="list">
              {recentPatients.map((p) => (
                <button key={p.id} type="button" className="list-row" onClick={() => onOpenPatient(p.id)}>
                  <Avatar name={p.fullName} />
                  <div className="list-row__main">
                    <div className="list-row__title">{p.fullName}</div>
                    <div className="list-row__meta">
                      {p.code} · {p.occupation || 'Sin ocupación registrada'}
                    </div>
                  </div>
                  <div className="list-row__side">
                    <span className="list-row__tags badge badge--lavender">
                      <span className={`status-dot status-dot--${p.status}`} />
                      {p.status}
                    </span>
                    <ArrowRight size={15} />
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <div className="stack">
          {/* Gráfica minimalista de sesiones */}
          <section className="card">
            <span className="eyebrow">Ritmo de acompañamiento</span>
            <h2 className="section-title" style={{ marginBottom: '8px' }}>Encuentros por periodo</h2>
            <div className="bars">
              {monthlyBars.map((b, i) => (
                <div key={`${b.label}-${i}`} className="bars__col">
                  <span className="bars__value">{b.value}</span>
                  <div
                    className={`bars__bar ${b.current ? 'bars__bar--current' : ''}`}
                    style={{ height: `${'heightPct' in b ? b.heightPct : 14}%` }}
                    title={`${b.label}: ${b.value} sesiones`}
                  />
                  <span className="bars__label">{b.label}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Actividad reciente */}
          <section className="card card--rose-accent">
            <span className="eyebrow">Trazabilidad local</span>
            <h2 className="section-title" style={{ marginBottom: '14px' }}>Actividad reciente</h2>
            {activity.length === 0 ? (
              <p className="text-sm muted">Aún no hay movimientos registrados en esta sesión.</p>
            ) : (
              <div className="timeline">
                {activity.slice(0, 4).map((item) => (
                  <div key={item.id} className="timeline-item">
                    <div className="timeline-item__dot">
                      {item.type === 'session' ? (
                        <Calendar size={13} />
                      ) : item.type === 'note' ? (
                        <FileText size={13} />
                      ) : item.type === 'backup' ? (
                        <FolderArchive size={13} />
                      ) : item.type === 'tool' ? (
                        <Sparkles size={13} />
                      ) : (
                        <Users size={13} />
                      )}
                    </div>
                    <div>
                      <div className="timeline-item__title">{item.title}</div>
                      <div className="timeline-item__meta">
                        {item.detail} · {new Date(item.timestamp).toLocaleDateString('es-MX')}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Sello de identidad */}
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
              style={{ maxHeight: '52px', width: 'auto', objectFit: 'contain' }}
            />
            <BrandAssetSlot
              assetKey="brandSimboloSecundario"
              style={{ width: '38px', height: '38px', objectFit: 'contain', opacity: 0.85, flexShrink: 0 }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
