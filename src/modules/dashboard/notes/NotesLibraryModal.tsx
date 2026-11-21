import { useState, useMemo, useEffect } from 'react';
import { X, Search, Plus, Trash2, Pin, CheckSquare, FileText, StickyNote, ClipboardCopy, Check } from 'lucide-react';
import type { NoteRecord, NoteType, WidgetConfig } from '../../../data/schemas';

interface NotesLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  notes: NoteRecord[];
  currentWidgets: WidgetConfig[];
  onAttachNote: (note: NoteRecord) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onCreateNote: (type: NoteType) => Promise<void>;
}

type FilterTab = 'all' | 'quickNote' | 'stickyNote' | 'checklist' | 'detached';

export function NotesLibraryModal({
  isOpen,
  onClose,
  notes,
  currentWidgets,
  onAttachNote,
  onDeleteNote,
  onCreateNote,
}: NotesLibraryModalProps) {
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const attachedNoteIds = useMemo(() => {
    const set = new Set<string>();
    for (const w of currentWidgets) {
      if (typeof w.options?.noteId === 'string') {
        set.add(w.options.noteId);
      }
    }
    return set;
  }, [currentWidgets]);

  const filteredNotes = useMemo(() => {
    return notes.filter((note) => {
      // Tab filter
      if (activeTab === 'quickNote' && note.type !== 'quickNote') return false;
      if (activeTab === 'stickyNote' && note.type !== 'stickyNote') return false;
      if (activeTab === 'checklist' && note.type !== 'checklist') return false;
      if (activeTab === 'detached' && attachedNoteIds.has(note.id)) return false;

      // Search filter
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const titleMatch = (note.title || '').toLowerCase().includes(q);
      const contentMatch = (note.content || '').toLowerCase().includes(q);
      const itemMatch = note.items?.some((it) => it.text.toLowerCase().includes(q));
      return titleMatch || contentMatch || itemMatch;
    }).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updatedAt - a.updatedAt);
  }, [notes, activeTab, search, attachedNoteIds]);

  if (!isOpen) return null;

  const handleDelete = async (id: string) => {
    setConfirmDeleteId(null);
    await onDeleteNote(id);
  };

  return (
    <div
      className="modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        backdropFilter: 'blur(3px)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal alp-library-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="library-modal-title"
        style={{
          maxHeight: '85vh',
          display: 'flex',
          flexDirection: 'column',
          margin: '16px',
        }}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FileText size={18} />
            <h2 id="library-modal-title">Personal Notes & Checklists Library</h2>
          </div>
          <button
            type="button"
            className="alp-note-btn"
            aria-label="Close notes library"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, minHeight: 0 }}>
          {/* Quick Create Buttons */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button
              type="button"
              className="button secondary"
              style={{ fontSize: '10px', padding: '5px 10px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              onClick={() => void onCreateNote('quickNote')}
            >
              <Plus size={12} /> New Quick Note
            </button>
            <button
              type="button"
              className="button secondary"
              style={{ fontSize: '10px', padding: '5px 10px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              onClick={() => void onCreateNote('stickyNote')}
            >
              <StickyNote size={12} /> New Sticky Note
            </button>
            <button
              type="button"
              className="button secondary"
              style={{ fontSize: '10px', padding: '5px 10px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              onClick={() => void onCreateNote('checklist')}
            >
              <CheckSquare size={12} /> New Checklist
            </button>
          </div>

          {/* Search bar & filter tabs */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div className="alp-library-search" style={{ margin: 0 }}>
              <Search size={14} style={{ color: 'var(--muted)' }} />
              <input
                type="text"
                autoFocus
                placeholder="Search notes and checklists..."
                aria-label="Search notes library"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, color: 'var(--muted)' }}
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="project-filter-tabs" style={{ alignSelf: 'flex-start', flexWrap: 'wrap', maxWidth: '100%' }}>
              <button
                type="button"
                aria-pressed={activeTab === 'all'}
                onClick={() => setActiveTab('all')}
              >
                All <span>({notes.length})</span>
              </button>
              <button
                type="button"
                aria-pressed={activeTab === 'quickNote'}
                onClick={() => setActiveTab('quickNote')}
              >
                Notes <span>({notes.filter((n) => n.type === 'quickNote').length})</span>
              </button>
              <button
                type="button"
                aria-pressed={activeTab === 'stickyNote'}
                onClick={() => setActiveTab('stickyNote')}
              >
                Sticky <span>({notes.filter((n) => n.type === 'stickyNote').length})</span>
              </button>
              <button
                type="button"
                aria-pressed={activeTab === 'checklist'}
                onClick={() => setActiveTab('checklist')}
              >
                Checklists <span>({notes.filter((n) => n.type === 'checklist').length})</span>
              </button>
              <button
                type="button"
                aria-pressed={activeTab === 'detached'}
                onClick={() => setActiveTab('detached')}
              >
                Detached <span>({notes.filter((n) => !attachedNoteIds.has(n.id)).length})</span>
              </button>
            </div>
          </div>

          {/* Notes List */}
          <div className="alp-library-list" style={{ flex: 1, minHeight: 0 }}>
            {filteredNotes.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '36px 16px', color: 'var(--muted)' }}>
                <p style={{ margin: 0, fontSize: '11px', fontWeight: 600 }}>No notes found</p>
                <p style={{ margin: '4px 0 0', fontSize: '9px' }}>
                  {search ? 'Try adjusting your search query.' : 'Create a note or checklist using the buttons above.'}
                </p>
              </div>
            ) : (
              filteredNotes.map((note) => {
                const isAttached = attachedNoteIds.has(note.id);
                const isConfirming = confirmDeleteId === note.id;

                let snippet = '';
                if (note.type === 'checklist') {
                  const done = note.items.filter((it) => it.done).length;
                  snippet = `${note.items.length} ${note.items.length === 1 ? 'item' : 'items'} (${done} completed)`;
                } else {
                  snippet = (note.content || '').slice(0, 120);
                }

                return (
                  <div key={note.id} className="alp-library-card">
                    <div className="alp-library-card-info">
                      <div className="alp-library-card-title">
                        {note.pinned && <Pin size={11} style={{ color: 'var(--accent)', flexShrink: 0 }} />}
                        <span>{note.title || 'Untitled'}</span>
                        <span
                          style={{
                            fontSize: '8px',
                            padding: '2px 5px',
                            borderRadius: '4px',
                            background: 'var(--raised-hover)',
                            color: 'var(--muted)',
                            textTransform: 'capitalize',
                          }}
                        >
                          {note.type === 'quickNote' ? 'Note' : note.type === 'stickyNote' ? `Sticky (${note.color})` : 'Checklist'}
                        </span>
                        {isAttached ? (
                          <span style={{ fontSize: '8px', color: 'var(--accent)', fontWeight: 600 }}>
                            • On dashboard
                          </span>
                        ) : (
                          <span style={{ fontSize: '8px', color: 'var(--muted)' }}>
                            • Library
                          </span>
                        )}
                      </div>
                      {snippet && <div className="alp-library-card-snippet">{snippet}</div>}
                      <div className="alp-library-card-meta">
                        Updated {new Date(note.updatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>

                    <div className="alp-library-card-actions">
                      {isConfirming ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <button
                            type="button"
                            className="button primary"
                            style={{ padding: '3px 7px', fontSize: '8.5px' }}
                            onClick={() => void handleDelete(note.id)}
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            className="button secondary"
                            style={{ padding: '3px 7px', fontSize: '8.5px' }}
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="alp-note-btn"
                            aria-label={`Copy "${note.title || 'Untitled'}" text`}
                            title="Copy note content"
                            onClick={async () => {
                              try {
                                const textToCopy = note.type === 'checklist'
                                  ? note.items.map((it) => `[${it.done ? 'x' : ' '}] ${it.text}`).join('\n')
                                  : (note.content || '');
                                await navigator.clipboard.writeText(textToCopy);
                                setCopiedId(note.id);
                                setTimeout(() => setCopiedId(null), 2000);
                              } catch {
                                // ignore in test env
                              }
                            }}
                          >
                            {copiedId === note.id ? <Check size={13} /> : <ClipboardCopy size={13} />}
                          </button>
                          <button
                            type="button"
                            className="button secondary"
                            style={{ padding: '4px 8px', fontSize: '9px' }}
                            disabled={isAttached}
                            onClick={() => void onAttachNote(note)}
                          >
                            {isAttached ? 'Added' : 'Add to Canvas'}
                          </button>
                          <button
                            type="button"
                            className="alp-note-btn"
                            aria-label={`Delete "${note.title || 'Untitled'}" permanently`}
                            title="Delete note permanently"
                            onClick={() => setConfirmDeleteId(note.id)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
