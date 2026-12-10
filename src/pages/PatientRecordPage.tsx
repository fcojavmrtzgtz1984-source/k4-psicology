import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileText,
  History,
  Lock,
  Plus,
  Save,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  ClinicalDocument,
  ClinicalRecord,
  ConsultationDraft,
  DocumentCategory,
  FormalClinicalDocument,
  Patient,
  PatientCustomField,
  ProfessionalNote,
  ProfessionalNoteCategory,
  SessionRecord,
  ToolApplicationRecord,
  UserAccount,
} from '../domain/types';
import { UnlockedSession } from '../infrastructure/auth/authService';
import {
  deleteEncryptedDocument,
  deleteEncryptedDraft,
  getEncryptedClinicalRecord,
  getEncryptedDraft,
  grantPatientAccessToDoctor,
  listEncryptedDocuments,
  listEncryptedFormalDocs,
  listEncryptedNotes,
  listEncryptedSessions,
  listEncryptedToolApps,
  saveEncryptedClinicalRecord,
  saveEncryptedDocument,
  saveEncryptedDraft,
  saveEncryptedNote,
  saveEncryptedPatient,
  saveEncryptedSession,
} from '../infrastructure/storage/clinicalVaultService';
import { listUsers } from '../infrastructure/storage/secureDb';
import { renderDocxToHtml, renderPdfPagesToCanvases } from '../infrastructure/documents/documentPreview';
import { FormalDocumentsPanel } from '../components/FormalDocumentsPanel';
import { Avatar } from '../components/ui';

interface PatientRecordPageProps {
  session: UnlockedSession;
  patient: Patient;
  onPatientUpdated: (patient: Patient) => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
  onGoToTools: (patientId: string) => void;
}

type RecordTab =
  | 'resumen'
  | 'clinica'
  | 'sesiones'
  | 'anotaciones'
  | 'recetas'
  | 'documentos'
  | 'herramientas';

const NOTE_CATEGORY_LABELS: Record<ProfessionalNoteCategory, string> = {
  observacion_clinica: 'Observación del proceso',
  hipotesis_trabajo: 'Comprensión psicoexpresiva',
  supervision: 'Supervisión / interconsulta',
  contratransferencia: 'Resonancia del acompañante',
  seguimiento_interno: 'Seguimiento interno',
};

const DOC_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  consulta_conservacion: 'PDF · Consulta y conservación',
  editable_word: 'Word · Documento editable',
  asociado_sesion: 'Asociado a encuentro',
  informe_clinico: 'Síntesis / documento del proceso',
};

function createEmptyRecord(patientId: string): ClinicalRecord {
  return {
    patientId,
    identificationNotes: '',
    referralSource: '',
    generalInfo: {
      livingSituation: '',
      supportNetwork: '',
      educationLevel: '',
      medicalConditions: '',
      currentMedication: '',
    },
    clinicalHistory: {
      personalHistory: '',
      familyHistory: '',
      previousTreatments: '',
      developmentalNotes: '',
    },
    consultationReason: {
      chiefComplaint: '',
      onsetAndCourse: '',
      precipitatingFactors: '',
    },
    initialEvaluation: {
      mentalStatusSummary: '',
      functioningAreas: '',
      instrumentsApplied: '',
      strengthsAndResources: '',
    },
    hypothesesAndObservations: '',
    therapeuticObjectives: [],
    treatmentPlan: {
      approach: '',
      frequency: '',
      modality: 'presencial',
      plannedInterventions: '',
    },
    evolutionSummary: '',
    treatmentHistory: [],
    followUp: {
      nextReviewDate: '',
      maintenancePlan: '',
      relapsePreventionNotes: '',
    },
    updatedAt: new Date().toISOString(),
  };
}

export const PatientRecordPage: React.FC<PatientRecordPageProps> = ({
  session,
  patient,
  onPatientUpdated,
  onBack,
  onNotify,
  onGoToTools,
}) => {
  const [activeTab, setActiveTab] = useState<RecordTab>('resumen');
  const [record, setRecord] = useState<ClinicalRecord>(() => createEmptyRecord(patient.id));
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [notes, setNotes] = useState<ProfessionalNote[]>([]);
  const [documents, setDocuments] = useState<ClinicalDocument[]>([]);
  const [formalDocs, setFormalDocs] = useState<FormalClinicalDocument[]>([]);
  const [toolApps, setToolApps] = useState<ToolApplicationRecord[]>([]);
  const [pendingDraft, setPendingDraft] = useState<ConsultationDraft | null>(null);
  const [otherDoctors, setOtherDoctors] = useState<UserAccount[]>([]);
  const [shareDoctorId, setShareDoctorId] = useState('');
  const [customFields, setCustomFields] = useState<PatientCustomField[]>(patient.customFields || []);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldValue, setNewFieldValue] = useState('');
  const [saving, setSaving] = useState(false);

  // Modales locales
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<SessionRecord | null>(null);
  const [sessionForm, setSessionForm] = useState<Partial<SessionRecord>>({});

  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<ProfessionalNote | null>(null);
  const [noteForm, setNoteForm] = useState<Partial<ProfessionalNote>>({
    category: 'observacion_clinica',
    date: new Date().toISOString().slice(0, 10),
  });

  // Documentos
  const [docCategory, setDocCategory] = useState<DocumentCategory>('consulta_conservacion');
  const [docSessionId, setDocSessionId] = useState<string>('');
  const [docNotes, setDocNotes] = useState('');
  const [previewDoc, setPreviewDoc] = useState<ClinicalDocument | null>(null);
  const [docxHtml, setDocxHtml] = useState<string>('');
  const [pdfPageCount, setPdfPageCount] = useState<number | null>(null);
  const pdfContainerRef = useRef<HTMLDivElement | null>(null);

  // Nuevo objetivo / historial de tratamientos
  const [newObjectiveTitle, setNewObjectiveTitle] = useState('');
  const [newObjectiveArea, setNewObjectiveArea] = useState('');
  const [newHistoryPeriod, setNewHistoryPeriod] = useState('');
  const [newHistoryType, setNewHistoryType] = useState('');
  const [newHistoryOutcome, setNewHistoryOutcome] = useState('');

  useEffect(() => {
    let active = true;
    setCustomFields(patient.customFields || []);
    async function loadAll() {
      const [rec, ses, nts, docs, fDocs, apps, draft, users] = await Promise.all([
        getEncryptedClinicalRecord(session, patient.id),
        listEncryptedSessions(session, patient.id),
        listEncryptedNotes(session, patient.id),
        listEncryptedDocuments(session, patient.id),
        listEncryptedFormalDocs(session, patient.id),
        listEncryptedToolApps(session, patient.id),
        getEncryptedDraft(session, patient.id),
        listUsers(),
      ]);
      if (!active) return;
      setRecord(rec || createEmptyRecord(patient.id));
      setSessions(ses);
      setNotes(nts);
      setDocuments(docs);
      setFormalDocs(fDocs);
      setToolApps(apps);
      setPendingDraft(draft || null);
      setOtherDoctors(
        users.filter((u) => u.role === 'doctor' && u.isActive && !patient.authorizedDoctorIds.includes(u.id))
      );
    }
    loadAll();
    return () => {
      active = false;
    };
  }, [session, patient.id, patient.customFields, patient.authorizedDoctorIds]);

  const handleSaveRecord = async () => {
    setSaving(true);
    const updated: ClinicalRecord = { ...record, updatedAt: new Date().toISOString() };
    await saveEncryptedClinicalRecord(session, updated);
    const updatedPat: Patient = { ...patient, customFields, updatedAt: new Date().toISOString() };
    await saveEncryptedPatient(session, updatedPat);
    onPatientUpdated(updatedPat);
    setRecord(updated);
    setSaving(false);
    onNotify('Expediente cifrado (AES-256-GCM) y guardado en IndexedDB.');
  };

  // --- Sesiones ---
  const openNewSession = () => {
    setEditingSession(null);
    setSessionForm({
      date: new Date().toISOString().slice(0, 10),
      durationMinutes: 50,
      modality: 'presencial',
      progressIndicator: 'estable',
      sessionNumber: sessions.length + 1,
    });
    setSessionModalOpen(true);
  };

  const openEditSession = (s: SessionRecord) => {
    setEditingSession(s);
    setSessionForm(s);
    setSessionModalOpen(true);
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    const sesData: SessionRecord = {
      id: editingSession ? editingSession.id : `ses-${Date.now()}`,
      patientId: patient.id,
      sessionNumber: Number(sessionForm.sessionNumber || sessions.length + 1),
      date: sessionForm.date || now.slice(0, 10),
      durationMinutes: Number(sessionForm.durationMinutes || 50),
      modality: (sessionForm.modality as 'presencial' | 'en_linea') || 'presencial',
      focusTopic: sessionForm.focusTopic || 'Sesión de seguimiento',
      summary: sessionForm.summary || '',
      interventionsUsed: sessionForm.interventionsUsed || '',
      patientResponse: sessionForm.patientResponse || '',
      homeworkAssigned: sessionForm.homeworkAssigned || '',
      progressIndicator:
        (sessionForm.progressIndicator as SessionRecord['progressIndicator']) || 'estable',
      createdAt: editingSession ? editingSession.createdAt : now,
      updatedAt: now,
    };
    await saveEncryptedSession(session, sesData, true);
    const updatedPat: Patient = { ...patient, lastSessionDate: sesData.date, updatedAt: now };
    await saveEncryptedPatient(session, updatedPat);
    onPatientUpdated(updatedPat);
    await deleteEncryptedDraft(session, patient.id);
    setPendingDraft(null);
    setSessions(await listEncryptedSessions(session, patient.id));
    setSessionModalOpen(false);
    onNotify('Consulta cerrada, cifrada y guardada en el expediente.');
  };

  // Auto-guardado cifrado de borrador de sesión en trabajo
  useEffect(() => {
    if (!sessionModalOpen || editingSession) return;
    const timer = window.setTimeout(() => {
      const draft: ConsultationDraft = {
        id: `draft:${patient.id}:${session.user.id}`,
        patientId: patient.id,
        doctorId: session.user.id,
        savedAt: new Date().toISOString(),
        draftSession: sessionForm,
      };
      saveEncryptedDraft(session, draft).then(() => setPendingDraft(draft)).catch(() => {});
    }, 600);
    return () => window.clearTimeout(timer);
  }, [sessionModalOpen, editingSession, sessionForm, patient.id, session]);

  // --- Anotaciones profesionales ---
  const openNewNote = () => {
    setEditingNote(null);
    setNoteForm({
      category: 'observacion_clinica',
      date: new Date().toISOString().slice(0, 10),
      title: '',
      content: '',
      sessionId: '',
    });
    setNoteModalOpen(true);
  };

  const openEditNote = (n: ProfessionalNote) => {
    setEditingNote(n);
    setNoteForm(n);
    setNoteModalOpen(true);
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteForm.title?.trim() || !noteForm.content?.trim()) return;
    const now = new Date().toISOString();
    const editHistory = editingNote ? [...editingNote.editHistory] : [];
    if (editingNote && editingNote.content !== noteForm.content) {
      editHistory.push({
        editedAt: now,
        previousContentPreview: editingNote.content.slice(0, 140),
      });
    }

    const note: ProfessionalNote = {
      id: editingNote ? editingNote.id : `note-${Date.now()}`,
      patientId: patient.id,
      sessionId: noteForm.sessionId || undefined,
      date: noteForm.date || now.slice(0, 10),
      category: (noteForm.category as ProfessionalNoteCategory) || 'observacion_clinica',
      title: noteForm.title.trim(),
      content: noteForm.content.trim(),
      createdAt: editingNote ? editingNote.createdAt : now,
      updatedAt: now,
      editHistory,
    };

    await saveEncryptedNote(session, note);
    setNotes(await listEncryptedNotes(session, patient.id));
    setNoteModalOpen(false);
    onNotify('Anotación profesional cifrada y guardada con trazabilidad.');
  };

  // --- Documentos ---
  const handleUploadDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    const fileType = ext === 'pdf' ? 'pdf' : ext === 'docx' || ext === 'doc' ? 'docx' : 'other';
    const now = new Date().toISOString();

    const doc: ClinicalDocument = {
      id: `doc-${Date.now()}`,
      patientId: patient.id,
      sessionId: docSessionId || undefined,
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      fileType,
      category: fileType === 'docx' && docCategory === 'consulta_conservacion' ? 'editable_word' : docCategory,
      sizeBytes: file.size,
      version: 1,
      notes: docNotes.trim() || undefined,
      blob: file,
      uploadedAt: now,
      updatedAt: now,
    };

    await saveEncryptedDocument(session, doc);
    setDocuments(await listEncryptedDocuments(session, patient.id));
    setDocNotes('');
    e.target.value = '';
    onNotify(`Documento "${file.name}" cifrado y guardado localmente.`);
  };

  const handleOpenPreview = async (doc: ClinicalDocument) => {
    setPreviewDoc(doc);
    setDocxHtml('');
    setPdfPageCount(null);
    if (doc.fileType === 'docx') {
      try {
        const html = await renderDocxToHtml(doc.blob);
        setDocxHtml(html);
      } catch {
        setDocxHtml('<p>No fue posible convertir este archivo Word para vista previa. Puedes descargarlo para editarlo.</p>');
      }
    }
  };

  useEffect(() => {
    if (previewDoc?.fileType === 'pdf' && pdfContainerRef.current) {
      renderPdfPagesToCanvases(previewDoc.blob, pdfContainerRef.current)
        .then((pages) => setPdfPageCount(pages))
        .catch(() => setPdfPageCount(0));
    }
  }, [previewDoc]);

  const handleDownloadDoc = (doc: ClinicalDocument) => {
    const url = URL.createObjectURL(doc.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteDoc = async (id: string) => {
    await deleteEncryptedDocument(session, patient.id, id);
    setDocuments(await listEncryptedDocuments(session, patient.id));
    onNotify('Documento eliminado del expediente local.');
  };

  const handleShareWithDoctor = async () => {
    const target = otherDoctors.find((d) => d.id === shareDoctorId);
    if (!target) return;
    const updatedPat = await grantPatientAccessToDoctor(session, patient, target);
    onPatientUpdated(updatedPat);
    setShareDoctorId('');
    onNotify(`Acceso criptográfico otorgado a ${target.displayName}.`);
  };

  const addObjective = () => {
    if (!newObjectiveTitle.trim()) return;
    setRecord({
      ...record,
      therapeuticObjectives: [
        ...record.therapeuticObjectives,
        {
          id: `obj-${Date.now()}`,
          title: newObjectiveTitle.trim(),
          area: newObjectiveArea.trim() || 'Clínica',
          status: 'en_progreso',
        },
      ],
    });
    setNewObjectiveTitle('');
    setNewObjectiveArea('');
  };

  const addTreatmentHistory = () => {
    if (!newHistoryPeriod.trim() || !newHistoryType.trim()) return;
    setRecord({
      ...record,
      treatmentHistory: [
        ...record.treatmentHistory,
        {
          id: `th-${Date.now()}`,
          period: newHistoryPeriod.trim(),
          type: newHistoryType.trim(),
          institutionOrSpecialist: 'Registro histórico',
          outcome: newHistoryOutcome.trim() || 'Sin detalle adicional',
        },
      ],
    });
    setNewHistoryPeriod('');
    setNewHistoryType('');
    setNewHistoryOutcome('');
  };

  return (
    <div>
      {/* Cabecera de identidad del expresante */}
      <button type="button" className="back-link" onClick={onBack}>
        <ArrowLeft size={15} /> Volver a Expresantes
      </button>

      <section className="patient-hero">
        <Avatar name={patient.fullName} size="lg" muted={patient.status === 'archivado'} />

        <div style={{ minWidth: 0 }}>
          <div className="patient-hero__badges">
            <span className="badge badge--plum" style={{ fontVariantNumeric: 'tabular-nums' }}>{patient.code}</span>
            <span className="badge badge--lavender">
              <span className={`status-dot status-dot--${patient.status}`} />
              {patient.status}
            </span>
            <span className="eyebrow">Registro del Expresante</span>
          </div>
          <h1 className="patient-hero__name">{patient.fullName}</h1>
          <div className="patient-hero__facts">
            {patient.age && <span>Edad: <strong>{patient.age} años</strong></span>}
            <span>Ocupación: <strong>{patient.occupation || 'Sin especificar'}</strong></span>
            <span>Encuentros: <strong>{sessions.length}</strong></span>
            <span>Notas privadas: <strong>{notes.length}</strong></span>
            <span>Documentos: <strong>{formalDocs.length + documents.length}</strong></span>
          </div>
        </div>

        <div className="patient-hero__actions">
          <button type="button" className="btn btn--secondary" onClick={() => onGoToTools(patient.id)}>
            <Wrench size={15} /> Herramienta de acompañamiento
          </button>
          <button type="button" className="btn btn--primary" onClick={handleSaveRecord} disabled={saving}>
            <Save size={15} /> {saving ? 'Guardando...' : 'Guardar registro'}
          </button>
        </div>
      </section>

      {/* Pestañas segmentadas */}
      <div className="pill-tabs">
        <button
          type="button"
          className={`pill-tab ${activeTab === 'resumen' ? 'pill-tab--active' : ''}`}
          onClick={() => setActiveTab('resumen')}
        >
          1–2. Identificación y Contexto
        </button>
        <button
          type="button"
          className={`pill-tab ${activeTab === 'clinica' ? 'pill-tab--active' : ''}`}
          onClick={() => setActiveTab('clinica')}
        >
          3–8, 10, 13–14. Proceso y Ruta
        </button>
        <button
          type="button"
          className={`pill-tab ${activeTab === 'sesiones' ? 'pill-tab--active' : ''}`}
          onClick={() => setActiveTab('sesiones')}
        >
          <span>9. Encuentros</span>
          <span className="pill-tab__count">{sessions.length}</span>
        </button>
        <button
          type="button"
          className={`pill-tab ${activeTab === 'anotaciones' ? 'pill-tab--active' : ''}`}
          onClick={() => setActiveTab('anotaciones')}
        >
          <span>11. Anotaciones</span>
          <span className="pill-tab__count">{notes.length}</span>
        </button>
        <button
          type="button"
          className={`pill-tab ${activeTab === 'recetas' ? 'pill-tab--active' : ''}`}
          onClick={() => setActiveTab('recetas')}
        >
          <span>Orientaciones y Firmas</span>
          <span className="pill-tab__count">{formalDocs.length}</span>
        </button>
        <button
          type="button"
          className={`pill-tab ${activeTab === 'documentos' ? 'pill-tab--active' : ''}`}
          onClick={() => setActiveTab('documentos')}
        >
          <span>12. Adjuntos</span>
          <span className="pill-tab__count">{documents.length}</span>
        </button>
        <button
          type="button"
          className={`pill-tab ${activeTab === 'herramientas' ? 'pill-tab--active' : ''}`}
          onClick={() => setActiveTab('herramientas')}
        >
          <span>Herramientas</span>
          <span className="pill-tab__count">{toolApps.length}</span>
        </button>
      </div>

      {/* TAB 1: Identificación e Información General */}
      {activeTab === 'resumen' && (
        <div className="grid-2">
          <section className="card card--lavender-accent" style={{ display: 'grid', gap: '12px' }}>
            <div>
              <span className="eyebrow">Apartado 01</span>
              <h2 className="font-serif" style={{ fontSize: '1.3rem' }}>
                Datos de identificación
              </h2>
            </div>
            <div className="form-grid">
              <div>
                <span className="field-label">Nombre completo</span>
                <div>{patient.fullName}</div>
              </div>
              <div>
                <span className="field-label">Fecha de nacimiento</span>
                <div>{patient.birthDate || 'No registrada'}</div>
              </div>
              <div>
                <span className="field-label">Teléfono</span>
                <div>{patient.phone || 'No registrado'}</div>
              </div>
              <div>
                <span className="field-label">Correo</span>
                <div>{patient.email || 'No registrado'}</div>
              </div>
            </div>
            <div>
              <span className="field-label">Contacto de emergencia</span>
              <div>{patient.emergencyContact || 'No registrado'}</div>
            </div>
            <div>
              <label className="field-label">Motivo de derivación / fuente</label>
              <input
                className="input"
                value={record.referralSource}
                onChange={(e) => setRecord({ ...record, referralSource: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">Notas de identificación del proceso</label>
              <textarea
                className="textarea"
                value={record.identificationNotes}
                onChange={(e) => setRecord({ ...record, identificationNotes: e.target.value })}
              />
            </div>

            {/* Campos extensibles del paciente + co-autorización */}
            <div style={{ paddingTop: '10px', borderTop: '1px solid var(--border-subtle)', display: 'grid', gap: '8px' }}>
              <span className="eyebrow">Campos adicionales del expresante</span>
              {customFields.map((cf) => (
                <div key={cf.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '0.86rem', background: 'var(--bg-surface-subtle)', padding: '6px 10px', borderRadius: '6px' }}>
                  <span><strong>{cf.label}:</strong> {cf.value}</span>
                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setCustomFields(customFields.filter((x) => x.id !== cf.id))}>Quitar</button>
                </div>
              ))}
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <input className="input" style={{ flex: '1 1 120px' }} placeholder="Campo (ej. Lateralidad)" value={newFieldLabel} onChange={(e) => setNewFieldLabel(e.target.value)} />
                <input className="input" style={{ flex: '1 1 140px' }} placeholder="Valor" value={newFieldValue} onChange={(e) => setNewFieldValue(e.target.value)} />
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => {
                    if (!newFieldLabel.trim() || !newFieldValue.trim()) return;
                    setCustomFields([...customFields, { id: `cf-${Date.now()}`, label: newFieldLabel.trim(), value: newFieldValue.trim() }]);
                    setNewFieldLabel('');
                    setNewFieldValue('');
                  }}
                >
                  <Plus size={14} /> Agregar
                </button>
              </div>
            </div>

            {otherDoctors.length > 0 && (
              <div style={{ paddingTop: '10px', borderTop: '1px solid var(--border-subtle)', display: 'grid', gap: '8px' }}>
                <span className="eyebrow">Autorizar acceso a otro doctor (sin compartir contraseña)</span>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <select className="select" value={shareDoctorId} onChange={(e) => setShareDoctorId(e.target.value)}>
                    <option value="">Seleccionar doctor...</option>
                    {otherDoctors.map((d) => (
                      <option key={d.id} value={d.id}>{d.displayName} (Céd. {d.doctorProfile?.professionalLicense})</option>
                    ))}
                  </select>
                  <button type="button" className="btn btn--secondary btn--sm" disabled={!shareDoctorId} onClick={handleShareWithDoctor}>
                    Autorizar
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="card card--rose-accent" style={{ display: 'grid', gap: '12px' }}>
            <div>
              <span className="eyebrow">Apartado 02</span>
              <h2 className="font-serif" style={{ fontSize: '1.3rem' }}>
                Información general
              </h2>
            </div>
            <div>
              <label className="field-label">Situación habitacional y convivencia</label>
              <input
                className="input"
                value={record.generalInfo.livingSituation}
                onChange={(e) =>
                  setRecord({
                    ...record,
                    generalInfo: { ...record.generalInfo, livingSituation: e.target.value },
                  })
                }
              />
            </div>
            <div>
              <label className="field-label">Red de apoyo</label>
              <input
                className="input"
                value={record.generalInfo.supportNetwork}
                onChange={(e) =>
                  setRecord({
                    ...record,
                    generalInfo: { ...record.generalInfo, supportNetwork: e.target.value },
                  })
                }
              />
            </div>
            <div>
              <label className="field-label">Escolaridad / formación</label>
              <input
                className="input"
                value={record.generalInfo.educationLevel}
                onChange={(e) =>
                  setRecord({
                    ...record,
                    generalInfo: { ...record.generalInfo, educationLevel: e.target.value },
                  })
                }
              />
            </div>
            <div>
              <label className="field-label">Condiciones médicas relevantes</label>
              <textarea
                className="textarea"
                value={record.generalInfo.medicalConditions}
                onChange={(e) =>
                  setRecord({
                    ...record,
                    generalInfo: { ...record.generalInfo, medicalConditions: e.target.value },
                  })
                }
              />
            </div>
            <div>
              <label className="field-label">Medicación actual</label>
              <input
                className="input"
                value={record.generalInfo.currentMedication}
                onChange={(e) =>
                  setRecord({
                    ...record,
                    generalInfo: { ...record.generalInfo, currentMedication: e.target.value },
                  })
                }
              />
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: Historia, Motivo, Evaluación, Hipótesis, Objetivos, Plan, Evolución, Historial y Seguimiento */}
      {activeTab === 'clinica' && (
        <div style={{ display: 'grid', gap: '18px' }}>
          <div className="grid-2">
            <section className="card card--lavender-accent" style={{ display: 'grid', gap: '10px' }}>
              <span className="eyebrow">Apartado 03</span>
              <h2 className="font-serif" style={{ fontSize: '1.3rem' }}>
                Registro del proceso y antecedentes
              </h2>
              <div>
                <label className="field-label">Antecedentes personales</label>
                <textarea
                  className="textarea"
                  value={record.clinicalHistory.personalHistory}
                  onChange={(e) =>
                    setRecord({
                      ...record,
                      clinicalHistory: { ...record.clinicalHistory, personalHistory: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label className="field-label">Antecedentes familiares</label>
                <textarea
                  className="textarea"
                  value={record.clinicalHistory.familyHistory}
                  onChange={(e) =>
                    setRecord({
                      ...record,
                      clinicalHistory: { ...record.clinicalHistory, familyHistory: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label className="field-label">Notas del desarrollo</label>
                <textarea
                  className="textarea"
                  value={record.clinicalHistory.developmentalNotes}
                  onChange={(e) =>
                    setRecord({
                      ...record,
                      clinicalHistory: { ...record.clinicalHistory, developmentalNotes: e.target.value },
                    })
                  }
                />
              </div>
            </section>

            <section className="card card--rose-accent" style={{ display: 'grid', gap: '10px' }}>
              <span className="eyebrow">Apartado 04</span>
              <h2 className="font-serif" style={{ fontSize: '1.3rem' }}>
                Motivo de acompañamiento
              </h2>
              <div>
                <label className="field-label">Motivo principal</label>
                <textarea
                  className="textarea"
                  value={record.consultationReason.chiefComplaint}
                  onChange={(e) =>
                    setRecord({
                      ...record,
                      consultationReason: { ...record.consultationReason, chiefComplaint: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label className="field-label">Inicio y curso</label>
                <textarea
                  className="textarea"
                  value={record.consultationReason.onsetAndCourse}
                  onChange={(e) =>
                    setRecord({
                      ...record,
                      consultationReason: { ...record.consultationReason, onsetAndCourse: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label className="field-label">Factores precipitantes</label>
                <textarea
                  className="textarea"
                  value={record.consultationReason.precipitatingFactors}
                  onChange={(e) =>
                    setRecord({
                      ...record,
                      consultationReason: {
                        ...record.consultationReason,
                        precipitatingFactors: e.target.value,
                      },
                    })
                  }
                />
              </div>
            </section>
          </div>

          <div className="grid-2">
            <section className="card" style={{ display: 'grid', gap: '10px' }}>
              <span className="eyebrow">Apartado 05</span>
              <h2 className="font-serif" style={{ fontSize: '1.3rem' }}>
                Apreciación inicial del proceso
              </h2>
              <div>
                <label className="field-label">Observación del encuentro inicial</label>
                <textarea
                  className="textarea"
                  value={record.initialEvaluation.mentalStatusSummary}
                  onChange={(e) =>
                    setRecord({
                      ...record,
                      initialEvaluation: { ...record.initialEvaluation, mentalStatusSummary: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label className="field-label">Áreas de funcionamiento</label>
                <textarea
                  className="textarea"
                  value={record.initialEvaluation.functioningAreas}
                  onChange={(e) =>
                    setRecord({
                      ...record,
                      initialEvaluation: { ...record.initialEvaluation, functioningAreas: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label className="field-label">Instrumentos aplicados</label>
                <input
                  className="input"
                  value={record.initialEvaluation.instrumentsApplied}
                  onChange={(e) =>
                    setRecord({
                      ...record,
                      initialEvaluation: { ...record.initialEvaluation, instrumentsApplied: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label className="field-label">Fortalezas y recursos</label>
                <input
                  className="input"
                  value={record.initialEvaluation.strengthsAndResources}
                  onChange={(e) =>
                    setRecord({
                      ...record,
                      initialEvaluation: {
                        ...record.initialEvaluation,
                        strengthsAndResources: e.target.value,
                      },
                    })
                  }
                />
              </div>
            </section>

            <section className="card card--plum-accent" style={{ display: 'grid', gap: '12px' }}>
              <span className="eyebrow">Apartado 06 · Mirada humanista</span>
              <h2 className="font-serif" style={{ fontSize: '1.3rem' }}>
                Comprensión y observaciones del proceso
              </h2>
              <textarea
                className="textarea"
                style={{ minHeight: '140px' }}
                value={record.hypothesesAndObservations}
                onChange={(e) => setRecord({ ...record, hypothesesAndObservations: e.target.value })}
              />

              <span className="eyebrow" style={{ marginTop: '6px' }}>
                Apartado 08
              </span>
              <h2 className="font-serif" style={{ fontSize: '1.3rem' }}>
                Ruta de acompañamiento
              </h2>
              <div className="form-grid">
                <div>
                  <label className="field-label">Enfoque</label>
                  <input
                    className="input"
                    value={record.treatmentPlan.approach}
                    onChange={(e) =>
                      setRecord({
                        ...record,
                        treatmentPlan: { ...record.treatmentPlan, approach: e.target.value },
                      })
                    }
                  />
                </div>
                <div>
                  <label className="field-label">Frecuencia</label>
                  <input
                    className="input"
                    value={record.treatmentPlan.frequency}
                    onChange={(e) =>
                      setRecord({
                        ...record,
                        treatmentPlan: { ...record.treatmentPlan, frequency: e.target.value },
                      })
                    }
                  />
                </div>
              </div>
              <div>
                <label className="field-label">Intervenciones planificadas</label>
                <textarea
                  className="textarea"
                  value={record.treatmentPlan.plannedInterventions}
                  onChange={(e) =>
                    setRecord({
                      ...record,
                      treatmentPlan: { ...record.treatmentPlan, plannedInterventions: e.target.value },
                    })
                  }
                />
              </div>
            </section>
          </div>

          {/* Apartado 7: Objetivos terapéuticos */}
          <section className="card card--lavender-accent">
            <span className="eyebrow">Apartado 07</span>
            <h2 className="font-serif" style={{ fontSize: '1.3rem', marginBottom: '12px' }}>
              Propósitos del proceso
            </h2>
            <div style={{ display: 'grid', gap: '8px', marginBottom: '14px' }}>
              {record.therapeuticObjectives.map((obj) => (
                <div
                  key={obj.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{obj.title}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Área: {obj.area}</div>
                  </div>
                  <select
                    className="select"
                    style={{ width: 'auto' }}
                    value={obj.status}
                    onChange={(e) =>
                      setRecord({
                        ...record,
                        therapeuticObjectives: record.therapeuticObjectives.map((item) =>
                          item.id === obj.id
                            ? { ...item, status: e.target.value as typeof obj.status }
                            : item
                        ),
                      })
                    }
                  >
                    <option value="en_progreso">En progreso</option>
                    <option value="logrado">Logrado</option>
                    <option value="pausado">Pausado</option>
                  </select>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                className="input"
                style={{ flex: '2 1 220px' }}
                placeholder="Nuevo objetivo terapéutico..."
                value={newObjectiveTitle}
                onChange={(e) => setNewObjectiveTitle(e.target.value)}
              />
              <input
                className="input"
                style={{ flex: '1 1 140px' }}
                placeholder="Área (ej. Cognitiva)"
                value={newObjectiveArea}
                onChange={(e) => setNewObjectiveArea(e.target.value)}
              />
              <button type="button" className="btn btn--secondary" onClick={addObjective}>
                <Plus size={15} /> Añadir objetivo
              </button>
            </div>
          </section>

          {/* Apartados 10, 13 y 14 */}
          <div className="grid-2">
            <section className="card" style={{ display: 'grid', gap: '12px' }}>
              <span className="eyebrow">Apartado 10</span>
              <h2 className="font-serif" style={{ fontSize: '1.3rem' }}>
                Evolución del proceso
              </h2>
              <textarea
                className="textarea"
                style={{ minHeight: '110px' }}
                value={record.evolutionSummary}
                onChange={(e) => setRecord({ ...record, evolutionSummary: e.target.value })}
              />

              <span className="eyebrow" style={{ marginTop: '8px' }}>
                Apartado 13
              </span>
              <h2 className="font-serif" style={{ fontSize: '1.3rem' }}>
                Historial de acompañamientos previos
              </h2>
              {record.treatmentHistory.map((th) => (
                <div
                  key={th.id}
                  style={{
                    padding: '10px',
                    background: 'var(--bg-surface-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '0.86rem',
                  }}
                >
                  <strong>{th.period}</strong> · {th.type} — {th.outcome}
                </div>
              ))}
              <div style={{ display: 'grid', gap: '8px' }}>
                <div className="form-grid">
                  <input
                    className="input"
                    placeholder="Periodo (ej. 2023)"
                    value={newHistoryPeriod}
                    onChange={(e) => setNewHistoryPeriod(e.target.value)}
                  />
                  <input
                    className="input"
                    placeholder="Tipo de tratamiento"
                    value={newHistoryType}
                    onChange={(e) => setNewHistoryType(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    className="input"
                    placeholder="Resultado / observaciones"
                    value={newHistoryOutcome}
                    onChange={(e) => setNewHistoryOutcome(e.target.value)}
                  />
                  <button type="button" className="btn btn--secondary" onClick={addTreatmentHistory}>
                    <Plus size={15} /> Añadir
                  </button>
                </div>
              </div>
            </section>

            <section className="card card--rose-accent" style={{ display: 'grid', gap: '10px' }}>
              <span className="eyebrow">Apartado 14</span>
              <h2 className="font-serif" style={{ fontSize: '1.3rem' }}>
                Seguimiento y prevención de recaídas
              </h2>
              <div>
                <label className="field-label">Próxima fecha de revisión</label>
                <input
                  type="text"
                  className="input"
                  value={record.followUp.nextReviewDate}
                  onChange={(e) =>
                    setRecord({
                      ...record,
                      followUp: { ...record.followUp, nextReviewDate: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label className="field-label">Plan de mantenimiento</label>
                <textarea
                  className="textarea"
                  value={record.followUp.maintenancePlan}
                  onChange={(e) =>
                    setRecord({
                      ...record,
                      followUp: { ...record.followUp, maintenancePlan: e.target.value },
                    })
                  }
                />
              </div>
              <div>
                <label className="field-label">Señales tempranas / prevención de recaídas</label>
                <textarea
                  className="textarea"
                  value={record.followUp.relapsePreventionNotes}
                  onChange={(e) =>
                    setRecord({
                      ...record,
                      followUp: { ...record.followUp, relapsePreventionNotes: e.target.value },
                    })
                  }
                />
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 3: Apartado 9 — Registro cronológico de sesiones + recuperación de borrador cifrado */}
      {activeTab === 'sesiones' && (
        <div>
          {pendingDraft && (
            <div className="draft-banner">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div className="draft-banner__icon">
                  <History size={18} />
                </div>
                <div>
                  <span className="eyebrow">Borrador de sesión pendiente (cifrado AES-256-GCM)</span>
                  <div style={{ fontWeight: 600, fontSize: '0.94rem' }}>
                    Guardado automáticamente el {new Date(pendingDraft.savedAt).toLocaleString('es-MX')}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => {
                    setEditingSession(null);
                    setSessionForm(pendingDraft.draftSession);
                    setSessionModalOpen(true);
                  }}
                >
                  Recuperar y continuar
                </button>
                <button
                  type="button"
                  className="btn btn--danger btn--sm"
                  onClick={async () => {
                    await deleteEncryptedDraft(session, patient.id);
                    setPendingDraft(null);
                    onNotify('Borrador descartado.');
                  }}
                >
                  Descartar
                </button>
              </div>
            </div>
          )}

          <div className="section-head">
            <div>
              <span className="eyebrow">Apartado 09 · Cronología del proceso</span>
              <h2 className="section-title">Registro de encuentros</h2>
            </div>
            <button type="button" className="btn btn--primary" onClick={openNewSession}>
              <Plus size={15} /> Iniciar nuevo encuentro
            </button>
          </div>

          <div className="state-legend">
            <span><span className="status-dot status-dot--activo" /> Encuentro más reciente</span>
            <span><span className="status-dot status-dot--seguimiento" /> Encuentros anteriores finalizados</span>
            {pendingDraft && <span><span className="status-dot" style={{ background: 'var(--warning)' }} /> Borrador recuperable</span>}
          </div>

          {sessions.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state__title">Sin sesiones registradas</div>
              <p className="empty-state__desc">
                Documenta la primera sesión para comenzar el seguimiento cronológico del proceso.
              </p>
              <button type="button" className="btn btn--primary btn--sm" onClick={openNewSession}>
                Registrar primera sesión
              </button>
            </div>
          ) : (
            <div className="session-timeline">
              {sessions.map((s, idx) => (
                <article
                  key={s.id}
                  className={`session-card ${idx === 0 ? 'session-card--latest' : ''}`}
                >
                  <div className="session-card__marker">
                    <span className="session-card__marker-num">#{s.sessionNumber}</span>
                    <span className="session-card__marker-label">{idx === 0 ? 'Actual' : 'Finalizada'}</span>
                  </div>

                  <div className="card card--elevated session-card__body">
                    <div className="session-card__head">
                      <div>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                          <span className="badge">
                            <Calendar size={12} /> {s.date}
                          </span>
                          <span className="badge">{s.durationMinutes} min · {s.modality}</span>
                          <span className="badge badge--lavender">{s.progressIndicator}</span>
                        </div>
                        <h3 className="session-card__title">{s.focusTopic}</h3>
                      </div>
                      <button type="button" className="btn btn--ghost btn--sm" onClick={() => openEditSession(s)}>
                        <Edit3 size={14} /> Editar
                      </button>
                    </div>

                    <div className="session-fields">
                      <div className="session-field--full">
                        <div className="session-field__label">Resumen del encuentro</div>
                        <div className="session-field__value">{s.summary}</div>
                      </div>
                      {s.interventionsUsed && (
                        <div>
                          <div className="session-field__label">Dinámicas y recursos</div>
                          <div className="session-field__value">{s.interventionsUsed}</div>
                        </div>
                      )}
                      {s.patientResponse && (
                        <div>
                          <div className="session-field__label">Resonancia del expresante</div>
                          <div className="session-field__value">{s.patientResponse}</div>
                        </div>
                      )}
                      {s.homeworkAssigned && (
                        <div className="session-agreement">
                          <CheckCircle2 size={16} style={{ color: 'var(--accent-primary)', flexShrink: 0, marginTop: '2px' }} />
                          <div>
                            <div className="session-field__label">Acuerdo entre encuentros</div>
                            <div className="session-field__value">{s.homeworkAssigned}</div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Apartado 11 — Anotaciones del profesional (estrictamente diferenciadas) */}
      {activeTab === 'anotaciones' && (
        <div className="notes-workspace">
          <div className="notes-workspace__banner">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Lock size={15} style={{ color: 'var(--k4-plum)' }} />
                <span className="eyebrow">Apartado 11 · Uso exclusivo del profesional</span>
              </div>
              <h2 className="font-serif" style={{ fontSize: '1.4rem', marginTop: '2px' }}>
                Anotaciones privadas del acompañante
              </h2>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                Espacio reservado y diferenciado de documentos entregables al expresante. Cada edición conserva trazabilidad.
              </p>
            </div>
            <button type="button" className="btn btn--primary" onClick={openNewNote}>
              <Plus size={15} /> Nueva anotación
            </button>
          </div>

          {notes.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state__title">Sin anotaciones profesionales</div>
              <p className="empty-state__desc">
                Registra observaciones clínicas, hipótesis de trabajo o notas de supervisión vinculadas al expediente.
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '12px' }}>
              {notes.map((n) => (
                <div key={n.id} className="card card--elevated">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span className="badge badge--plum">{NOTE_CATEGORY_LABELS[n.category]}</span>
                      <span className="badge">{n.date}</span>
                      {n.sessionId && <span className="badge badge--lavender">Vinculada a sesión</span>}
                    </div>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => openEditNote(n)}>
                      <Edit3 size={14} /> Editar
                    </button>
                  </div>
                  <h3 className="font-serif" style={{ fontSize: '1.2rem', marginTop: '8px' }}>
                    {n.title}
                  </h3>
                  <p style={{ marginTop: '6px', whiteSpace: 'pre-wrap', fontSize: '0.92rem' }}>{n.content}</p>
                  <div style={{ marginTop: '10px', fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                    <span>Creada: {new Date(n.createdAt).toLocaleString('es-MX')}</span>
                    {n.editHistory.length > 0 && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <History size={12} /> {n.editHistory.length} edición(es) registrada(s) (última:{' '}
                        {new Date(n.updatedAt).toLocaleString('es-MX')})
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4B: Recetas, Indicaciones, Informes y Firmas ECDSA */}
      {activeTab === 'recetas' && (
        <FormalDocumentsPanel
          session={session}
          patient={patient}
          docs={formalDocs}
          onReload={async () => setFormalDocs(await listEncryptedFormalDocs(session, patient.id))}
          onNotify={onNotify}
        />
      )}

      {/* TAB 5: Apartado 12 — Documentos asociados (PDF y Word) */}
      {activeTab === 'documentos' && (
        <div style={{ display: 'grid', gap: '18px' }}>
          <section className="card card--lavender-accent">
            <span className="eyebrow">Apartado 12 · Gestión documental local</span>
            <h2 className="font-serif" style={{ fontSize: '1.35rem', marginBottom: '12px' }}>
              Adjuntar documentos PDF o Word (.docx)
            </h2>
            <div className="form-grid" style={{ marginBottom: '12px' }}>
              <div>
                <label className="field-label">Clasificación documental</label>
                <select
                  className="select"
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as DocumentCategory)}
                >
                  {Object.entries(DOC_CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Asociar a sesión (opcional)</label>
                <select
                  className="select"
                  value={docSessionId}
                  onChange={(e) => setDocSessionId(e.target.value)}
                >
                  <option value="">Expediente general</option>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      Sesión #{s.sessionNumber} ({s.date})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                className="input"
                style={{ flex: '1 1 240px' }}
                placeholder="Nota breve sobre el documento (opcional)..."
                value={docNotes}
                onChange={(e) => setDocNotes(e.target.value)}
              />
              <label className="btn btn--primary" style={{ cursor: 'pointer' }}>
                <Upload size={15} /> Seleccionar PDF / Word
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  style={{ display: 'none' }}
                  onChange={handleUploadDoc}
                />
              </label>
            </div>
          </section>

          {documents.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state__title">Sin documentos adjuntos</div>
              <p className="empty-state__desc">
                Adjunta consentimientos, informes PDF o documentos Word editables. Permanecen guardados localmente en IndexedDB.
              </p>
            </div>
          ) : (
            <div className="grid-2">
              {documents.map((doc) => (
                <div key={doc.id} className="card card--elevated" style={{ display: 'grid', gap: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                      <FileText size={20} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
                      <div>
                        <div style={{ fontWeight: 600, wordBreak: 'break-word' }}>{doc.name}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          {(doc.sizeBytes / 1024).toFixed(1)} KB · {new Date(doc.uploadedAt).toLocaleDateString('es-MX')}
                        </div>
                      </div>
                    </div>
                    <span className="badge badge--lavender">{doc.fileType.toUpperCase()}</span>
                  </div>

                  <div>
                    <span className="badge">{DOC_CATEGORY_LABELS[doc.category]}</span>
                  </div>
                  {doc.notes && <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>{doc.notes}</p>}

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                    {(doc.fileType === 'pdf' || doc.fileType === 'docx') && (
                      <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleOpenPreview(doc)}>
                        <Eye size={14} /> Consultar dentro de la app
                      </button>
                    )}
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => handleDownloadDoc(doc)}>
                      <Download size={14} /> Descargar
                    </button>
                    <button type="button" className="btn btn--danger btn--sm" onClick={() => handleDeleteDoc(doc.id)}>
                      <Trash2 size={14} /> Eliminar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: Herramientas terapéuticas aplicadas */}
      {activeTab === 'herramientas' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <span className="eyebrow">Intervenciones prácticas vinculadas</span>
              <h2 className="font-serif" style={{ fontSize: '1.4rem' }}>
                Herramientas terapéuticas aplicadas
              </h2>
            </div>
            <button type="button" className="btn btn--primary" onClick={() => onGoToTools(patient.id)}>
              <Wrench size={15} /> Aplicar nueva herramienta
            </button>
          </div>

          {toolApps.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state__title">Sin herramientas aplicadas aún</div>
              <p className="empty-state__desc">
                Abre el módulo de Herramientas para aplicar una guía reflexiva o de respiración y guardarla aquí.
              </p>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '12px' }}>
              {toolApps.map((app) => (
                <div key={app.id} className="card card--elevated card--rose-accent">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                    <h3 className="font-serif" style={{ fontSize: '1.2rem' }}>{app.toolName}</h3>
                    <span className="badge">
                      <CheckCircle2 size={12} /> {new Date(app.appliedAt).toLocaleDateString('es-MX')}
                    </span>
                  </div>
                  <p style={{ fontSize: '0.88rem', marginTop: '6px', color: 'var(--text-secondary)' }}>
                    {app.clinicalSummary}
                  </p>
                  <div style={{ marginTop: '10px', display: 'grid', gap: '4px', fontSize: '0.84rem' }}>
                    {Object.entries(app.responses).map(([k, v]) =>
                      v ? (
                        <div key={k}>
                          <strong style={{ textTransform: 'capitalize' }}>{k}:</strong> {v}
                        </div>
                      ) : null
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Sesión (Espacio enfocado con auto-guardado cifrado) */}
      {sessionModalOpen && (
        <div className="modal-backdrop" onClick={() => setSessionModalOpen(false)}>
          <div className="modal-panel modal-panel--focus" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <span className="eyebrow">Encuentro de acompañamiento · {patient.fullName}</span>
                <h2 className="font-serif" style={{ fontSize: '1.45rem', marginTop: '2px' }}>
                  {editingSession ? `Editar Encuentro #${editingSession.sessionNumber}` : 'Espacio de encuentro en curso'}
                </h2>
              </div>
              {!editingSession && (
                <span className="autosave">
                  <span className="autosave__dot" />
                  Borrador cifrado activo
                </span>
              )}
            </div>
            <form onSubmit={handleSaveSession} style={{ display: 'grid', gap: '12px' }}>
              <div className="form-grid">
                <div>
                  <label className="field-label">Número de sesión</label>
                  <input
                    type="number"
                    className="input"
                    value={sessionForm.sessionNumber || 1}
                    onChange={(e) => setSessionForm({ ...sessionForm, sessionNumber: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="field-label">Fecha</label>
                  <input
                    type="date"
                    className="input"
                    value={sessionForm.date || ''}
                    onChange={(e) => setSessionForm({ ...sessionForm, date: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Modalidad</label>
                  <select
                    className="select"
                    value={sessionForm.modality || 'presencial'}
                    onChange={(e) =>
                      setSessionForm({ ...sessionForm, modality: e.target.value as 'presencial' | 'en_linea' })
                    }
                  >
                    <option value="presencial">Presencial</option>
                    <option value="en_linea">En línea</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">Indicador de evolución</label>
                  <select
                    className="select"
                    value={sessionForm.progressIndicator || 'estable'}
                    onChange={(e) =>
                      setSessionForm({
                        ...sessionForm,
                        progressIndicator: e.target.value as SessionRecord['progressIndicator'],
                      })
                    }
                  >
                    <option value="mejoria">Mejoría</option>
                    <option value="estable">Estable</option>
                    <option value="dificultad">Dificultad</option>
                    <option value="crisis">Crisis / Prioridad</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="field-label">Tema o foco central *</label>
                <input
                  required
                  className="input"
                  value={sessionForm.focusTopic || ''}
                  onChange={(e) => setSessionForm({ ...sessionForm, focusTopic: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Resumen clínico de la sesión</label>
                <textarea
                  className="textarea"
                  value={sessionForm.summary || ''}
                  onChange={(e) => setSessionForm({ ...sessionForm, summary: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Intervenciones utilizadas</label>
                <input
                  className="input"
                  value={sessionForm.interventionsUsed || ''}
                  onChange={(e) => setSessionForm({ ...sessionForm, interventionsUsed: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Respuesta del paciente</label>
                <input
                  className="input"
                  value={sessionForm.patientResponse || ''}
                  onChange={(e) => setSessionForm({ ...sessionForm, patientResponse: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Acuerdos / tarea terapéutica</label>
                <input
                  className="input"
                  value={sessionForm.homeworkAssigned || ''}
                  onChange={(e) => setSessionForm({ ...sessionForm, homeworkAssigned: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button type="button" className="btn btn--ghost" onClick={() => setSessionModalOpen(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn--primary">
                  Guardar sesión
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Anotación Profesional */}
      {noteModalOpen && (
        <div className="modal-backdrop" onClick={() => setNoteModalOpen(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <span className="eyebrow">Espacio privado del profesional</span>
            <h2 className="font-serif" style={{ fontSize: '1.45rem', marginBottom: '14px' }}>
              {editingNote ? 'Editar anotación profesional' : 'Nueva anotación profesional'}
            </h2>
            <form onSubmit={handleSaveNote} style={{ display: 'grid', gap: '12px' }}>
              <div className="form-grid">
                <div>
                  <label className="field-label">Clasificación</label>
                  <select
                    className="select"
                    value={noteForm.category || 'observacion_clinica'}
                    onChange={(e) =>
                      setNoteForm({ ...noteForm, category: e.target.value as ProfessionalNoteCategory })
                    }
                  >
                    {Object.entries(NOTE_CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label">Fecha</label>
                  <input
                    type="date"
                    className="input"
                    value={noteForm.date || ''}
                    onChange={(e) => setNoteForm({ ...noteForm, date: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="field-label">Vincular a sesión (opcional)</label>
                <select
                  className="select"
                  value={noteForm.sessionId || ''}
                  onChange={(e) => setNoteForm({ ...noteForm, sessionId: e.target.value })}
                >
                  <option value="">Sin sesión específica</option>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      Sesión #{s.sessionNumber} ({s.date})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Título *</label>
                <input
                  required
                  className="input"
                  value={noteForm.title || ''}
                  onChange={(e) => setNoteForm({ ...noteForm, title: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Contenido *</label>
                <textarea
                  required
                  className="textarea"
                  style={{ minHeight: '130px' }}
                  value={noteForm.content || ''}
                  onChange={(e) => setNoteForm({ ...noteForm, content: e.target.value })}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button type="button" className="btn btn--ghost" onClick={() => setNoteModalOpen(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn--primary">
                  Guardar anotación
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Visor integrado de PDF / Word */}
      {previewDoc && (
        <div className="modal-backdrop" onClick={() => setPreviewDoc(null)}>
          <div className="modal-panel modal-panel--wide" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', gap: '10px' }}>
              <div>
                <span className="eyebrow">{DOC_CATEGORY_LABELS[previewDoc.category]}</span>
                <h2 className="font-serif" style={{ fontSize: '1.35rem' }}>{previewDoc.name}</h2>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleDownloadDoc(previewDoc)}>
                  <Download size={14} /> Descargar
                </button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPreviewDoc(null)}>
                  Cerrar
                </button>
              </div>
            </div>

            {previewDoc.fileType === 'docx' && (
              <div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '10px' }}>
                  Vista previa de lectura para documento Word (.docx). Para editar el formato original, descárgalo y vuelve a adjuntar la nueva versión.
                </p>
                <div className="docx-preview" dangerouslySetInnerHTML={{ __html: docxHtml }} />
              </div>
            )}

            {previewDoc.fileType === 'pdf' && (
              <div>
                {pdfPageCount !== null && (
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
                    {pdfPageCount === 0
                      ? 'No se pudo renderizar el PDF en vista previa; utiliza Descargar.'
                      : `Mostrando ${Math.min(pdfPageCount, 12)} de ${pdfPageCount} página(s) (visor offline integrado).`}
                  </p>
                )}
                <div ref={pdfContainerRef} style={{ maxHeight: '62dvh', overflowY: 'auto' }} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
