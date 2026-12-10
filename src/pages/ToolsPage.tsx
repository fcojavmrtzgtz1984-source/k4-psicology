import React, { useEffect, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Square,
  Wind,
} from 'lucide-react';
import { Patient, TherapeuticToolDefinition, ToolApplicationRecord } from '../domain/types';
import { THERAPEUTIC_TOOLS } from '../domain/toolsCatalog';
import { UnlockedSession } from '../infrastructure/auth/authService';
import { saveEncryptedToolApp } from '../infrastructure/storage/clinicalVaultService';
import { BrandAssetSlot } from '../components/BrandAssetSlot';

interface ToolsPageProps {
  session: UnlockedSession;
  patients: Patient[];
  preselectedPatientId?: string;
  onNotify: (msg: string) => void;
}

const TOOL_TINTS: Record<TherapeuticToolDefinition['accentColor'], string> = {
  lavender: 'rgba(185, 166, 211, 0.28)',
  lilac: 'rgba(216, 200, 232, 0.42)',
  rose: 'rgba(232, 204, 213, 0.45)',
  plum: 'rgba(81, 64, 95, 0.14)',
};

export const ToolsPage: React.FC<ToolsPageProps> = ({
  session,
  patients,
  preselectedPatientId,
  onNotify,
}) => {
  const [selectedTool, setSelectedTool] = useState<TherapeuticToolDefinition>(THERAPEUTIC_TOOLS[0]);
  const [targetPatientId, setTargetPatientId] = useState<string>(
    preselectedPatientId || patients[0]?.id || ''
  );
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [clinicalSummary, setClinicalSummary] = useState('');

  const [breathingActive, setBreathingActive] = useState(false);
  const [breathPhase, setBreathPhase] = useState<'Inhala' | 'Sostén' | 'Exhala'>('Inhala');
  const [breathSec, setBreathSec] = useState(4);
  const [cycles, setCycles] = useState(0);

  useEffect(() => {
    if (preselectedPatientId) setTargetPatientId(preselectedPatientId);
  }, [preselectedPatientId]);

  useEffect(() => {
    if (!breathingActive) return;
    const timer = window.setInterval(() => {
      setBreathSec((prev) => {
        if (prev > 1) return prev - 1;
        setBreathPhase((phase) => {
          if (phase === 'Inhala') {
            setBreathSec(2);
            return 'Sostén';
          }
          if (phase === 'Sostén') {
            setBreathSec(6);
            return 'Exhala';
          }
          setCycles((c) => c + 1);
          setBreathSec(4);
          return 'Inhala';
        });
        return prev;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [breathingActive]);

  const handleSelectTool = (tool: TherapeuticToolDefinition) => {
    setSelectedTool(tool);
    setResponses({});
    setClinicalSummary('');
  };

  const handleSaveApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetPatientId) {
      onNotify('Selecciona un paciente para asociar la herramienta.');
      return;
    }

    const now = new Date().toISOString();
    const record: ToolApplicationRecord = {
      id: `tapp-${Date.now()}`,
      toolKey: selectedTool.key,
      toolName: selectedTool.name,
      patientId: targetPatientId,
      appliedAt: now,
      responses,
      clinicalSummary:
        clinicalSummary.trim() || `Aplicación de ${selectedTool.name} registrada en consulta.`,
    };

    await saveEncryptedToolApp(session, record);
    setResponses({});
    setClinicalSummary('');
    onNotify('Aplicación terapéutica cifrada y guardada en el expediente del paciente.');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="eyebrow">Acompañamiento psicoexpresivo · Enfoque humanista</span>
          <h1 className="page-header__title">Herramientas de acompañamiento</h1>
          <p className="page-lead" style={{ marginTop: '4px' }}>
            Guías prácticas de autoobservación, expresión emocional y respiración consciente para acompañar procesos personales.
          </p>
        </div>
        <div
          style={{
            width: '280px',
            maxWidth: '100%',
            height: '132px',
            borderRadius: 'var(--radius-lg)',
            overflow: 'hidden',
            border: '1px solid var(--border-subtle)',
            boxShadow: 'var(--shadow-card)',
            background: '#F9F8F3',
          }}
        >
          <BrandAssetSlot
            assetKey="therapyHerramientasIlustracion"
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        </div>
      </div>

      <div className="tools-layout">
        {/* Rail selector de herramientas */}
        <aside className="tools-rail" aria-label="Catálogo de herramientas">
          <div className="tools-group">
            <div className="tools-group__label">Protocolos disponibles ({THERAPEUTIC_TOOLS.length})</div>
            {THERAPEUTIC_TOOLS.map((tool) => {
              const active = selectedTool.key === tool.key;
              return (
                <button
                  key={tool.key}
                  type="button"
                  onClick={() => handleSelectTool(tool)}
                  className={`tool-item ${active ? 'tool-item--active' : ''}`}
                >
                  <span
                    className="tool-item__icon"
                    style={{ '--tool-tint': TOOL_TINTS[tool.accentColor] } as React.CSSProperties}
                  >
                    {tool.key === 'breathing' ? <Wind size={15} /> : tool.key.includes('thought') || tool.key.includes('cognitive') ? <Brain size={15} /> : <Sparkles size={15} />}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="tool-item__name">{tool.name}</div>
                    <div className="tool-item__desc">{tool.shortDesc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Espacio de trabajo de la herramienta seleccionada */}
        <div className="tool-detail">
          <section className="card card--lavender-accent">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span className="eyebrow">{selectedTool.approach}</span>
              <span className="badge badge--lavender">Guía de acompañamiento</span>
            </div>
            <h2 className="font-serif" style={{ fontSize: '1.55rem', marginTop: '4px' }}>
              {selectedTool.name}
            </h2>
            <p style={{ color: 'var(--text-secondary)', marginTop: '8px', fontSize: '0.94rem' }}>
              {selectedTool.shortDesc}
            </p>

            <hr className="divider" />
            <span className="eyebrow" style={{ marginBottom: '10px' }}>Instrucciones paso a paso</span>
            <ol className="steps">
              {selectedTool.instructions.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </section>

          {selectedTool.key === 'breathing' && (
            <section className="card card--rose-accent" style={{ textAlign: 'center' }}>
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
                <Wind size={18} />
                <span className="eyebrow">Guía visual de respiración 4 · 2 · 6</span>
              </div>

              <div
                style={{
                  margin: '20px auto',
                  width: '148px',
                  height: '148px',
                  borderRadius: '50%',
                  background:
                    breathPhase === 'Inhala'
                      ? 'var(--k4-lavender)'
                      : breathPhase === 'Sostén'
                      ? 'var(--k4-lilac)'
                      : 'var(--k4-rose)',
                  color: 'var(--k4-graphite)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'transform 0.9s var(--ease-smooth), background-color 0.6s ease',
                  transform:
                    breathingActive && breathPhase === 'Inhala'
                      ? 'scale(1.12)'
                      : breathingActive && breathPhase === 'Exhala'
                      ? 'scale(0.92)'
                      : 'scale(1)',
                }}
              >
                <strong style={{ fontSize: '1.1rem' }}>{breathPhase}</strong>
                <span className="font-serif" style={{ fontSize: '2.2rem', lineHeight: 1 }}>
                  {breathSec}s
                </span>
              </div>

              <p className="text-sm" style={{ color: 'var(--text-secondary)', marginBottom: '12px' }}>
                Ciclos completados: <strong>{cycles}</strong>
              </p>

              <div style={{ display: 'flex', justifyContent: 'center', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => setBreathingActive(!breathingActive)}
                >
                  {breathingActive ? (
                    <>
                      <Square size={14} /> Pausar
                    </>
                  ) : (
                    <>
                      <Play size={14} /> Iniciar guía
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => {
                    setBreathingActive(false);
                    setBreathPhase('Inhala');
                    setBreathSec(4);
                    setCycles(0);
                  }}
                >
                  <RotateCcw size={14} /> Reiniciar
                </button>
              </div>
            </section>
          )}

          <section className="card card--elevated card--plum-accent">
            <span className="eyebrow">Registro en acompañamiento</span>
            <h3 className="section-title" style={{ marginBottom: '14px' }}>
              Aplicar y guardar resultado
            </h3>

            <form onSubmit={handleSaveApplication} style={{ display: 'grid', gap: '14px' }}>
              <div>
                <label className="field-label">Expresante asociado *</label>
                <select
                  required
                  className="select"
                  value={targetPatientId}
                  onChange={(e) => setTargetPatientId(e.target.value)}
                >
                  <option value="">Selecciona un expresante...</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} ({p.code})
                    </option>
                  ))}
                </select>
              </div>

              {selectedTool.fields.map((field) => (
                <div key={field.name}>
                  <label className="field-label">{field.label}</label>
                  {field.type === 'textarea' ? (
                    <textarea
                      className="textarea"
                      placeholder={field.placeholder}
                      value={responses[field.name] || ''}
                      onChange={(e) => setResponses({ ...responses, [field.name]: e.target.value })}
                    />
                  ) : field.type === 'select' ? (
                    <select
                      className="select"
                      value={responses[field.name] || ''}
                      onChange={(e) => setResponses({ ...responses, [field.name]: e.target.value })}
                    >
                      <option value="">Seleccionar...</option>
                      {field.options?.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className="input"
                      placeholder={field.placeholder}
                      value={responses[field.name] || ''}
                      onChange={(e) => setResponses({ ...responses, [field.name]: e.target.value })}
                    />
                  )}
                </div>
              ))}

              <div>
                <label className="field-label">Síntesis del acompañante</label>
                <textarea
                  className="textarea"
                  placeholder="Observaciones sobre la experiencia del expresante (sin diagnósticos automáticos)..."
                  value={clinicalSummary}
                  onChange={(e) => setClinicalSummary(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <span className="text-xs muted" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle2 size={13} /> Cifrado AES-256-GCM en el registro seleccionado.
                </span>
                <button type="submit" className="btn btn--primary">
                  <Save size={15} /> Guardar en registro
                </button>
              </div>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
};
