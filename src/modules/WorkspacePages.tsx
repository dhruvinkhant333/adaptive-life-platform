import { useEffect, useState, type FormEvent } from 'react';
import { Check, Circle, Clock3, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { AppData } from '../app/types';
import { TaskWorkspaceList } from './TaskWorkspaceList';
import { PlanningNavigation } from './PlanningPages';
import { useTaskStore } from '../app/providers/services';
import { addDays, toDateKey, weekStartKey } from '../utils/dates';
import { remainingMs } from '../utils/timer';

export function PlanPage({ data, onQuickAdd, notify }: { data: AppData; onQuickAdd(): void; notify(message: string): void }) {
  const tasks = useTaskStore((state) => state.tasks);
  return <section className="page">
    <div className="page-heading"><div><p className="eyebrow">PLAN & ORGANIZE</p><h1>Your tasks</h1><p className="subheading">Keep the next useful step clear and manageable.</p></div><div className="heading-actions"><Link className="button secondary" to="/plan/projects">Projects</Link><button className="button primary" onClick={onQuickAdd}><Plus size={16} /> Add task</button></div></div>
    <PlanningNavigation />
    <TaskWorkspaceList tasks={tasks} projects={data.projects} data={data} notify={notify} completedContext="allTasks" onQuickAdd={onQuickAdd} />
  </section>;
}

export function HabitsPage({ data }: { data: AppData }) {
  const [name, setName] = useState('');
  const [frequency, setFrequency] = useState<'daily' | 'weekly'>('daily');
  const [target, setTarget] = useState(3);
  const [error, setError] = useState('');
  const today = toDateKey();
  const weekStart = weekStartKey();
  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) { setError('Habit name is required.'); return; }
    try { await data.addHabit(name.trim(), frequency, frequency === 'daily' ? 7 : target); setName(''); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Habit could not be saved.'); }
  };
  return <section className="page">
    <div className="page-heading"><div><p className="eyebrow">HABITS & ROUTINES</p><h1>Small things, often.</h1><p className="subheading">Progress comes from showing up, not from perfect streaks.</p></div></div>
    <div className="page-columns">
      <div className="panel"><div className="panel-heading"><div><h2>Today’s check-in</h2><p>Each check-in creates a dated record that you can undo.</p></div><span className="count-pill">{data.habits.filter((habit) => data.habitLogs.some((log) => log.habitId === habit.id && log.date === today)).length}/{data.habits.length}</span></div>
        {data.habits.length ? <ul className="full-habit-list">{data.habits.map((habit) => {
          const logs = data.habitLogs.filter((log) => log.habitId === habit.id);
          const done = logs.some((log) => log.date === today);
          const targetCount = habit.frequency === 'daily' ? 7 : habit.weeklyTarget;
          return <li key={habit.id}><button className={`check-control large ${done ? 'checked habit-check' : ''}`} aria-label={`${done ? 'Undo' : 'Complete'} ${habit.name} today`} onClick={() => void data.toggleHabit(habit.id).catch((e) => data.showError(e instanceof Error ? e.message : 'Habit check-in failed.'))}>{done && <Check size={14} />}</button><div className="habit-row-main"><b>{habit.name}</b><small>{habit.frequency === 'daily' ? 'Daily' : `${habit.weeklyTarget} times per week`} · {logs.length}/{targetCount} this week</small><div className="habit-history" aria-label={`Completion history for ${habit.name} this week`}>{Array.from({ length: 7 }, (_, index) => {
            const date = addDays(weekStart, index);
            const complete = logs.some((log) => log.date === date);
            return <span key={date} title={`${date}${complete ? ': completed' : ': not completed'}`} className={complete ? 'logged' : ''} aria-hidden="true">{new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(new Date(`${date}T12:00:00`))}</span>;
          })}</div></div></li>;
        })}</ul> : <div className="empty-state compact-empty"><div className="empty-icon"><Circle /></div><h2>Build a routine that fits you</h2><p>Add one habit to begin. Check-ins are stored as dated logs, not edited counters.</p></div>}
      </div>
      <div className="panel add-habit-panel"><div className="panel-heading"><div><h2>Add a habit</h2><p>Keep it concrete and easy to repeat.</p></div></div>
        <form className="form-stack" onSubmit={(event) => void add(event)}><label>Habit name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={100} placeholder="e.g. Read for 10 minutes" required /></label>
          <label>Frequency<select value={frequency} onChange={(event) => setFrequency(event.target.value as typeof frequency)}><option value="daily">Daily</option><option value="weekly">Weekly target</option></select></label>
          {frequency === 'weekly' && <label>Weekly target<select value={target} onChange={(event) => setTarget(Number(event.target.value))}>{[1, 2, 3, 4, 5, 6, 7].map((value) => <option value={value} key={value}>{value} times a week</option>)}</select></label>}
          {error && <p className="form-error" role="alert">{error}</p>}<button type="submit" className="button primary"><Plus size={16} /> Create habit</button>
        </form>
      </div>
    </div>
  </section>;
}

export function FocusPage({ data }: { data: AppData }) {
  const [duration, setDuration] = useState(25);
  const [linkedTaskId, setLinkedTaskId] = useState('');
  const [now, setNow] = useState(Date.now());
  const active = data.activeFocus;
  useEffect(() => {
    if (active?.status !== 'running') return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [active?.status]);
  const left = active ? remainingMs(active, now) : duration * 60_000;
  useEffect(() => {
    if (active?.status === 'running' && left === 0) {
      void data.refreshFocus().catch((e) => data.showError(e instanceof Error ? e.message : 'Timer session could not be completed.'));
    }
  }, [active?.status, left]);
  const display = `${String(Math.floor(left / 60_000)).padStart(2, '0')}:${String(Math.floor((left % 60_000) / 1000)).padStart(2, '0')}`;
  const run = (action: () => Promise<void>) => { void action().catch((e) => data.showError(e instanceof Error ? e.message : 'Timer action failed.')); };
  return <section className="page focus-page">
    <div className="page-heading"><div><p className="eyebrow">FOCUS</p><h1>One thing at a time.</h1><p className="subheading">A timer can support a routine; it cannot measure concentration.</p></div></div>
    <div className="focus-layout"><div className="focus-main panel">
      <span className="focus-status">{active ? active.status === 'paused' ? 'PAUSED SESSION' : 'SESSION IN PROGRESS' : 'READY WHEN YOU ARE'}</span>
      <div className="focus-clock" aria-live="off">{display}</div>
      <p className="focus-caption">{active ? `Started ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(active.startedAt)}` : 'Choose a duration and begin a quiet work session.'}</p>
      {!active && <div className="focus-setup">
        <label className="duration-control">Session length<select value={duration} onChange={(event) => setDuration(Number(event.target.value))}>{[15, 25, 45, 60, 90].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label>
        <label className="duration-control">Link a task<select value={linkedTaskId} onChange={(event) => setLinkedTaskId(event.target.value)}><option value="">No linked task</option>{data.tasks.filter((task) => task.status === 'open').map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label>
      </div>}
      {active?.linkedTaskId && <p className="focus-linked-task">Working on: {data.tasks.find((task) => task.id === active.linkedTaskId)?.title ?? 'Linked task not found'}</p>}
      <div className="focus-actions">{!active ? <button className="button primary" onClick={() => run(() => data.startFocus(duration, linkedTaskId || null))}><Clock3 size={17} /> Start focus</button> : <>
        <button className="button primary" onClick={() => run(active.status === 'paused' ? data.resumeFocus : data.pauseFocus)}>{active.status === 'paused' ? 'Resume' : 'Pause'}</button>
        <button className="button secondary" onClick={() => run(data.resetFocus)}>End session</button>
      </>}</div>
      <p className="disclaimer focus-disclaimer">Time is calculated from saved timestamps and pause state. Elapsed time does not guarantee actual focus; no activity is monitored.</p>
    </div><aside className="focus-aside panel"><div className="panel-heading"><div><h2>Recent sessions</h2><p>Completed sessions stored on this device.</p></div></div>
      {data.completedFocus.length ? <ul className="session-list">{data.completedFocus.slice(0, 6).map((session) => <li key={session.id}><span className="session-icon"><Check size={15} /></span><span><b>{Math.round(session.durationMs / 60_000)} minute session</b><small>{new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(session.startedAt)}{session.linkedTaskId ? ` · ${data.tasks.find((task) => task.id === session.linkedTaskId)?.title ?? 'Linked task'}` : ''}</small></span><span className="session-confirm">{session.confirmedFocus === null ? 'Not rated' : session.confirmedFocus ? 'Focused' : 'Interrupted'}</span></li>)}</ul> : <div className="widget-empty">Completed sessions will appear here. Focus is self-reported, never inferred.</div>}
      <p className="accessibility-note">Elapsed time is stored; concentration is not monitored or inferred.</p>
    </aside></div>
  </section>;
}
