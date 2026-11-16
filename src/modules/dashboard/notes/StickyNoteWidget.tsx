import { useState, useEffect, useRef, type ReactNode } from 'react';
import { Pin, Trash2, X, Check, CopyPlus, ClipboardCopy } from 'lucide-react';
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
  const [copied, setCopied] = useState(false);
  const debounceTimerRef = useRef<number | null>(null);

  const titleRef = useRef(note.title);
  const contentRef = useRef(note.content);
  const colorRef = useRef<StickyColor>((note.color as StickyColor) || 'yellow');

  const lastSyncedTitleRef = useRef(note.title);
  const lastSyncedContentRef = useRef(note.content);
  const lastSyncedColorRef = useRef(note.color);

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
    if (note.color !== lastSyncedColorRef.current) {
      const nextColor = (note.color as StickyColor) || 'yellow';
      colorRef.current = nextColor;
      setColor(nextColor);
      lastSyncedColorRef.current = note.color;
    }
  }, [note.title, note.content, note.color]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const triggerSave = (newTitle: string, newContent: string, newColor: StickyColor) => {
    lastSyncedTitleRef.current = newTitle;
    lastSyncedContentRef.current = newContent;
    lastSyncedColorRef.current = newColor;
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      void onUpdate(note.id, { title: newTitle, content: newContent, color: newColor });
    }, 350);
  };

  const handleBlur = () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    lastSyncedTitleRef.current = titleRef.current;
    lastSyncedContentRef.current = contentRef.current;
    lastSyncedColorRef.current = colorRef.current;
    if (titleRef.current !== note.title || contentRef.current !== note.content || colorRef.current !== note.color) {
      void onUpdate(note.id, { title: titleRef.current, content: contentRef.current, color: colorRef.current });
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
    lastSyncedColorRef.current = newColor;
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
            aria-label="Copy note text"
            title="Copy note text"
            onClick={handleCopy}
          >
            {copied ? <Check size={13} /> : <ClipboardCopy size={13} />}
          </button>
          {onDuplicate && (
            <button
              type="button"
              className="alp-note-btn"
              aria-label="Duplicate note"
              title="Duplicate note"
              onClick={() => void onDuplicate(note)}
            >
              <CopyPlus size={13} />
            </button>
          )}
          <button
            type="button"
            className="alp-note-btn"
            aria-label="Remove note from dashboard"
            title="Remove from dashboard (retained in library)"
            onClick={onDetach}
          >
            <X size={13} />
          </button>
          <button
            type="button"
            className="alp-note-btn"
            aria-label="Delete note permanently"
            title="Delete note permanently"
            onClick={() => setIsConfirmingDelete(true)}
          >
            <Trash2 size={13} />
          </button>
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
            <span>{content.length > 0 ? `${content.length.toLocaleString()} / 2,000` : ''}</span>
          </div>
        </>
      )}
    </div>
  );
}
