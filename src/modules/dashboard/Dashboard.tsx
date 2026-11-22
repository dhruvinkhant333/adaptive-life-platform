import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowDown, ArrowUp, BookOpen, Check, ChevronDown, Clock3, Flame, Grip, Minus, Plus,
  RotateCcw, Sparkles, Target, TrendingUp, X,
} from 'lucide-react';
import { useTaskStore } from '../../app/providers/services';
import type { AppData } from '../../app/types';
import { PRESET_LABELS } from '../../data/presets';
import { WIDGET_META } from '../../data/widgets';
import type { Task, WidgetConfig } from '../../data/schemas';
import { addWidget, availableWidgets, moveWidget, removeWidget, resizeWidget } from '../../features/customization/layoutOps';
import { toDateKey, weekStartDateKey } from '../../utils/dates';
import { selectTodayTasks, setShowCompletedForContext, showCompletedForContext } from '../../utils/planning';
import { habitScheduleForDate, habitScheduleSummary, weeklyProgress } from '../../utils/habits';
import { deriveDashboardMetrics, focusForDate, resolveFocusTasks, toggleFocusTask } from '../../utils/dashboardMetrics';
import { Link } from 'react-router-dom';
import { HabitConsistencyWidget, ProjectOverviewWidget, WeeklyProgressWidget } from './widgets';

interface DashboardProps { data: AppData; onQuickAdd(): void; notify(message: string): void }

export function Dashboard({ data, onQuickAdd, notify }: DashboardProps) {
  const [editing, setEditing] = useState(false);
  const [savingLayout, setSavingLayout] = useState(false);
  const [layoutName, setLayoutName] = useState('');
  const tasks = useTaskStore((state) => state.tasks);
  const toggleTask = useTaskStore((state) => state.toggle);
  const [, setDatePulse] = useState(toDateKey());
  useEffect(() => { const timer = window.setInterval(() => setDatePulse(toDateKey()), 60_000); return () => window.clearInterval(timer); }, []);
  const todayKey = toDateKey();
  const showCompletedToday = showCompletedForContext(data.preferences, 'today');
  const savedFocus = focusForDate(data.preferences.todayFocus, todayKey);
  const focusedTasks = resolveFocusTasks(savedFocus, tasks);
  const todayFocus = { ...savedFocus, taskIds: focusedTasks.map((task) => task.id) };
  const focusedIds = new Set(todayFocus.taskIds);
  const todayVisibleTasks = useMemo(() => selectTodayTasks(tasks, todayKey, showCompletedToday), [showCompletedToday, tasks, todayKey]);
  const { taskProgress, scheduledHabits: todayHabits, doneHabits, weeklyTasks, flexibleHabits } = useMemo(
    () => deriveDashboardMetrics(tasks, data.habits, data.habitSchedules, data.habitLogs, todayKey),
    [data.habitLogs, data.habitSchedules, data.habits, tasks, todayKey],
  );
  const toggleTodayFocus = (taskId: string) => {
    const task = tasks.find((item) => item.id === taskId);
    if (!task) return;
    const next = toggleFocusTask(todayFocus, task, !focusedIds.has(taskId));
    void data.updatePreferences({ todayFocus: next }).catch((error) =>
      data.showError(error instanceof Error ? error.message : 'Focus marker could not be saved.'),
    );
  };

  const changeWidgets = async (widgets: WidgetConfig[]) => {
    try { await data.setWidgets(widgets); } catch (e) { data.showError(e instanceof Error ? e.message : 'Dashboard layout could not be saved.'); }
  };
  const change = (fn: (widgets: WidgetConfig[]) => WidgetConfig[]) => { void changeWidgets(fn(data.widgets)); };
  const saveCustom = async () => {
    if (!layoutName.trim()) return;
    try {
      await data.savePersonalLayout(layoutName.trim());
      setSavingLayout(false);
      setLayoutName('');
      notify('Personal dashboard layout saved.');
    } catch (e) { data.showError(e instanceof Error ? e.message : 'Layout could not be saved.'); }
  };
  const loadCustom = async (id: string) => {
    try { await data.loadPersonalLayout(id); notify('Personal layout loaded for this preset.'); }
    catch (e) { data.showError(e instanceof Error ? e.message : 'Layout could not be loaded.'); }
  };

  return <section className="page dashboard-page">
    <div className="page-heading dashboard-heading">
      <div>
        <p className="eyebrow">{new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())}</p>
        <h1>Today, at your pace.</h1>
        <p className="subheading">A little structure goes a long way. Choose what matters today.</p>
      </div>
      <div className="heading-actions">
        <label className="preset-picker">Experience
          <select aria-label="Experience preset" value={data.preferences.preset} onChange={(event) => {
            void data.switchPreset(event.target.value as typeof data.preferences.preset).catch((e: unknown) => data.showError(e instanceof Error ? e.message : 'Preset could not be changed.'));
          }}>
            {Object.entries(PRESET_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <button className="button secondary" onClick={() => setEditing((value) => !value)}>
          <Grip size={16} /> {editing ? 'Done editing' : 'Edit dashboard'}
        </button>
      </div>
    </div>

    <TodayPlanCard
      tasks={todayVisibleTasks}
      total={taskProgress.scheduledToday.length}
      completed={taskProgress.completedScheduledToday.length}
      overdue={taskProgress.overdue.length}
      focusedIds={focusedIds}
      showCompleted={showCompletedToday}
      onShowCompleted={(showCompleted) => {
        void data.updatePreferences({ showCompletedByContext: setShowCompletedForContext(data.preferences, 'today', showCompleted) }).catch((error) =>
          data.showError(error instanceof Error ? error.message : 'Completed-task preference could not be saved.'),
        );
      }}
      onToggle={(id) => void toggleTask(id).catch((e: unknown) => data.showError(e instanceof Error ? e.message : 'Task status could not be changed.'))}
      onToggleFocus={toggleTodayFocus}
    />

    {editing && <div className="editor-panel" aria-label="Dashboard editor">
      <div className="editor-title"><div><h2>Dashboard library</h2><p>Add, arrange and resize widgets. Your {PRESET_LABELS[data.preferences.preset]} layout is saved separately.</p></div>
        <button className="icon-button" aria-label="Close dashboard editor" onClick={() => setEditing(false)}><X size={18} /></button></div>
      <div className="widget-library">
        {availableWidgets(data.widgets).map((type) => <button key={type} className="library-item" onClick={() => change((current) => addWidget(current, type))}>
          <Plus size={15} /><span><b>{WIDGET_META[type].title}</b><small>{WIDGET_META[type].description}</small></span>
        </button>)}
        {availableWidgets(data.widgets).length === 0 && <p className="muted-copy">All available widgets are on your dashboard.</p>}
      </div>
      <div className="editor-bottom">
        <button className="text-button" onClick={() => void data.restoreWidgets().catch((e: unknown) => data.showError(e instanceof Error ? e.message : 'Defaults could not be restored.'))}><RotateCcw size={14} /> Restore preset defaults</button>
        <div className="personal-layouts">
          {data.customLayouts.length > 0 && <select aria-label="Load personal layout" defaultValue="" onChange={(event) => { if (event.target.value) void loadCustom(event.target.value); }}>
            <option value="">Load saved layout…</option>{data.customLayouts.map((layout) => <option key={layout.id} value={layout.id}>{layout.name}</option>)}
          </select>}
          {savingLayout ? <form className="save-layout-form" onSubmit={(event) => { event.preventDefault(); void saveCustom(); }}>
            <input aria-label="Personal layout name" value={layoutName} onChange={(event) => setLayoutName(event.target.value)} placeholder="Layout name" required />
            <button type="submit" className="text-button">Save</button>
          </form> : <button className="text-button" onClick={() => setSavingLayout(true)}>Save as personal layout</button>}
        </div>
      </div>
    </div>}

    {data.widgets.length === 0 ? <div className="empty-state"><div className="empty-icon"><Grip /></div><h2>Your dashboard is a blank canvas</h2><p>Add a widget to create a view that works for you.</p><button className="button primary" onClick={() => setEditing(true)}><Plus size={16} /> Browse widgets</button></div> :
      <div className="widget-grid">{data.widgets.map((widget, index) => <article id={`widget-${widget.type}`} key={widget.id} className={`widget-card span-${widget.size}`}>
        <WidgetContent
          widget={widget}
          data={data}
          completedToday={taskProgress.completedScheduledToday.length}
          scheduledToday={taskProgress.scheduledToday.length}
          completedAnyToday={taskProgress.completedToday.length}
          overdueCount={taskProgress.overdue.length}
          undatedCount={taskProgress.withoutDueDate.length}
          noDatesCount={taskProgress.withoutAnyDates.length}
          doneHabits={doneHabits}
          flexibleHabits={flexibleHabits}
          weeklyTasks={weeklyTasks}
          scheduledHabits={todayHabits}
          todayKey={todayKey}
          onQuickAdd={onQuickAdd}
        />
        {editing && <div className="widget-controls" aria-label={`${WIDGET_META[widget.type].title} controls`}>
          <button className="icon-button" aria-label={`Move ${WIDGET_META[widget.type].title} up`} disabled={index === 0} onClick={() => change((current) => moveWidget(current, widget.id, -1))}><ArrowUp size={15} /></button>
          <button className="icon-button" aria-label={`Move ${WIDGET_META[widget.type].title} down`} disabled={index === data.widgets.length - 1} onClick={() => change((current) => moveWidget(current, widget.id, 1))}><ArrowDown size={15} /></button>
          <select aria-label={`Size of ${WIDGET_META[widget.type].title}`} value={widget.size} onChange={(event) => change((current) => resizeWidget(current, widget.id, event.target.value as WidgetConfig['size']))}>
            <option value="sm">Small</option><option value="md">Medium</option><option value="lg">Large</option>
          </select>
          <button className="icon-button danger-hover" aria-label={`Remove ${WIDGET_META[widget.type].title}`} onClick={() => change((current) => removeWidget(current, widget.id))}><X size={15} /></button>
        </div>}
      </article>)}</div>}
  </section>;
}

function TodayPlanCard({ tasks, total, completed, overdue, focusedIds, showCompleted, onShowCompleted, onToggle, onToggleFocus }: {
  tasks: Task[]; total: number; completed: number; overdue: number; focusedIds: ReadonlySet<string>; showCompleted: boolean;
  onShowCompleted(value: boolean): void; onToggle(id: string): void; onToggleFocus(id: string): void;
}) {
  const percent = total ? Math.round((completed / total) * 100) : 0;
  return <section className="panel today-plan-panel" aria-label="Today’s tasks">
    <div className="panel-heading"><div><h2>Tasks for today</h2><p>{total ? `${total} scheduled · ${completed} completed` : 'Nothing is scheduled for today.'}</p></div><div className="today-plan-links">
      {overdue > 0 && <Link to="/plan/overdue">{overdue} overdue</Link>}<Link to="/plan">All tasks</Link><Link to="/plan/inbox">Inbox</Link>
    </div></div>
    {total > 0 && <div className="today-progress-line"><div className="project-progress-track" role="progressbar" aria-label="Today’s task completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{ width: `${percent}%` }} /></div><b>{percent}%</b></div>}
    <div className="panel-toolbar"><span>{tasks.length} {showCompleted ? 'tasks' : 'open tasks'}</span><label className="check-label"><input type="checkbox" checked={showCompleted} onChange={(event) => onShowCompleted(event.target.checked)} /> Show completed</label></div>
    {tasks.length ? <ul className="today-plan-list">{tasks.map((task) => {
      const focused = focusedIds.has(task.id);
      return <li key={task.id} className={focused ? 'is-focused' : undefined}>
        <button className={`check-control ${task.status === 'done' ? 'checked' : ''}`} aria-label={`${task.status === 'done' ? 'Reopen' : 'Complete'} ${task.title}`} onClick={() => onToggle(task.id)}>{task.status === 'done' && <Check size={12} />}</button>
        <Link to={`/plan/task/${encodeURIComponent(task.id)}`}>{task.title}</Link>
        <span className={`priority-label ${task.priority}`}>{task.priority}</span>
        {task.status === 'open' && task.planningStatus === 'planned' && <button
          type="button"
          className={`focus-task-toggle ${focused ? 'is-focused' : ''}`}
          aria-label={focused ? `Remove ${task.title} from focus` : `Mark ${task.title} as focus`}
          aria-pressed={focused}
          onClick={() => onToggleFocus(task.id)}
        ><Target size={13} /><span>{focused ? 'Focused' : 'Focus'}</span></button>}
        {task.status === 'done' && focused && <span className="focus-task-state"><Target size={13} /> Focused</span>}
      </li>;
    })}</ul> : <div className="widget-empty">{showCompleted ? 'No tasks are scheduled for today.' : 'You’re clear for today. Add a task when you need one, or review upcoming work.'}</div>}
  </section>;
}

export function WidgetContent({ widget, data, tasks, completedToday, scheduledToday, completedAnyToday, overdueCount, undatedCount, noDatesCount, doneHabits, flexibleHabits, scheduledHabits, weeklyTasks, todayKey, onQuickAdd, dragHandle }: {
  widget: WidgetConfig; data: AppData; tasks?: Task[];
  completedToday: number; scheduledToday: number; completedAnyToday: number; overdueCount: number; undatedCount: number; noDatesCount: number; doneHabits: number; flexibleHabits: AppData['habits']; scheduledHabits: AppData['habits']; weeklyTasks: { date: string; count: number }[]; todayKey: string; onQuickAdd(): void;
  dragHandle?: ReactNode;
}) {
  const title = WIDGET_META[widget.type].title;
  const active = data.activeFocus;
  const [tick, setTick] = useState(Date.now());
  useEffect(() => {
    if (active?.status !== 'running') return;
    const timer = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active?.status]);
  const focusRemaining = active ? Math.max(0, active.durationMs - Math.max(0, (active.status === 'paused' && active.pausedAt !== null ? active.pausedAt : tick) - active.startedAt - active.pausedTotalMs)) : 0;
  const { refreshFocus, showError } = data;
  useEffect(() => {
    if (active?.status === 'running' && focusRemaining === 0) {
      void refreshFocus().catch((e) => showError(e instanceof Error ? e.message : 'Timer session could not be completed.'));
    }
  }, [active?.status, focusRemaining, refreshFocus, showError]);
  const [minute, second] = [Math.floor(focusRemaining / 60_000), Math.floor((focusRemaining % 60_000) / 1000)];
  const habitLogs = data.habitLogs;
  const todayHabits = scheduledHabits;
  switch (widget.type) {
    case 'welcome': return <div className="welcome-widget">
      <div className="welcome-copy"><span className="welcome-icon"><Sparkles size={18} /></span><span className="eyebrow">YOUR DAILY OVERVIEW</span>
        <h2>Make room for what matters.</h2><p>{scheduledToday ? `${scheduledToday} tasks scheduled today; ${completedToday} completed from today’s plan.` : 'No tasks are scheduled today. There is no progress to measure.'}</p>
      </div>
      <div className="welcome-metrics"><div>
        {completedAnyToday > 0 && <small>Tasks completed today: {completedAnyToday}</small>}
        {overdueCount > 0 && <small>Open overdue: {overdueCount}</small>}
        {undatedCount > 0 && <small>Open tasks without a due date: {undatedCount} ({noDatesCount} with no dates at all)</small>}
        {todayHabits.length > 0 && <small>Scheduled habits today: {doneHabits} of {todayHabits.length} checked in</small>}
        {flexibleHabits.length > 0 && <small>Flexible weekly goals: {flexibleHabits.length}</small>}
      </div></div>
      <button className="button primary" onClick={onQuickAdd}><Plus size={16} /> Add a task</button>
    </div>;
    case 'priorities': return <WidgetHeader icon={<Target />} title={title} detail="Optional task marker" dragHandle={dragHandle}><p className="widget-empty">Mark a task as Focus within today’s task list. Focus never removes it from your plan.</p></WidgetHeader>;
    case 'schedule': return <WidgetHeader icon={<Clock3 />} title={title} detail="Unavailable" dragHandle={dragHandle}><p className="widget-empty">Schedule preview is unavailable until Life Calendar is connected.</p></WidgetHeader>;
    case 'habits': return <WidgetHeader icon={<Flame />} title={title} detail={`${doneHabits}/${todayHabits.length} scheduled`} dragHandle={dragHandle}>
      <h3>Scheduled habits today</h3>
      {scheduledHabits.length ? <ul className="habit-preview-list">{scheduledHabits.slice(0, 4).map((habit) => {
        const done = habitLogs.some((log) => log.habitId === habit.id && log.date === todayKey);
        const schedule = habitScheduleForDate(habit.id, data.habitSchedules, todayKey);
        return <li key={habit.id}><button className={`check-control ${done ? 'checked habit-check' : ''}`} aria-label={`${done ? 'Undo' : 'Complete'} ${habit.name} today`} onClick={() => void data.setHabitCheckIn(habit.id, !done).catch((e) => data.showError(e instanceof Error ? e.message : 'Habit check-in failed.'))}>{done && <Check size={12} />}</button><span>{habit.name}</span><small>{schedule ? schedule.type === 'weeklyTarget' ? 'Flexible weekly goal' : `Fixed schedule · ${habitScheduleSummary(schedule)}` : 'Schedule unavailable'}</small></li>;
      })}</ul> : <div className="widget-empty">{data.habits.length ? 'No habits are scheduled today; rest days are part of the plan.' : 'Set up a habit to start a gentle routine.'}</div>}
      <h3>Flexible weekly goals</h3>
      {flexibleHabits.length ? <ul className="habit-preview-list">{flexibleHabits.map((habit) => { const schedule = habitScheduleForDate(habit.id, data.habitSchedules, todayKey); const progress = weeklyProgress(habit, habitLogs, weekStartDateKey(todayKey), data.habitSchedules, todayKey); return <li key={habit.id}><span>{habit.name}</span><small>{progress.done}/{schedule?.type === 'weeklyTarget' ? schedule.weeklyTarget : 0} check-ins this week · any days</small></li>; })}</ul> : <p className="muted-copy">No flexible weekly goals set.</p>}
    </WidgetHeader>;
    case 'focus': return <WidgetHeader icon={<Clock3 />} title={title} detail={active ? active.status === 'paused' ? 'Paused' : 'In progress' : 'Ready when you are'} dragHandle={dragHandle}>
      <div className="focus-widget-time">{active ? `${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}` : '25:00'}</div>
      <div className="focus-widget-actions">{active ? <><button className="button primary" onClick={() => void (active.status === 'paused' ? data.resumeFocus() : data.pauseFocus()).catch((e) => data.showError(e instanceof Error ? e.message : 'Timer update failed.'))}>{active.status === 'paused' ? <ChevronDown size={15} /> : <Minus size={15} />}{active.status === 'paused' ? 'Resume' : 'Pause'}</button><button className="button secondary" onClick={() => void data.finishFocusEarly().catch((e) => data.showError(e instanceof Error ? e.message : 'Timer finish early failed.'))}>Finish early</button><button className="button secondary" onClick={() => void data.resetFocus().catch((e) => data.showError(e instanceof Error ? e.message : 'Timer reset failed.'))}>Reset</button></> :
        <button className="button primary" onClick={() => void data.startFocus(25).catch((e) => data.showError(e instanceof Error ? e.message : 'Timer could not start.'))}><Target size={15} /> Start focus</button>}</div>
      <span className="disclaimer">Elapsed time is not a measure of concentration.</span>
    </WidgetHeader>;
    case 'academic': return <WidgetHeader icon={<BookOpen />} title={title} detail="Unavailable" dragHandle={dragHandle}><p className="widget-empty">Academic overview is unavailable until real academic records exist.</p></WidgetHeader>;
    case 'weekly': return <WeeklyProgressWidget weeklyTasks={weeklyTasks} todayKey={todayKey} dragHandle={dragHandle} />;
    case 'projectOverview': return <ProjectOverviewWidget projects={data.projects} tasks={tasks ?? data.tasks} dragHandle={dragHandle} />;
    case 'habitConsistency': return <HabitConsistencyWidget habits={data.habits} schedules={data.habitSchedules} logs={data.habitLogs} todayKey={todayKey} dragHandle={dragHandle} />;
    case 'stats': return <WidgetHeader icon={<TrendingUp />} title={title} detail="Unavailable" dragHandle={dragHandle}><p className="widget-empty">Key statistics are no longer shown because their counts duplicate your daily overview.</p></WidgetHeader>;
    case 'xp': return <WidgetHeader icon={<Sparkles />} title={title} detail="Unavailable" dragHandle={dragHandle}><p className="widget-empty">Progression is optional and unavailable until connected to real records.</p></WidgetHeader>;
    case 'quests': return <WidgetHeader icon={<Target />} title={title} detail="Unavailable" dragHandle={dragHandle}><p className="widget-empty">Quests are unavailable until connected to real records.</p></WidgetHeader>;
    case 'dailyPlan': return <WidgetHeader icon={<BookOpen />} title={title} detail="Daily tasks" dragHandle={dragHandle}><p className="widget-empty">Daily plan is active on your dashboard.</p></WidgetHeader>;
    case 'calendarCompact': return <WidgetHeader icon={<Clock3 />} title={title} detail="Monthly view" dragHandle={dragHandle}><p className="widget-empty">Calendar preview is active.</p></WidgetHeader>;
    case 'upNext': return <WidgetHeader icon={<Clock3 />} title={title} detail="Upcoming activities" dragHandle={dragHandle}><p className="widget-empty">Up next activities.</p></WidgetHeader>;
    case 'quickNote':
    case 'stickyNote':
    case 'checklist': return <WidgetHeader icon={<BookOpen />} title={title} detail="Personal Note" dragHandle={dragHandle}><p className="widget-empty">Personal content active on your dashboard.</p></WidgetHeader>;
  }
}

function WidgetHeader({ icon, title, detail, dragHandle, children }: { icon: ReactNode; title: string; detail: string; dragHandle?: ReactNode; children: ReactNode }) {
  return <><header className="widget-header"><div className="widget-title-icon">{dragHandle}{icon}<h2>{title}</h2></div><span>{detail}</span></header><div className="widget-body">{children}</div></>;
}
