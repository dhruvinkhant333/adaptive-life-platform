import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTaskStore } from '../app/providers/services';
import type { AppData } from '../app/types';
import type { Project, Task } from '../data/schemas';
import { Modal } from '../components/dialogs/Modal';

interface TaskWorkspaceListProps {
  tasks: Task[];
  projects: Project[];
  data: AppData;
  notify(message: string): void;
  projectId?: string;
  onQuickAdd?(): void;
  showDoneByDefault?: boolean;
}

export function TaskWorkspaceList({ tasks, projects, data, notify, projectId, onQuickAdd, showDoneByDefault = false }: TaskWorkspaceListProps) {
  const [editing, setEditing] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [showDone, setShowDone] = useState(showDoneByDefault);
  const taskState = useTaskStore();
  const done = useMemo(() => tasks.filter((task) => task.status === 'done').length, [tasks]);
  const visible = useMemo(() => tasks.filter((task) => showDone || task.status === 'open'), [tasks, showDone]);
  const projectById = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects]);

  return <div className="panel task-panel">
    <div className="panel-toolbar"><div><b>{tasks.length - done} open</b><span> · {done} completed</span></div><label className="check-label"><input type="checkbox" checked={showDone} onChange={(event) => setShowDone(event.target.checked)} /> Show completed</label></div>
    {visible.length ? <ul className="full-task-list">{visible.map((task) => {
      const project = task.projectId ? projectById.get(task.projectId) : undefined;
      return <li key={task.id} className={task.status === 'done' ? 'task-done' : ''}>
        <button className={`check-control large ${task.status === 'done' ? 'checked' : ''}`} aria-label={`${task.status === 'done' ? 'Reopen' : 'Complete'} ${task.title}`} onClick={() => void taskState.toggle(task.id).catch((e) => data.showError(e instanceof Error ? e.message : 'Task status could not be changed.'))}>{task.status === 'done' && <Check size={14} />}</button>
        <div className="full-task-main"><strong>{task.title}</strong><div className="task-meta">
          <span className={`category-tag ${task.category}`}>{task.category}</span><span className={`priority-label ${task.priority}`}>{task.priority} priority</span>
          {task.startDate && <span>Starts {task.startDate}</span>}{task.dueDate && <span>Due {task.dueDate}</span>}
          {project && <Link className="task-project-chip" to={`/plan/projects/${project.id}`}><span style={{ backgroundColor: project.color }} />{project.name}{project.status === 'archived' && <small>Archived</small>}</Link>}
        </div>
          {task.description && <p className="task-description">{task.description}</p>}
          {!!task.tags.length && <div className="task-tags">{task.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>}
          {!!task.subtasks.length && <div className="subtask-list">{task.subtasks.map((subtask) => <label key={subtask.id}><input type="checkbox" checked={subtask.done} onChange={() => void taskState.toggleSubtask(task.id, subtask.id).catch((e) => data.showError(e instanceof Error ? e.message : 'Subtask update failed.'))} /><span className={subtask.done ? 'subtask-done' : ''}>{subtask.title}</span></label>)}</div>}
        </div>
        <div className="task-actions"><button className="icon-button" aria-label={`Edit ${task.title}`} onClick={() => setEditing(task)}><Pencil size={16} /></button><button className="icon-button danger-hover" aria-label={`Delete ${task.title}`} onClick={() => setDeleting(task)}><Trash2 size={16} /></button></div>
      </li>;
    })}</ul> : <div className="empty-state compact-empty"><div className="empty-icon"><Check /></div><h2>{tasks.length ? 'Nothing left to do here' : 'No tasks here yet'}</h2><p>{tasks.length ? 'Completed tasks are hidden. Show them to review the history.' : 'Add a task when you are ready. Subtasks stay part of their parent task.'}</p>{!tasks.length && onQuickAdd && <button className="button primary" onClick={onQuickAdd}>Add a task</button>}</div>}
    {taskState.lastRemoved && (projectId === undefined || taskState.lastRemoved.projectId === projectId) && <div className="undo-row"><span role="status">“{taskState.lastRemoved.title}” was deleted.</span><button className="text-button" onClick={() => void taskState.undoRemove().then(() => notify('Task restored.')).catch((e) => data.showError(e instanceof Error ? e.message : 'Task could not be restored.'))}><RotateCcw size={14} /> Undo delete</button></div>}
    {editing && <TaskEditDialog task={editing} projects={projects} onClose={() => setEditing(null)} />}
    <Modal title="Delete task?" open={!!deleting} onClose={() => setDeleting(null)}>
      <div className="form-stack"><p>This will remove <b>{deleting?.title}</b> from this device. You can undo the deletion afterward.</p><div className="dialog-actions">
        <button className="button secondary" onClick={() => setDeleting(null)}>Cancel</button><button className="button danger" onClick={() => {
          if (!deleting) return;
          void taskState.remove(deleting.id).then(() => { setDeleting(null); notify('Task deleted. You can undo this action.'); }).catch((e) => data.showError(e instanceof Error ? e.message : 'Task could not be deleted.'));
        }}>Delete task</button>
      </div></div>
    </Modal>
  </div>;
}

function TaskEditDialog({ task, projects, onClose }: { task: Task; projects: Project[]; onClose(): void }) {
  const edit = useTaskStore((state) => state.edit);
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<Task['priority']>('medium');
  const [category, setCategory] = useState<Task['category']>('personal');
  const [dueDate, setDueDate] = useState('');
  const [projectId, setProjectId] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setPriority(task.priority);
      setCategory(task.category);
      setDueDate(task.dueDate ?? '');
      setProjectId(task.projectId ?? '');
      setError('');
    }
  }, [task]);
  const currentProject = projects.find((project) => project.id === task?.projectId);
  const choices = projects.filter((project) => project.status === 'active' || project.id === currentProject?.id);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!task || !title.trim()) { setError('A task title is required.'); return; }
    try {
      await edit(task.id, { title: title.trim(), priority, category, dueDate: dueDate || null, projectId: projectId || null });
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : 'Task could not be updated.'); }
  };
  return <Modal title="Edit task" open onClose={onClose}>
    <form className="form-stack" onSubmit={(event) => void save(event)}>
      <label>Task title<input autoFocus maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} required /></label>
      <div className="form-row"><label>Priority<select value={priority} onChange={(event) => setPriority(event.target.value as Task['priority'])}><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label>
        <label>Category<select value={category} onChange={(event) => setCategory(event.target.value as Task['category'])}><option value="academic">Academic</option><option value="work">Work</option><option value="fitness">Fitness</option><option value="mind">Mind</option><option value="personal">Personal</option></select></label></div>
      <label>Due date<input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
      <label>Project<select aria-label="Project" value={projectId} onChange={(event) => setProjectId(event.target.value)}><option value="">No project</option>{choices.map((project) => <option value={project.id} key={project.id}>{project.name}{project.status === 'archived' ? ' (archived)' : ''}</option>)}</select></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-actions"><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button className="button primary" type="submit">Save changes</button></div>
    </form>
  </Modal>;
}
