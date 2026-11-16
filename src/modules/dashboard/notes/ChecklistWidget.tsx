import { useState, useEffect, useRef, type ReactNode, type FormEvent } from 'react';
import { Pin, Trash2, X, Plus, Check } from 'lucide-react';
import type { NoteRecord, ChecklistItem } from '../../../data/schemas';

interface ChecklistWidgetProps {
  note: NoteRecord;
  widgetId: string;
  onUpdateTitle: (id: string, title: string) => Promise<void>;
  onAddItem: (noteId: string, text: string) => Promise<void>;
  onUpdateItem: (noteId: string, itemId: string, text: string) => Promise<void>;
  onToggleItem: (noteId: string, itemId: string) => Promise<void>;
  onDeleteItem: (noteId: string, itemId: string) => Promise<void>;
  onTogglePin: (id: string, pinned: boolean) => Promise<void>;
  onDetach: () => void;
  onDelete: (id: string) => Promise<void>;
  dragHandle?: ReactNode;
}

export function ChecklistWidget({
  note,
  widgetId: _widgetId,
  onUpdateTitle,
  onAddItem,
  onUpdateItem,
  onToggleItem,
  onDeleteItem,
  onTogglePin,
  onDetach,
  onDelete,
  dragHandle,
}: ChecklistWidgetProps) {
  const [title, setTitle] = useState(note.title);
  const [newItemText, setNewItemText] = useState('');
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const titleDebounceRef = useRef<number | null>(null);

  useEffect(() => {
    setTitle(note.title);
  }, [note.title]);

  useEffect(() => {
    return () => {
      if (titleDebounceRef.current !== null) {
        window.clearTimeout(titleDebounceRef.current);
      }
    };
  }, []);

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (titleDebounceRef.current !== null) {
      window.clearTimeout(titleDebounceRef.current);
    }
    titleDebounceRef.current = window.setTimeout(() => {
      void onUpdateTitle(note.id, val);
    }, 350);
  };

  const handleTitleBlur = () => {
    if (titleDebounceRef.current !== null) {
      window.clearTimeout(titleDebounceRef.current);
      titleDebounceRef.current = null;
    }
    if (title !== note.title) {
      void onUpdateTitle(note.id, title);
    }
  };

  const handleAddItem = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newItemText.trim();
    if (!trimmed) return;
    if (note.items.length >= 100) return;
    setNewItemText('');
    await onAddItem(note.id, trimmed);
  };

  const handleDelete = async () => {
    setIsConfirmingDelete(false);
    await onDelete(note.id);
  };

  const items: ChecklistItem[] = [...note.items].sort((a, b) => a.position - b.position);
  const completedCount = items.filter((it) => it.done).length;

  return (
    <div className="alp-note-widget alp-checklist-widget" style={{ height: '100%', boxSizing: 'border-box' }}>
      <div className="alp-note-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1, minWidth: 0 }}>
          {dragHandle}
          <input
            type="text"
            className="alp-note-title-input"
            value={title}
            placeholder="Checklist title..."
            aria-label="Checklist title"
            onChange={(e) => handleTitleChange(e.target.value)}
            onBlur={handleTitleBlur}
          />
          {items.length > 0 && (
            <span className="alp-checklist-badge" title={`${completedCount} of ${items.length} completed`}>
              {completedCount}/{items.length}
            </span>
          )}
        </div>
        <div className="alp-note-actions">
          <button
            type="button"
            className={`alp-note-btn ${note.pinned ? 'is-pinned' : ''}`}
            aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
            title={note.pinned ? 'Unpin note' : 'Pin note'}
            onClick={() => void onTogglePin(note.id, !note.pinned)}
          >
            <Pin size={13} />
          </button>
          <button
            type="button"
            className="alp-note-btn"
            aria-label="Remove checklist from dashboard"
            title="Remove from dashboard (retained in library)"
            onClick={onDetach}
          >
            <X size={13} />
          </button>
          <button
            type="button"
            className="alp-note-btn"
            aria-label="Delete checklist permanently"
            title="Delete checklist permanently"
            onClick={() => setIsConfirmingDelete(true)}
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {isConfirmingDelete ? (
        <div className="alp-note-body" style={{ justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
          <p style={{ margin: 0, fontSize: '11px', fontWeight: 600 }}>Delete this checklist permanently?</p>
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
        <div className="alp-note-body">
          <ul className="alp-checklist-items" role="list">
            {items.map((item) => (
              <ChecklistItemRow
                key={item.id}
                item={item}
                onToggle={() => void onToggleItem(note.id, item.id)}
                onUpdate={(newText) => void onUpdateItem(note.id, item.id, newText)}
                onDelete={() => void onDeleteItem(note.id, item.id)}
              />
            ))}
            {items.length === 0 && (
              <li style={{ padding: '12px 8px', color: 'var(--muted)', fontSize: '9.5px', textAlign: 'center' }}>
                No checklist items yet. Add one below!
              </li>
            )}
          </ul>

          {items.length < 100 ? (
            <form className="alp-checklist-add-row" onSubmit={handleAddItem}>
              <input
                type="text"
                className="alp-checklist-add-input"
                placeholder="Add item and press Enter..."
                aria-label="Add checklist item"
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
              />
              <button
                type="submit"
                className="alp-note-btn"
                aria-label="Add item"
                title="Add item"
                disabled={!newItemText.trim()}
              >
                <Plus size={14} />
              </button>
            </form>
          ) : (
            <div style={{ fontSize: '8px', color: 'var(--muted)', marginTop: '6px', textAlign: 'center' }}>
              Maximum limit of 100 checklist items reached.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ChecklistItemRow({
  item,
  onToggle,
  onUpdate,
  onDelete,
}: {
  item: ChecklistItem;
  onToggle: () => void;
  onUpdate: (text: string) => void;
  onDelete: () => void;
}) {
  const [text, setText] = useState(item.text);

  useEffect(() => {
    setText(item.text);
  }, [item.text]);

  const handleBlur = () => {
    const trimmed = text.trim();
    if (trimmed && trimmed !== item.text) {
      onUpdate(trimmed);
    } else if (!trimmed) {
      setText(item.text);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    }
  };

  return (
    <li className={`alp-checklist-row ${item.done ? 'is-done' : ''}`}>
      <button
        type="button"
        role="checkbox"
        className="alp-checklist-check"
        aria-checked={item.done}
        aria-label={`Mark "${item.text}" as ${item.done ? 'incomplete' : 'complete'}`}
        onClick={onToggle}
      >
        {item.done && <Check size={11} strokeWidth={3} />}
      </button>
      <input
        type="text"
        className="alp-checklist-text"
        value={text}
        aria-label={`Edit "${item.text}"`}
        onChange={(e) => setText(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
      />
      <button
        type="button"
        className="alp-checklist-delete-btn"
        aria-label={`Delete "${item.text}"`}
        title="Delete item"
        onClick={onDelete}
      >
        <Trash2 size={11} />
      </button>
    </li>
  );
}
