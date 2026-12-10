import React, { useRef, useState } from 'react';
import { Eraser, KeyRound, Save } from 'lucide-react';
import { rotateUserPassword, UnlockedSession } from '../infrastructure/auth/authService';
import { saveDoctorGraphicSignature } from '../infrastructure/storage/clinicalVaultService';

interface DoctorSignaturePadProps {
  session: UnlockedSession;
  onSessionUpdated: (session: UnlockedSession) => void;
  onNotify: (msg: string) => void;
}

export const DoctorSignaturePad: React.FC<DoctorSignaturePadProps> = ({
  session,
  onSessionUpdated,
  onNotify,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawing, setDrawing] = useState(false);

  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [rotating, setRotating] = useState(false);

  const getPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * e.currentTarget.width,
      y: ((e.clientY - rect.top) / rect.height) * e.currentTarget.height,
    };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#29272D';
    setDrawing(true);
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handleUp = () => setDrawing(false);

  const handleClear = () => {
    const c = canvasRef.current;
    const ctx = c?.getContext('2d');
    if (c && ctx) ctx.clearRect(0, 0, c.width, c.height);
  };

  const handleSaveSignature = async () => {
    if (!canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL('image/png');
    const updatedUser = await saveDoctorGraphicSignature(session, dataUrl);
    onSessionUpdated({ ...session, user: updatedUser });
    onNotify('Firma gráfica guardada en tu perfil profesional.');
  };

  const handleRotatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass.length < 8) {
      onNotify('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    setRotating(true);
    try {
      const updatedUser = await rotateUserPassword(session.user, currPass, newPass);
      onSessionUpdated({ ...session, user: updatedUser });
      setCurrPass('');
      setNewPass('');
      onNotify('Contraseña y envoltura de claves rotadas correctamente.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Error al rotar contraseña.');
    } finally {
      setRotating(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '18px' }}>
      <div className="page-header">
        <div>
          <span className="eyebrow">Perfil y responsabilidad profesional</span>
          <h1 className="page-header__title">{session.user.displayName}</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Identificación / Cédula: <strong>{session.user.doctorProfile?.professionalLicense}</strong> ·{' '}
            {session.user.doctorProfile?.specialty} · Claves v{session.user.doctorProfile?.keys.keyVersion}
          </p>
        </div>
      </div>

      <div className="grid-2">
        <section className="card card--lavender-accent" style={{ display: 'grid', gap: '12px' }}>
          <span className="eyebrow">Firma gráfica visual (complementaria)</span>
          <h2 className="font-serif" style={{ fontSize: '1.35rem' }}>Registrar firma del profesional</h2>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            La firma gráfica acompaña visualmente tus documentos de acompañamiento. La autoría e integridad se verifican mediante tu clave criptográfica ECDSA P-256 + huella SHA-256 (no sustituye una e.firma legal gubernamental).
          </p>

          {session.user.doctorProfile?.graphicSignatureDataUrl && (
            <div style={{ background: '#FAF7F2', padding: '10px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
              <span className="eyebrow" style={{ color: '#51405F' }}>Firma actual registrada</span>
              <img
                src={session.user.doctorProfile.graphicSignatureDataUrl}
                alt="Firma del doctor"
                style={{ maxHeight: '72px', display: 'block', marginTop: '4px' }}
              />
            </div>
          )}

          <canvas
            ref={canvasRef}
            width={460}
            height={150}
            onPointerDown={handleDown}
            onPointerMove={handleMove}
            onPointerUp={handleUp}
            onPointerLeave={handleUp}
            style={{
              width: '100%',
              height: '150px',
              background: '#FAF7F2',
              border: '1.5px dashed var(--k4-plum)',
              borderRadius: '8px',
              touchAction: 'none',
              cursor: 'crosshair',
            }}
          />

          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="button" className="btn btn--secondary btn--sm" onClick={handleClear}>
              <Eraser size={14} /> Limpiar trazo
            </button>
            <button type="button" className="btn btn--primary btn--sm" onClick={handleSaveSignature}>
              <Save size={14} /> Guardar firma gráfica
            </button>
          </div>
        </section>

        <section className="card card--rose-accent" style={{ display: 'grid', gap: '12px', alignContent: 'start' }}>
          <span className="eyebrow">Rotación de credenciales</span>
          <h2 className="font-serif" style={{ fontSize: '1.35rem' }}>Cambiar contraseña personal</h2>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Re-cifra tus claves privadas RSA-OAEP y ECDSA P-256 con una nueva llave derivada por Argon2id sin perder acceso a tus registros.
          </p>
          <form onSubmit={handleRotatePassword} style={{ display: 'grid', gap: '10px' }}>
            <div>
              <label className="field-label">Contraseña actual</label>
              <input required type="password" className="input" value={currPass} onChange={(e) => setCurrPass(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Nueva contraseña (mín. 8 caracteres)</label>
              <input required type="password" className="input" value={newPass} onChange={(e) => setNewPass(e.target.value)} />
            </div>
            <button type="submit" className="btn btn--primary" disabled={rotating}>
              <KeyRound size={15} /> {rotating ? 'Re-cifrando claves...' : 'Rotar contraseña'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
