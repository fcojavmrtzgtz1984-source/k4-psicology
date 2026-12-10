import React, { useState } from 'react';
import {
  Edit3,
  FileCheck2,
  FileText,
  Plus,
  Printer,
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
import { Alert, EmptyState } from './ui';

interface FormalDocumentsPanelProps {
  session: UnlockedSession;
  patient: Patient;
  docs: FormalClinicalDocument[];
  onReload: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const DOC_TYPE_LABELS: Record<FormalDocType, string> = {
  receta: 'Orientación psicoexpresiva (requiere validación)',
  indicaciones: 'Acuerdos de acompañamiento',
  recomendaciones: 'Recomendaciones de bienestar',
  informe: 'Síntesis del proceso',
  nota_clinica: 'Nota de acompañamiento',
  personalizado: 'Documento personalizado',
};

// En demostración pública y uso psicoexpresivo no se muestran recetas médicas por defecto
const DEMO_SAFE_DOC_TYPES: FormalDocType[] = [
  'indicaciones',
  'recomendaciones',
  'informe',
  'nota_clinica',
  'personalizado',
];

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
    setType('recomendaciones');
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
    <div style={{ display: 'grid', gap: '18px' }}>
      <div className="section-head">
        <div>
          <span className="eyebrow">Elaboración documental · Firma ECDSA P-256</span>
          <h2 className="section-title">Orientaciones, síntesis y acuerdos</h2>
          <p className="text-sm muted" style={{ marginTop: '4px' }}>
            Los borradores sin firma no se presentan como documentos finalizados. Cada firma incluye huella SHA-256 y firma criptográfica del profesional responsable.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={openNew}>
          <Plus size={15} /> Nuevo documento
        </button>
      </div>

      {docs.length === 0 ? (
        <EmptyState
          title="Sin recetas ni documentos formales"
          description="Elabora orientaciones, acuerdos, recomendaciones o síntesis de proceso con firma criptográfica e imprimibles en PDF."
          action={
            <button type="button" className="btn btn--primary btn--sm" onClick={openNew}>
              <Plus size={14} /> Crear primer documento
            </button>
          }
        />
      ) : (
        <div style={{ display: 'grid', gap: '14px' }}>
          {docs.map((doc) => {
            const vRes = verifyResults[doc.id];
            return (
              <article key={doc.id} className="card card--elevated doc-card">
                <div className="doc-card__icon">
                  <FileText size={20} />
                </div>

                <div style={{ display: 'grid', gap: '10px', minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span className="badge badge--plum">{DOC_TYPE_LABELS[doc.type]}</span>
                      <span className="badge">v{doc.version}</span>
                      <span className="badge">{doc.issuedDate}</span>
                      {doc.status === 'finalizado_firmado' ? (
                        <span className="badge badge--success">
                          <FileCheck2 size={12} /> Finalizado y firmado
                        </span>
                      ) : (
                        <span className="badge badge--warning">Borrador (Sin firma)</span>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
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
                  <p style={{ whiteSpace: 'pre-wrap', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                    {doc.content}
                  </p>

                  {doc.signature && (
                    <div className="signature-strip">
                      {doc.signature.graphicSignatureSnapshot && (
                        <img
                          src={doc.signature.graphicSignatureSnapshot}
                          alt="Firma gráfica"
                          style={{ height: '30px', background: '#FAF7F2', padding: '2px 6px', borderRadius: '4px' }}
                        />
                      )}
                      <div>
                        Firmado por <strong>{doc.signature.signerName}</strong> (Céd. {doc.signature.signerLicense}) ·{' '}
                        {new Date(doc.signature.signedAt).toLocaleString('es-MX')} ·{' '}
                        <code>SHA-256: {doc.signature.contentSha256Hex.slice(0, 18)}...</code>
                      </div>
                    </div>
                  )}

                  {vRes && (
                    <Alert variant={vRes.valid ? 'success' : 'danger'}>
                      {vRes.valid
                        ? 'Integridad y autoría verificadas: el documento no ha sido alterado desde la firma ECDSA.'
                        : vRes.reason}
                    </Alert>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Editor + Vista previa en hoja */}
      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-panel modal-panel--wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <span className="eyebrow">Expresante: {patient.fullName} ({patient.code})</span>
                <h2 className="font-serif" style={{ fontSize: '1.45rem', marginTop: '2px' }}>
                  {editing ? `Editar documento (generará v${editing.version + 1})` : 'Estudio documental de acompañamiento'}
                </h2>
              </div>
            </div>

            <div className="doc-editor">
              <div style={{ display: 'grid', gap: '12px', alignContent: 'start' }}>
                <div className="form-grid">
                  <div>
                    <label className="field-label">Tipo de documento</label>
                    <select className="select" value={type} onChange={(e) => setType(e.target.value as FormalDocType)}>
                      {(session.isDemo ? DEMO_SAFE_DOC_TYPES : (Object.keys(DOC_TYPE_LABELS) as FormalDocType[])).map((k) => (
                        <option key={k} value={k}>{DOC_TYPE_LABELS[k]}</option>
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
                  <textarea className="textarea" style={{ minHeight: '200px' }} value={content} onChange={(e) => setContent(e.target.value)} />
                </div>
              </div>

              {/* Hoja clínica en vivo */}
              <div className="paper" aria-label="Vista previa del documento">
                <div className="paper__head">
                  <div>
                    <div className="paper__brand">K4 PSYCHOLOGY</div>
                    <div style={{ fontSize: '0.76rem', color: '#585260' }}>
                      {session.user.displayName} · Céd. {session.user.doctorProfile?.professionalLicense || 'N/D'}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', fontSize: '0.76rem', color: '#585260' }}>
                    <div><strong>{DOC_TYPE_LABELS[type]}</strong></div>
                    <div>{issuedDate}</div>
                  </div>
                </div>

                <div style={{ fontSize: '0.78rem', marginBottom: '12px', color: '#4B4454' }}>
                  <strong>Expresante:</strong> {patient.fullName} ({patient.code})
                </div>
                <div className="paper__title">{title || 'Título del documento'}</div>
                <div style={{ whiteSpace: 'pre-wrap' }}>
                  {content || 'El contenido redactado aparecerá aquí con formato editorial listo para firma e impresión PDF.'}
                </div>
                <div className="paper__watermark">Vista previa · Borrador hasta firmar</div>
              </div>
            </div>

            <div className="modal-foot">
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
      )}

      {/* Vista de impresión / PDF */}
      {printDoc && (
        <div className="paper" style={{ marginTop: '12px' }}>
          <div className="paper__head">
            <div>
              <div className="paper__brand">K4 PSYCHOLOGY</div>
              <div style={{ fontSize: '0.82rem' }}>{printDoc.doctorName} · Cédula Profesional: {printDoc.doctorLicense}</div>
            </div>
            <div style={{ textAlign: 'right', fontSize: '0.82rem' }}>
              <div><strong>{DOC_TYPE_LABELS[printDoc.type]}</strong></div>
              <div>Fecha: {printDoc.issuedDate} · v{printDoc.version}</div>
            </div>
          </div>
          <div style={{ marginBottom: '14px', fontSize: '0.88rem' }}>
            <strong>Expresante:</strong> {printDoc.patientName} ({printDoc.patientCode})
          </div>
          <h3 className="paper__title">{printDoc.title}</h3>
          <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{printDoc.content}</p>
          {printDoc.signature && (
            <div style={{ marginTop: '28px', paddingTop: '12px', borderTop: '1px solid #ddd', fontSize: '0.76rem' }}>
              {printDoc.signature.graphicSignatureSnapshot && (
                <img src={printDoc.signature.graphicSignatureSnapshot} alt="Firma gráfica" style={{ maxHeight: '64px', display: 'block', marginBottom: '6px' }} />
              )}
              <div><strong>Responsable:</strong> {printDoc.signature.signerName} (Céd. {printDoc.signature.signerLicense})</div>
              <div><strong>Huella SHA-256:</strong> {printDoc.signature.contentSha256Hex}</div>
              <div><strong>Nota:</strong> Firma criptográfica local ECDSA P-256 de integridad y autoría (no constituye e.firma gubernamental).</div>
            </div>
          )}
          <div className="no-print" style={{ marginTop: '16px', display: 'flex', gap: '8px' }}>
            <button type="button" className="btn btn--primary btn--sm" onClick={() => window.print()}>Imprimir / Guardar PDF</button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPrintDoc(null)}>Cerrar vista</button>
          </div>
        </div>
      )}
    </div>
  );
};
