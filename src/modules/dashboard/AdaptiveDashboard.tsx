import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import {
  ArrowDown, ArrowUp, ArrowUpRight, BookOpen, CalendarDays, Check, ChevronDown, ChevronLeft,
  ChevronRight, Clock3, Flame, Grip, GripVertical, Inbox, Minus, Play, Plus, Redo2, RotateCcw,
  Save, Sparkles, Target, Undo2, X, FileText,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTaskStore } from '../../app/providers/services';
import type { AppData } from '../../app/types';
import { TaskInputSchema, type Task, type WidgetConfig } from '../../data/schemas';
import { PRESET_LABELS, defaultWidgets } from '../../data/presets';
import { WIDGET_META } from '../../data/widgets';
import { addWidget, availableWidgets, moveWidget, removeWidget, resizeWidget } from '../../features/customization/layoutOps';
import { useLayoutHistory } from '../../features/customization/useLayoutHistory';
import { useWidgetDrag } from '../../features/customization/useWidgetDrag';
import { useWidgetResize } from '../../features/customization/useWidgetResize';
import type { CalendarEntry, CalendarRangeResult } from '../../features/calendar';
import type { StudyPlanBlockCalendarEntry } from '../../features/calendar/types';
import { addDays, monthGridStartKey, toDateKey, weekStartDateKey } from '../../utils/dates';
import { setShowCompletedForContext, showCompletedForContext } from '../../utils/planning';
import { remainingMs } from '../../utils/timer';
import { useTodayKey } from '../../hooks/useTodayKey';
import { habitScheduleForDate, habitScheduleSummary, weeklyProgress } from '../../utils/habits';
import { deriveDashboardMetrics, focusForDate, resolveFocusTasks, toggleFocusTask } from '../../utils/dashboardMetrics';
import { deriveCanonicalLayout, deriveDisplayLayout, findVacantGridSlots } from '../../utils/layoutEngine';
import { WidgetContent } from './Dashboard';
import { QuickNoteWidget, StickyNoteWidget, ChecklistWidget, NotesLibraryModal } from './notes';

interface DashboardProps { data: AppData; onQuickAdd(): void; notify(message: string): void }

const pad2 = (value: number) => String(value).padStart(2, '0');
const dateAtNoon = (key: string) => new Date(`${key}T12:00:00`);
const formatLongDate = (key: string) => new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(dateAtNoon(key));
const formatShortDate = (key: string) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(dateAtNoon(key));
const monthStart = (date: Date) => toDateKey(new Date(date.getFullYear(), date.getMonth(), 1));
const monthEnd = (date: Date) => toDateKey(new Date(date.getFullYear(), date.getMonth() + 1, 0));
const gridStartFor = (monthDate: Date) => monthGridStartKey(monthStart(monthDate));

export function Dashboard({ data, onQuickAdd, notify }: DashboardProps) {
  const tasks = useTaskStore((state) => state.tasks);
  const addTask = useTaskStore((state) => state.add);
  const toggleTask = useTaskStore((state) => state.toggle);
  const navigate = useNavigate();
  const todayKey = useTodayKey();
  const showCompleted = showCompletedForContext(data.preferences, 'today');
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [monthCursor, setMonthCursor] = useState(() => new Date(dateAtNoon(todayKey).getFullYear(), dateAtNoon(todayKey).getMonth(), 1));
  const selectedDateFollowsTodayRef = useRef(true);
  const previousTodayKeyRef = useRef(todayKey);

  useEffect(() => {
    if (previousTodayKeyRef.current === todayKey) return;
    previousTodayKeyRef.current = todayKey;
    if (!selectedDateFollowsTodayRef.current) return;

    const currentDate = dateAtNoon(todayKey);
    setSelectedDate(todayKey);
    setMonthCursor(new Date(currentDate.getFullYear(), currentDate.getMonth(), 1));
  }, [todayKey]);
  const [calendarData, setCalendarData] = useState<CalendarRangeResult | null>(null);
  const [calendarLoading, setCalendarLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [quickDate, setQuickDate] = useState<'inbox' | 'today' | 'tomorrow' | 'week' | 'custom'>('today');
  const [editing, setEditing] = useState(false);
  const [savingLayout, setSavingLayout] = useState(false);
  const [layoutName, setLayoutName] = useState('');
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const libraryDetailsRef = useRef<HTMLDetailsElement | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    const noteId = searchParams.get('noteId');
    if (!noteId) return;

    requestAnimationFrame(() => {
      const targetElement = document.getElementById(`note-${noteId}`);
      if (targetElement) {
        targetElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        setIsLibraryOpen(true);
      }
    });

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('noteId');
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams]);

  const monthFirst = monthStart(monthCursor);
  const monthLast = monthEnd(monthCursor);
  const gridStart = gridStartFor(monthCursor);
  const gridEnd = addDays(gridStart, 41);
  const gridDays = useMemo(() => Array.from({ length: 42 }, (_, index) => addDays(gridStart, index)), [gridStart]);

  const { getCalendarRange, showError } = data;
  useEffect(() => {
    let current = true;
    setCalendarLoading(true);
    void getCalendarRange({ from: gridStart, to: gridEnd }).then((result) => {
      if (current) setCalendarData(result);
    }).catch((error: unknown) => {
      if (current) showError(error instanceof Error ? error.message : 'Calendar could not be loaded.');
    }).finally(() => {
      if (current) setCalendarLoading(false);
    });
    return () => { current = false; };
  }, [getCalendarRange, showError, data.habitLogs, data.habitSchedules, gridEnd, gridStart, tasks]);

  const entries = useMemo(() => calendarData?.entries ?? [], [calendarData?.entries]);
  const selectedEntries = useMemo(() => entries.filter((entry) => entry.startDate <= selectedDate && entry.endDate >= selectedDate), [entries, selectedDate]);
  const taskIdsForDate = useMemo(() => new Set(selectedEntries.filter((entry) => entry.sourceType === 'task').map((entry) => entry.sourceId)), [selectedEntries]);
  const selectedTasks = useMemo(() => tasks
    .filter((task) => task.planningStatus === 'planned' && (showCompleted || task.status === 'open') && (taskIdsForDate.has(task.id) || task.startDate === selectedDate || task.dueDate === selectedDate))
    .sort((left, right) => Number(left.status === 'done') - Number(right.status === 'done') || priorityRank(left.priority) - priorityRank(right.priority) || left.createdAt - right.createdAt), [taskIdsForDate, tasks, selectedDate, showCompleted]);
  const selectedHabits = useMemo(() => (calendarData?.habitDays ?? []).filter((entry) =>
    entry.startDate === selectedDate && entry.status !== 'rest-day' && entry.status !== 'before-schedule-start',
  ), [calendarData, selectedDate]);
  const selectedEvents = useMemo(() => selectedEntries.filter((entry) => entry.sourceType === 'personalEvent'), [selectedEntries]);
  const selectedStudyBlocks = useMemo(() => selectedEntries.filter((entry): entry is StudyPlanBlockCalendarEntry => entry.sourceType === 'studyPlanBlock'), [selectedEntries]);
  const doneTasks = selectedTasks.filter((task) => task.status === 'done').length;
  const doneHabits = selectedHabits.filter((habit) => habit.checkedIn).length;
  const dailyCount = selectedTasks.length + selectedHabits.length + selectedEvents.length + selectedStudyBlocks.length;
  const selectedIsToday = selectedDate === todayKey;
  const savedFocus = focusForDate(data.preferences.todayFocus, todayKey);
  const focusedTasks = resolveFocusTasks(savedFocus, tasks);
  const focusedIds = new Set(focusedTasks.map((task) => task.id));
  const containerRef = useRef<HTMLDivElement | null>(null);
  const normalizedWidgets = useMemo(() => {
    return editing
      ? deriveCanonicalLayout(data.widgets)
      : deriveDisplayLayout(data.widgets, 12);
  }, [data.widgets, editing]);
  const { taskProgress, scheduledHabits, doneHabits: scheduledHabitsDone, flexibleHabits, weeklyTasks } = useMemo(
    () => deriveDashboardMetrics(tasks, data.habits, data.habitSchedules, data.habitLogs, todayKey),
    [data.habitLogs, data.habitSchedules, data.habits, tasks, todayKey],
  );

  const history = useLayoutHistory(data.widgets);

  const preset = data.preferences.preset;
  const prevPresetRef = useRef(preset);
  useEffect(() => {
    if (prevPresetRef.current !== preset) {
      prevPresetRef.current = preset;
      history.resetHistory(data.widgets);
    }
  }, [preset, data.widgets, history]);

  const isCommittingRef = useRef(false);

  const commitLayout = async (nextWidgets: WidgetConfig[], recordHistory = true): Promise<boolean> => {
    try {
      const res = await history.commitLayoutTransactional(
        nextWidgets,
        (canonical) => data.setWidgets(canonical),
        recordHistory,
      );
      if (!res.success && res.error) {
        data.showError(res.error instanceof Error ? res.error.message : 'Dashboard layout could not be saved.');
      }
      return res.success;
    } catch (error) {
      data.showError(error instanceof Error ? error.message : 'Dashboard layout could not be saved.');
      return false;
    }
  };
  const updateLayout = async (update: (widgets: WidgetConfig[]) => WidgetConfig[]): Promise<boolean> => {
    try {
      const res = await history.updateLayoutTransactional(
        update,
        (canonical) => data.setWidgets(canonical),
      );
      if (!res.success && res.error) {
        data.showError(res.error instanceof Error ? res.error.message : 'Dashboard layout could not be saved.');
      }
      return res.success;
    } catch (error) {
      data.showError(error instanceof Error ? error.message : 'Dashboard layout could not be saved.');
      return false;
    }
  };
  const change = (fn: (widgets: WidgetConfig[]) => WidgetConfig[]) => {
    void updateLayout(fn);
  };

  const isResizingRef = useRef(false);

  const {
    isDragging,
    targetGrid,
    previewWidgets,
    dragHandleProps,
    cardProps,
  } = useWidgetDrag({
    widgets: normalizedWidgets,
    onCommit: (next) => void commitLayout(next, true),
    enabled: editing && !isResizingRef.current,
    containerRef,
  });

  const {
    isResizing,
    resizingId,
    hasPreview: hasResizePreview,
    previewWidgets: resizePreviewWidgets,
    resizeHandleProps,
    cancelResize,
  } = useWidgetResize({
    widgets: normalizedWidgets,
    onCommit: (next) => void commitLayout(next, true),
    enabled: editing && !isDragging,
    containerRef,
  });

  const handleUndo = async () => {
    if (isCommittingRef.current) return;
    cancelResize();
    isCommittingRef.current = true;
    try {
      const res = await history.undoTransactional((layout) => data.setWidgets(layout));
      if (res.success) {
        notify('Layout change undone.');
      } else if (res.error) {
        data.showError(res.error instanceof Error ? res.error.message : 'Dashboard layout could not be saved.');
      }
    } finally {
      isCommittingRef.current = false;
    }
  };

  const handleRedo = async () => {
    if (isCommittingRef.current) return;
    cancelResize();
    isCommittingRef.current = true;
    try {
      const res = await history.redoTransactional((layout) => data.setWidgets(layout));
      if (res.success) {
        notify('Layout change redone.');
      } else if (res.error) {
        data.showError(res.error instanceof Error ? res.error.message : 'Dashboard layout could not be saved.');
      }
    } finally {
      isCommittingRef.current = false;
    }
  };

  const handleUndoRef = useRef(handleUndo);
  handleUndoRef.current = handleUndo;
  const handleRedoRef = useRef(handleRedo);
  handleRedoRef.current = handleRedo;

  const handleRestoreDefaults = async () => {
    if (isCommittingRef.current) return;
    cancelResize();
    isCommittingRef.current = true;
    try {
      const defaults = defaultWidgets(data.preferences.preset);
      const res = await history.restoreDefaultsTransactional(defaults, () => data.restoreWidgets());
      if (res.success) {
        notify('Default dashboard layout restored.');
      } else if (res.error) {
        data.showError(res.error instanceof Error ? res.error.message : 'Defaults could not be restored.');
      }
    } finally {
      isCommittingRef.current = false;
    }
  };

  useEffect(() => {
    if (!editing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (isInput) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          if (history.canRedo) {
            e.preventDefault();
            void handleRedoRef.current();
          }
        } else {
          if (history.canUndo) {
            e.preventDefault();
            void handleUndoRef.current();
          }
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        if (history.canRedo) {
          e.preventDefault();
          void handleRedoRef.current();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editing, history.canUndo, history.canRedo]);

  isResizingRef.current = isResizing || hasResizePreview;

  const displayedWidgets = editing
    ? (hasResizePreview || isResizing)
      ? resizePreviewWidgets
      : isDragging
        ? previewWidgets
        : normalizedWidgets
    : normalizedWidgets;

  const hasOptionalWidgets = displayedWidgets.some((w) =>
    !['welcome', 'habits', 'focus', 'dailyPlan', 'calendarCompact', 'upNext'].includes(w.type),
  );

  const vacantSlots = useMemo(
    () => (editing ? findVacantGridSlots(displayedWidgets, 12, 4, 3, 2) : []),
    [displayedWidgets, editing],
  );
  const saveCustom = async () => {
    if (!layoutName.trim()) return;
    try {
      await data.savePersonalLayout(layoutName.trim());
      setSavingLayout(false);
      setLayoutName('');
      notify('Personal dashboard layout saved.');
    } catch (error) { data.showError(error instanceof Error ? error.message : 'Layout could not be saved.'); }
  };
  const loadCustom = async (id: string) => {
    const target = data.customLayouts.find((item) => item.id === id);
    if (target) {
      if (isCommittingRef.current) return;
      cancelResize();
      isCommittingRef.current = true;
      try {
        const res = await history.loadPersonalLayoutTransactional(target.widgets, () => data.loadPersonalLayout(id));
        if (res.success) {
          notify('Personal layout loaded for this preset.');
        } else if (res.error) {
          data.showError(res.error instanceof Error ? res.error.message : 'Layout could not be loaded.');
        }
      } finally {
        isCommittingRef.current = false;
      }
    }
  };

  const createInlineTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = draft.trim();
    if (!title) return;
    const dueDate = quickDate === 'inbox' ? null : quickDate === 'today' ? todayKey
      : quickDate === 'tomorrow' ? addDays(todayKey, 1)
        : quickDate === 'week' ? addDays(todayKey, 7) : selectedDate;
    const parsed = TaskInputSchema.safeParse({
      title, planningStatus: quickDate === 'inbox' ? 'inbox' : 'planned', priority: 'medium', category: 'personal', dueDate,
      projectId: null, startDate: null, description: '', tags: [], subtasks: [],
    });
    if (!parsed.success) {
      data.showError(parsed.error.issues[0]?.message ?? 'Task details are not valid.');
      return;
    }
    try {
      await addTask(parsed.data);
      setDraft('');
      if (dueDate) {
        selectedDateFollowsTodayRef.current = dueDate === todayKey;
        setSelectedDate(dueDate);
        const scheduled = dateAtNoon(dueDate);
        setMonthCursor(new Date(scheduled.getFullYear(), scheduled.getMonth(), 1));
      }
      notify(dueDate ? `Task added for ${formatShortDate(dueDate)}.` : 'Task added to Inbox.');
    } catch (error) { data.showError(error instanceof Error ? error.message : 'Task could not be created.'); }
  };

  const selectDate = (date: string) => {
    selectedDateFollowsTodayRef.current = date === todayKey;
    setSelectedDate(date);
    const parsed = dateAtNoon(date);
    setMonthCursor(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
    if (date === todayKey) setQuickDate('today');
    else if (date === addDays(todayKey, 1)) setQuickDate('tomorrow');
    else if (date === addDays(todayKey, 7)) setQuickDate('week');
    else setQuickDate('custom');
  };
  const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(monthCursor);
  const toggleTodayFocus = (taskId: string) => {
    if (!selectedIsToday) return;
    const task = tasks.find((item) => item.id === taskId);
    if (!task) return;
    const next = toggleFocusTask({ ...savedFocus, taskIds: [...focusedIds] }, task, !focusedIds.has(taskId));
    void data.updatePreferences({ todayFocus: next }).catch((error) => data.showError(error instanceof Error ? error.message : 'Focus marker could not be saved.'));
  };

  const renderWidgetBody = (widget: WidgetConfig, dragHandle?: ReactNode) => {
    switch (widget.type) {
      case 'welcome':
        return (
          <section className="alp-greeting-card" aria-label="Daily overview">
            <div className="alp-greeting-copy">
              {dragHandle}
              <span className="alp-greeting-kicker"><Sparkles size={14} /> YOUR PERSONAL WORKSPACE</span>
              <h2>{selectedIsToday ? 'Make today count.' : 'Make room for what matters.'}</h2>
              <p>{selectedTasks.length} {selectedTasks.length === 1 ? 'task' : 'tasks'} · {selectedHabits.length} {selectedHabits.length === 1 ? 'habit' : 'habits'} · {selectedEvents.length} {selectedEvents.length === 1 ? 'event' : 'events'}</p>
            </div>
            <LandscapeIllustration />
          </section>
        );
      case 'dailyPlan':
        return (
          <div className="alp-daily-plan-container">
            <section className="alp-quick-capture" aria-label="Quick task entry">
              <form className="alp-quick-capture-form" onSubmit={(event) => void createInlineTask(event)}>
                <Plus size={17} aria-hidden="true" />
                <input aria-label="Quick capture task" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Add a task… press Enter to save" maxLength={200} />
                <button className="alp-capture-submit" type="submit" disabled={!draft.trim()} aria-label="Add task"><ArrowUpRight size={17} /></button>
              </form>
              <div className="alp-capture-shortcuts" role="group" aria-label="Task date shortcuts">
                <button type="button" className={quickDate === 'inbox' ? 'selected' : ''} aria-pressed={quickDate === 'inbox'} onClick={() => setQuickDate('inbox')}><Inbox size={13} /> Inbox</button>
                <button type="button" className={quickDate === 'today' ? 'selected' : ''} aria-pressed={quickDate === 'today'} onClick={() => setQuickDate('today')}><CalendarDays size={13} /> Today</button>
                <button type="button" className={quickDate === 'tomorrow' ? 'selected' : ''} aria-pressed={quickDate === 'tomorrow'} onClick={() => setQuickDate('tomorrow')}>Tomorrow</button>
                <button type="button" className={quickDate === 'week' ? 'selected' : ''} aria-pressed={quickDate === 'week'} onClick={() => setQuickDate('week')}>Next week</button>
                <button type="button" className="alp-advanced-add" onClick={() => { setQuickDate('custom'); onQuickAdd(); }}>More options <ChevronDown size={13} /></button>
              </div>
            </section>

            <section className="alp-daily-plan panel" aria-label={selectedIsToday ? 'Today’s tasks' : 'Daily plan'}>
              <div className="alp-section-heading">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {dragHandle}
                  <div>
                    <h2>{selectedIsToday ? "Today's tasks" : 'Daily plan'}</h2>
                    <p>{formatLongDate(selectedDate)} · Tasks, habits and events together</p>
                  </div>
                </div>
                <div className="alp-daily-summary">
                  <b>{doneTasks + doneHabits}</b>
                  <span>{selectedTasks.length + selectedHabits.length ? `of ${selectedTasks.length + selectedHabits.length} complete` : `${selectedEvents.length} events`}</span>
                  <label className="check-label alp-show-completed">
                    <input
                      type="checkbox"
                      aria-label="Show completed"
                      checked={showCompleted}
                      onChange={(event) => {
                        void data.updatePreferences({
                          showCompletedByContext: setShowCompletedForContext(data.preferences, 'today', event.target.checked),
                        }).catch((error) => data.showError(error instanceof Error ? error.message : 'Completed-task preference could not be saved.'));
                      }}
                    /> Show completed
                  </label>
                </div>
              </div>
              {(selectedTasks.length + selectedHabits.length) > 0 && (
                <div
                  className="alp-daily-progress"
                  role="progressbar"
                  aria-label="Daily activity completion"
                  aria-valuemin={0}
                  aria-valuemax={selectedTasks.length + selectedHabits.length}
                  aria-valuenow={doneTasks + doneHabits}
                >
                  <span style={{ width: `${Math.round(((doneTasks + doneHabits) / (selectedTasks.length + selectedHabits.length)) * 100)}%` }} />
                </div>
              )}
              <div className="alp-daily-list">
                {selectedTasks.map((task) => (
                  <DailyTaskRow
                    key={`task:${task.id}`}
                    task={task}
                    focused={selectedIsToday && focusedIds.has(task.id)}
                    focusDisabled={!selectedIsToday}
                    focusBusy={!!data.activeFocus}
                    onStartFocus={() => {
                      void data.startFocus(25, task.id)
                        .then(() => navigate('/focus'))
                        .catch((error: unknown) => data.showError(error instanceof Error ? error.message : 'Focus session could not be started.'));
                    }}
                    onToggleFocus={() => toggleTodayFocus(task.id)}
                    onToggle={() => void toggleTask(task.id).catch((error: unknown) => data.showError(error instanceof Error ? error.message : 'Task status could not be changed.'))}
                  />
                ))}
                {selectedHabits.map((habit) => {
                  const canCheckIn = selectedIsToday;
                  const schedule = habitScheduleForDate(habit.sourceId, data.habitSchedules, selectedDate);
                  return (
                    <div className="alp-daily-row" key={habit.id}>
                      <button
                        className={`check-control ${habit.checkedIn ? 'checked habit-check' : ''}`}
                        disabled={!canCheckIn}
                        title={canCheckIn ? `${habit.checkedIn ? 'Undo' : 'Complete'} ${habit.title}` : 'Habit check-ins can currently be recorded for today only'}
                        aria-label={`${habit.checkedIn ? 'Undo' : 'Complete'} ${habit.title}`}
                        onClick={() => void data.setHabitCheckIn(habit.sourceId, !habit.checkedIn).catch((error) => data.showError(error instanceof Error ? error.message : 'Habit check-in failed.'))}
                      >
                        {habit.checkedIn && <Check size={12} />}
                      </button>
                      <span className="alp-entry-symbol habit"><Flame size={15} /></span>
                      <span className="alp-daily-row-copy">
                        <b>{habit.title}</b>
                        <small>{schedule ? schedule.type === 'weeklyTarget' ? 'Flexible weekly goal' : `Habit · ${habitScheduleSummary(schedule)}` : 'Habit'}</small>
                      </span>
                      <span className="alp-entry-kind habit">Habit</span>
                    </div>
                  );
                })}
                {selectedStudyBlocks.map((block) => (
                  <DailyStudyBlockRow
                    key={`study:${block.id}`}
                    entry={block}
                    data={data}
                    navigate={navigate}
                  />
                ))}
                {selectedEvents.map((entry) => <CalendarEventRow key={entry.id} entry={entry} date={selectedDate} />)}
                {!dailyCount && (
                  <div className="alp-daily-empty compact">
                    <span className="alp-empty-icon"><CalendarDays size={20} /></span>
                    <b>Nothing planned for this day</b>
                    <p>Add a task or choose another date from your Calendar.</p>
                    <button className="button primary" onClick={onQuickAdd}><Plus size={14} /> Add activity</button>
                  </div>
                )}
              </div>
              <div className="alp-daily-footer">
                <Link to="/plan">View all tasks <ArrowUpRight size={13} /></Link>
                <Link to="/habits">Manage habits <ArrowUpRight size={13} /></Link>
                <Link to={`/plan/calendar?date=${selectedDate}&view=month`}>Open calendar <ArrowUpRight size={13} /></Link>
              </div>
            </section>
          </div>
        );
      case 'calendarCompact':
        return (
          <MiniCalendarPanel
            monthLabel={monthLabel}
            monthFirst={monthFirst}
            monthLast={monthLast}
            gridDays={gridDays}
            selectedDate={selectedDate}
            todayKey={todayKey}
            entries={entries}
            loading={calendarLoading}
            onSelectDate={selectDate}
            onMonthChange={(delta) => setMonthCursor((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1))}
            onToday={() => selectDate(todayKey)}
            dragHandle={dragHandle}
          />
        );
      case 'focus':
        return <FocusPanel data={data} candidates={tasks.filter((task) => task.status === 'open').slice(0, 30)} dragHandle={dragHandle} />;
      case 'habits':
        return (
          <section className="alp-side-card alp-weekly-habits" aria-label="Habits" style={{ height: '100%', boxSizing: 'border-box' }}>
            <div className="alp-side-card-heading">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {dragHandle}
                <h2>Flexible routines</h2>
              </div>
              <Link to="/habits">Manage</Link>
            </div>
            {flexibleHabits.length > 0 ? (
              flexibleHabits.slice(0, 4).map((habit) => {
                const schedule = habitScheduleForDate(habit.id, data.habitSchedules, todayKey);
                const progress = weeklyProgress(habit, data.habitLogs, weekStartDateKey(todayKey), data.habitSchedules, todayKey);
                return (
                  <div className="alp-flexible-habit" key={habit.id}>
                    <span>{habit.name}</span>
                    <small>{progress.done}/{schedule?.type === 'weeklyTarget' ? schedule.weeklyTarget : 0} this week</small>
                  </div>
                );
              })
            ) : (
              <p className="muted-copy">No flexible routines configured.</p>
            )}
          </section>
        );
      case 'upNext':
        return (
          <div className="alp-up-next-card panel" style={{ margin: 0, width: '100%', height: '100%', boxSizing: 'border-box' }}>
            <div className="alp-up-next-heading">
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                {dragHandle}
                <span className="alp-up-next-dot" /> <b>Up next</b>
              </div>
              <Link to={`/plan/calendar?date=${selectedDate}&view=month`}>Calendar <ArrowUpRight size={12} /></Link>
            </div>
            <UpNext entries={entries} selectedDate={selectedDate} />
          </div>
        );
      case 'quickNote': {
        const noteId = widget.options?.noteId as string | undefined;
        const note = noteId ? data.notes.find((n) => n.id === noteId) : undefined;
        if (!note || note.type !== 'quickNote') {
          return (
            <div className="alp-note-widget panel" style={{ height: '100%', padding: '16px', boxSizing: 'border-box' }}>
              <div className="alp-note-header">
                {dragHandle}
                <b style={{ fontSize: '11px' }}>Quick note not found</b>
                <button
                  type="button"
                  className="alp-note-btn"
                  aria-label="Remove widget"
                  onClick={() => void change((prev) => removeWidget(prev, widget.id))}
                >
                  <X size={13} />
                </button>
              </div>
              <p style={{ fontSize: '9px', color: 'var(--muted)', margin: '8px 0' }}>This note may have been deleted or detached.</p>
              <button
                type="button"
                className="button secondary"
                style={{ fontSize: '9px', padding: '4px 8px', alignSelf: 'flex-start' }}
                onClick={async () => {
                  try {
                    const newNote = await data.createNote({ type: 'quickNote', title: '', content: '' });
                    void change((prev) => prev.map((w) => w.id === widget.id ? { ...w, options: { ...w.options, noteId: newNote.id } } : w));
                  } catch (e) {
                    data.showError(e instanceof Error ? e.message : 'Failed to create note');
                  }
                }}
              >
                Create new note
              </button>
            </div>
          );
        }
        return (
          <QuickNoteWidget
            note={note}
            widgetId={widget.id}
            onUpdate={async (id, patch) => {
              await data.updateNote(id, patch);
            }}
            onDetach={() => {
              void change((prev) => removeWidget(prev, widget.id));
            }}
            onDelete={async (id) => {
              await data.deleteNote(id);
            }}
            onDuplicate={async (src) => {
              try {
                const dup = await data.createNote({
                  type: 'quickNote',
                  title: src.title ? `${src.title} (Copy)` : '',
                  content: src.content,
                  pinned: src.pinned,
                });
                void change((prev) => addWidget(prev, 'quickNote', { options: { noteId: dup.id } }));
              } catch (e) {
                data.showError(e instanceof Error ? e.message : 'Failed to duplicate note');
              }
            }}
            dragHandle={dragHandle}
            projects={data.projects}
          />
        );
      }
      case 'stickyNote': {
        const noteId = widget.options?.noteId as string | undefined;
        const note = noteId ? data.notes.find((n) => n.id === noteId) : undefined;
        if (!note || note.type !== 'stickyNote') {
          return (
            <div className="alp-sticky-note-card" style={{ height: '100%', padding: '16px', boxSizing: 'border-box' }}>
              <div className="alp-note-header">
                {dragHandle}
                <b style={{ fontSize: '11px' }}>Sticky note not found</b>
                <button
                  type="button"
                  className="alp-note-btn"
                  aria-label="Remove widget"
                  onClick={() => void change((prev) => removeWidget(prev, widget.id))}
                >
                  <X size={13} />
                </button>
              </div>
              <p style={{ fontSize: '9px', color: 'var(--muted)', margin: '8px 0' }}>This sticky note may have been deleted.</p>
              <button
                type="button"
                className="button secondary"
                style={{ fontSize: '9px', padding: '4px 8px', alignSelf: 'flex-start' }}
                onClick={async () => {
                  try {
                    const newNote = await data.createNote({ type: 'stickyNote', title: '', content: '', color: 'yellow' });
                    void change((prev) => prev.map((w) => w.id === widget.id ? { ...w, options: { ...w.options, noteId: newNote.id } } : w));
                  } catch (e) {
                    data.showError(e instanceof Error ? e.message : 'Failed to create sticky note');
                  }
                }}
              >
                Create new sticky note
              </button>
            </div>
          );
        }
        return (
          <StickyNoteWidget
            note={note}
            widgetId={widget.id}
            onUpdate={async (id, patch) => {
              await data.updateNote(id, patch);
            }}
            onDetach={() => {
              void change((prev) => removeWidget(prev, widget.id));
            }}
            onDelete={async (id) => {
              await data.deleteNote(id);
            }}
            onDuplicate={async (src) => {
              try {
                const dup = await data.createNote({
                  type: 'stickyNote',
                  title: src.title ? `${src.title} (Copy)` : '',
                  content: src.content,
                  color: src.color,
                  pinned: src.pinned,
                });
                void change((prev) => addWidget(prev, 'stickyNote', { options: { noteId: dup.id } }));
              } catch (e) {
                data.showError(e instanceof Error ? e.message : 'Failed to duplicate sticky note');
              }
            }}
            dragHandle={dragHandle}
          />
        );
      }
      case 'checklist': {
        const noteId = widget.options?.noteId as string | undefined;
        const note = noteId ? data.notes.find((n) => n.id === noteId) : undefined;
        if (!note || note.type !== 'checklist') {
          return (
            <div className="alp-note-widget panel" style={{ height: '100%', padding: '16px', boxSizing: 'border-box' }}>
              <div className="alp-note-header">
                {dragHandle}
                <b style={{ fontSize: '11px' }}>Checklist not found</b>
                <button
                  type="button"
                  className="alp-note-btn"
                  aria-label="Remove widget"
                  onClick={() => void change((prev) => removeWidget(prev, widget.id))}
                >
                  <X size={13} />
                </button>
              </div>
              <p style={{ fontSize: '9px', color: 'var(--muted)', margin: '8px 0' }}>This checklist may have been deleted.</p>
              <button
                type="button"
                className="button secondary"
                style={{ fontSize: '9px', padding: '4px 8px', alignSelf: 'flex-start' }}
                onClick={async () => {
                  try {
                    const newNote = await data.createNote({ type: 'checklist', title: '' });
                    void change((prev) => prev.map((w) => w.id === widget.id ? { ...w, options: { ...w.options, noteId: newNote.id } } : w));
                  } catch (e) {
                    data.showError(e instanceof Error ? e.message : 'Failed to create checklist');
                  }
                }}
              >
                Create new checklist
              </button>
            </div>
          );
        }
        return (
          <ChecklistWidget
            note={note}
            widgetId={widget.id}
            onUpdateTitle={async (id, title) => {
              await data.updateNote(id, { title });
            }}
            onAddItem={async (noteId, text) => {
              await data.addChecklistItem(noteId, text);
            }}
            onUpdateItem={async (noteId, itemId, text) => {
              await data.updateChecklistItem(noteId, itemId, text);
            }}
            onToggleItem={async (noteId, itemId) => {
              await data.toggleChecklistItem(noteId, itemId);
            }}
            onDeleteItem={async (noteId, itemId) => {
              await data.deleteChecklistItem(noteId, itemId);
            }}
            onTogglePin={async (id, pinned) => {
              await data.updateNote(id, { pinned });
            }}
            onDetach={() => {
              void change((prev) => removeWidget(prev, widget.id));
            }}
            onDelete={async (id) => {
              await data.deleteNote(id);
            }}
            dragHandle={dragHandle}
          />
        );
      }
      default:
        return (
          <WidgetContent
            widget={widget}
            data={data}
            tasks={tasks}
            completedToday={taskProgress.completedScheduledToday.length}
            scheduledToday={taskProgress.scheduledToday.length}
            completedAnyToday={taskProgress.completedToday.length}
            overdueCount={taskProgress.overdue.length}
            undatedCount={taskProgress.withoutDueDate.length}
            noDatesCount={taskProgress.withoutAnyDates.length}
            doneHabits={scheduledHabitsDone}
            flexibleHabits={flexibleHabits}
            scheduledHabits={scheduledHabits}
            weeklyTasks={weeklyTasks}
            todayKey={todayKey}
            onQuickAdd={onQuickAdd}
            dragHandle={dragHandle}
          />
        );
    }
  };

  return <section className="page alp-dashboard-page">
    <div className="alp-dashboard-toolbar">
      <div className="alp-dashboard-heading">
        <p className="eyebrow">{formatLongDate(selectedDate)}</p>
        <h1 aria-label={selectedIsToday ? 'Today, at your pace.' : formatLongDate(selectedDate)}>{selectedIsToday ? greeting() : formatLongDate(selectedDate)}</h1>
        <p className="subheading">{dailyCount ? `You have ${dailyCount} ${dailyCount === 1 ? 'activity' : 'activities'} planned${selectedIsToday ? ' for today' : ' for this day'}.` : 'A clear view of what matters, when it matters.'}</p>
      </div>
      <div className="alp-dashboard-actions">
        <button className="button secondary" onClick={() => setIsLibraryOpen(true)}>
          <FileText size={15} /> Notes
        </button>
        <label className="alp-experience-picker">Experience
          <select aria-label="Experience preset" value={data.preferences.preset} onPointerDown={() => cancelResize()} onChange={(event) => {
            cancelResize();
            void data.switchPreset(event.target.value as typeof data.preferences.preset).catch((error: unknown) => data.showError(error instanceof Error ? error.message : 'Experience could not be changed.'));
          }}>
            {Object.entries(PRESET_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {!editing && (
          <button className="button secondary alp-customize-button" onClick={() => setEditing(true)}>
            <Grip size={15} /> Edit dashboard
          </button>
        )}
      </div>
    </div>

    {editing && (
      <div className="alp-editor-toolbar" role="toolbar" aria-label="Dashboard editor">
        <div className="alp-editor-toolbar-group main-group">
          <button
            type="button"
            className="button primary alp-editor-done-btn"
            onClick={() => setEditing(false)}
          >
            <Check size={14} /> Done editing
          </button>

          <span className="alp-toolbar-separator" aria-hidden="true" />

          <button
            type="button"
            className="button icon-button alp-toolbar-btn"
            aria-label="Undo layout change"
            title="Undo (Ctrl+Z)"
            disabled={!history.canUndo}
            onClick={() => void handleUndo()}
          >
            <Undo2 size={15} />
          </button>

          <button
            type="button"
            className="button icon-button alp-toolbar-btn"
            aria-label="Redo layout change"
            title="Redo (Ctrl+Shift+Z)"
            disabled={!history.canRedo}
            onClick={() => void handleRedo()}
          >
            <Redo2 size={15} />
          </button>
        </div>

        <div className="alp-editor-toolbar-group actions-group">
          <button
            type="button"
            className="button secondary alp-toolbar-btn"
            onClick={() => {
              if (libraryDetailsRef.current) {
                libraryDetailsRef.current.open = true;
                libraryDetailsRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              }
            }}
          >
            <Plus size={14} /> Add widgets
          </button>

          {savingLayout ? (
            <form
              className="save-layout-form alp-toolbar-save-form"
              onSubmit={(event) => {
                event.preventDefault();
                void saveCustom();
              }}
            >
              <input
                aria-label="Personal layout name"
                value={layoutName}
                onChange={(event) => setLayoutName(event.target.value)}
                placeholder="Layout name"
                required
                autoFocus
              />
              <button type="submit" className="button primary">Save</button>
              <button type="button" className="button secondary" onClick={() => setSavingLayout(false)}>Cancel</button>
            </form>
          ) : (
            <button
              type="button"
              className="button secondary alp-toolbar-btn"
              onClick={() => setSavingLayout(true)}
            >
              <Save size={14} /> Save layout
            </button>
          )}

          {data.customLayouts.length > 0 && (
            <select
              aria-label="Load personal layout"
              defaultValue=""
              className="alp-toolbar-select"
              onChange={(event) => {
                if (event.target.value) {
                  cancelResize();
                  void loadCustom(event.target.value);
                  event.target.value = '';
                }
              }}
            >
              <option value="">Load saved layout…</option>
              {data.customLayouts.map((layout) => (
                <option key={layout.id} value={layout.id}>{layout.name}</option>
              ))}
            </select>
          )}

          <button
            type="button"
            className="button secondary alp-toolbar-btn"
            onClick={() => void handleRestoreDefaults()}
          >
            <RotateCcw size={14} /> Restore defaults
          </button>
        </div>
      </div>
    )}

    <div
      className={`alp-dashboard-canvas alp-extra-widget-grid ${hasOptionalWidgets ? 'alp-extra-widgets' : ''} ${editing ? 'is-editing' : ''}`}
      ref={containerRef}
    >
      {displayedWidgets.map((widget, index) => {
        const cProps = cardProps(widget);
        const dragHandle = editing ? (
          <button
            type="button"
            className="widget-drag-handle"
            aria-label={`Drag ${WIDGET_META[widget.type]?.title ?? widget.type} to reorder`}
            title="Drag to reorder"
            {...dragHandleProps(widget.id)}
          >
            <GripVertical size={14} aria-hidden="true" />
          </button>
        ) : undefined;

        return (
          <article
            key={widget.id}
            id={typeof widget.options?.noteId === 'string' ? `note-${widget.options.noteId}` : `widget-${widget.type}`}
            className={`${cProps.className}${isResizing && resizingId === widget.id ? ' is-resizing' : ''}`}
            style={cProps.style}
          >
            {renderWidgetBody(widget, dragHandle)}
            {editing && (
              <>
                <button
                  type="button"
                  className="widget-resize-handle resize-handle-horizontal"
                  {...resizeHandleProps(widget.id, 'horizontal')}
                />
                <button
                  type="button"
                  className="widget-resize-handle resize-handle-vertical"
                  {...resizeHandleProps(widget.id, 'vertical')}
                />
                <button
                  type="button"
                  className="widget-resize-handle resize-handle-both"
                  {...resizeHandleProps(widget.id, 'both')}
                />
                <div className="widget-controls" aria-label={`${WIDGET_META[widget.type]?.title ?? widget.type} controls`}>
                  <button
                    className="icon-button"
                    aria-label={`Move ${WIDGET_META[widget.type]?.title ?? widget.type} up`}
                    disabled={index === 0}
                    onClick={() => change((current) => moveWidget(current, widget.id, -1))}
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label={`Move ${WIDGET_META[widget.type]?.title ?? widget.type} down`}
                    disabled={index === displayedWidgets.length - 1}
                    onClick={() => change((current) => moveWidget(current, widget.id, 1))}
                  >
                    <ArrowDown size={15} />
                  </button>
                  <select
                    aria-label={`Size of ${WIDGET_META[widget.type]?.title ?? widget.type}`}
                    value={widget.options?.customDimensions ? 'custom' : widget.size}
                    onChange={(event) => {
                      const nextSize = event.target.value as WidgetConfig['size'];
                      if (nextSize === 'sm' || nextSize === 'md' || nextSize === 'lg') {
                        cancelResize();
                        change((current) => resizeWidget(current, widget.id, nextSize));
                      }
                    }}
                  >
                    {widget.options?.customDimensions && (
                      <option value="custom">
                        Custom ({widget.grid?.w ?? 6}×{widget.grid?.h ?? 5})
                      </option>
                    )}
                    <option value="sm">Small</option>
                    <option value="md">Medium</option>
                    <option value="lg">Large</option>
                  </select>
                  {WIDGET_META[widget.type]?.removable !== false && (
                    <button
                      className="icon-button danger-hover"
                      aria-label={`Remove ${WIDGET_META[widget.type]?.title ?? widget.type}`}
                      onClick={() => change((current) => removeWidget(current, widget.id))}
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              </>
            )}
          </article>
        );
      })}

      {isDragging && targetGrid && (
        <div
          className="widget-drop-ghost"
          style={{
            '--ghost-col': targetGrid.x + 1,
            '--ghost-span-x': targetGrid.w,
            '--ghost-row': targetGrid.y + 1,
            '--ghost-span-y': targetGrid.h,
          } as CSSProperties}
          aria-hidden="true"
        />
      )}

      {editing && vacantSlots.map((slot) => (
        <div
          key={`vacant-${slot.x}-${slot.y}`}
          className="widget-insertion-target"
          style={{
            ['--slot-col' as string]: `${slot.x + 1}`,
            ['--slot-w' as string]: `${slot.w}`,
            ['--slot-row' as string]: `${slot.y + 1}`,
            ['--slot-h' as string]: `${slot.h}`,
          } as CSSProperties}
        >
          <button
            type="button"
            className="button secondary insertion-add-btn"
            onClick={() => {
              const avail = availableWidgets(data.widgets);
              if (avail.length > 0) {
                change((current) => addWidget(current, avail[0], { x: slot.x, y: slot.y, w: slot.w, h: slot.h }));
              }
            }}
          >
            <Plus size={14} /> Add widget here
          </button>
        </div>
      ))}
    </div>

    <details
      ref={libraryDetailsRef}
      className="alp-additional-widgets"
      open={editing}
      onToggle={(event) => setEditing((event.currentTarget as HTMLDetailsElement).open)}
    >
      <summary><span><Grip size={15} /> Additional dashboard widgets</span><span>{editing ? 'Close customization' : 'Optional information panels'}</span></summary>
      <div className="alp-widget-editor">
        <div className="editor-title">
          <div><h2>Personalize your workspace</h2><p>Your {PRESET_LABELS[data.preferences.preset]} layout remains saved separately.</p></div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="button secondary"
              onClick={() => setIsLibraryOpen(true)}
            >
              <FileText size={14} /> Notes library ({data.notes.length})
            </button>
          </div>
        </div>
        <div className="widget-library" aria-label="Dashboard library">
          <div className="widget-library-category">
            <div className="widget-library-category-header">
              <span className="library-category-title">Notes</span>
            </div>
            <div className="widget-library-items">
              <button
                type="button"
                className="library-item"
                onClick={async () => {
                  try {
                    const newNote = await data.createNote({ type: 'quickNote', title: '', content: '' });
                    change((current) => addWidget(current, 'quickNote', { options: { noteId: newNote.id } }));
                  } catch (e) {
                    data.showError(e instanceof Error ? e.message : 'Could not add note');
                  }
                }}
              >
                <Plus size={15} />
                <span>
                  <div className="library-item-header">
                    <b>Quick Note</b>
                    <span className="library-category-badge">Notes</span>
                  </div>
                  <small>Plain text scratchpad</small>
                </span>
              </button>
              <button
                type="button"
                className="library-item"
                onClick={async () => {
                  try {
                    const newNote = await data.createNote({ type: 'stickyNote', title: '', content: '', color: 'yellow' });
                    change((current) => addWidget(current, 'stickyNote', { options: { noteId: newNote.id } }));
                  } catch (e) {
                    data.showError(e instanceof Error ? e.message : 'Could not add sticky note');
                  }
                }}
              >
                <Plus size={15} />
                <span>
                  <div className="library-item-header">
                    <b>Sticky Note</b>
                    <span className="library-category-badge">Notes</span>
                  </div>
                  <small>Color-coded memo note</small>
                </span>
              </button>
              <button
                type="button"
                className="library-item"
                onClick={async () => {
                  try {
                    const newNote = await data.createNote({ type: 'checklist', title: '' });
                    change((current) => addWidget(current, 'checklist', { options: { noteId: newNote.id } }));
                  } catch (e) {
                    data.showError(e instanceof Error ? e.message : 'Could not add checklist');
                  }
                }}
              >
                <Plus size={15} />
                <span>
                  <div className="library-item-header">
                    <b>Checklist</b>
                    <span className="library-category-badge">Notes</span>
                  </div>
                  <small>Independent scratchpad checklist</small>
                </span>
              </button>
            </div>
          </div>

          {availableWidgets(data.widgets).length > 0 && (
            <div className="widget-library-category">
              <div className="widget-library-category-header">
                <span className="library-category-title">Available Widgets</span>
              </div>
              <div className="widget-library-items">
                {availableWidgets(data.widgets).map((type) => (
                  <button key={type} className="library-item" onClick={() => change((current) => addWidget(current, type))}>
                    <Plus size={15} />
                    <span>
                      <div className="library-item-header">
                        <b>{WIDGET_META[type].title}</b>
                        <span className="library-category-badge">{WIDGET_META[type].category}</span>
                      </div>
                      <small>{WIDGET_META[type].description}</small>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {availableWidgets(data.widgets).length === 0 && (
            <p className="muted-copy">All optional system widgets are in your layout.</p>
          )}
        </div>
        <div className="editor-bottom">
          <div className="personal-layouts">
            {data.customLayouts.length > 0 && (
              <select aria-label="Load personal layout" defaultValue="" onChange={(event) => { if (event.target.value) { cancelResize(); void loadCustom(event.target.value); } }}>
                <option value="">Load saved layout…</option>
                {data.customLayouts.map((layout) => <option key={layout.id} value={layout.id}>{layout.name}</option>)}
              </select>
            )}
            {savingLayout ? (
              <form className="save-layout-form" onSubmit={(event) => { event.preventDefault(); void saveCustom(); }}>
                <input aria-label="Personal layout name" value={layoutName} onChange={(event) => setLayoutName(event.target.value)} placeholder="Layout name" required />
                <button type="submit" className="text-button">Save</button>
              </form>
            ) : (
              <button className="text-button" onClick={() => setSavingLayout(true)}>Save as personal layout</button>
            )}
          </div>
        </div>
      </div>
    </details>

    <NotesLibraryModal
      isOpen={isLibraryOpen}
      onClose={() => setIsLibraryOpen(false)}
      notes={data.notes}
      currentWidgets={data.widgets}
      onAttachNote={async (note) => {
        setIsLibraryOpen(false);
        void change((current) => addWidget(current, note.type, { options: { noteId: note.id } }));
      }}
      onDeleteNote={async (id) => {
        await data.deleteNote(id);
      }}
      onCreateNote={async (type) => {
        setIsLibraryOpen(false);
        const defaultColor = type === 'stickyNote' ? 'yellow' : 'neutral';
        const newNote = await data.createNote({ type, title: '', content: '', color: defaultColor });
        void change((current) => addWidget(current, type, { options: { noteId: newNote.id } }));
      }}
    />
  </section>;
}

function priorityRank(priority: Task['priority']): number { return priority === 'high' ? 0 : priority === 'medium' ? 1 : 2; }
function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning.';
  if (hour < 18) return 'Good afternoon.';
  return 'Good evening.';
}

function DailyTaskRow({ task, focused, focusDisabled, focusBusy, onStartFocus, onToggle, onToggleFocus }: {
  task: Task;
  focused: boolean;
  focusDisabled: boolean;
  focusBusy: boolean;
  onStartFocus(): void;
  onToggle(): void;
  onToggleFocus(): void;
}) {
  return <div className={`alp-daily-row ${task.status === 'done' ? 'is-complete' : ''}`}>
    <button className={`check-control ${task.status === 'done' ? 'checked' : ''}`} aria-label={`${task.status === 'done' ? 'Reopen' : 'Complete'} ${task.title}`} onClick={onToggle}>{task.status === 'done' && <Check size={12} />}</button>
    <span className={`alp-entry-symbol task ${task.category}`}><Check size={14} /></span>
    <Link className="alp-daily-row-copy" to={`/plan/task/${encodeURIComponent(task.id)}`}><b>{task.title}</b><small>{task.projectId ? 'Project task' : `${task.category[0].toUpperCase()}${task.category.slice(1)} · ${task.priority} priority`}</small></Link>
    <span className={`alp-entry-kind task ${task.priority}`}>{task.priority}</span>
    {task.status === 'open' && task.planningStatus === 'planned' && <>
      <button type="button" className="focus-task-start" aria-label={`Start focus on ${task.title}`} title={focusBusy ? 'A focus session is already active' : `Start a 25-minute focus session for ${task.title}`} disabled={focusBusy} onClick={onStartFocus}><Play size={13}/><span>Start focus</span></button>
      <button type="button" className={`focus-task-toggle ${focused ? 'is-focused' : ''}`} aria-label={focused ? `Remove ${task.title} from today's Focus list` : `Add ${task.title} to today's Focus list`} aria-description={focusDisabled ? 'The Focus list can only be changed while viewing today' : undefined} title={focusDisabled ? 'The Focus list can only be changed while viewing today' : focused ? `Remove ${task.title} from today's Focus list` : `Add ${task.title} to today's Focus list`} aria-pressed={focused} disabled={focusDisabled} onClick={onToggleFocus}><Target size={13}/><span>{focused ? 'In Focus list' : 'Focus list'}</span></button>
    </>}
    {task.status === 'done' && focused && <span className="focus-task-state"><Target size={13}/> Focused</span>}
  </div>;
}

function DailyStudyBlockRow({
  entry,
  data,
  navigate,
}: {
  entry: StudyPlanBlockCalendarEntry;
  data: AppData;
  navigate: (to: string) => void;
}) {
  const handleStartFocus = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    data.startFocus(
      entry.plannedDurationMinutes || 25,
      null,
      entry.subjectId || null,
      entry.topicId || null,
      entry.sourceId,
    );
    navigate('/focus');
  };

  const timingLabel =
    entry.schedulingMode === 'all_day'
      ? 'All day'
      : entry.schedulingMode === 'timed' && entry.startTime && entry.endTime
      ? `${entry.startTime}–${entry.endTime}`
      : 'Anytime';

  return (
    <div className="alp-daily-row alp-study-row">
      <span
        className="alp-entry-symbol study"
        style={{
          color: 'var(--purple)',
          background: 'color-mix(in srgb, var(--purple) 14%, transparent)',
        }}
      >
        <BookOpen size={14} />
      </span>
      <Link className="alp-daily-row-copy" to={`/plan/calendar?date=${entry.startDate}&view=month`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          <b>{entry.title}</b>
          {entry.subjectCode && (
            <span
              className="calendar-day-item-badge subject"
              style={{
                borderColor: entry.subjectColor ?? 'var(--line)',
                fontSize: '0.7rem',
                padding: '0.05rem 0.35rem',
              }}
            >
              {entry.subjectCode}
            </span>
          )}
        </div>
        <small>
          {timingLabel} · {entry.plannedDurationMinutes}m planned
          {entry.status === 'completed' ? ' · Completed' : ''}
        </small>
      </Link>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <span
          className="alp-entry-kind study"
          style={{
            background: 'color-mix(in srgb, var(--purple) 16%, transparent)',
            color: 'var(--purple)',
          }}
        >
          Study
        </span>
        {entry.status !== 'completed' && (
          <button
            type="button"
            className="button primary small"
            style={{ padding: '0.2rem 0.55rem', fontSize: '0.75rem', height: 'auto', minHeight: '28px' }}
            onClick={handleStartFocus}
            aria-label={`Start Focus for ${entry.title}`}
          >
            <Play size={12} aria-hidden="true" />
            <span>Focus</span>
          </button>
        )}
      </div>
    </div>
  );
}

function CalendarEventRow({ entry, date }: { entry: CalendarEntry; date: string }) {
  return <Link className="alp-daily-row alp-event-row" to={`/plan/calendar?date=${date}&view=month`}>
    <span className="alp-entry-symbol event"><CalendarDays size={14} /></span>
    <span className="alp-daily-row-copy"><b>{entry.title}</b><small>{entry.allDay ? 'Personal event' : formatEventTime(entry)}</small></span>
    <span className="alp-entry-kind event">Event</span>
  </Link>;
}

function formatEventTime(entry: CalendarEntry): string {
  if (!('startAt' in entry) || !entry.startAt) return 'Personal event';
  try { return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(entry.startAt)); }
  catch { return 'Timed event'; }
}

function UpNext({ entries, selectedDate }: { entries: CalendarEntry[]; selectedDate: string }) {
  const upcoming = entries.filter((entry) => entry.sourceType === 'personalEvent' && entry.endDate >= selectedDate)
    .sort((left, right) => left.startDate.localeCompare(right.startDate) || Number(left.allDay) - Number(right.allDay)).slice(0, 2);
  if (!upcoming.length) return <p className="alp-up-next-empty">No personal events scheduled this month.</p>;
  return <div className="alp-up-next-list">{upcoming.map((entry) => {
    const label = entry.startDate < selectedDate ? 'In progress' : entry.startDate === selectedDate ? 'Today' : formatShortDate(entry.startDate);
    const kind = 'Event';
    const link = `/plan/calendar?date=${entry.startDate}&view=month`;
    return <Link className={`alp-up-next-item ${entry.sourceType}`} to={link} key={entry.id}><span className="alp-up-next-marker"/><span><b>{entry.title}</b><small>{label} · {kind}</small></span><ArrowUpRight size={13}/></Link>;
  })}</div>;
}

function MiniCalendarPanel({ monthLabel, monthFirst, monthLast, gridDays, selectedDate, todayKey, entries, loading, onSelectDate, onMonthChange, onToday, dragHandle }: {
  monthLabel: string; monthFirst: string; monthLast: string; gridDays: string[]; selectedDate: string; todayKey: string;
  entries: CalendarEntry[]; loading: boolean; onSelectDate(date: string): void; onMonthChange(delta: number): void; onToday(): void;
  dragHandle?: ReactNode;
}) {
  const monthEntries = entries.filter((entry) => entry.endDate >= monthFirst && entry.startDate <= monthLast);
  const weekdayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return <section className="alp-side-card alp-mini-calendar" aria-label="Calendar">
    <div className="alp-calendar-heading">
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        {dragHandle}
        <div><h2>{monthLabel}</h2><small>{loading ? 'Updating activities…' : 'Your month at a glance'}</small></div>
      </div>
      <div className="alp-calendar-controls">
        <button className="icon-button" aria-label="Previous month" onClick={() => onMonthChange(-1)}><ChevronLeft size={17}/></button>
        <button className="icon-button" aria-label="Next month" onClick={() => onMonthChange(1)}><ChevronRight size={17}/></button>
      </div>
    </div>
    <div className="alp-mini-calendar-grid" role="grid" aria-label={monthLabel}>
      {weekdayNames.map((day, index) => <span className="alp-weekday" role="columnheader" key={`${day}-${index}`}>{day}</span>)}
      {gridDays.map((date) => {
        const dayEntries = monthEntries.filter((entry) => entry.startDate <= date && entry.endDate >= date);
        const markerTypes = new Set(dayEntries.map((entry) => entry.category));
        const hasAcademic = markerTypes.has('academicAssessments') || markerTypes.has('studyPlanBlocks');
        const inMonth = date >= monthFirst && date <= monthLast;
        return <button type="button" role="gridcell" key={date} className={`alp-calendar-day ${inMonth ? '' : 'outside'} ${selectedDate === date ? 'selected' : ''} ${todayKey === date ? 'today' : ''}`} aria-label={`${formatLongDate(date)}${dayEntries.length ? `, ${dayEntries.length} activities` : ''}`} aria-pressed={selectedDate === date} onClick={() => onSelectDate(date)}>
          <span>{Number(date.slice(-2))}</span>
          <i className="alp-calendar-dots" aria-hidden="true">
            {(['tasks', 'habits', 'personalEvents'] as const).filter((category) => markerTypes.has(category)).map((category) => <b key={category} className={`dot-${category}`} />)}
            {hasAcademic && <b key="academic" className="dot-academic" />}
          </i>
        </button>;
      })}
    </div>
    <div className="alp-calendar-legend">
      <span><i className="dot-tasks"/> Tasks</span>
      <span><i className="dot-habits"/> Habits</span>
      <span><i className="dot-personalEvents"/> Events</span>
      <span><i className="dot-academic"/> Academic</span>
    </div>
    <div className="alp-calendar-footer"><button className="text-button" onClick={onToday}>Today</button><Link to={`/plan/calendar?date=${selectedDate}&view=month`}>Open calendar <ArrowUpRight size={12}/></Link></div>
  </section>;
}

function FocusPanel({ data, candidates, dragHandle }: { data: AppData; candidates: Task[]; dragHandle?: ReactNode }) {
  const [tick, setTick] = useState(Date.now());
  const [duration, setDuration] = useState(25);
  const [linkedTaskId, setLinkedTaskId] = useState('');
  const active = data.activeFocus;
  useEffect(() => {
    if (active?.status !== 'running') return;
    const timer = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active?.status]);
  const remaining = active ? remainingMs(active, tick) : duration * 60_000;
  const { refreshFocus, showError } = data;
  useEffect(() => {
    if (active?.status === 'running' && remaining <= 0) void refreshFocus().catch((error) => showError(error instanceof Error ? error.message : 'Focus session could not be completed.'));
  }, [active?.status, remaining, refreshFocus, showError]);
  const minutes = Math.floor(Math.max(0, remaining) / 60_000);
  const seconds = Math.floor((Math.max(0, remaining) % 60_000) / 1000);
  const run = async (operation: () => Promise<void>, failure: string) => {
    try { await operation(); }
    catch (error) { data.showError(error instanceof Error ? error.message : failure); }
  };
  return <section className="alp-focus-card" aria-label="Focus timer">
    <div className="alp-focus-heading"><div><h2>Focus timer</h2><p>{active ? active.status === 'paused' ? 'Session paused' : 'You are in a focus session' : 'Make space for focused work'}</p></div>{dragHandle}<Clock3 size={19}/></div>
    {active && <p className="alp-focus-linked">{active.linkedTaskId ? candidates.find((task) => task.id === active.linkedTaskId)?.title ?? 'Linked task' : 'Unlinked session'}</p>}
    <div className="alp-focus-clock" aria-live="off">{pad2(minutes)}:{pad2(seconds)}</div>
    {!active && <div className="alp-focus-setup"><label><span>Duration</span><select value={duration} onChange={(event) => setDuration(Number(event.target.value))}><option value={15}>15 min</option><option value={25}>25 min</option><option value={45}>45 min</option><option value={60}>60 min</option><option value={90}>90 min</option></select></label>
      <label><span>Task</span><select aria-label="Link focus to a task" value={linkedTaskId} onChange={(event) => setLinkedTaskId(event.target.value)}><option value="">No linked task</option>{candidates.map((task) => <option value={task.id} key={task.id}>{task.title}</option>)}</select></label></div>}
    <div className="alp-focus-actions">{active ? <><button className="button primary" onClick={() => void run(active.status === 'paused' ? data.resumeFocus : data.pauseFocus, 'Focus timer could not be updated.')}>{active.status === 'paused' ? <ChevronDown size={15}/> : <Minus size={15}/>} {active.status === 'paused' ? 'Resume' : 'Pause'}</button><button className="button secondary" onClick={() => void run(data.finishFocusEarly, 'Focus session could not be completed early.')}>Finish early</button><button className="button secondary" onClick={() => void run(data.resetFocus, 'Focus session could not be ended.')}>End session</button></> : <button className="button primary" onClick={() => void run(() => data.startFocus(duration, linkedTaskId || null), 'Focus session could not be started.')}><Target size={15}/> Start focus</button>}</div>
    <span className="alp-focus-note">Focus time records the session duration, not your concentration.</span>
    <FocusLandscape />
  </section>;
}

function LandscapeIllustration() {
  return <svg className="alp-landscape" viewBox="0 0 520 250" role="img" aria-label="Decorative landscape illustration" preserveAspectRatio="xMidYMid slice">
    <path d="M0 154 Q70 113 130 146 T265 132 T390 145 T520 125 V250 H0Z" fill="#b7dfd2"/>
    <path d="M0 186 Q95 151 170 184 T332 176 T520 181 V250 H0Z" fill="#7bb8a5"/>
    <path d="M0 205 Q102 177 206 204 T402 199 T520 208 V250 H0Z" fill="#478d7c" opacity=".8"/>
    <path d="M82 182 Q88 145 106 119 Q125 151 129 182Z" fill="#a7ce77"/><path d="M105 178 V221" stroke="#7f704d" strokeWidth="5"/>
    <path d="M210 179 Q216 119 242 67 Q268 121 273 179Z" fill="#215849"/><path d="M242 176 V232" stroke="#725d43" strokeWidth="7"/>
    <path d="M342 67 l7 11 9 -1 -6 6 5 10 -9 -7 -8 5 4 -10Z M410 42 l5 9 8 -1 -6 5 4 8 -8 -6 -7 4 3 -8Z" fill="#244f49"/>
    <circle cx="460" cy="35" r="3" fill="#244f49"/><circle cx="442" cy="57" r="2" fill="#244f49"/>
  </svg>;
}

function FocusLandscape() {
  return <svg className="alp-focus-landscape" viewBox="0 0 360 118" aria-hidden="true" preserveAspectRatio="xMidYMax slice">
    <path d="M0 80 L38 31 L67 81 L102 18 L138 84 L177 35 L218 84 L254 26 L290 82 L325 39 L360 82 V118 H0Z" fill="#d6eee0"/>
    <path d="M0 91 L32 54 L55 92 L86 42 L111 94 L147 52 L176 95 L207 47 L239 94 L274 48 L305 95 L338 56 L360 91 V118 H0Z" fill="#6f9f83"/>
    <path d="M0 104 L19 77 L37 105 L57 70 L80 106 L101 78 L122 107 L143 68 L168 107 L192 77 L214 108 L238 70 L262 108 L288 76 L313 107 L335 72 L360 105 V118 H0Z" fill="#245d4c"/>
  </svg>;
}
