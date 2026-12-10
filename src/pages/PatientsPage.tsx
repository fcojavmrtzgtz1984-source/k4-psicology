import React, { useMemo, useState } from 'react';
import { Archive, ArrowRight, Edit3, Plus, RotateCcw, Search, UserPlus } from 'lucide-react';
import { Patient, PatientStatus } from '../domain/types';
import { Avatar, EmptyState } from '../components/ui';

interface PatientsPageProps {
  patients: Patient[];
  onOpenPatient: (patientId: string) => void;
  onSavePatient: (
    data: Omit<Patient, 'id' | 'code' | 'ownerDoctorId' | 'authorizedDoctorIds' | 'createdAt' | 'updatedAt'>,
    editing: Patient | null
  ) => Promise<void>;
  onToggleArchive: (patient: Patient) => Promise<void>;
}

const EMPTY_FORM: Partial<Patient> = {
  fullName: '',
  preferredName: '',
  birthDate: '1995-01-01',
  gender: '',
  phone: '',
  email: '',
  emergencyContact: '',
  occupation: '',
  status: 'activo',
  tags: [],
};

export const PatientsPage: React.FC<PatientsPageProps> = ({
  patients,
  onOpenPatient,
  onSavePatient,
  onToggleArchive,
}) => {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | PatientStatus>('todos');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState<Patient | null>(null);
  const [form, setForm] = useState<Partial<Patient>>(EMPTY_FORM);
  const [tagsInput, setTagsInput] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return patients.filter((p) => {
      const matchesStatus = statusFilter === 'todos' || p.status === statusFilter;
      const matchesQuery =
        !q ||
        p.fullName.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        (p.occupation || '').toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q));
      return matchesStatus && matchesQuery;
    });
  }, [patients, query, statusFilter]);

  const openCreate = () => {
    setEditingPatient(null);
    setForm(EMPTY_FORM);
    setTagsInput('');
    setModalOpen(true);
  };

  const openEdit = (p: Patient, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingPatient(p);
    setForm(p);
    setTagsInput(p.tags.join(', '));
    setModalOpen(true);
  };

  const computeAge = (birthDate?: string): number | undefined => {
    if (!birthDate) return undefined;
    const dob = new Date(birthDate);
    if (Number.isNaN(dob.getTime())) return undefined;
    const diff = Date.now() - dob.getTime();
    return Math.max(0, Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName?.trim()) return;
    const tags = tagsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload: Omit<
      Patient,
      'id' | 'code' | 'ownerDoctorId' | 'authorizedDoctorIds' | 'createdAt' | 'updatedAt'
    > = {
      fullName: form.fullName.trim(),
      preferredName: form.preferredName?.trim() || form.fullName.trim().split(' ')[0],
      birthDate: form.birthDate || '',
      age: computeAge(form.birthDate),
      gender: form.gender || '',
      phone: form.phone || '',
      email: form.email || '',
      emergencyContact: form.emergencyContact || '',
      occupation: form.occupation || '',
      status: (form.status as PatientStatus) || 'activo',
      tags,
      customFields: editingPatient?.customFields || [],
      lastSessionDate: editingPatient?.lastSessionDate,
    };

    await onSavePatient(payload, editingPatient);
    setModalOpen(false);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="eyebrow">Directorio local cifrado</span>
          <h1 className="page-header__title">Expresantes y registros</h1>
          <p className="page-lead" style={{ marginTop: '4px' }}>
            Cada registro de expresante se cifra con una llave AES-256-GCM independiente y un código único.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={openCreate}>
          <UserPlus size={16} /> Nuevo expresante
        </button>
      </div>

      {/* Barra de búsqueda + filtros segmentados */}
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '20px' }}>
        <div style={{ position: 'relative', flex: '1 1 280px' }}>
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
            }}
          />
          <input
            type="search"
            className="input"
            style={{ paddingLeft: '38px' }}
            placeholder="Buscar por nombre, código (ej. VMR-001-2026), ocupación o etiqueta..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="pill-tabs" style={{ marginBottom: 0 }}>
          {(['todos', 'activo', 'seguimiento', 'archivado'] as const).map((st) => {
            const count = st === 'todos' ? patients.length : patients.filter((p) => p.status === st).length;
            return (
              <button
                key={st}
                type="button"
                className={`pill-tab ${statusFilter === st ? 'pill-tab--active' : ''}`}
                onClick={() => setStatusFilter(st)}
              >
                <span>{st === 'todos' ? 'Todos' : st.charAt(0).toUpperCase() + st.slice(1)}</span>
                <span className="pill-tab__count">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Listado */}
      {filtered.length === 0 ? (
        <EmptyState
          title="Sin coincidencias"
          description="No hay expresantes que coincidan con los filtros actuales. Limpia la búsqueda o crea un nuevo registro."
          action={
            <button type="button" className="btn btn--primary btn--sm" onClick={openCreate}>
              <Plus size={15} /> Crear expresante
            </button>
          }
        />
      ) : (
        <div className="grid-2">
          {filtered.map((p) => (
            <div
              key={p.id}
              className={`card card--elevated ${p.status === 'archivado' ? '' : 'card--lavender-accent'}`}
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '14px',
                opacity: p.status === 'archivado' ? 0.78 : 1,
              }}
              onClick={() => onOpenPatient(p.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onOpenPatient(p.id)}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                    <Avatar name={p.fullName} muted={p.status === 'archivado'} />
                    <div style={{ minWidth: 0 }}>
                      <span className="eyebrow" style={{ fontVariantNumeric: 'tabular-nums' }}>{p.code}</span>
                      <h2 className="font-serif" style={{ fontSize: '1.3rem', marginTop: '2px' }}>
                        {p.fullName}
                      </h2>
                    </div>
                  </div>
                  <span className="badge badge--lavender">
                    <span className={`status-dot status-dot--${p.status}`} />
                    {p.status}
                  </span>
                </div>

                <p className="text-sm" style={{ color: 'var(--text-secondary)', marginTop: '10px' }}>
                  {p.age ? `${p.age} años · ` : ''}
                  {p.occupation || 'Ocupación sin especificar'}
                  {p.lastSessionDate ? ` · Última sesión: ${p.lastSessionDate}` : ''}
                </p>

                {p.tags.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
                    {p.tags.map((tag) => (
                      <span key={tag} className="badge badge--rose">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingTop: '12px',
                  borderTop: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={(e) => openEdit(p, e)}
                  >
                    <Edit3 size={14} /> Editar
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleArchive(p);
                    }}
                  >
                    {p.status === 'archivado' ? (
                      <>
                        <RotateCcw size={14} /> Reactivar
                      </>
                    ) : (
                      <>
                        <Archive size={14} /> Archivar
                      </>
                    )}
                  </button>
                </div>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    color: 'var(--accent-primary)',
                  }}
                >
                  Abrir registro <ArrowRight size={14} />
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Alta / Edición */}
      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <span className="eyebrow">
                  {editingPatient ? `Editando ${editingPatient.code}` : 'Nuevo registro cifrado'}
                </span>
                <h2 className="font-serif" style={{ fontSize: '1.5rem', marginTop: '2px' }}>
                  {editingPatient ? 'Actualizar datos del expresante' : 'Registrar nuevo expresante'}
                </h2>
              </div>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '14px' }}>
              <div className="form-grid">
                <div>
                  <label className="field-label">Nombre completo *</label>
                  <input
                    required
                    className="input"
                    value={form.fullName || ''}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    placeholder="Ej. Valeria Mendoza Ríos"
                  />
                </div>
                <div>
                  <label className="field-label">Nombre preferido</label>
                  <input
                    className="input"
                    value={form.preferredName || ''}
                    onChange={(e) => setForm({ ...form, preferredName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Fecha de nacimiento</label>
                  <input
                    type="date"
                    className="input"
                    value={form.birthDate || ''}
                    onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Género</label>
                  <input
                    className="input"
                    value={form.gender || ''}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Teléfono</label>
                  <input
                    className="input"
                    value={form.phone || ''}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Correo electrónico</label>
                  <input
                    type="email"
                    className="input"
                    value={form.email || ''}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Ocupación</label>
                  <input
                    className="input"
                    value={form.occupation || ''}
                    onChange={(e) => setForm({ ...form, occupation: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Estado del proceso</label>
                  <select
                    className="select"
                    value={form.status || 'activo'}
                    onChange={(e) => setForm({ ...form, status: e.target.value as PatientStatus })}
                  >
                    <option value="activo">Activo</option>
                    <option value="seguimiento">Seguimiento</option>
                    <option value="archivado">Archivado</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="field-label">Contacto de emergencia</label>
                <input
                  className="input"
                  value={form.emergencyContact || ''}
                  onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
                  placeholder="Nombre, parentesco y teléfono"
                />
              </div>

              <div>
                <label className="field-label">Etiquetas del proceso (separadas por coma)</label>
                <input
                  className="input"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="Ej. Expresión emocional, Descanso, Propósitos"
                />
              </div>

              <div className="modal-foot">
                <button type="button" className="btn btn--ghost" onClick={() => setModalOpen(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn--primary">
                  {editingPatient ? 'Guardar cambios' : 'Crear y abrir registro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
