import React, { useEffect, useState } from 'react';
import { CheckCircle2, Play, RotateCcw, Save, Square, Wind } from 'lucide-react';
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

  // Respiración guiada interactiva 4-2-6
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
          <span className="eyebrow">Intervención clínica práctica</span>
          <h1 className="page-header__title">Herramientas terapéuticas TCC</h1>
          <p className="page-lead" style={{ marginTop: '4px' }}>
            Protocolos interactivos con instrucciones claras para aplicar en sesión y registrar directamente en el expediente.
          </p>
        </div>
        <div style={{ width: '260px', maxWidth: '100%' }}>
          <BrandAssetSlot assetKey="therapyHerramientasIlustracion" compact />
        </div>
      </div>

      {/* Selector de herramientas */}
      <div className="pill-tabs">
        {THERAPEUTIC_TOOLS.map((tool) => (
          <button
            key={tool.key}
            type="button"
            className={`pill-tab ${selectedTool.key === tool.key ? 'pill-tab--active' : ''}`}
            onClick={() => handleSelectTool(tool)}
          >
            {tool.name}
          </button>
        ))}
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        {/* Columna izquierda: Guía clínica y respirador si aplica */}
        <div style={{ display: 'grid', gap: '16px' }}>
          <section className="card card--lavender-accent">
            <span className="eyebrow">{selectedTool.approach}</span>
            <h2 className="font-serif" style={{ fontSize: '1.5rem', marginTop: '4px' }}>
              {selectedTool.name}
            </h2>
            <p style={{ color: 'var(--text-secondary)', marginTop: '8px', fontSize: '0.92rem' }}>
              {selectedTool.shortDesc}
            </p>

            <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid var(--border-subtle)' }}>
              <span className="eyebrow">Instrucciones paso a paso</span>
              <ol style={{ margin: '8px 0 0', paddingLeft: '18px', display: 'grid', gap: '6px', fontSize: '0.88rem' }}>
                {selectedTool.instructions.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>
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
                  transition: 'transform 0.9s ease, background-color 0.6s ease',
                  transform:
                    breathingActive && breathPhase === 'Inhala'
                      ? 'scale(1.12)'
                      : breathingActive && breathPhase === 'Exhala'
                      ? 'scale(0.92)'
                      : 'scale(1)',
                }}
              >
                <strong style={{ fontSize: '1.15rem' }}>{breathPhase}</strong>
                <span className="font-serif" style={{ fontSize: '2.2rem', lineHeight: 1 }}>
                  {breathSec}s
                </span>
              </div>

              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '12px' }}>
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
        </div>

        {/* Columna derecha: Registro vinculado al expediente */}
        <section className="card card--elevated card--plum-accent">
          <span className="eyebrow">Registro en expediente</span>
          <h3 className="font-serif" style={{ fontSize: '1.35rem', marginBottom: '14px' }}>
            Aplicar y guardar resultado
          </h3>

          <form onSubmit={handleSaveApplication} style={{ display: 'grid', gap: '12px' }}>
            <div>
              <label className="field-label">Paciente asociado *</label>
              <select
                required
                className="select"
                value={targetPatientId}
                onChange={(e) => setTargetPatientId(e.target.value)}
              >
                <option value="">Selecciona un paciente...</option>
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
              <label className="field-label">Síntesis clínica del profesional</label>
              <textarea
                className="textarea"
                placeholder="Observaciones sobre la respuesta del paciente (sin diagnósticos automáticos)..."
                value={clinicalSummary}
                onChange={(e) => setClinicalSummary(e.target.value)}
              />
            </div>

            <button type="submit" className="btn btn--primary" style={{ marginTop: '4px' }}>
              <Save size={15} /> Guardar en expediente del paciente
            </button>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <CheckCircle2 size={13} /> Se almacena localmente en IndexedDB dentro del historial del paciente.
            </p>
          </form>
        </section>
      </div>
    </div>
  );
};
