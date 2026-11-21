import { useState, useEffect, useRef, type ReactNode } from 'react';
import { Pin, Trash2, X, Check, CopyPlus, ClipboardCopy, MoreHorizontal } from 'lucide-react';
import type { NoteRecord, StickyColor } from '../../../data/schemas';

const STICKY_COLORS: { id: StickyColor; label: string }[] = [
  { id: 'yellow', label: 'Yellow' },
  { id: 'green', label: 'Green' },
  { id: 'blue', label: 'Blue' },
  { id: 'purple', label: 'Purple' },
  { id: 'pink', label: 'Pink' },
  { id: 'neutral', label: 'Neutral' },
];

interface StickyNoteWidgetProps {
  note: NoteRecord;
  widgetId: string;
  onUpdate: (id: string, patch: { title?: string; content?: string; pinned?: boolean; color?: StickyColor }) => Promise<void>;
  onDetach: () => void;
  onDelete: (id: string) => Promise<void>;
  onDuplicate?: (note: NoteRecord) => Promise<void>;
  dragHandle?: ReactNode;
}

export function StickyNoteWidget({
  note,
  widgetId: _widgetId,
  onUpdate,
  onDetach,
  onDelete,
  onDuplicate,
  dragHandle,
}: StickyNoteWidgetProps) {
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [color, setColor] = useState<StickyColor>(note.color as StickyColor || 'yellow');
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [copied, setCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const debounceTimerRef = useRef<number | null>(null);

  const titleRef = useRef(note.title);
  const contentRef = useRef(note.content);
  const colorRef = useRef<StickyColor>((note.color as StickyColor) || 'yellow');

  const prevPropTitleRef = useRef(note.title);
  const prevPropContentRef = useRef(note.content);
  const prevPropColorRef = useRef(note.color);

  useEffect(() => {
    if (note.title !== prevPropTitleRef.current && note.title !== titleRef.current) {
      titleRef.current = note.title;
      setTitle(note.title);
    }
    prevPropTitleRef.current = note.title;

    if (note.content !== prevPropContentRef.current && note.content !== contentRef.current) {
      contentRef.current = note.content;
      setContent(note.content);
    }
    prevPropContentRef.current = note.content;

    if (note.color !== prevPropColorRef.current) {
      const nextColor = (note.color as StickyColor) || 'yellow';
      colorRef.current = nextColor;
      setColor(nextColor);
    }
    prevPropColorRef.current = note.color;
  }, [note.title, note.content, note.color]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const triggerSave = (newTitle: string, newContent: string, newColor: StickyColor) => {
    setSaveStatus('saving');
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(async () => {
      try {
        await onUpdate(note.id, { title: newTitle, content: newContent, color: newColor });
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
    if (titleRef.current !== note.title || contentRef.current !== note.content || colorRef.current !== note.color) {
      setSaveStatus('saving');
      try {
        await onUpdate(note.id, { title: titleRef.current, content: contentRef.current, color: colorRef.current });
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
      }
    }
  };

  const handleTitleChange = (val: string) => {
    titleRef.current = val;
    setTitle(val);
    triggerSave(val, contentRef.current, colorRef.current);
  };

  const handleContentChange = (val: string) => {
    if (val.length <= 2000) {
      contentRef.current = val;
      setContent(val);
      triggerSave(titleRef.current, val, colorRef.current);
    }
  };

  const handleColorChange = (newColor: StickyColor) => {
    colorRef.current = newColor;
    setColor(newColor);
    prevPropColorRef.current = newColor;
    void onUpdate(note.id, { title: titleRef.current, content: contentRef.current, color: newColor });
  };

  const handleTogglePin = () => {
    void onUpdate(note.id, { pinned: !note.pinned });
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
    <div
      className="alp-sticky-note-card"
      data-sticky-color={color}
      style={{ height: '100%', boxSizing: 'border-box' }}
    >
      <div className="alp-note-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1, minWidth: 0 }}>
          {dragHandle}
          <input
            type="text"
            className="alp-note-title-input"
            value={title}
            placeholder="Sticky note title..."
            aria-label="Sticky note title"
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
              placeholder="Sticky note thoughts..."
              aria-label="Sticky note content"
              onChange={(e) => handleContentChange(e.target.value)}
              onBlur={handleBlur}
            />
          </div>
          <div className="alp-note-footer">
            <div className="alp-color-picker" role="radiogroup" aria-label="Sticky note color">
              {STICKY_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="alp-color-dot"
                  data-color={c.id}
                  role="radio"
                  aria-checked={color === c.id}
                  aria-label={`${c.label} color`}
                  onClick={() => handleColorChange(c.id)}
                />
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                className={`alp-note-save-status status-${saveStatus}`}
                style={{
                  fontSize: '8.5px',
                  color: saveStatus === 'error' ? 'var(--warn)' : 'var(--muted)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                }}
                aria-live="polite"
              >
                {saveStatus === 'saving' && '● Saving…'}
                {saveStatus === 'saved' && '✓ Saved'}
                {saveStatus === 'error' && '⚠ Failed'}
              </span>
              <span>{content.length > 0 ? `${content.length.toLocaleString()} / 2,000` : ''}</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
