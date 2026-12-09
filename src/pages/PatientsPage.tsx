import React, { useMemo, useState } from 'react';
import { Archive, ArrowRight, Edit3, Plus, RotateCcw, Search, UserPlus } from 'lucide-react';
import { Patient, PatientStatus } from '../domain/types';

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
          <span className="eyebrow">Directorio clínico local</span>
          <h1 className="page-header__title">Pacientes y expedientes</h1>
        </div>
        <button type="button" className="btn btn--primary" onClick={openCreate}>
          <UserPlus size={16} /> Nuevo paciente
        </button>
      </div>

      {/* Buscador y filtros */}
      <div className="card" style={{ marginBottom: '20px', display: 'grid', gap: '14px' }}>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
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
              style={{ paddingLeft: '36px' }}
              placeholder="Buscar por nombre, código, ocupación o enfoque..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="pill-tabs" style={{ marginBottom: 0 }}>
            {(['todos', 'activo', 'seguimiento', 'archivado'] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={`pill-tab ${statusFilter === st ? 'pill-tab--active' : ''}`}
                onClick={() => setStatusFilter(st)}
              >
                {st === 'todos'
                  ? `Todos (${patients.length})`
                  : st.charAt(0).toUpperCase() + st.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Listado de pacientes */}
      {filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__title">Sin coincidencias</div>
          <p className="empty-state__desc">
            No hay pacientes que coincidan con los filtros actuales. Puedes limpiar la búsqueda o crear un nuevo expediente.
          </p>
          <button type="button" className="btn btn--primary btn--sm" onClick={openCreate}>
            <Plus size={15} /> Crear paciente
          </button>
        </div>
      ) : (
        <div className="grid-2">
          {filtered.map((p) => (
            <div
              key={p.id}
              className={`card card--elevated ${
                p.status === 'archivado' ? '' : 'card--lavender-accent'
              }`}
              style={{
                cursor: 'pointer',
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
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '10px',
                  }}
                >
                  <div>
                    <span className="eyebrow">{p.code}</span>
                    <h2 className="font-serif" style={{ fontSize: '1.35rem', marginTop: '2px' }}>
                      {p.fullName}
                    </h2>
                  </div>
                  <span
                    className={`badge ${
                      p.status === 'activo'
                        ? 'badge--plum'
                        : p.status === 'seguimiento'
                        ? 'badge--lavender'
                        : ''
                    }`}
                  >
                    {p.status}
                  </span>
                </div>

                <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: '6px' }}>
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
                  paddingTop: '10px',
                  borderTop: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={(e) => openEdit(p, e)}
                    title="Editar datos básicos"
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
                    title={p.status === 'archivado' ? 'Reactivar paciente' : 'Archivar paciente'}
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
                  Abrir expediente <ArrowRight size={14} />
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Alta / Edición de Paciente */}
      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ marginBottom: '18px' }}>
              <span className="eyebrow">
                {editingPatient ? `Editando ${editingPatient.code}` : 'Nuevo expediente local'}
              </span>
              <h2 className="font-serif" style={{ fontSize: '1.5rem' }}>
                {editingPatient ? 'Actualizar datos del paciente' : 'Registrar nuevo paciente'}
              </h2>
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
                <label className="field-label">Etiquetas clínicas (separadas por coma)</label>
                <input
                  className="input"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="Ej. Ansiedad laboral, TCC, Sueño"
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '8px' }}>
                <button type="button" className="btn btn--ghost" onClick={() => setModalOpen(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn--primary">
                  {editingPatient ? 'Guardar cambios' : 'Crear y abrir expediente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
