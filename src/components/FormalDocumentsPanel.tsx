import React, { useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  FileCheck2,
  Plus,
  Printer,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  FormalClinicalDocument,
  FormalDocType,
  Patient,
} from '../domain/types';
import { UnlockedSession } from '../infrastructure/auth/authService';
import {
  saveFormalClinicalDocument,
  verifyFormalDocIntegrity,
} from '../infrastructure/storage/clinicalVaultService';

interface FormalDocumentsPanelProps {
  session: UnlockedSession;
  patient: Patient;
  docs: FormalClinicalDocument[];
  onReload: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const DOC_TYPE_LABELS: Record<FormalDocType, string> = {
  receta: 'Receta',
  indicaciones: 'Indicaciones médicas / clínicas',
  recomendaciones: 'Recomendaciones terapéuticas',
  informe: 'Informe clínico',
  nota_clinica: 'Nota clínica formal',
  personalizado: 'Documento personalizado',
};

export const FormalDocumentsPanel: React.FC<FormalDocumentsPanelProps> = ({
  session,
  patient,
  docs,
  onReload,
  onNotify,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FormalClinicalDocument | null>(null);
  const [type, setType] = useState<FormalDocType>('receta');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [issuedDate, setIssuedDate] = useState(new Date().toISOString().slice(0, 10));
  const [verifyResults, setVerifyResults] = useState<Record<string, { valid: boolean; reason?: string }>>({});
  const [printDoc, setPrintDoc] = useState<FormalClinicalDocument | null>(null);

  const openNew = () => {
    setEditing(null);
    setType('receta');
    setTitle('');
    setContent('');
    setIssuedDate(new Date().toISOString().slice(0, 10));
    setModalOpen(true);
  };

  const openEdit = (d: FormalClinicalDocument) => {
    setEditing(d);
    setType(d.type);
    setTitle(d.title);
    setContent(d.content);
    setIssuedDate(d.issuedDate);
    setModalOpen(true);
  };

  const handleSave = async (signNow: boolean) => {
    if (!title.trim() || !content.trim()) {
      onNotify('Completa título y contenido del documento.');
      return;
    }
    const now = new Date().toISOString();
    const versionHistory = editing
      ? [
          ...editing.versionHistory,
          {
            version: editing.version,
            editedAt: now,
            title: editing.title,
            contentPreview: editing.content.slice(0, 120),
            wasSigned: editing.status === 'finalizado_firmado',
          },
        ]
      : [];

    const doc: FormalClinicalDocument = {
      id: editing ? editing.id : `fdoc-${Date.now()}`,
      patientId: patient.id,
      doctorId: session.user.id,
      doctorName: session.user.displayName,
      doctorLicense: session.user.doctorProfile?.professionalLicense || 'N/D',
      patientCode: patient.code,
      patientName: patient.fullName,
      type,
      title: title.trim(),
      content: content.trim(),
      issuedDate,
      status: signNow ? 'finalizado_firmado' : 'borrador',
      version: editing ? editing.version + 1 : 1,
      versionHistory,
      createdAt: editing ? editing.createdAt : now,
      updatedAt: now,
    };

    await saveFormalClinicalDocument(session, doc, signNow);
    await onReload();
    setModalOpen(false);
    onNotify(
      signNow
        ? 'Documento finalizado y firmado criptográficamente (ECDSA P-256).'
        : 'Borrador guardado (sin firma; no se considera finalizado).'
    );
  };

  const handleVerify = async (doc: FormalClinicalDocument) => {
    const res = await verifyFormalDocIntegrity(doc);
    setVerifyResults((prev) => ({ ...prev, [doc.id]: res }));
  };

  const handlePrintPdf = (doc: FormalClinicalDocument) => {
    setPrintDoc(doc);
    window.setTimeout(() => window.print(), 150);
  };

  return (
    <div style={{ display: 'grid', gap: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <span className="eyebrow">Documentos clínicos firmados (Fases 5 y 6)</span>
          <h2 className="font-serif" style={{ fontSize: '1.4rem' }}>
            Recetas, indicaciones, informes y documentos
          </h2>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Los borradores sin firma no se presentan como documentos finalizados. Cada firma incluye huella SHA-256 y firma ECDSA P-256 del doctor responsable.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={openNew}>
          <Plus size={15} /> Nuevo documento / receta
        </button>
      </div>

      {docs.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__title">Sin recetas ni documentos formales</div>
          <p className="empty-state__desc">
            Elabora recetas, indicaciones, recomendaciones o informes clínicos con firma criptográfica e imprimibles en PDF.
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '14px' }}>
          {docs.map((doc) => {
            const vRes = verifyResults[doc.id];
            return (
              <article key={doc.id} className="card card--elevated card--plum-accent" style={{ display: 'grid', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <span className="badge badge--plum">{DOC_TYPE_LABELS[doc.type]}</span>
                    <span className="badge">v{doc.version}</span>
                    <span className="badge">{doc.issuedDate}</span>
                    {doc.status === 'finalizado_firmado' ? (
                      <span className="badge badge--lavender">
                        <FileCheck2 size={12} /> Finalizado y firmado
                      </span>
                    ) : (
                      <span className="badge badge--rose">Borrador (Sin firma)</span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => openEdit(doc)}>
                      <Edit3 size={14} /> {doc.status === 'finalizado_firmado' ? 'Nueva versión' : 'Editar / Firmar'}
                    </button>
                    {doc.status === 'finalizado_firmado' && (
                      <>
                        <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleVerify(doc)}>
                          <ShieldCheck size={14} /> Verificar integridad
                        </button>
                        <button type="button" className="btn btn--secondary btn--sm" onClick={() => handlePrintPdf(doc)}>
                          <Printer size={14} /> Imprimir / PDF
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <h3 className="font-serif" style={{ fontSize: '1.25rem' }}>{doc.title}</h3>
                <p style={{ whiteSpace: 'pre-wrap', fontSize: '0.9rem' }}>{doc.content}</p>

                {doc.signature && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                    Firmado por <strong>{doc.signature.signerName}</strong> (Céd. {doc.signature.signerLicense}) ·{' '}
                    {new Date(doc.signature.signedAt).toLocaleString('es-MX')} · SHA-256:{' '}
                    <code>{doc.signature.contentSha256Hex.slice(0, 18)}...</code>
                  </div>
                )}

                {vRes && (
                  <div
                    className="card"
                    style={{
                      padding: '10px 12px',
                      background: vRes.valid ? 'var(--status-ok-bg)' : 'var(--status-danger-bg)',
                      color: vRes.valid ? 'var(--status-ok-text)' : 'var(--status-danger-text)',
                      fontSize: '0.84rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    {vRes.valid ? <CheckCircle2 size={16} /> : <ShieldAlert size={16} />}
                    {vRes.valid
                      ? 'Integridad y autoría verificadas: el documento no ha sido alterado desde la firma ECDSA.'
                      : vRes.reason}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Editor / Firma */}
      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <span className="eyebrow">Paciente: {patient.fullName} ({patient.code})</span>
            <h2 className="font-serif" style={{ fontSize: '1.45rem', marginBottom: '12px' }}>
              {editing ? `Editar documento (generará v${editing.version + 1})` : 'Nuevo documento clínico'}
            </h2>
            <div style={{ display: 'grid', gap: '12px' }}>
              <div className="form-grid">
                <div>
                  <label className="field-label">Tipo de documento</label>
                  <select className="select" value={type} onChange={(e) => setType(e.target.value as FormalDocType)}>
                    {Object.entries(DOC_TYPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>{label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label">Fecha de elaboración</label>
                  <input type="date" className="input" value={issuedDate} onChange={(e) => setIssuedDate(e.target.value)} />
                </div>
              </div>
              <div>
                <label className="field-label">Título *</label>
                <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ej. Indicaciones de higiene del sueño" />
              </div>
              <div>
                <label className="field-label">Contenido *</label>
                <textarea className="textarea" style={{ minHeight: '160px' }} value={content} onChange={(e) => setContent(e.target.value)} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn--ghost" onClick={() => setModalOpen(false)}>Cancelar</button>
                <button type="button" className="btn btn--secondary" onClick={() => handleSave(false)}>
                  Guardar como borrador
                </button>
                <button type="button" className="btn btn--primary" onClick={() => handleSave(true)}>
                  <FileCheck2 size={15} /> Finalizar y firmar (ECDSA)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Vista de impresión / PDF */}
      {printDoc && (
        <div className="print-only-sheet" style={{ background: '#fff', color: '#111', padding: '28px', borderRadius: '8px', border: '1px solid #ccc', marginTop: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #51405F', paddingBottom: '12px', marginBottom: '16px' }}>
            <div>
              <strong style={{ fontSize: '1.1rem' }}>K4 PSYCHOLOGY</strong>
              <div style={{ fontSize: '0.85rem' }}>{printDoc.doctorName} · Cédula Profesional: {printDoc.doctorLicense}</div>
            </div>
            <div style={{ textAlign: 'right', fontSize: '0.85rem' }}>
              <div><strong>{DOC_TYPE_LABELS[printDoc.type]}</strong></div>
              <div>Fecha: {printDoc.issuedDate} · v{printDoc.version}</div>
            </div>
          </div>
          <div style={{ marginBottom: '14px', fontSize: '0.9rem' }}>
            <strong>Paciente:</strong> {printDoc.patientName} ({printDoc.patientCode})
          </div>
          <h3 style={{ marginBottom: '10px' }}>{printDoc.title}</h3>
          <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{printDoc.content}</p>
          {printDoc.signature && (
            <div style={{ marginTop: '28px', paddingTop: '12px', borderTop: '1px solid #ddd', fontSize: '0.78rem' }}>
              {printDoc.signature.graphicSignatureSnapshot && (
                <img src={printDoc.signature.graphicSignatureSnapshot} alt="Firma gráfica" style={{ maxHeight: '64px', display: 'block', marginBottom: '6px' }} />
              )}
              <div><strong>Responsable:</strong> {printDoc.signature.signerName} (Céd. {printDoc.signature.signerLicense})</div>
              <div><strong>Huella SHA-256:</strong> {printDoc.signature.contentSha256Hex}</div>
              <div><strong>Nota:</strong> Firma criptográfica local ECDSA P-256 de integridad y autoría (no constituye e.firma gubernamental).</div>
            </div>
          )}
          <div className="no-print" style={{ marginTop: '14px', display: 'flex', gap: '8px' }}>
            <button type="button" className="btn btn--primary btn--sm" onClick={() => window.print()}>Imprimir / Guardar PDF</button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPrintDoc(null)}>Cerrar vista</button>
          </div>
        </div>
      )}
    </div>
  );
};
