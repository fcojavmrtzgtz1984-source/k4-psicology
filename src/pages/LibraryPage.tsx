import React, { useMemo, useState } from 'react';
import { BookOpen, Copy, ExternalLink, Plus, Search, Star } from 'lucide-react';
import { LibraryCategory, LibraryResource } from '../domain/types';
import { BrandAssetSlot } from '../components/BrandAssetSlot';
import { EmptyState } from '../components/ui';

interface LibraryPageProps {
  resources: LibraryResource[];
  onSaveResource: (resource: LibraryResource) => Promise<void>;
  onToggleFavorite: (resource: LibraryResource) => Promise<void>;
  onNotify: (msg: string) => void;
}

const CATEGORIES: LibraryCategory[] = [
  'Psicología general',
  'Psicología clínica',
  'Psicopatología',
  'Neuropsicología',
  'Psicología del desarrollo',
  'Psicología social',
  'Evaluación psicológica',
  'Terapias psicológicas',
  'Terapia cognitivo-conductual',
  'Investigación y evidencia científica',
];

export const LibraryPage: React.FC<LibraryPageProps> = ({
  resources,
  onSaveResource,
  onToggleFavorite,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'todas' | LibraryCategory>('todas');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [selectedResource, setSelectedResource] = useState<LibraryResource | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);

  const [newForm, setNewForm] = useState<Partial<LibraryResource>>({
    category: 'Psicología clínica',
    year: 2025,
    isOpenAccess: true,
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return resources.filter((r) => {
      if (onlyFavorites && !r.isFavorite) return false;
      if (selectedCategory !== 'todas' && r.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.authors.toLowerCase().includes(q) ||
        r.summary.toLowerCase().includes(q) ||
        (r.doiOrIsbn || '').toLowerCase().includes(q)
      );
    });
  }, [resources, query, selectedCategory, onlyFavorites]);

  const handleCopyRef = (ref: string) => {
    navigator.clipboard?.writeText(ref);
    onNotify('Referencia bibliográfica copiada al portapapeles.');
  };

  const handleCreateResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.title?.trim() || !newForm.authors?.trim()) return;
    const item: LibraryResource = {
      id: `lib-${Date.now()}`,
      title: newForm.title.trim(),
      authors: newForm.authors.trim(),
      category: (newForm.category as LibraryCategory) || 'Psicología clínica',
      year: Number(newForm.year || new Date().getFullYear()),
      publisherOrJournal: newForm.publisherOrJournal?.trim() || 'Fuente institucional',
      doiOrIsbn: newForm.doiOrIsbn?.trim() || undefined,
      bibliographicReference:
        newForm.bibliographicReference?.trim() ||
        `${newForm.authors.trim()} (${newForm.year || new Date().getFullYear()}). ${newForm.title.trim()}.`,
      sourceUrl: newForm.sourceUrl?.trim() || undefined,
      isOpenAccess: Boolean(newForm.isOpenAccess),
      isFavorite: false,
      summary: newForm.summary?.trim() || 'Recurso incorporado localmente por el profesional.',
      addedAt: new Date().toISOString(),
    };
    await onSaveResource(item);
    setAddModalOpen(false);
    setNewForm({ category: 'Psicología clínica', year: 2025, isOpenAccess: true });
    onNotify('Recurso añadido a la biblioteca local.');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <span className="eyebrow">Acervo humanista y psicoexpresivo</span>
          <h1 className="page-header__title">Biblioteca de conocimiento</h1>
          <p className="page-lead" style={{ marginTop: '4px' }}>
            Referencias verificadas, textos de acceso abierto y literatura sobre desarrollo humano, expresión y acompañamiento.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={() => setAddModalOpen(true)}>
          <Plus size={16} /> Incorporar recurso
        </button>
      </div>

      <div className="grid-2" style={{ marginBottom: '20px', alignItems: 'center' }}>
        <div className="card" style={{ display: 'grid', gap: '12px' }}>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: '1 1 220px' }}>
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
                placeholder="Buscar por título, autor, DOI o tema..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <button
              type="button"
              className={`btn btn--sm ${onlyFavorites ? 'btn--primary' : 'btn--secondary'}`}
              onClick={() => setOnlyFavorites(!onlyFavorites)}
            >
              <Star size={14} fill={onlyFavorites ? 'currentColor' : 'none'} /> Favoritos
            </button>
          </div>

          <select
            className="select"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value as 'todas' | LibraryCategory)}
          >
            <option value="todas">Todas las categorías ({resources.length})</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div
          style={{
            height: '180px',
            borderRadius: 'var(--radius-lg)',
            overflow: 'hidden',
            border: '1px solid var(--border-subtle)',
            boxShadow: 'var(--shadow-card)',
            background: '#F9F8F3',
          }}
        >
          <BrandAssetSlot
            assetKey="atlasIlustracionPrincipal"
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Sin recursos en esta selección"
          description="Ajusta los filtros o incorpora una nueva referencia científica verificada."
        />
      ) : (
        <div className="grid-2">
          {filtered.map((res) => (
            <article
              key={res.id}
              className="card card--elevated card--lavender-accent"
              style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <span className="badge badge--plum">{res.category}</span>
                    <span className="badge">{res.year}</span>
                    {res.isOpenAccess && <span className="badge badge--lavender">Acceso abierto</span>}
                  </div>
                  <button
                    type="button"
                    className="icon-btn icon-btn--surface"
                    onClick={() => onToggleFavorite(res)}
                    aria-label="Marcar favorito"
                  >
                    <Star
                      size={15}
                      fill={res.isFavorite ? 'var(--k4-plum)' : 'none'}
                      color={res.isFavorite ? 'var(--k4-plum)' : 'currentColor'}
                    />
                  </button>
                </div>

                <h2 className="font-serif" style={{ fontSize: '1.28rem', marginTop: '10px', lineHeight: 1.25 }}>
                  {res.title}
                </h2>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                  {res.authors} · {res.publisherOrJournal}
                </p>
                <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginTop: '8px' }}>
                  {res.summary}
                </p>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)', flexWrap: 'wrap', gap: '8px' }}>
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => setSelectedResource(res)}>
                  <BookOpen size={14} /> Ficha bibliográfica
                </button>
                {res.sourceUrl && (
                  <a
                    href={res.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn--ghost btn--sm"
                  >
                    Fuente <ExternalLink size={13} />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Modal Ficha Bibliográfica */}
      {selectedResource && (
        <div className="modal-backdrop" onClick={() => setSelectedResource(null)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <span className="eyebrow">{selectedResource.category}</span>
            <h2 className="font-serif" style={{ fontSize: '1.5rem', marginTop: '4px' }}>
              {selectedResource.title}
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginTop: '4px' }}>
              {selectedResource.authors} ({selectedResource.year}) · {selectedResource.publisherOrJournal}
            </p>

            {selectedResource.doiOrIsbn && (
              <div style={{ marginTop: '12px' }}>
                <span className="badge badge--lavender">{selectedResource.doiOrIsbn}</span>
              </div>
            )}

            <p style={{ marginTop: '14px', lineHeight: 1.6 }}>{selectedResource.summary}</p>

            <div className="surface-sunken" style={{ marginTop: '16px' }}>
              <span className="eyebrow">Referencia bibliográfica</span>
              <p className="text-sm" style={{ marginTop: '6px' }}>{selectedResource.bibliographicReference}</p>
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                style={{ marginTop: '10px' }}
                onClick={() => handleCopyRef(selectedResource.bibliographicReference)}
              >
                <Copy size={13} /> Copiar cita
              </button>
            </div>

            <div className="modal-foot">
              {selectedResource.sourceUrl && (
                <a
                  href={selectedResource.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn--primary"
                >
                  Abrir fuente original <ExternalLink size={14} />
                </a>
              )}
              <button type="button" className="btn btn--ghost" onClick={() => setSelectedResource(null)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Incorporar Recurso */}
      {addModalOpen && (
        <div className="modal-backdrop" onClick={() => setAddModalOpen(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <span className="eyebrow">Ampliación progresiva de biblioteca</span>
            <h2 className="font-serif" style={{ fontSize: '1.45rem', marginBottom: '14px' }}>
              Incorporar referencia científica
            </h2>
            <form onSubmit={handleCreateResource} style={{ display: 'grid', gap: '12px' }}>
              <div>
                <label className="field-label">Título *</label>
                <input
                  required
                  className="input"
                  value={newForm.title || ''}
                  onChange={(e) => setNewForm({ ...newForm, title: e.target.value })}
                />
              </div>
              <div className="form-grid">
                <div>
                  <label className="field-label">Autor(es) *</label>
                  <input
                    required
                    className="input"
                    value={newForm.authors || ''}
                    onChange={(e) => setNewForm({ ...newForm, authors: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Categoría</label>
                  <select
                    className="select"
                    value={newForm.category}
                    onChange={(e) => setNewForm({ ...newForm, category: e.target.value as LibraryCategory })}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label">Año de publicación</label>
                  <input
                    type="number"
                    className="input"
                    value={newForm.year || 2025}
                    onChange={(e) => setNewForm({ ...newForm, year: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="field-label">Editorial o revista</label>
                  <input
                    className="input"
                    value={newForm.publisherOrJournal || ''}
                    onChange={(e) => setNewForm({ ...newForm, publisherOrJournal: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">DOI o ISBN</label>
                  <input
                    className="input"
                    value={newForm.doiOrIsbn || ''}
                    onChange={(e) => setNewForm({ ...newForm, doiOrIsbn: e.target.value })}
                  />
                </div>
                <div>
                  <label className="field-label">Enlace a la fuente</label>
                  <input
                    type="url"
                    className="input"
                    value={newForm.sourceUrl || ''}
                    onChange={(e) => setNewForm({ ...newForm, sourceUrl: e.target.value })}
                    placeholder="https://..."
                  />
                </div>
              </div>
              <div>
                <label className="field-label">Resumen o utilidad para el acompañamiento</label>
                <textarea
                  className="textarea"
                  value={newForm.summary || ''}
                  onChange={(e) => setNewForm({ ...newForm, summary: e.target.value })}
                />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.86rem' }}>
                <input
                  type="checkbox"
                  checked={Boolean(newForm.isOpenAccess)}
                  onChange={(e) => setNewForm({ ...newForm, isOpenAccess: e.target.checked })}
                />
                Recurso de acceso abierto / dominio público autorizado
              </label>
              <div className="modal-foot">
                <button type="button" className="btn btn--ghost" onClick={() => setAddModalOpen(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn--primary">
                  Guardar en biblioteca
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
