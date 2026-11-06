import { useEffect, useState, type FormEvent } from 'react';
import { TaskInputSchema, type Project, type TaskInput } from '../../data/schemas';
import { Modal } from '../../components/dialogs/Modal';

interface QuickAddDialogProps {
  open: boolean;
  onClose(): void;
  onCreate(input: TaskInput): Promise<void>;
  projects: Project[];
  initialProjectId?: string | null;
}

export function QuickAddDialog({ open, onClose, onCreate, projects, initialProjectId = null }: QuickAddDialogProps) {
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [category, setCategory] = useState<'academic' | 'fitness' | 'mind' | 'work' | 'personal'>('personal');
  const [dueDate, setDueDate] = useState('');
  const [projectId, setProjectId] = useState(initialProjectId ?? '');
  const [subtasks, setSubtasks] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) setProjectId(initialProjectId ?? '');
  }, [initialProjectId, open]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = TaskInputSchema.safeParse({ title, priority, category, dueDate: dueDate || null, projectId: projectId || null, subtasks: subtasks.split('\n').map((item) => item.trim()).filter(Boolean) });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Check the task details.'); return; }
    setSaving(true);
    setError('');
    try {
      await onCreate(parsed.data);
      setTitle('');
      setPriority('medium');
      setCategory('personal');
      setDueDate('');
      setProjectId(initialProjectId ?? '');
      setSubtasks('');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The task could not be saved.');
    } finally { setSaving(false); }
  };
  return (
    <Modal title="Quick Add task" open={open} onClose={onClose} className="quick-add-modal">
      <form className="form-stack" onSubmit={(event) => void submit(event)}>
        <label>Task title
          <input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} placeholder="What needs to get done?" required />
        </label>
        <div className="form-row">
          <label>Priority
            <select value={priority} onChange={(event) => setPriority(event.target.value as typeof priority)}>
              <option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
            </select>
          </label>
          <label>Category
            <select value={category} onChange={(event) => setCategory(event.target.value as typeof category)}>
              <option value="academic">Academic</option><option value="work">Work</option><option value="fitness">Fitness</option><option value="mind">Mind</option><option value="personal">Personal</option>
            </select>
          </label>
        </div>
        <label>Due date <span className="optional-label">Optional</span>
          <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
        </label>
        <label>Project <span className="optional-label">Optional</span>
          <select aria-label="Project" value={projectId} onChange={(event) => setProjectId(event.target.value)}>
            <option value="">No project</option>
            {projects.filter((project) => project.status === 'active').map((project) => <option value={project.id} key={project.id}>{project.name}</option>)}
          </select>
        </label>
        <label>Subtasks <span className="optional-label">Optional · one per line</span>
          <textarea value={subtasks} onChange={(event) => setSubtasks(event.target.value)} rows={3} placeholder={'Gather materials\nReview the outline'} />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="button secondary" type="button" onClick={onClose}>Cancel</button>
          <button className="button primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Create task'}</button>
        </div>
      </form>
    </Modal>
  );
}
