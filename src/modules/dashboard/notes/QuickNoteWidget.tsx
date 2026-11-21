import { useState, useEffect, useRef, type ReactNode } from 'react';
import { Pin, Trash2, X, Check, CopyPlus, ClipboardCopy, Link2, Folder, GraduationCap, MoreHorizontal } from 'lucide-react';
import type { NoteRecord } from '../../../data/schemas';

interface QuickNoteWidgetProps {
  note: NoteRecord;
  widgetId: string;
  onUpdate: (id: string, patch: { title?: string; content?: string; pinned?: boolean; projectId?: string | null; subjectId?: string | null }) => Promise<void>;
  onDetach: () => void;
  onDelete: (id: string) => Promise<void>;
  onDuplicate?: (note: NoteRecord) => Promise<void>;
  dragHandle?: ReactNode;
  projects?: { id: string; name: string }[];
  subjects?: { id: string; name: string; code?: string }[];
}

export function QuickNoteWidget({
  note,
  widgetId: _widgetId,
  onUpdate,
  onDetach,
  onDelete,
  onDuplicate,
  dragHandle,
  projects = [],
  subjects = [],
}: QuickNoteWidgetProps) {
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isLinking, setIsLinking] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [copied, setCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const debounceTimerRef = useRef<number | null>(null);

  const titleRef = useRef(note.title);
  const contentRef = useRef(note.content);

  const lastSyncedTitleRef = useRef(note.title);
  const lastSyncedContentRef = useRef(note.content);

  const linkedProject = projects.find((p) => p.id === note.projectId);
  const linkedSubject = subjects.find((s) => s.id === note.subjectId);

  useEffect(() => {
    if (note.title !== lastSyncedTitleRef.current) {
      titleRef.current = note.title;
      setTitle(note.title);
      lastSyncedTitleRef.current = note.title;
    }
    if (note.content !== lastSyncedContentRef.current) {
      contentRef.current = note.content;
      setContent(note.content);
      lastSyncedContentRef.current = note.content;
    }
  }, [note.title, note.content]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const triggerSave = (newTitle: string, newContent: string) => {
    lastSyncedTitleRef.current = newTitle;
    lastSyncedContentRef.current = newContent;
    setSaveStatus('saving');
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(async () => {
      try {
        await onUpdate(note.id, { title: newTitle, content: newContent });
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
      }
    }, 350);
  };

  const handleBlur = async () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    lastSyncedTitleRef.current = titleRef.current;
    lastSyncedContentRef.current = contentRef.current;
    if (titleRef.current !== note.title || contentRef.current !== note.content) {
      setSaveStatus('saving');
      try {
        await onUpdate(note.id, { title: titleRef.current, content: contentRef.current });
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
      }
    }
  };

  const handleTitleChange = (val: string) => {
    titleRef.current = val;
    setTitle(val);
    triggerSave(val, contentRef.current);
  };

  const handleContentChange = (val: string) => {
    if (val.length <= 20000) {
      contentRef.current = val;
      setContent(val);
      triggerSave(titleRef.current, val);
    }
  };

  const handleTogglePin = async () => {
    try {
      await onUpdate(note.id, { pinned: !note.pinned });
    } catch {
      setSaveStatus('error');
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard write failures in test environments
    }
  };

  const handleDelete = async () => {
    setIsConfirmingDelete(false);
    await onDelete(note.id);
  };

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <div className="alp-note-widget alp-quick-note" style={{ height: '100%', boxSizing: 'border-box' }}>
      <div className="alp-note-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1, minWidth: 0 }}>
          {dragHandle}
          <input
            type="text"
            className="alp-note-title-input"
            value={title}
            placeholder="Quick note title..."
            aria-label="Quick note title"
            onChange={(e) => handleTitleChange(e.target.value)}
            onBlur={handleBlur}
          />
        </div>
        <div className="alp-note-actions">
          <button
            type="button"
            className={`alp-note-btn ${note.pinned ? 'is-pinned' : ''}`}
            aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
            title={note.pinned ? 'Unpin note' : 'Pin note'}
            onClick={handleTogglePin}
          >
            <Pin size={13} />
          </button>
          <button
            type="button"
            className="alp-note-btn"
            aria-label="Remove note from dashboard"
            title="Remove from dashboard (retained in library)"
            onClick={onDetach}
          >
            <X size={13} />
          </button>
          <div style={{ position: 'relative' }} ref={menuRef}>
            <button
              type="button"
              className={`alp-note-btn ${menuOpen ? 'is-active' : ''}`}
              aria-label="More options"
              title="More options"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <MoreHorizontal size={13} />
            </button>
            {menuOpen && (
              <div className="alp-note-menu-popover" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="alp-note-menu-item"
                  aria-label="Copy note text"
                  onClick={() => {
                    setMenuOpen(false);
                    void handleCopy();
                  }}
                >
                  {copied ? <Check size={14} /> : <ClipboardCopy size={14} />}
                  <span>{copied ? 'Copied!' : 'Copy note text'}</span>
                </button>
                {(projects.length > 0 || subjects.length > 0) && (
                  <button
                    type="button"
                    role="menuitem"
                    className="alp-note-menu-item"
                    aria-label="Link note context"
                    onClick={() => {
                      setMenuOpen(false);
                      setIsLinking((prev) => !prev);
                    }}
                  >
                    <Link2 size={14} />
                    <span>Link to Project or Course</span>
                  </button>
                )}
                {onDuplicate && (
                  <button
                    type="button"
                    role="menuitem"
                    className="alp-note-menu-item"
                    aria-label="Duplicate note"
                    onClick={() => {
                      setMenuOpen(false);
                      void onDuplicate(note);
                    }}
                  >
                    <CopyPlus size={14} />
                    <span>Duplicate note</span>
                  </button>
                )}
                <div className="alp-note-menu-divider" />
                <button
                  type="button"
                  role="menuitem"
                  className="alp-note-menu-item alp-note-menu-item--danger"
                  aria-label="Delete note permanently"
                  onClick={() => {
                    setMenuOpen(false);
                    setIsConfirmingDelete(true);
                  }}
                >
                  <Trash2 size={14} />
                  <span>Delete note permanently</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Linked context badges */}
      {(linkedProject || linkedSubject) && (
        <div style={{ display: 'flex', gap: '6px', padding: '0 10px 4px', flexWrap: 'wrap' }}>
          {linkedProject && (
            <span
              style={{
                fontSize: '8px',
                padding: '1px 6px',
                borderRadius: '4px',
                background: 'var(--raised)',
                color: 'var(--muted)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
              }}
              title="Linked Project"
            >
              <Folder size={9} /> {linkedProject.name}
              <button
                type="button"
                style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', color: 'inherit' }}
                onClick={() => void onUpdate(note.id, { projectId: null })}
                aria-label="Unlink project"
              >
                ×
              </button>
            </span>
          )}
          {linkedSubject && (
            <span
              style={{
                fontSize: '8px',
                padding: '1px 6px',
                borderRadius: '4px',
                background: 'var(--raised)',
                color: 'var(--muted)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
              }}
              title="Linked Course Subject"
            >
              <GraduationCap size={9} /> {linkedSubject.code || linkedSubject.name}
              <button
                type="button"
                style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', color: 'inherit' }}
                onClick={() => void onUpdate(note.id, { subjectId: null })}
                aria-label="Unlink course subject"
              >
                ×
              </button>
            </span>
          )}
        </div>
      )}

      {/* Context Linking Drawer */}
      {isLinking && (
        <div
          style={{
            padding: '8px 10px',
            background: 'var(--raised)',
            borderBottom: '1px solid var(--line)',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            fontSize: '9px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <b>Link Note Context</b>
            <button
              type="button"
              style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0 }}
              onClick={() => setIsLinking(false)}
              aria-label="Close link menu"
            >
              <X size={11} />
            </button>
          </div>
          {projects.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ minWidth: '45px', color: 'var(--muted)' }}>Project:</span>
              <select
                value={note.projectId || ''}
                onChange={(e) => void onUpdate(note.id, { projectId: e.target.value || null })}
                style={{ fontSize: '9px', minHeight: '24px', flex: 1 }}
                aria-label="Link to project"
              >
                <option value="">No linked project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
          )}
          {subjects.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ minWidth: '45px', color: 'var(--muted)' }}>Course:</span>
              <select
                value={note.subjectId || ''}
                onChange={(e) => void onUpdate(note.id, { subjectId: e.target.value || null })}
                style={{ fontSize: '9px', minHeight: '24px', flex: 1 }}
                aria-label="Link to course"
              >
                <option value="">No linked course</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.code ? `${s.code} · ${s.name}` : s.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {isConfirmingDelete ? (
        <div className="alp-note-body" style={{ justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
          <p style={{ margin: 0, fontSize: '11px', fontWeight: 600 }}>Delete this note permanently?</p>
          <p style={{ margin: 0, fontSize: '9px', color: 'var(--muted)' }}>This cannot be undone.</p>
          <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
            <button
              type="button"
              className="button primary"
              style={{ padding: '3px 8px', fontSize: '9px' }}
              onClick={handleDelete}
            >
              Delete
            </button>
            <button
              type="button"
              className="button secondary"
              style={{ padding: '3px 8px', fontSize: '9px' }}
              onClick={() => setIsConfirmingDelete(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="alp-note-body">
            <textarea
              className="alp-note-textarea"
              value={content}
              placeholder="Write your note here (formatting and line breaks preserved)..."
              aria-label="Quick note content"
              onChange={(e) => handleContentChange(e.target.value)}
              onBlur={handleBlur}
            />
          </div>
          <div className="alp-note-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span
              className={`alp-note-save-status status-${saveStatus}`}
              style={{
                fontSize: '9px',
                color: saveStatus === 'error' ? 'var(--warn)' : 'var(--muted)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
              }}
              aria-live="polite"
            >
              {saveStatus === 'saving' && '● Saving…'}
              {saveStatus === 'saved' && '✓ Saved locally'}
              {saveStatus === 'error' && '⚠ Save failed'}
            </span>
            <span>{content.length > 0 ? `${content.length.toLocaleString()} / 20,000` : ''}</span>
          </div>
        </>
      )}
    </div>
  );
}
