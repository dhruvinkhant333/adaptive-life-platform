import { useEffect, useMemo, useRef, useState } from 'react';
import FullCalendar, { type CalendarRef, type DatesSetInfo, type EventClickInfo, type EventDisplayInfo, type MountInfo } from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import listPlugin from '@fullcalendar/react/list';
import 'temporal-polyfill/global';
import '@fullcalendar/react/skeleton.css';
import { CalendarDays, CalendarRange, CheckSquare, ChevronLeft, ChevronRight, CircleUserRound, Filter, List, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Modal } from '../../components/dialogs/Modal';
import { PageHeader } from '../../components/PageHeader';
import { PlanningNavigation } from '../../modules/PlanningPages';
import type { AppData } from '../../app/types';
import { DateKeySchema } from '../../data/schemas';
import { addDays, toDateKey } from '../../utils/dates';
import { calendarEntriesToEvents, statusLabel, type CalendarEventMetadata } from './adapter';
import type { CalendarCategory, CalendarRangeResult, PersonalEventCalendarEntry, TaskCalendarEntry } from './types';

const CATEGORIES: { id: CalendarCategory; label: string; icon: typeof CheckSquare }[] = [
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'habits', label: 'Habits', icon: RotateCcw },
  { id: 'personalEvents', label: 'Personal events', icon: CircleUserRound },
];

export type CalendarDensity = 'comfortable' | 'compact';
export const CALENDAR_DENSITY_STORAGE_KEY = 'alp_calendar_density';

export const getInitialCalendarDensity = (): CalendarDensity => {
  if (typeof window === 'undefined') return 'comfortable';
  try {
    const saved = window.localStorage.getItem(CALENDAR_DENSITY_STORAGE_KEY);
    return saved === 'compact' ? 'compact' : 'comfortable';
  } catch {
    return 'comfortable';
  }
};

const validDate = (value: string | null, fallback: string) => value && DateKeySchema.safeParse(value).success ? value : fallback;
const dateKeyFromLocalDate = (date: Date) => toDateKey(date);

const renderCalendarEvent = (arg: EventDisplayInfo) => {
  const props = arg.event.extendedProps as CalendarEventMetadata & { displayTitle?: string };
  if (props.sourceType === 'habit' || props.sourceType === 'weeklyHabitSummary') {
    if (props.sourceType === 'weeklyHabitSummary') {
      return <div className="calendar-event-content calendar-event-content-habit"><span className="calendar-event-marker" aria-hidden="true">•</span><span className="calendar-event-title">{arg.event.title}</span><span className="calendar-event-meta">{props.weeklyCompleted ?? 0}/{props.weeklyTarget ?? 0} check-ins</span></div>;
    }
    const names = props.habitNames ?? [arg.event.title];
    const count = props.habitCount ?? 1;
    const countBadge = count > 1 ? `${count}` : '';
    const agendaLabel = count > 1 ? `${count} habits · ${names.join(', ')}` : names[0];
    const statuses = props.habitStatuses?.join(', ') ?? 'Scheduled';
    return (
      <div className="calendar-event-content calendar-event-content-habit">
        <span className="calendar-habit-dot" aria-hidden="true" />
        <span className="calendar-event-title calendar-event-month-title">{countBadge}</span>
        <span className="calendar-event-title calendar-event-agenda-title">{agendaLabel}</span>
        <span className="calendar-event-meta">{statuses}</span>
      </div>
    );
  }
  const title = props.displayTitle ?? arg.event.title;
  const kind = props.sourceType === 'task' ? 'Task' : `Personal event · ${props.eventCategory ?? props.sourceCategory ?? 'Personal'}`;
  const detail = props.sourceType === 'task'
    ? statusLabel[props.status ?? ''] ?? props.status ?? 'Open'
    : arg.timeText || 'All day';
  return <div className="calendar-event-content"><span className="calendar-event-title">{title}</span><span className="calendar-event-meta">{kind} · {detail}</span></div>;
};

const mountCalendarEvent = (arg: MountInfo<EventDisplayInfo>) => {
  const props = arg.event.extendedProps as CalendarEventMetadata & { displayTitle?: string };
  const title = props.displayTitle ?? arg.event.title;
  const names = props.habitNames?.join(', ') ?? title;
  const status = props.habitStatuses?.join(', ') ?? statusLabel[props.status ?? ''] ?? props.status ?? '';
  const detail = props.sourceType === 'habit' || props.sourceType === 'weeklyHabitSummary'
    ? `Habit: ${names}. Status: ${status}.`
    : props.sourceType === 'task'
      ? `Task: ${title}. Status: ${status}.`
      : `Personal event: ${title}.`;
  arg.el.setAttribute('aria-label', detail);
};

export function CalendarPage({ data }: { data: AppData }) {
  const calendarRef = useRef<CalendarRef>(null);
  const calendarContainerRef = useRef<HTMLDivElement>(null);
  const preserveDateRef = useRef<string | null>(null);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const today = toDateKey();
  const urlDate = validDate(searchParams.get('date'), today);
  const rawView = searchParams.get('view');
  const initialView: 'month' | 'week' | 'agenda' = rawView === 'agenda'
    ? 'agenda'
    : rawView === 'week'
      ? 'week'
      : rawView === 'month'
        ? 'month'
        : (typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches ? 'agenda' : 'month');

  const [selectedDate, setSelectedDate] = useState<string>(urlDate);
  const [view, setView] = useState<'month' | 'week' | 'agenda'>(initialView);
  const [title, setTitle] = useState('Calendar');
  const [calendarDensity, setCalendarDensity] = useState<CalendarDensity>(getInitialCalendarDensity);
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [result, setResult] = useState<Awaited<ReturnType<AppData['getCalendarRange']>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventMetadata & { title: string; description: string } | null>(null);
  const urlCategories = useMemo<CalendarCategory[]>(() => {
    const raw = searchParams.get('categories');
    if (raw === null) return CATEGORIES.map((category) => category.id);
    return [...new Set(raw.split(',').filter((item): item is CalendarCategory => CATEGORIES.some((category) => category.id === item)))];
  }, [searchParams]);
  const urlCategoryKey = urlCategories.join(',');
  const [categories, setCategories] = useState<CalendarCategory[]>(urlCategories);
  const pendingCategoriesRef = useRef<string | null>(null);
  const categoryKey = categories.join(',');

  useEffect(() => {
    const paramDateRaw = searchParams.get('date');
    if (paramDateRaw !== null) {
      const currentParamDate = validDate(paramDateRaw, today);
      if (currentParamDate !== selectedDate) {
        setSelectedDate(currentParamDate);
        calendarRef.current?.getApi().gotoDate(currentParamDate);
      }
    }
    const raw = searchParams.get('view');
    if (raw !== null) {
      const currentParamView = raw === 'agenda' ? 'agenda' : raw === 'week' ? 'week' : 'month';
      if (currentParamView !== view) {
        setView(currentParamView);
        const fcView = currentParamView === 'month' ? 'dayGridMonth' : currentParamView === 'week' ? 'dayGridWeek' : 'listMonth';
        calendarRef.current?.getApi().changeView(fcView);
      }
    }
  }, [searchParams, today, selectedDate, view]);

  useEffect(() => {
    if (pendingCategoriesRef.current === urlCategoryKey) {
      pendingCategoriesRef.current = null;
      return;
    }
    if (pendingCategoriesRef.current === null) setCategories(urlCategories);
  }, [urlCategoryKey, urlCategories]);

  useEffect(() => {
    if (!range) return;
    let current = true;
    setLoading(true);
    setError('');
    void data.getCalendarRange({ ...range, categories }).then((next) => {
      if (current) setResult(next);
    }).catch((reason: unknown) => {
      if (current) setError(reason instanceof Error ? reason.message : 'Calendar could not be loaded.');
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [categoryKey, data.getCalendarRange, range]);

  useEffect(() => {
    const container = calendarContainerRef.current;
    if (!container) return;
    container.querySelectorAll('.calendar-day-selected').forEach((el) => el.classList.remove('calendar-day-selected'));
    if (selectedDate) {
      const target = container.querySelector(`[role="cell"][data-date="${selectedDate}"]`);
      if (target) target.classList.add('calendar-day-selected');
    }
  }, [selectedDate, result, view]);

  const updateUrl = (nextView: 'month' | 'week' | 'agenda', date: string, nextCategories = categories, replace = true) => {
    const currentParamsDate = searchParams.get('date');
    const currentParamsView = searchParams.get('view');
    const currentCats = searchParams.get('categories');
    const nextCats = nextCategories.length === CATEGORIES.length ? null : nextCategories.join(',');

    if (currentParamsDate === date && currentParamsView === nextView && currentCats === nextCats) {
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.set('date', date);
    next.set('view', nextView);
    if (nextCategories.length === CATEGORIES.length) next.delete('categories');
    else next.set('categories', nextCategories.join(','));
    setSearchParams(next, { replace });
  };

  const onDatesSet = (info: DatesSetInfo) => {
    const nextView = info.view.type === 'listMonth' ? 'agenda' : info.view.type === 'dayGridWeek' ? 'week' : 'month';
    const rangeFrom = info.startStr.slice(0, 10);
    const rangeTo = addDays(info.endStr.slice(0, 10), -1);

    let nextDate = preserveDateRef.current;
    if (!nextDate) {
      if (selectedDate >= rangeFrom && selectedDate <= rangeTo) {
        nextDate = selectedDate;
      } else if (nextView === 'week') {
        nextDate = rangeFrom;
      } else if (nextView === 'month') {
        const monthStart = dateKeyFromLocalDate(info.view.currentStart);
        nextDate = (today >= rangeFrom && today <= rangeTo) ? today : monthStart;
      } else {
        nextDate = dateKeyFromLocalDate(info.view.currentStart);
      }
    }
    preserveDateRef.current = null;
    setSelectedDate(nextDate);
    setView(nextView);
    setTitle(info.view.title);
    setRange({ from: rangeFrom, to: rangeTo });
    updateUrl(nextView, nextDate);
  };

  const changeView = (nextView: 'month' | 'week' | 'agenda') => {
    setView(nextView);
    preserveDateRef.current = selectedDate;
    const fcView = nextView === 'month' ? 'dayGridMonth' : nextView === 'week' ? 'dayGridWeek' : 'listMonth';
    calendarRef.current?.getApi().changeView(fcView);
    calendarRef.current?.getApi().gotoDate(selectedDate);
    updateUrl(nextView, selectedDate);
  };

  const goPrevDay = () => {
    const prev = addDays(selectedDate, -1);
    preserveDateRef.current = prev;
    setSelectedDate(prev);
    updateUrl('agenda', prev);
    calendarRef.current?.getApi().gotoDate(prev);
  };

  const goNextDay = () => {
    const next = addDays(selectedDate, 1);
    preserveDateRef.current = next;
    setSelectedDate(next);
    updateUrl('agenda', next);
    calendarRef.current?.getApi().gotoDate(next);
  };

  const goPrev = () => {
    if (view === 'agenda' && typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches) {
      goPrevDay();
    } else {
      calendarRef.current?.getApi().prev();
    }
  };

  const goNext = () => {
    if (view === 'agenda' && typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches) {
      goNextDay();
    } else {
      calendarRef.current?.getApi().next();
    }
  };

  const goToday = () => {
    preserveDateRef.current = today;
    setSelectedDate(today);
    calendarRef.current?.getApi().today();
    updateUrl(view, today);
  };

  const setCategory = (category: CalendarCategory, checked: boolean) => {
    const next = checked ? [...new Set([...categories, category])] : categories.filter((item) => item !== category);
    pendingCategoriesRef.current = next.join(',');
    setCategories(next);
    updateUrl(view, selectedDate, next, false);
  };

  const formattedSelectedDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date(`${selectedDate}T12:00:00`));
    } catch {
      return selectedDate;
    }
  }, [selectedDate]);

  const upcomingItems = useMemo(() => {
    if (!result) return [];
    return result.entries
      .filter((entry): entry is (TaskCalendarEntry | PersonalEventCalendarEntry) =>
        entry.startDate > selectedDate && (entry.sourceType === 'task' || entry.sourceType === 'personalEvent')
      )
      .slice(0, 10);
  }, [result, selectedDate]);
  const events = result ? calendarEntriesToEvents(result) : [];
  const noEventsMessage = result && result.entries.length === 0 && result.weeklyHabitSummaries.length === 0
    ? categories.length ? 'No records in this range for the selected categories.' : 'Select a category to show calendar records.'
    : '';

  const openEvent = (info: EventClickInfo) => {
    const props = info.event.extendedProps as CalendarEventMetadata & { description?: string; displayTitle?: string };
    if (props.sourceType === 'task') {
      navigate(`/plan/task/${encodeURIComponent(props.sourceId)}`);
      return;
    }
    if (props.sourceType === 'habit') {
      navigate('/habits');
      return;
    }
    if (props.sourceType === 'weeklyHabitSummary') {
      setSelectedEvent({ ...props, title: info.event.title, description: `${props.weeklyCompleted ?? 0}/${props.weeklyTarget ?? 0} check-ins recorded for this week.` });
      return;
    }
    setSelectedEvent({ ...props, title: props.displayTitle ?? info.event.title, description: props.description ?? '' });
  };

  const toggleCalendarDensity = () => {
    const next: CalendarDensity = calendarDensity === 'compact' ? 'comfortable' : 'compact';
    setCalendarDensity(next);
    try {
      window.localStorage.setItem(CALENDAR_DENSITY_STORAGE_KEY, next);
    } catch {
      // storage unavailable or restricted
    }
  };

  return <section
    className="page calendar-page"
    data-view={view}
    data-calendar-density={calendarDensity}
    aria-labelledby="calendar-title"
  >
    <PageHeader
      eyebrow="PLAN & ORGANIZE"
      title="Calendar"
      titleId="calendar-title"
      subtitle="A read-only view of your tasks, habits and personal events."
    />
    <PlanningNavigation />
    <div className="calendar-controls calendar-toolbar panel" aria-label="Calendar controls">
      <div className="calendar-nav">
        <button className="button secondary" type="button" onClick={goPrev}>Previous</button>
        <button className="button secondary" type="button" onClick={goToday}>Today</button>
        <button className="button secondary" type="button" onClick={goNext}>Next</button>
        <strong aria-live="polite">{title}</strong>
      </div>
      <fieldset className="calendar-filters">
        <legend><Filter size={13} /> Show</legend>
        {CATEGORIES.map(({ id, label }) => (
          <label key={id}>
            <input
              type="checkbox"
              checked={categories.includes(id)}
              onChange={(event) => setCategory(id, event.target.checked)}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <div className="calendar-actions">
        <div className="calendar-view-switch" role="group" aria-label="Calendar view">
          <button
            className={`button ${view === 'month' ? 'primary' : 'secondary'}`}
            type="button"
            aria-pressed={view === 'month'}
            onClick={() => changeView('month')}
          >
            <CalendarDays size={15} /> Month
          </button>
          <button
            className={`button ${view === 'week' ? 'primary' : 'secondary'}`}
            type="button"
            aria-pressed={view === 'week'}
            onClick={() => changeView('week')}
          >
            <CalendarRange size={15} /> Week
          </button>
          <button
            className={`button ${view === 'agenda' ? 'primary' : 'secondary'}`}
            type="button"
            aria-pressed={view === 'agenda'}
            onClick={() => changeView('agenda')}
          >
            <List size={15} /> Agenda
          </button>
        </div>
        <div className="calendar-density-switch">
          <button
            type="button"
            className="button secondary calendar-density-btn"
            onClick={toggleCalendarDensity}
            aria-label={`Switch to ${calendarDensity === 'compact' ? 'comfortable' : 'compact'} density`}
            title={`Calendar density: ${calendarDensity}. Click to switch.`}
          >
            <SlidersHorizontal size={14} />
            <span>{calendarDensity === 'compact' ? 'Compact' : 'Comfortable'}</span>
          </button>
        </div>
      </div>
    </div>
    {error && <div className="error-banner" role="alert">{error}</div>}
    {loading && <div className="calendar-loading" role="status">Loading calendar…</div>}
    <div ref={calendarContainerRef} className={`calendar-surface panel ${loading ? 'is-loading' : ''}`} aria-busy={loading}>
      <FullCalendar
        ref={calendarRef}
        plugins={[dayGridPlugin, listPlugin]}
        initialView={view === 'month' ? 'dayGridMonth' : view === 'week' ? 'dayGridWeek' : 'listMonth'}
        initialDate={urlDate}
        headerToolbar={false}
        firstDay={1}
        events={events}
        eventInteractive
        datesSet={onDatesSet}
        eventClick={openEvent}
        eventContent={renderCalendarEvent}
        eventDidMount={mountCalendarEvent}
        dayCellDidMount={(arg) => {
          const month = arg.view.currentStart;
          if (arg.isOther || (view === 'month' && (arg.date.getFullYear() !== month.getFullYear() || arg.date.getMonth() !== month.getMonth()))) {
            arg.el.classList.add('calendar-day-other');
          }
          const cellDate = dateKeyFromLocalDate(arg.date);
          if (cellDate === selectedDate) {
            arg.el.classList.add('calendar-day-selected');
          }
          arg.el.addEventListener('click', (event) => {
            if ((event.target as HTMLElement).closest('.fc-event')) return;
            setSelectedDate(cellDate);
            updateUrl(view, cellDate);
          });
        }}
        fixedWeekCount={false}
        dayMaxEvents={view === 'week' ? 6 : 2}
        moreLinkClick={(info) => {
          const dateKey = toDateKey(info.date);
          setSelectedDate(dateKey);
          updateUrl(view, dateKey);
          return 'popover';
        }}
        height="auto"
        noEventsContent={view === 'agenda' ? <div className="calendar-agenda-empty" data-testid="calendar-agenda-empty"><CalendarDays size={18} /><span>{noEventsMessage || 'No records in this range.'}</span></div> : undefined}
      />
    </div>
    {(view === 'month' || view === 'week') && (
      <SelectedDayDetails
        date={selectedDate}
        isToday={selectedDate === today}
        result={result}
        onOpenPersonalEvent={(event) => setSelectedEvent(event)}
      />
    )}
    {view === 'agenda' && (
      <div className="calendar-mobile-agenda" aria-label="Selected day agenda">
        <div className="mobile-agenda-stepper" aria-label="Selected day navigation">
          <button
            type="button"
            className="button secondary"
            onClick={goPrevDay}
            aria-label="Previous day"
          >
            <ChevronLeft size={16} /> Prev
          </button>
          <div className="mobile-agenda-current-date">
            <strong>{formattedSelectedDate}</strong>
            {selectedDate === today && <span className="count-pill">Today</span>}
          </div>
          <button
            type="button"
            className="button secondary"
            onClick={goNextDay}
            aria-label="Next day"
          >
            Next <ChevronRight size={16} />
          </button>
          {selectedDate !== today && (
            <button
              type="button"
              className="button secondary mobile-agenda-today-btn"
              onClick={goToday}
            >
              Today
            </button>
          )}
        </div>
        <SelectedDayDetails
          date={selectedDate}
          isToday={selectedDate === today}
          result={result}
          onOpenPersonalEvent={(event) => setSelectedEvent(event)}
        />
        {upcomingItems.length > 0 && (
          <div className="mobile-agenda-upcoming panel">
            <h3 className="mobile-agenda-upcoming-title">Upcoming in {title}</h3>
            <ul className="mobile-agenda-upcoming-list">
              {upcomingItems.map((item) => (
                <li key={item.id}>
                  {item.sourceType === 'task' ? (
                    <Link to={`/plan/task/${encodeURIComponent(item.sourceId)}`} className="calendar-day-item">
                      <span className="calendar-day-item-main">
                        <span className={`priority-dot ${item.priority}`} aria-hidden="true" />
                        <span className="calendar-day-item-title">{item.title}</span>
                      </span>
                      <span className="calendar-day-item-badge">{item.startDate}</span>
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="calendar-day-item"
                      onClick={() => setSelectedEvent({
                        ...item,
                        title: item.title,
                        description: item.description ?? '',
                      })}
                    >
                      <span className="calendar-day-item-title">{item.title}</span>
                      <span className="calendar-day-item-badge event">{item.startDate}</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    )}
    <Modal title={selectedEvent?.title ?? 'Personal event'} open={selectedEvent !== null} onClose={() => setSelectedEvent(null)}>
      <div className="calendar-event-detail">
        <p>{selectedEvent?.description || 'Read-only personal event.'}</p>
        {selectedEvent?.startAt && (
          <time dateTime={selectedEvent.startAt}>
            {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', ...(selectedEvent.timeZone ? { timeZone: selectedEvent.timeZone } : {}) }).format(new Date(selectedEvent.startAt))}
            {selectedEvent.endAt && ` – ${new Intl.DateTimeFormat(undefined, { timeStyle: 'short', ...(selectedEvent.timeZone ? { timeZone: selectedEvent.timeZone } : {}) }).format(new Date(selectedEvent.endAt))}`}
          </time>
        )}
        {selectedEvent?.timeZone && <small>Saved timezone: {selectedEvent.timeZone}</small>}
        <button className="button secondary" type="button" onClick={() => setSelectedEvent(null)}>Close</button>
      </div>
    </Modal>
  </section>;
}

function SelectedDayDetails({
  date,
  isToday,
  result,
  onOpenPersonalEvent,
}: {
  date: string;
  isToday: boolean;
  result: CalendarRangeResult | null;
  onOpenPersonalEvent(event: CalendarEventMetadata & { title: string; description: string }): void;
}) {
  const formattedDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(undefined, {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date(`${date}T12:00:00`));
    } catch {
      return date;
    }
  }, [date]);

  const tasks = useMemo(() => {
    if (!result) return [];
    return result.entries.filter((entry): entry is TaskCalendarEntry =>
      entry.sourceType === 'task' && entry.startDate <= date && entry.endDate >= date
    );
  }, [result, date]);

  const habits = useMemo(() => {
    if (!result) return [];
    return result.habitDays.filter((entry) => entry.startDate === date);
  }, [result, date]);

  const personalEvents = useMemo(() => {
    if (!result) return [];
    return result.entries.filter((entry): entry is PersonalEventCalendarEntry =>
      entry.sourceType === 'personalEvent' && entry.startDate <= date && entry.endDate >= date
    );
  }, [result, date]);

  const hasItems = tasks.length > 0 || habits.length > 0 || personalEvents.length > 0;

  return (
    <section className="calendar-selected-day panel" aria-label={`Details for ${formattedDate}`}>
      <div className="panel-heading">
        <div>
          <div className="calendar-day-heading-row">
            <h2>{formattedDate}</h2>
            {isToday && <span className="count-pill">Today</span>}
          </div>
          <p>Projected tasks, habits and events for this date.</p>
        </div>
      </div>
      {!hasItems ? (
        <p className="calendar-day-empty">No tasks, habits, or events scheduled for this date.</p>
      ) : (
        <div className="calendar-day-grid">
          {tasks.length > 0 && (
            <div className="calendar-day-section">
              <h3>Tasks ({tasks.length})</h3>
              <ul className="calendar-day-items">
                {tasks.map((task) => (
                  <li key={task.id}>
                    <Link
                      to={`/plan/task/${encodeURIComponent(task.sourceId)}`}
                      className="calendar-day-item"
                    >
                      <span className="calendar-day-item-main">
                        <span className={`priority-dot ${task.priority}`} aria-hidden="true" />
                        <span className="calendar-day-item-title">{task.title}</span>
                      </span>
                      <span className={`calendar-day-item-badge ${task.status === 'done' ? 'done' : ''}`}>
                        {statusLabel[task.status] ?? task.status}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {habits.length > 0 && (
            <div className="calendar-day-section">
              <h3>Habits ({habits.length})</h3>
              <ul className="calendar-day-items">
                {habits.map((habit) => (
                  <li key={habit.id}>
                    <Link
                      to="/habits"
                      className="calendar-day-item"
                    >
                      <span className="calendar-day-item-main">
                        <span className="calendar-habit-dot" aria-hidden="true" />
                        <span className="calendar-day-item-title">{habit.title}</span>
                      </span>
                      <span className={`calendar-day-item-badge ${habit.checkedIn ? 'done' : ''}`}>
                        {habit.checkedIn ? 'Checked in' : (statusLabel[habit.status] ?? habit.status)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {personalEvents.length > 0 && (
            <div className="calendar-day-section">
              <h3>Events ({personalEvents.length})</h3>
              <ul className="calendar-day-items">
                {personalEvents.map((event) => (
                  <li key={event.id}>
                    <button
                      type="button"
                      className="calendar-day-item"
                      onClick={() => onOpenPersonalEvent({
                        ...event,
                        title: event.title,
                        description: event.description ?? '',
                      })}
                    >
                      <span className="calendar-day-item-title">{event.title}</span>
                      <span className="calendar-day-item-badge event">
                        {event.allDay ? 'All day' : (event.startAt ? new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(new Date(event.startAt)) : 'Event')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
