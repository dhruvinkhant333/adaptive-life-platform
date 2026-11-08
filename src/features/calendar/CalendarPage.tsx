import { useEffect, useMemo, useRef, useState } from 'react';
import FullCalendar, { type CalendarRef, type DatesSetInfo, type EventClickInfo, type EventDisplayInfo, type MountInfo } from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import listPlugin from '@fullcalendar/react/list';
import 'temporal-polyfill/global';
import '@fullcalendar/react/skeleton.css';
import { CalendarDays, CheckSquare, CircleUserRound, Filter, List, RotateCcw } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Modal } from '../../components/dialogs/Modal';
import type { AppData } from '../../app/types';
import { DateKeySchema } from '../../data/schemas';
import { addDays, toDateKey } from '../../utils/dates';
import { calendarEntriesToEvents, statusLabel, type CalendarEventMetadata } from './adapter';
import type { CalendarCategory } from './types';

const CATEGORIES: { id: CalendarCategory; label: string; icon: typeof CheckSquare }[] = [
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'habits', label: 'Habits', icon: RotateCcw },
  { id: 'personalEvents', label: 'Personal events', icon: CircleUserRound },
];

const validDate = (value: string | null, fallback: string) => value && DateKeySchema.safeParse(value).success ? value : fallback;
const dateKeyFromLocalDate = (date: Date) => toDateKey(date);

const renderCalendarEvent = (arg: EventDisplayInfo) => {
  const props = arg.event.extendedProps as CalendarEventMetadata & { displayTitle?: string };
  if (props.sourceType === 'habit' || props.sourceType === 'weeklyHabitSummary') {
    if (props.sourceType === 'weeklyHabitSummary') {
      return <div className="calendar-event-content calendar-event-content-habit"><span className="calendar-event-marker" aria-hidden="true">•</span><span className="calendar-event-title">{arg.event.title}</span><span className="calendar-event-meta">{props.weeklyCompleted ?? 0}/{props.weeklyTarget ?? 0} check-ins</span></div>;
    }
    const names = props.habitNames ?? [arg.event.title];
    const countLabel = (props.habitCount ?? 1) > 1 ? `${props.habitCount} habits` : 'Habit';
    const agendaLabel = (props.habitCount ?? 1) > 1 ? countLabel : names[0];
    const statuses = props.habitStatuses?.join(', ') ?? 'Scheduled';
    return <div className="calendar-event-content calendar-event-content-habit"><span className="calendar-event-marker" aria-hidden="true">•</span><span className="calendar-event-title calendar-event-month-title">{countLabel}</span><span className="calendar-event-title calendar-event-agenda-title">{agendaLabel}</span><span className="calendar-event-meta">{statuses}</span></div>;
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
  const preserveDateRef = useRef<string | null>(null);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const today = toDateKey();
  const initialDate = validDate(searchParams.get('date'), today);
  const [view, setView] = useState<'month' | 'agenda'>(() => searchParams.get('view') === 'agenda'
    ? 'agenda'
    : searchParams.get('view') === 'month'
      ? 'month'
      : window.matchMedia('(max-width: 640px)').matches ? 'agenda' : 'month');
  const [title, setTitle] = useState('Calendar');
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

  const updateUrl = (nextView: 'month' | 'agenda', date: string, nextCategories = categories, replace = true) => {
    const next = new URLSearchParams(searchParams);
    next.set('date', date);
    next.set('view', nextView);
    if (nextCategories.length === CATEGORIES.length) next.delete('categories');
    else next.set('categories', nextCategories.join(','));
    setSearchParams(next, { replace });
  };
  const onDatesSet = (info: DatesSetInfo) => {
    const nextView = info.view.type === 'listMonth' ? 'agenda' : 'month';
    const nextDate = preserveDateRef.current ?? dateKeyFromLocalDate(info.view.currentStart);
    preserveDateRef.current = null;
    setView(nextView);
    setTitle(info.view.title);
    setRange({ from: info.startStr.slice(0, 10), to: addDays(info.endStr.slice(0, 10), -1) });
    updateUrl(nextView, nextDate);
  };
  const changeView = (nextView: 'month' | 'agenda') => {
    setView(nextView);
    preserveDateRef.current = validDate(searchParams.get('date'), initialDate);
    calendarRef.current?.getApi().changeView(nextView === 'month' ? 'dayGridMonth' : 'listMonth');
    updateUrl(nextView, validDate(searchParams.get('date'), initialDate));
  };
  const goToday = () => {
    preserveDateRef.current = today;
    calendarRef.current?.getApi().today();
  };
  const setCategory = (category: CalendarCategory, checked: boolean) => {
    const next = checked ? [...new Set([...categories, category])] : categories.filter((item) => item !== category);
    pendingCategoriesRef.current = next.join(',');
    setCategories(next);
    updateUrl(view, validDate(searchParams.get('date'), initialDate), next, false);
  };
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

  return <section className="page calendar-page" aria-labelledby="calendar-title">
    <div className="page-heading"><div><p className="eyebrow">PLAN & ORGANIZE</p><h1 id="calendar-title">Calendar</h1><p className="subheading">A read-only view of your tasks, habits and personal events.</p></div></div>
    <nav className="planning-tabs" aria-label="Planning views"><Link to="/plan">All tasks</Link><Link to="/plan/upcoming">Upcoming</Link><Link to="/plan/projects">Projects</Link><Link className="active" to="/plan/calendar" aria-current="page">Calendar</Link></nav>
    <div className="calendar-controls panel" aria-label="Calendar controls">
      <div className="calendar-nav"><button className="button secondary" type="button" onClick={() => calendarRef.current?.getApi().prev()}>Previous</button><button className="button secondary" type="button" onClick={goToday}>Today</button><button className="button secondary" type="button" onClick={() => calendarRef.current?.getApi().next()}>Next</button><strong aria-live="polite">{title}</strong></div>
      <div className="calendar-view-switch" role="group" aria-label="Calendar view"><button className={`button ${view === 'month' ? 'primary' : 'secondary'}`} type="button" aria-pressed={view === 'month'} onClick={() => changeView('month')}><CalendarDays size={15} /> Month</button><button className={`button ${view === 'agenda' ? 'primary' : 'secondary'}`} type="button" aria-pressed={view === 'agenda'} onClick={() => changeView('agenda')}><List size={15} /> Agenda</button></div>
    </div>
    <fieldset className="calendar-filters panel"><legend><Filter size={14} /> Show</legend>{CATEGORIES.map(({ id, label }) => <label key={id}><input type="checkbox" checked={categories.includes(id)} onChange={(event) => setCategory(id, event.target.checked)} />{label}</label>)}</fieldset>
    {error && <div className="error-banner" role="alert">{error}</div>}
    {loading && <div className="calendar-loading" role="status">Loading calendar…</div>}
    <div className={`calendar-surface panel ${loading ? 'is-loading' : ''}`} aria-busy={loading}><FullCalendar ref={calendarRef} plugins={[dayGridPlugin, listPlugin]} initialView={view === 'month' ? 'dayGridMonth' : 'listMonth'} initialDate={initialDate} headerToolbar={false} firstDay={1} events={events} eventInteractive datesSet={onDatesSet} eventClick={openEvent} eventContent={renderCalendarEvent} eventDidMount={mountCalendarEvent} dayCellDidMount={(arg) => { const month = arg.view.currentStart; if (arg.isOther || arg.date.getFullYear() !== month.getFullYear() || arg.date.getMonth() !== month.getMonth()) arg.el.classList.add('calendar-day-other'); }} fixedWeekCount={false} dayMaxEvents={3} height="auto" noEventsContent={view === 'agenda' ? <div className="calendar-agenda-empty" data-testid="calendar-agenda-empty"><CalendarDays size={18} /><span>{noEventsMessage || 'No records in this range.'}</span></div> : undefined} /></div>
    <Modal title={selectedEvent?.title ?? 'Personal event'} open={selectedEvent !== null} onClose={() => setSelectedEvent(null)}><div className="calendar-event-detail"><p>{selectedEvent?.description || 'Read-only personal event.'}</p>{selectedEvent?.startAt && <time dateTime={selectedEvent.startAt}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', ...(selectedEvent.timeZone ? { timeZone: selectedEvent.timeZone } : {}) }).format(new Date(selectedEvent.startAt))}{selectedEvent.endAt && ` – ${new Intl.DateTimeFormat(undefined, { timeStyle: 'short', ...(selectedEvent.timeZone ? { timeZone: selectedEvent.timeZone } : {}) }).format(new Date(selectedEvent.endAt))}`}</time>}{selectedEvent?.timeZone && <small>Saved timezone: {selectedEvent.timeZone}</small>}<button className="button secondary" type="button" onClick={() => setSelectedEvent(null)}>Close</button></div></Modal>
  </section>;
}
