import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useTaskStore } from '../app/providers/services';
import type { AppData } from '../app/types';
import { PageHeader } from '../components/PageHeader';
import { TaskWorkspaceList } from './TaskWorkspaceList';
import { TaskInputSchema } from '../data/schemas';
import { toDateKey } from '../utils/dates';
import { selectOverdueTasks, selectUpcomingTasks, showCompletedForContext, weeklyAgenda } from '../utils/planning';

type PlanningPageProps = { data: AppData; notify(message: string): void };

export function InboxPage({ data, notify }: PlanningPageProps) {
  const addTask = useTaskStore((state) => state.add);
  const tasks = useTaskStore((state) => state.tasks);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const inboxTasks = useMemo(() => tasks.filter((task) => task.planningStatus === 'inbox'), [tasks]);
  const capture = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = TaskInputSchema.safeParse({ title, planningStatus: 'inbox' });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Enter a task title.'); return; }
    setSaving(true);
    setError('');
    try {
      await addTask(parsed.data);
      setTitle('');
      notify('Captured in Inbox. Organize it whenever you’re ready.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Task could not be captured.');
    } finally { setSaving(false); }
  };
  return <section className="page">
    <PlanningHeader title="Inbox" detail="A place for things you have captured but have not organized yet." />
    <PlanningNavigation />
    <form className="inbox-capture panel" onSubmit={(event) => void capture(event)}>
      <label htmlFor="inbox-capture-title">Quick capture</label>
      <div><input id="inbox-capture-title" autoComplete="off" maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="What do you need to remember?" required /><button className="button primary" disabled={saving}><Plus size={16} /> Capture</button></div>
      <small>Only a title is needed. Add dates, priority, category or a project when you organize it.</small>
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
    <TaskWorkspaceList tasks={inboxTasks} projects={data.projects} data={data} notify={notify} completedContext="inbox" initialPlanningStatus="inbox" />
  </section>;
}

export function UpcomingPage({ data, notify }: PlanningPageProps) {
  const tasks = useTaskStore((state) => state.tasks);
  const [range, setRange] = useState<'week' | 'all'>('week');
  const today = toDateKey();
  const showCompleted = showCompletedForContext(data.preferences, 'upcoming');
  const upcoming = useMemo(() => selectUpcomingTasks(tasks, today, range === 'week' ? 7 : 'all', showCompleted), [showCompleted, tasks, today, range]);
  const agenda = useMemo(() => weeklyAgenda(tasks, today), [tasks, today]);
  return <section className="page">
    <PlanningHeader title="Upcoming" detail="See what is scheduled ahead. Dates stay optional." />
    <PlanningNavigation />
    <div className="weekly-agenda panel">
      <div className="panel-heading"><div><h2>Next 7 days</h2><p>A rolling seven-day look at due dates and start dates.</p></div><b>{agenda.reduce((sum, day) => sum + day.open, 0)} open · {agenda.reduce((sum, day) => sum + day.completed, 0)} done</b></div>
      <div className="weekly-agenda-days">{agenda.map((day) => <div className="weekly-agenda-day" key={day.date}>
        <time dateTime={day.date}>{new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric' }).format(new Date(`${day.date}T12:00:00`))}</time>
        <span>{day.open} open · {day.completed} done</span>
      </div>)}</div>
    </div>
    <div className="page-heading planning-subheading"><div><h2>Scheduled tasks</h2><p className="subheading">Grouped by the next upcoming start or due date.</p></div><label className="planning-range">Range<select aria-label="Upcoming task range" value={range} onChange={(event) => setRange(event.target.value as typeof range)}><option value="week">Next 7 days</option><option value="all">All future dates</option></select></label></div>
    <TaskWorkspaceList tasks={upcoming} projects={data.projects} data={data} notify={notify} completedContext="upcoming" initialPlanningStatus="planned" groupByUpcomingDate />
  </section>;
}

export function OverduePage({ data, notify }: PlanningPageProps) {
  const tasks = useTaskStore((state) => state.tasks);
  const showCompleted = showCompletedForContext(data.preferences, 'overdue');
  const overdue = useMemo(() => selectOverdueTasks(tasks, toDateKey(), showCompleted), [showCompleted, tasks]);
  const activeOverdue = useMemo(() => selectOverdueTasks(tasks, toDateKey()), [tasks]);
  return <section className="page">
    <PlanningHeader title="Overdue" detail={`${activeOverdue.length} incomplete ${activeOverdue.length === 1 ? 'task is' : 'tasks are'} past their due date. Reschedule or complete them when it makes sense.`} />
    <PlanningNavigation />
    <TaskWorkspaceList tasks={overdue} projects={data.projects} data={data} notify={notify} completedContext="overdue" initialPlanningStatus="planned" />
  </section>;
}

export function TaskDetailPage({ data, notify }: PlanningPageProps) {
  const { taskId } = useParams();
  const tasks = useTaskStore((state) => state.tasks);
  const task = tasks.find((item) => item.id === taskId);
  if (!task) return <section className="page"><div className="empty-state"><h1>Task not found</h1><p>It may have been removed from this device.</p><Link className="button secondary" to="/plan">Back to Plan</Link></div></section>;
  return <section className="page">
    <div className="project-detail-back"><Link to={task.planningStatus === 'inbox' ? '/plan/inbox' : '/plan'}>Back to {task.planningStatus === 'inbox' ? 'Inbox' : 'Plan'}</Link></div>
    <PlanningHeader title={task.title} detail="Task details" />
    <section className="panel task-activity" aria-label="Task activity">
      <p><b>Created</b> <time dateTime={new Date(task.createdAt).toISOString()}>{formatTaskTimestamp(task.createdAt)}</time></p>
      <p><b>Last updated</b> <time dateTime={new Date(task.updatedAt).toISOString()}>{formatTaskTimestamp(task.updatedAt)}</time></p>
      {task.status === 'done' && task.completedAt !== null && <p><b>Completed</b> <time dateTime={new Date(task.completedAt).toISOString()}>{formatTaskTimestamp(task.completedAt)}</time></p>}
    </section>
    <TaskWorkspaceList key={task.id} tasks={[task]} projects={data.projects} data={data} notify={notify} completedContext="allTasks" initialPlanningStatus="all" forceShowCompleted />
  </section>;
}

function formatTaskTimestamp(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(timestamp);
}

function PlanningHeader({ title, detail, actions }: { title: string; detail: string; actions?: ReactNode }) {
  return <PageHeader eyebrow="PLAN & ORGANIZE" title={title} subtitle={detail} actions={actions} />;
}

export function PlanningNavigation() {
  const navRef = useRef<HTMLElement>(null);
  const location = useLocation();

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const activeEl = nav.querySelector<HTMLElement>('a.active');
    if (activeEl) {
      const navRect = nav.getBoundingClientRect();
      const activeRect = activeEl.getBoundingClientRect();
      if (activeRect.left < navRect.left || activeRect.right > navRect.right) {
        activeEl.scrollIntoView({ behavior: 'auto', block: 'nearest', inline: 'nearest' });
      }
    }
  }, [location.pathname]);

  return <nav ref={navRef} className="planning-tabs" aria-label="Planning views">
    <NavLink to="/plan/inbox" end>Inbox</NavLink><NavLink to="/plan" end>All tasks</NavLink><NavLink to="/plan/upcoming" end>Upcoming</NavLink><NavLink to="/plan/overdue" end>Overdue</NavLink><NavLink to="/plan/projects">Projects</NavLink><NavLink to="/plan/calendar">Calendar</NavLink>
  </nav>;
}
