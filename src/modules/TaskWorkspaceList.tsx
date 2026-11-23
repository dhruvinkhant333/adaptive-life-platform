import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTaskStore } from '../app/providers/services';
import type { AppData } from '../app/types';
import { type Project, type Task } from '../data/schemas';
import { Modal } from '../components/dialogs/Modal';
import { DEFAULT_TASK_FILTERS, filterAndSortTasks, nextScheduledDate, setShowCompletedForContext, showCompletedForContext, type TaskFilters, type TaskSort, type TaskViewContext } from '../utils/planning';
import { newId } from '../utils/id';
import { calendarDaysBetween } from '../utils/planning';
import { toDateKey } from '../utils/dates';
import { parseTaskTags } from '../utils/taskTags';

interface TaskWorkspaceListProps {
  tasks: Task[];
  projects: Project[];
  data: AppData;
  notify(message: string): void;
  projectId?: string;
  completedContext: TaskViewContext;
  onQuickAdd?(): void;
  forceShowCompleted?: boolean;
  initialPlanningStatus?: TaskFilters['planningStatus'];
  groupByUpcomingDate?: boolean;
  editTaskId?: string;
}

export function TaskWorkspaceList({ tasks, projects, data, notify, projectId, completedContext, onQuickAdd, forceShowCompleted = false, initialPlanningStatus = 'planned', groupByUpcomingDate = false, editTaskId }: TaskWorkspaceListProps) {
  const [editing, setEditing] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [sort, setSort] = useState<TaskSort>('dueDate');
  const [autoEditOpened, setAutoEditOpened] = useState(false);
  const [filters, setFilters] = useState<TaskFilters>(() => ({
    ...DEFAULT_TASK_FILTERS,
    planningStatus: initialPlanningStatus,
  }));
  useEffect(() => {
    if (!editTaskId || autoEditOpened) return;
    const task = tasks.find((item) => item.id === editTaskId);
    if (task) { setEditing(task); setAutoEditOpened(true); }
  }, [autoEditOpened, editTaskId, tasks]);
  const taskState = useTaskStore();
  const showCompleted = showCompletedForContext(data.preferences, completedContext);
  const done = useMemo(() => tasks.filter((task) => task.status === 'done').length, [tasks]);
  const filtered = useMemo(() => filterAndSortTasks(tasks, filters, sort), [tasks, filters, sort]);
  const visible = useMemo(() => filtered.filter((task) =>
    showCompleted || task.status === 'open' || forceShowCompleted,
  ), [filtered, forceShowCompleted, showCompleted]);
  const projectById = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects]);
  const groups = useMemo(() => {
    if (!groupByUpcomingDate) return [{ date: '', tasks: visible }];
    const grouped = new Map<string, Task[]>();
    for (const task of visible) {
      const date = nextScheduledDate(task, toDateKey()) ?? 'Undated';
      grouped.set(date, [...(grouped.get(date) ?? []), task]);
    }
    return [...grouped].sort(([a], [b]) => a.localeCompare(b)).map(([date, items]) => ({ date, tasks: items }));
  }, [groupByUpcomingDate, visible]);
  const clearFilters = () => setFilters({ ...DEFAULT_TASK_FILTERS, planningStatus: initialPlanningStatus });
  const changeFilter = <K extends keyof TaskFilters>(key: K, value: TaskFilters[K]) => setFilters((current) => ({ ...current, [key]: value }));
  const movePlanningStatus = (task: Task) => {
    void taskState.edit(task.id, { planningStatus: task.planningStatus === 'inbox' ? 'planned' : 'inbox' })
      .then(() => notify(task.planningStatus === 'inbox' ? 'Task added to your plan.' : 'Task moved to Inbox.'))
      .catch((error) => data.showError(error instanceof Error ? error.message : 'Task planning state could not be changed.'));
  };
  const updateShowCompleted = (value: boolean) => {
    void data.updatePreferences({ showCompletedByContext: setShowCompletedForContext(data.preferences, completedContext, value) }).catch((error) =>
      data.showError(error instanceof Error ? error.message : 'Completed-task preference could not be saved.'),
    );
  };

  return <div className="panel task-panel">
    <div className="panel-toolbar"><div><b>{visible.length} tasks</b><span> · {tasks.length - done} open · {done} completed</span></div><label className="check-label"><input type="checkbox" checked={showCompleted} onChange={(event) => updateShowCompleted(event.target.checked)} /> Show completed</label></div>
    <div className="task-list-controls">
      <label>Sort by<select aria-label="Sort tasks" value={sort} onChange={(event) => setSort(event.target.value as TaskSort)}>
        <option value="dueDate">Due date</option><option value="priority">Priority</option><option value="createdAt">Recently created</option><option value="updatedAt">Recently updated</option><option value="title">Title</option>
      </select></label>
      <details className="task-filter-details"><summary>Filters</summary><div className="task-filter-grid">
        <label>Project<select aria-label="Filter by project" value={filters.projectId} onChange={(event) => changeFilter('projectId', event.target.value)}><option value="all">All projects</option><option value="none">No project</option>{projects.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
        <label>Priority<select aria-label="Filter by priority" value={filters.priority} onChange={(event) => changeFilter('priority', event.target.value as TaskFilters['priority'])}><option value="all">Any priority</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label>
        <label>Category<select aria-label="Filter by category" value={filters.category} onChange={(event) => changeFilter('category', event.target.value as TaskFilters['category'])}><option value="all">Any category</option>{['academic', 'fitness', 'mind', 'work', 'personal'].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
        <label>Tag<input aria-label="Filter by tag" value={filters.tag} onChange={(event) => changeFilter('tag', event.target.value)} placeholder="Any tag" /></label>
        <label>Task status<select aria-label="Filter by task status" value={filters.completion} onChange={(event) => {
          const value = event.target.value as TaskFilters['completion'];
          changeFilter('completion', value);
        }}><option value="all">All statuses</option><option value="open">Open</option><option value="done">Completed</option></select></label>
        <label>Planning state<select aria-label="Filter by planning state" value={filters.planningStatus} onChange={(event) => changeFilter('planningStatus', event.target.value as TaskFilters['planningStatus'])}><option value="all">Inbox and planned</option><option value="inbox">Inbox</option><option value="planned">Planned</option></select></label>
        <label>Due from<input aria-label="Filter due from" type="date" value={filters.dueFrom} onChange={(event) => changeFilter('dueFrom', event.target.value)} /></label>
        <label>Due through<input aria-label="Filter due through" type="date" value={filters.dueTo} onChange={(event) => changeFilter('dueTo', event.target.value)} /></label>
        <button className="text-button task-filter-reset" type="button" onClick={clearFilters}>Clear filters</button>
      </div></details>
    </div>
    {visible.length ? <div className={groupByUpcomingDate ? 'task-date-groups' : undefined}>{groups.map((group) => <section key={group.date || 'all'} className="task-date-group">
      {group.date && <h2>{group.date === 'Undated' ? group.date : new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(`${group.date}T12:00:00`))}</h2>}
      <ul className="full-task-list">{group.tasks.map((task) => {
      const project = task.projectId ? projectById.get(task.projectId) : undefined;
      const lateDays = task.status === 'open' && task.dueDate && task.dueDate < toDateKey() ? calendarDaysBetween(task.dueDate, toDateKey()) : 0;
      return <li key={task.id} className={task.status === 'done' ? 'task-done' : ''}>
        <button className={`check-control large ${task.status === 'done' ? 'checked' : ''}`} aria-label={`${task.status === 'done' ? 'Reopen' : 'Complete'} ${task.title}`} onClick={() => void taskState.toggle(task.id).catch((e) => data.showError(e instanceof Error ? e.message : 'Task status could not be changed.'))}>{task.status === 'done' && <Check size={14} />}</button>
        <div className="full-task-main"><strong>{task.title}</strong><div className="task-meta">
          <span className={`category-tag ${task.category}`}>{task.category}</span><span className={`priority-label ${task.priority}`}>{task.priority} priority</span>
          {task.startDate && <span>Starts {task.startDate}</span>}{task.dueDate && <span>Due {task.dueDate}</span>}{lateDays > 0 && <span className="task-late">{lateDays} {lateDays === 1 ? 'day' : 'days'} late</span>}
          {project && <Link className="task-project-chip" to={`/plan/projects/${project.id}`}><span style={{ backgroundColor: project.color }} />{project.name}{project.status === 'archived' && <small>Archived</small>}</Link>}
        </div>
          {task.description && <p className="task-description">{task.description}</p>}
          {!!task.tags.length && <div className="task-tags">{task.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>}
          {!!task.subtasks.length && <div className="subtask-list">{task.subtasks.map((subtask) => <label key={subtask.id}><input type="checkbox" checked={subtask.done} onChange={() => void taskState.toggleSubtask(task.id, subtask.id).catch((e) => data.showError(e instanceof Error ? e.message : 'Subtask update failed.'))} /><span className={subtask.done ? 'subtask-done' : ''}>{subtask.title}</span></label>)}</div>}
        </div>
        <div className="task-actions"><button className="text-button task-planning-action" onClick={() => movePlanningStatus(task)}>{task.planningStatus === 'inbox' ? 'Add to plan' : 'Move to Inbox'}</button><button className="icon-button" aria-label={`Edit ${task.title}`} onClick={() => setEditing(task)}><Pencil size={16} /></button><button className="icon-button danger-hover" aria-label={`Delete ${task.title}`} onClick={() => setDeleting(task)}><Trash2 size={16} /></button></div>
      </li>;
      })}</ul>
    </section>)}</div> : <div className="empty-state compact-empty"><div className="empty-icon"><Check /></div><h2>{tasks.length ? 'Nothing matches these filters' : 'No tasks here yet'}</h2><p>{tasks.length ? 'Adjust or clear filters to see other tasks.' : 'Add a task when you are ready. Subtasks stay part of their parent task.'}</p>{tasks.length > 0 ? <button className="button secondary" onClick={clearFilters}>Clear filters</button> : onQuickAdd && <button className="button primary" onClick={onQuickAdd}>Add a task</button>}</div>}
    {taskState.lastRemoved && (projectId === undefined || taskState.lastRemoved.task.projectId === projectId) && <div className="undo-row"><span role="status">“{taskState.lastRemoved.task.title}” was deleted.</span><button className="text-button" onClick={() => void taskState.undoRemove().then(async () => { await data.refreshTaskRelationships(); notify('Task restored.'); }).catch((e) => data.showError(e instanceof Error ? e.message : 'Task could not be restored.'))}><RotateCcw size={14} /> Undo delete</button></div>}
    {editing && <TaskEditDialog task={editing} projects={projects} onClose={() => setEditing(null)} />}
    <Modal title="Delete task?" open={!!deleting} onClose={() => setDeleting(null)}>
      <div className="form-stack"><p>This will remove <b>{deleting?.title}</b> from this device. You can undo the deletion afterward.</p><div className="dialog-actions">
        <button className="button secondary" onClick={() => setDeleting(null)}>Cancel</button><button className="button danger" onClick={() => {
          if (!deleting) return;
          void taskState.remove(deleting.id).then(async () => { await data.refreshTaskRelationships(); setDeleting(null); notify('Task deleted. You can undo this action.'); }).catch((e) => data.showError(e instanceof Error ? e.message : 'Task could not be deleted.'));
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
  const [planningStatus, setPlanningStatus] = useState<Task['planningStatus']>('planned');
  const [dueDate, setDueDate] = useState('');
  const [startDate, setStartDate] = useState('');
  const [projectId, setProjectId] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [subtasks, setSubtasks] = useState<Task['subtasks']>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setPriority(task.priority);
      setCategory(task.category);
      setPlanningStatus(task.planningStatus);
      setDueDate(task.dueDate ?? '');
      setStartDate(task.startDate ?? '');
      setProjectId(task.projectId ?? '');
      setDescription(task.description);
      setTags(task.tags.join(', '));
      setSubtasks(task.subtasks);
      setError('');
    }
  }, [task]);
  const currentProject = projects.find((project) => project.id === task?.projectId);
  const choices = projects.filter((project) => project.status === 'active' || project.id === currentProject?.id);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!task || !title.trim()) { setError('A task title is required.'); return; }
    try {
      await edit(task.id, {
        title: title.trim(), planningStatus, priority, category, dueDate: dueDate || null, startDate: startDate || null,
        projectId: projectId || null, description, tags: parseTaskTags(tags),
        subtasks: subtasks.filter((subtask) => subtask.title.trim()).map((subtask) => ({ ...subtask, title: subtask.title.trim() })),
      });
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : 'Task could not be updated.'); }
  };
  return <Modal title="Edit task" open onClose={onClose}>
    <form className="form-stack" onSubmit={(event) => void save(event)}>
      <label>Task title<input autoFocus maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} required /></label>
      <label>Planning state<select value={planningStatus} onChange={(event) => setPlanningStatus(event.target.value as Task['planningStatus'])}><option value="inbox">Inbox</option><option value="planned">Planned</option></select></label>
      <div className="form-row"><label>Priority<select value={priority} onChange={(event) => setPriority(event.target.value as Task['priority'])}><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label>
        <label>Category<select value={category} onChange={(event) => setCategory(event.target.value as Task['category'])}><option value="academic">Academic</option><option value="work">Work</option><option value="fitness">Fitness</option><option value="mind">Mind</option><option value="personal">Personal</option></select></label></div>
      <div className="form-row"><label>Start date<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label><label>Due date<input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label></div>
      <label>Project<select aria-label="Project" value={projectId} onChange={(event) => setProjectId(event.target.value)}><option value="">No project</option>{choices.map((project) => <option value={project.id} key={project.id}>{project.name}{project.status === 'archived' ? ' (archived)' : ''}</option>)}</select></label>
      <label>Description<textarea maxLength={5000} rows={4} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
      <label>Tags <span className="optional-label">Optional · comma separated</span><input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="work, deep focus" /></label>
      <fieldset className="task-subtask-editor"><legend>Subtasks</legend>
        {subtasks.map((subtask) => <div className="task-subtask-edit-row" key={subtask.id}>
          <input type="checkbox" aria-label={`Complete subtask ${subtask.title || 'new subtask'}`} checked={subtask.done} onChange={(event) => setSubtasks((current) => current.map((item) => item.id === subtask.id ? { ...item, done: event.target.checked } : item))} />
          <input aria-label="Subtask title" value={subtask.title} onChange={(event) => setSubtasks((current) => current.map((item) => item.id === subtask.id ? { ...item, title: event.target.value } : item))} />
          <button type="button" className="icon-button danger-hover" aria-label={`Remove subtask ${subtask.title || 'new subtask'}`} onClick={() => setSubtasks((current) => current.filter((item) => item.id !== subtask.id))}><Trash2 size={14} /></button>
        </div>)}
        <button type="button" className="text-button" onClick={() => setSubtasks((current) => [...current, { id: newId(), title: '', done: false }])}>Add subtask</button>
      </fieldset>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-actions"><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button className="button primary" type="submit">Save changes</button></div>
    </form>
  </Modal>;
}
