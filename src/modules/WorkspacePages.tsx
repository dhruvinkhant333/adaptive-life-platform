import { useEffect, useId, useState, type FormEvent } from 'react';
import { Archive, CalendarClock, Check, Clock3, Pencil, Plus, RotateCcw, Sprout } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { AppData } from '../app/types';
import { TaskWorkspaceList } from './TaskWorkspaceList';
import { PlanningNavigation } from './PlanningPages';
import { useTaskStore } from '../app/providers/services';
import { addDays, toDateKey, weekStartKey } from '../utils/dates';
import { remainingMs } from '../utils/timer';
import {
  DateKeySchema, HabitInputSchema, HabitScheduleRuleSchema, HabitUpdateSchema,
  type Habit, type HabitScheduleRule,
} from '../data/schemas';
import {
  habitIsScheduledOnDate, habitScheduleForDate, habitScheduleSummary, weeklyProgress,
} from '../utils/habits';
import { habitScheduleAppliesOnDate } from '../utils/habitSchedules';
import { Modal } from '../components/dialogs/Modal';
import { PageHeader } from '../components/PageHeader';

export function PlanPage({ data, onQuickAdd, notify }: { data: AppData; onQuickAdd(): void; notify(message: string): void }) {
  const tasks = useTaskStore((state) => state.tasks);
  return <section className="page">
    <PageHeader
      eyebrow="PLAN & ORGANIZE"
      title="Your tasks"
      subtitle="Keep the next useful step clear and manageable."
      actions={<><Link className="button secondary" to="/plan/projects">Projects</Link><button className="button primary" onClick={onQuickAdd}><Plus size={16} /> Add task</button></>}
    />
    <PlanningNavigation />
    <TaskWorkspaceList tasks={tasks} projects={data.projects} data={data} notify={notify} completedContext="allTasks" onQuickAdd={onQuickAdd} />
  </section>;
}

export function HabitsPage({ data }: { data: AppData }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [scheduleType, setScheduleType] = useState<HabitScheduleRule['type']>('daily');
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [weeklyTarget, setWeeklyTarget] = useState(3);
  const [createError, setCreateError] = useState('');
  const [createBusy, setCreateBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editError, setEditError] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [schedulingHabit, setSchedulingHabit] = useState<Habit | null>(null);
  const [editScheduleType, setEditScheduleType] = useState<HabitScheduleRule['type']>('daily');
  const [editWeekdays, setEditWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [editWeeklyTarget, setEditWeeklyTarget] = useState(3);
  const [effectiveFrom, setEffectiveFrom] = useState(toDateKey());
  const [scheduleError, setScheduleError] = useState('');
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [archivingHabit, setArchivingHabit] = useState<Habit | null>(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveError, setArchiveError] = useState('');
  const today = toDateKey();
  const weekStart = weekStartKey();
  const todayHabits = data.habits.filter((habit) => habitIsScheduledOnDate(habit.id, data.habitSchedules, today));
  const scheduleRule = (type: HabitScheduleRule['type'], selectedWeekdays: number[], target: number) =>
    HabitScheduleRuleSchema.parse(type === 'daily'
      ? { type }
      : type === 'weeklyTarget'
        ? { type, weeklyTarget: target }
        : { type, weekdays: [...selectedWeekdays].sort((a, b) => a - b) });
  const toggleWeekday = (selected: number[], update: (next: number[]) => void, weekday: number) => {
    update(selected.includes(weekday)
      ? selected.filter((item) => item !== weekday)
      : [...selected, weekday].sort((a, b) => a - b));
  };
  const add = async (event: FormEvent) => {
    event.preventDefault();
    setCreateError('');
    setStatusMessage('');
    setCreateBusy(true);
    try {
      const input = HabitInputSchema.parse({ name, description, schedule: scheduleRule(scheduleType, weekdays, weeklyTarget) });
      await data.createHabit(input);
      setName('');
      setDescription('');
      setScheduleType('daily');
      setWeekdays([1, 2, 3, 4, 5]);
      setStatusMessage('Habit created.');
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Habit could not be saved.';
      setCreateError(message);
      data.showError(message);
    } finally {
      setCreateBusy(false);
    }
  };
  const openEdit = (habit: Habit) => {
    setEditingHabit(habit);
    setEditName(habit.name);
    setEditDescription(habit.description);
    setEditError('');
  };
  const saveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingHabit) return;
    setEditError('');
    setEditBusy(true);
    try {
      const patch = HabitUpdateSchema.parse({ name: editName, description: editDescription });
      await data.updateHabit(editingHabit.id, patch);
      setEditingHabit(null);
      setStatusMessage('Habit details saved.');
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Habit details could not be saved.';
      setEditError(message);
      data.showError(message);
    } finally {
      setEditBusy(false);
    }
  };
  const openScheduleEditor = (habit: Habit) => {
    const current = habitScheduleForDate(habit.id, data.habitSchedules, today);
    setSchedulingHabit(habit);
    setEditScheduleType(current?.type ?? 'daily');
    setEditWeekdays(current?.type === 'selectedWeekdays' ? [...current.weekdays] : [1, 2, 3, 4, 5]);
    setEditWeeklyTarget(current?.type === 'weeklyTarget' ? current.weeklyTarget : 3);
    setEffectiveFrom(today);
    setScheduleError('');
  };
  const openFutureSchedule = (habit: Habit, schedule: (typeof data.habitSchedules)[number]) => {
    setSchedulingHabit(habit);
    setEditScheduleType(schedule.type);
    setEditWeekdays(schedule.type === 'selectedWeekdays' ? [...schedule.weekdays] : [1, 2, 3, 4, 5]);
    setEditWeeklyTarget(schedule.type === 'weeklyTarget' ? schedule.weeklyTarget : 3);
    setEffectiveFrom(schedule.effectiveFrom);
    setScheduleError('');
  };
  const saveSchedule = async (event: FormEvent) => {
    event.preventDefault();
    if (!schedulingHabit) return;
    setScheduleError('');
    setScheduleBusy(true);
    try {
      const date = DateKeySchema.parse(effectiveFrom);
      if (date < today) throw new Error('Schedule changes cannot start in the past.');
      const replacingExisting = data.habitSchedules.some((schedule) =>
        schedule.habitId === schedulingHabit.id && schedule.effectiveFrom === date,
      );
      await data.scheduleHabit(schedulingHabit.id, scheduleRule(editScheduleType, editWeekdays, editWeeklyTarget), date);
      setSchedulingHabit(null);
      setStatusMessage(date === today
        ? 'Schedule updated for today.'
        : replacingExisting ? `Scheduled rule replaced for ${date}.` : `Schedule change saved for ${date}.`);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Schedule could not be saved.';
      setScheduleError(message);
      data.showError(message);
    } finally {
      setScheduleBusy(false);
    }
  };
  const archiveHabit = async () => {
    if (!archivingHabit) return;
    setArchiveError('');
    setArchiveBusy(true);
    try {
      await data.archiveHabit(archivingHabit.id);
      setArchivingHabit(null);
      setStatusMessage(`${archivingHabit.name} archived. Its check-ins and schedule history are kept.`);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Habit could not be archived.';
      setArchiveError(message);
      data.showError(message);
    } finally {
      setArchiveBusy(false);
    }
  };
  const restoreHabit = async (habit: Habit) => {
    try {
      await data.restoreHabit(habit.id);
      setStatusMessage(`${habit.name} restored.`);
    } catch (reason) {
      data.showError(reason instanceof Error ? reason.message : 'Habit could not be restored.');
    }
  };
  const setCheckIn = async (habit: Habit, checked: boolean) => {
    try {
      await data.setHabitCheckIn(habit.id, checked);
    } catch (reason) {
      data.showError(reason instanceof Error ? reason.message : 'Habit check-in could not be saved.');
    }
  };
  const futureSchedules = (habitId: string) => data.habitSchedules
    .filter((schedule) => schedule.habitId === habitId && schedule.effectiveFrom > today)
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  return <section className="page">
    <PageHeader
      eyebrow="HABITS & ROUTINES"
      title="Small things, often."
      subtitle="Progress comes from showing up, not from perfect streaks."
    />
    {statusMessage && <p className="inline-notice" role="status">{statusMessage}</p>}
    <div className="page-columns">
      <div className="panel"><div className="panel-heading"><div><h2>Today’s check-in</h2><p>Each check-in creates a dated record that you can undo.</p></div><span className="count-pill">{todayHabits.filter((habit) => data.habitLogs.some((log) => log.habitId === habit.id && log.date === today)).length}/{todayHabits.length}</span></div>
        {todayHabits.length ? <ul className="full-habit-list">{todayHabits.map((habit) => {
          const logs = data.habitLogs.filter((log) => log.habitId === habit.id);
          const done = logs.some((log) => log.date === today);
          const schedule = habitScheduleForDate(habit.id, data.habitSchedules, today);
          const progress = weeklyProgress(habit, logs, weekStart, data.habitSchedules, today);
          return <li key={habit.id}><button type="button" className={`check-control large ${done ? 'checked habit-check' : ''}`} aria-label={`${done ? 'Undo' : 'Complete'} ${habit.name} today`} onClick={() => void setCheckIn(habit, !done)}>{done && <Check size={14} />}</button><div className="habit-row-main"><b>{habit.name}</b><small>{schedule ? habitScheduleSummary(schedule) : 'Schedule unavailable'} · {progress.done}/{progress.target} {schedule?.type === 'weeklyTarget' ? 'this week' : 'scheduled days so far'}</small><div className="habit-history" role="group" aria-label={`Weekly date indicators for ${habit.name}; each day identifies fixed schedule days, flexible check-in opportunities, and recorded check-ins`}>{Array.from({ length: 7 }, (_, index) => {
            const date = addDays(weekStart, index);
            const complete = logs.some((log) => log.date === date);
            const future = date > today;
            const daySchedule = habitScheduleForDate(habit.id, data.habitSchedules, date);
            const fixedScheduled = !!daySchedule && daySchedule.type !== 'weeklyTarget'
              && habitScheduleAppliesOnDate(daySchedule, date);
            const flexibleOpportunity = daySchedule?.type === 'weeklyTarget';
            const beforeSchedule = !daySchedule && data.habitSchedules
              .filter((item) => item.habitId === habit.id)
              .every((item) => item.effectiveFrom > date);
            const weekdayName = new Intl.DateTimeFormat(undefined, { weekday: 'long' }).format(new Date(`${date}T12:00:00`));
            const description = fixedScheduled
              ? `${future ? 'Future ' : ''}fixed scheduled day`
              : flexibleOpportunity
                ? `${future ? 'Future ' : ''}flexible check-in opportunity`
                : beforeSchedule
                  ? 'Before schedule began; not scheduled'
                  : `${future ? 'Future ' : ''}rest day; not scheduled`;
            const accessibleDescription = `${weekdayName}, ${date}: ${description}${complete ? '; check-in recorded' : ''}`;
            return <span
              key={date}
              role="img"
              aria-label={accessibleDescription}
              title={accessibleDescription}
              className={`${complete ? 'logged' : ''}${fixedScheduled ? ' fixed-schedule-day' : ''}${flexibleOpportunity ? ' flexible-schedule-day' : ''}${!fixedScheduled && !flexibleOpportunity ? ' rest-day' : ''}${future ? ' future-day' : ''}`}
            >{new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(new Date(`${date}T12:00:00`))}</span>;
          })}</div></div></li>;
        })}</ul> : <div className="empty-state compact-empty"><div className="empty-icon"><Sprout /></div><h2>{data.habits.length ? 'A rest day by design' : 'Start with one small habit'}</h2><p>{data.habits.length ? 'No active habits are scheduled today. Unscheduled days are not missed habits.' : 'Create a habit, choose a schedule, and build consistency at your own pace.'}</p></div>}
      </div>
      <div className="panel add-habit-panel"><div className="panel-heading"><div><h2>Add a habit</h2><p>Keep it concrete and easy to repeat.</p></div></div>
        <form className="form-stack" onSubmit={(event) => void add(event)}><label htmlFor="new-habit-name">Habit name<input id="new-habit-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={100} placeholder="e.g. Read for 10 minutes" required /></label>
          <label htmlFor="new-habit-description">Description <span className="optional-label">Optional</span><textarea id="new-habit-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={2} /></label>
          <ScheduleRuleFields
            idPrefix="new-habit"
            type={scheduleType}
            onTypeChange={setScheduleType}
            weekdays={weekdays}
            onToggleWeekday={(weekday) => toggleWeekday(weekdays, setWeekdays, weekday)}
            weeklyTarget={weeklyTarget}
            onWeeklyTargetChange={setWeeklyTarget}
          />
          {createError && <p className="form-error" role="alert">{createError}</p>}<button type="submit" className="button primary" disabled={createBusy}><Plus size={16} /> {createBusy ? 'Creating…' : 'Create habit'}</button>
        </form>
      </div>
    </div>
    <section className="panel habit-management" aria-labelledby="active-habits-heading">
      <div className="panel-heading"><div><h2 id="active-habits-heading">Active habits</h2><p>Manage your habits and schedules. Rest days remain part of the plan.</p></div><span className="count-pill">{data.habits.length}</span></div>
      {data.habits.length ? <ul className="managed-habit-list">{data.habits.map((habit) => {
        const current = habitScheduleForDate(habit.id, data.habitSchedules, today);
        const upcoming = futureSchedules(habit.id);
        return <li key={habit.id}>
          <div className="managed-habit-copy"><b>{habit.name}</b>{habit.description && <p>{habit.description}</p>}
            <small>Current schedule: {current ? habitScheduleSummary(current) : 'Unavailable'}</small>
            {upcoming.map((schedule) => <div className="upcoming-schedule" key={schedule.id}>
              <CalendarClock size={13} /><span>Starts {schedule.effectiveFrom}: {habitScheduleSummary(schedule)}</span>
              <button type="button" className="text-button" aria-label={`Edit this change for ${schedule.effectiveFrom}`} onClick={() => openFutureSchedule(habit, schedule)}>Edit this change</button>
            </div>)}
          </div>
          <div className="managed-habit-actions">
            <button type="button" className="button secondary" onClick={() => openEdit(habit)}><Pencil size={14} /> Edit details</button>
            <button type="button" className="button secondary" onClick={() => openScheduleEditor(habit)}><CalendarClock size={14} /> Edit schedule</button>
            <button type="button" className="button secondary" onClick={() => { setArchivingHabit(habit); setArchiveError(''); }}><Archive size={14} /> Archive</button>
          </div>
        </li>;
      })}</ul> : <p className="muted-copy">No active habits yet. Create one above to get started.</p>}
    </section>
    <details className="panel archived-habits">
      <summary>Archived habits <span className="count-pill">{data.archivedHabits.length}</span></summary>
      {data.archivedHabits.length ? <ul className="managed-habit-list">{data.archivedHabits.map((habit) => <li key={habit.id}>
        <div className="managed-habit-copy"><b>{habit.name}</b>{habit.description && <p>{habit.description}</p>}<small>Archived · history is retained</small></div>
        <button type="button" className="button secondary" onClick={() => void restoreHabit(habit)}><RotateCcw size={14} /> Restore</button>
      </li>)}</ul> : <p className="muted-copy">No archived habits.</p>}
    </details>

    <Modal title={`Edit ${editingHabit?.name ?? 'habit'} details`} open={!!editingHabit} onClose={() => setEditingHabit(null)}>
      {editingHabit && <form className="form-stack" onSubmit={(event) => void saveEdit(event)}>
        <label htmlFor="edit-habit-name">Habit name<input id="edit-habit-name" value={editName} onChange={(event) => setEditName(event.target.value)} maxLength={100} required /></label>
        <label htmlFor="edit-habit-description">Description <span className="optional-label">Optional</span><textarea id="edit-habit-description" value={editDescription} onChange={(event) => setEditDescription(event.target.value)} maxLength={2000} rows={3} /></label>
        {editError && <p className="form-error" role="alert">{editError}</p>}
        <div className="dialog-actions"><button type="button" className="button secondary" onClick={() => setEditingHabit(null)}>Cancel</button><button type="submit" className="button primary" disabled={editBusy}>{editBusy ? 'Saving…' : 'Save details'}</button></div>
      </form>}
    </Modal>
    <Modal title={`Edit ${schedulingHabit?.name ?? 'habit'} schedule`} open={!!schedulingHabit} onClose={() => setSchedulingHabit(null)}>
      {schedulingHabit && <form className="form-stack" onSubmit={(event) => void saveSchedule(event)}>
        <p className="muted-copy">Current: {habitScheduleForDate(schedulingHabit.id, data.habitSchedules, today)
          ? habitScheduleSummary(habitScheduleForDate(schedulingHabit.id, data.habitSchedules, today)!)
          : 'Unavailable'}</p>
        {futureSchedules(schedulingHabit.id).map((schedule) => <div className="upcoming-schedule" key={schedule.id}>
          <CalendarClock size={13} /><span>Starts {schedule.effectiveFrom}: {habitScheduleSummary(schedule)}</span>
          <button type="button" className="text-button" aria-label={`Edit this change for ${schedule.effectiveFrom}`} onClick={() => openFutureSchedule(schedulingHabit, schedule)}>Edit this change</button>
        </div>)}
        <p className="muted-copy">Saving on an existing effective date replaces that scheduled rule. Other future changes remain unchanged.</p>
        <ScheduleRuleFields
          idPrefix="edit-schedule"
          type={editScheduleType}
          onTypeChange={setEditScheduleType}
          weekdays={editWeekdays}
          onToggleWeekday={(weekday) => toggleWeekday(editWeekdays, setEditWeekdays, weekday)}
          weeklyTarget={editWeeklyTarget}
          onWeeklyTargetChange={setEditWeeklyTarget}
        />
        <label htmlFor="schedule-effective-date">Effective date<input id="schedule-effective-date" type="date" min={today} value={effectiveFrom} onChange={(event) => setEffectiveFrom(event.target.value)} required /></label>
        {scheduleError && <p className="form-error" role="alert">{scheduleError}</p>}
        <div className="dialog-actions"><button type="button" className="button secondary" onClick={() => setSchedulingHabit(null)}>Cancel</button><button type="submit" className="button primary" disabled={scheduleBusy}>{scheduleBusy ? 'Saving…' : 'Save schedule'}</button></div>
      </form>}
    </Modal>
    <Modal title={`Archive ${archivingHabit?.name ?? 'habit'}?`} open={!!archivingHabit} onClose={() => setArchivingHabit(null)}>
      {archivingHabit && <div className="form-stack"><p>Archiving hides this habit from active check-ins. Its dated check-ins and schedule history will be preserved.</p>
        {archiveError && <p className="form-error" role="alert">{archiveError}</p>}
        <div className="dialog-actions"><button type="button" className="button secondary" onClick={() => setArchivingHabit(null)}>Cancel</button><button type="button" className="button primary" disabled={archiveBusy} onClick={() => void archiveHabit()}>{archiveBusy ? 'Archiving…' : 'Archive habit'}</button></div>
      </div>}
    </Modal>
  </section>;
}

function ScheduleRuleFields({
  idPrefix, type, onTypeChange, weekdays, onToggleWeekday, weeklyTarget, onWeeklyTargetChange,
}: {
  idPrefix: string;
  type: HabitScheduleRule['type'];
  onTypeChange(type: HabitScheduleRule['type']): void;
  weekdays: number[];
  onToggleWeekday(weekday: number): void;
  weeklyTarget: number;
  onWeeklyTargetChange(target: number): void;
}) {
  const weekdaysErrorId = useId();
  return <>
    <label htmlFor={`${idPrefix}-schedule-type`}>Schedule type
      <select id={`${idPrefix}-schedule-type`} value={type} onChange={(event) => onTypeChange(event.target.value as HabitScheduleRule['type'])}>
        <option value="daily">Daily</option>
        <option value="selectedWeekdays">Selected weekdays</option>
        <option value="weeklyTarget">Weekly target</option>
      </select>
    </label>
    {type === 'selectedWeekdays' && <fieldset className="weekday-picker" aria-describedby={weekdays.length ? undefined : weekdaysErrorId}>
      <legend>Scheduled weekdays</legend>
      <div>{['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day, index) => {
        const weekday = index + 1;
        const id = `${idPrefix}-weekday-${weekday}`;
        return <label key={weekday} htmlFor={id}><input id={id} type="checkbox" aria-label={day} checked={weekdays.includes(weekday)} onChange={() => onToggleWeekday(weekday)} />{day.slice(0, 3)}</label>;
      })}</div>
      {!weekdays.length && <small className="form-error" id={weekdaysErrorId}>Select at least one weekday.</small>}
    </fieldset>}
    {type === 'weeklyTarget' && <label htmlFor={`${idPrefix}-weekly-target`}>Check-ins per calendar week
      <select id={`${idPrefix}-weekly-target`} value={weeklyTarget} onChange={(event) => onWeeklyTargetChange(Number(event.target.value))}>
        {[1, 2, 3, 4, 5, 6, 7].map((count) => <option value={count} key={count}>{count} {count === 1 ? 'check-in' : 'check-ins'} per week</option>)}
      </select>
    </label>}
  </>;
}

export function FocusPage({ data }: { data: AppData }) {
  const [durationInput, setDurationInput] = useState('25');
  const duration = Number(durationInput);
  const validDuration = Number.isInteger(duration) && duration >= 1 && duration <= 180;
  const [linkedTaskId, setLinkedTaskId] = useState('');
  const [now, setNow] = useState(Date.now());
  const [reviewingSessionId, setReviewingSessionId] = useState<string | null>(null);
  const [completingTaskId, setCompletingTaskId] = useState<string | null>(null);
  const toggleTask = useTaskStore((state) => state.toggle);
  const active = data.activeFocus;
  // Review only the newest completed session. Older unreviewed sessions remain
  // visible in history without creating a backlog of prompts on every visit.
  const latestCompleted = !active ? data.completedFocus[0] : undefined;
  const pendingReview = latestCompleted?.confirmedFocus === null ? latestCompleted : undefined;
  const latestLinkedTask = latestCompleted?.linkedTaskId
    ? data.tasks.find((task) => task.id === latestCompleted.linkedTaskId && task.status === 'open')
    : undefined;
  const followUpSession = pendingReview ?? (latestLinkedTask ? latestCompleted : undefined);
  const followUpTask = latestLinkedTask;
  useEffect(() => {
    if (active?.status !== 'running') return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [active?.status]);
  const left = active ? remainingMs(active, now) : (validDuration ? duration : 0) * 60_000;
  const { refreshFocus, showError } = data;
  useEffect(() => {
    if (active?.status === 'running' && left === 0) {
      void refreshFocus().catch((e) => showError(e instanceof Error ? e.message : 'Timer session could not be completed.'));
    }
  }, [active?.status, left, refreshFocus, showError]);
  const totalSeconds = Math.max(0, Math.ceil(left / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const display = hours > 0
    ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const run = (action: () => Promise<void>) => { void action().catch((e) => data.showError(e instanceof Error ? e.message : 'Timer action failed.')); };
  const saveReflection = async (focused: boolean) => {
    if (!pendingReview) return;
    setReviewingSessionId(pendingReview.id);
    try {
      await data.reviewFocusSession(pendingReview.id, focused);
    } catch (error) {
      data.showError(error instanceof Error ? error.message : 'Session reflection could not be saved.');
    } finally {
      setReviewingSessionId(null);
    }
  };
  const completeFollowUpTask = async () => {
    if (!followUpTask) return;
    setCompletingTaskId(followUpTask.id);
    try {
      await toggleTask(followUpTask.id);
    } catch (error) {
      data.showError(error instanceof Error ? error.message : 'Task could not be completed.');
    } finally {
      setCompletingTaskId(null);
    }
  };
  return <section className="page focus-page">
    <PageHeader
      eyebrow="FOCUS"
      title="One thing at a time."
      subtitle="A timer can support a routine; it cannot measure concentration."
    />
    <div className="focus-layout"><div className="focus-main panel">
      <span className="focus-status">{active ? active.status === 'paused' ? 'PAUSED SESSION' : 'SESSION IN PROGRESS' : 'READY WHEN YOU ARE'}</span>
      <div className="focus-clock" aria-live="off">{display}</div>
      <p className="focus-caption">{active ? `Started ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(active.startedAt)}` : 'Choose a duration and begin a quiet work session.'}</p>
      {!active && <div className="focus-setup">
        <label className="duration-control" htmlFor="focus-session-length">Session length (minutes)<input id="focus-session-length" type="number" inputMode="numeric" min={1} max={180} step={1} value={durationInput} aria-describedby="focus-session-length-hint" onChange={(event) => setDurationInput(event.target.value)} /></label>
        <small id="focus-session-length-hint" className="focus-duration-hint">Choose any whole number from 1 to 180 minutes (up to 3 hours).</small>
        <label className="duration-control">Link a task<select value={linkedTaskId} onChange={(event) => setLinkedTaskId(event.target.value)}><option value="">No linked task</option>{data.tasks.filter((task) => task.status === 'open').map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label>
      </div>}
      {active?.linkedTaskId && <p className="focus-linked-task">Working on: {data.tasks.find((task) => task.id === active.linkedTaskId)?.title ?? 'Linked task not found'}</p>}
      <div className="focus-actions">{!active ? <button className="button primary" disabled={!validDuration} onClick={() => run(() => data.startFocus(duration, linkedTaskId || null))}><Clock3 size={17} /> Start focus</button> : <>
        <button className="button primary" onClick={() => run(active.status === 'paused' ? data.resumeFocus : data.pauseFocus)}>{active.status === 'paused' ? 'Resume' : 'Pause'}</button>
        <button className="button secondary" onClick={() => run(data.finishFocusEarly)}>Finish early</button>
        <button className="button secondary" onClick={() => run(data.resetFocus)}>End session</button>
      </>}</div>
      <p className="disclaimer focus-disclaimer">Time is calculated from saved timestamps and pause state. Elapsed time does not guarantee actual focus; no activity is monitored.</p>
    </div><aside className="focus-aside panel">
      {followUpSession && <section className="focus-review-card" role="region" aria-label="Post-session review">
        <span className="focus-review-eyebrow">{pendingReview ? 'SESSION REVIEW' : 'NEXT STEP'}</span>
        <h2>{pendingReview ? 'How did that session go?' : 'Ready for your next step?'}</h2>
        <p>{Math.round(followUpSession.durationMs / 60_000)} minutes recorded{followUpTask ? ` · ${followUpTask.title}` : ''}. Your concentration is self-reported, never inferred.</p>
        {pendingReview
          ? <div className="focus-review-actions" role="group" aria-label="Rate your focus session">
              <button type="button" className="button primary" disabled={reviewingSessionId === pendingReview.id} onClick={() => void saveReflection(true)}>Focused</button>
              <button type="button" className="button secondary" disabled={reviewingSessionId === pendingReview.id} onClick={() => void saveReflection(false)}>Interrupted</button>
            </div>
          : <p className="focus-review-saved" role="status">Your reflection: {followUpSession.confirmedFocus ? 'Focused' : 'Interrupted'}.</p>}
        {followUpTask && <div className="focus-follow-up-task">
          <span>Finished this task?</span>
          <button type="button" className="button secondary" disabled={completingTaskId === followUpTask.id} onClick={() => void completeFollowUpTask()} aria-label={`Mark ${followUpTask.title} complete`}>
            <Check size={14}/> Mark task complete
          </button>
        </div>}
      </section>}
      <div className="panel-heading"><div><h2>Recent sessions</h2><p>Completed sessions stored on this device.</p></div></div>
      {data.completedFocus.length ? <ul className="session-list">{data.completedFocus.slice(0, 6).map((session) => <li key={session.id}><span className="session-icon"><Check size={15} /></span><span><b>{Math.round(session.durationMs / 60_000)} minute session</b><small>{new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(session.startedAt)}{session.linkedTaskId ? ` · ${data.tasks.find((task) => task.id === session.linkedTaskId)?.title ?? 'Linked task'}` : ''}</small></span><span className="session-confirm">{session.confirmedFocus === null ? 'Not rated' : session.confirmedFocus ? 'Focused' : 'Interrupted'}</span></li>)}</ul> : <div className="widget-empty">Completed sessions will appear here. Focus is self-reported, never inferred.</div>}
      <p className="accessibility-note">Elapsed time is stored; concentration is not monitored or inferred.</p>
    </aside></div>
  </section>;
}
