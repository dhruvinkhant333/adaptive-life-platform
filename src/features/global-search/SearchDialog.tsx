import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { ArrowDown, ArrowUp, Search } from 'lucide-react';
import { visibleModules } from '../../data/modules';
import { buildSearchItems, GROUP_LABELS, search } from '../../utils/search';
import type { Task, Habit, ModuleId, Project, WidgetType, NoteRecord, Subject, SyllabusTopic } from '../../data/schemas';

interface SearchDialogProps {
  open: boolean;
  onClose(): void;
  tasks: Task[];
  projects: Project[];
  habits: Habit[];
  notes?: NoteRecord[];
  academicSubjects?: Subject[];
  academicTopics?: Array<SyllabusTopic & { subjectName?: string }>;
  hiddenModules: ModuleId[];
  widgets: WidgetType[];
  onNavigate(path: string): void;
}

export function SearchDialog({
  open,
  onClose,
  tasks,
  projects,
  habits,
  notes = [],
  academicSubjects = [],
  academicTopics = [],
  hiddenModules,
  widgets,
  onNavigate,
}: SearchDialogProps) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const groups = useMemo(() => {
    const items = buildSearchItems({
      tasks,
      projects,
      habits,
      notes,
      subjects: academicSubjects,
      topics: academicTopics,
      modules: visibleModules(hiddenModules),
      widgets,
    });
    return search(items, query);
  }, [tasks, projects, habits, notes, academicSubjects, academicTopics, hiddenModules, widgets, query]);
  const results = groups.flatMap((group) => group.items);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    if (open) { setQuery(''); setActive(0); requestAnimationFrame(() => inputRef.current?.focus()); }
  }, [open]);
  useEffect(() => { setActive((current) => Math.min(current, Math.max(0, results.length - 1))); }, [results.length]);
  const choose = (index: number) => {
    const item = results[index];
    if (item?.to) { onClose(); onNavigate(item.to); }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive((current) => Math.min(results.length - 1, current + 1)); }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActive((current) => Math.max(0, current - 1)); }
    if (event.key === 'Enter' && results.length) { event.preventDefault(); choose(active); }
  };
  const onDialogClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) onClose();
  };

  return <dialog ref={dialogRef} className="search-dialog" aria-label="Global search" onClose={onClose} onClick={onDialogClick} onCancel={(event) => { event.preventDefault(); onClose(); }}>
        <div className="search-input-wrap"><Search size={20} /><input
          ref={inputRef}
          value={query}
          onChange={(event) => { setQuery(event.target.value); setActive(0); }}
          onKeyDown={onKeyDown}
          placeholder="Search tasks, habits, modules…"
          role="combobox"
          aria-expanded="true"
          aria-haspopup="listbox"
          aria-label="Search your workspace"
          aria-controls="search-results"
          aria-activedescendant={results[active] ? `search-result-${results[active].type}-${results[active].id}` : undefined}
        /><kbd>ESC</kbd></div>
        <div className="search-results" id="search-results" role="listbox" aria-label="Search results">
          {!query.trim() && <p className="search-hint">Search tasks, habits, notes, academics, dashboard widgets and destinations.</p>}
          {query.trim() && groups.length === 0 && <p className="search-hint">No results found for “{query}”.</p>}
          {groups.map((group) => <div className="search-group" role="group" aria-label={GROUP_LABELS[group.type]} key={group.type}>
            <h3>{GROUP_LABELS[group.type]}</h3>
            {group.items.map((item) => {
              const index = results.findIndex((result) => result.type === item.type && result.id === item.id);
              return <button
                type="button"
                role="option"
                aria-selected={index === active}
                id={`search-result-${item.type}-${item.id}`}
                className={`search-result ${index === active ? 'active' : ''}`}
                key={`${item.type}-${item.id}`}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(index)}
              >
                <span>{item.label}</span><small>{item.hint ?? item.type}</small>
              </button>;
            })}
          </div>)}
        </div>
        <footer className="search-footer"><span><kbd><ArrowUp size={11} /></kbd><kbd><ArrowDown size={11} /></kbd> Navigate</span><span><kbd>↵</kbd> Open</span><span><kbd>Esc</kbd> Close</span>        </footer>
  </dialog>;
}
