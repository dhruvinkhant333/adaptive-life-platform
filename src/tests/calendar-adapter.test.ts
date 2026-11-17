import { describe, expect, it } from 'vitest';
import { calendarEntriesToEvents } from '../features/calendar/adapter';
import type { CalendarRangeResult } from '../features/calendar';

const result = (overrides: Partial<CalendarRangeResult>): CalendarRangeResult => ({
  range: { from: '2026-12-28', to: '2027-01-05' },
  categories: ['tasks', 'habits', 'personalEvents'],
  entries: [],
  habitDays: [],
  weeklyHabitSummaries: [],
  ...overrides,
});

describe('calendar FullCalendar adapter', () => {
  it('converts inclusive all-day ends exactly once across month and year boundaries', () => {
    const [event] = calendarEntriesToEvents(result({ entries: [{
      id: 'task:one', sourceType: 'task', sourceId: 'one', title: 'Year boundary', category: 'tasks',
      startDate: '2026-12-31', endDate: '2027-01-01', allDay: true, sourceCategory: 'work', status: 'open', planningStatus: 'planned', priority: 'high',
    }] }));
    expect(event).toMatchObject({
      id: 'task:one',
      start: '2026-12-31',
      end: '2027-01-02',
      allDay: true,
      title: 'Year boundary · Open',
    });
  });

  it('preserves single-day spans, source metadata and timed instants', () => {
    const events = calendarEntriesToEvents(result({ entries: [
      { id: 'habit:h:2026-12-28', sourceType: 'habit', sourceId: 'h', title: 'Read', category: 'habits', startDate: '2026-12-28', endDate: '2026-12-28', allDay: true, sourceCategory: 'daily', status: 'scheduled-today', scheduleType: 'daily', archived: false, isFuture: false, checkedIn: false },
      { id: 'personal-event:p', sourceType: 'personalEvent', sourceId: 'p', title: 'Appointment', category: 'personalEvents', startDate: '2026-12-30', endDate: '2026-12-30', allDay: false, startAt: '2026-12-30T13:00:00.000Z', endAt: '2026-12-30T14:00:00.000Z', timeZone: 'America/New_York', sourceCategory: 'appointment', eventCategory: 'appointment' },
    ] }));
    expect(events[0]).toMatchObject({ start: '2026-12-28', end: '2026-12-29', allDay: true });
    expect(events[1]).toMatchObject({ start: '2026-12-30T13:00:00.000Z', end: '2026-12-30T14:00:00.000Z', allDay: false });
    expect(events[1].extendedProps).toMatchObject({ timeZone: 'America/New_York', sourceId: 'p' });
  });

  it('filters weekly-target day appointments and emits one compact weekly summary', () => {
    const events = calendarEntriesToEvents(result({ entries: [{
      id: 'habit:flex:2026-12-29', sourceType: 'habit', sourceId: 'flex', title: 'Exercise', category: 'habits', startDate: '2026-12-29', endDate: '2026-12-29', allDay: true, sourceCategory: 'weeklyTarget', status: 'flexible-weekly-target', scheduleType: 'weeklyTarget', archived: false, isFuture: false, checkedIn: false,
    }], weeklyHabitSummaries: [{ habitId: 'flex', habitName: 'Exercise', weekStart: '2026-12-28', weekEnd: '2027-01-03', target: 3, completed: 1, remaining: 2, achieved: false }] }));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ id: 'habit-summary:flex:2026-12-28', start: '2026-12-28', end: '2026-12-29' });
    expect(events[0].extendedProps).toMatchObject({ startDate: '2026-12-28', endDate: '2027-01-03', weeklyCompleted: 1, weeklyTarget: 3 });
  });

  it('keeps weekly targets out of fixed-habit groups and emits one event per week', () => {
    const daily = {
      id: 'habit:daily:2026-12-29', sourceType: 'habit' as const, sourceId: 'daily', title: 'Read', category: 'habits' as const,
      startDate: '2026-12-29', endDate: '2026-12-29', allDay: true, sourceCategory: 'daily' as const,
      status: 'future-scheduled' as const, scheduleType: 'daily' as const, archived: false, isFuture: true, checkedIn: false,
    };
    const weeklyDay = {
      id: 'habit:flex:2026-12-29', sourceType: 'habit' as const, sourceId: 'flex', title: 'Exercise', category: 'habits' as const,
      startDate: '2026-12-29', endDate: '2026-12-29', allDay: true, sourceCategory: 'weeklyTarget' as const,
      status: 'flexible-weekly-target' as const, scheduleType: 'weeklyTarget' as const, archived: false, isFuture: true, checkedIn: false,
    };
    const events = calendarEntriesToEvents(result({
      entries: [daily, weeklyDay],
      weeklyHabitSummaries: [
        { habitId: 'flex', habitName: 'Exercise', weekStart: '2026-12-28', weekEnd: '2027-01-03', target: 3, completed: 0, remaining: 3, achieved: false },
        { habitId: 'flex', habitName: 'Exercise', weekStart: '2027-01-04', weekEnd: '2027-01-10', target: 3, completed: 1, remaining: 2, achieved: false },
      ],
    }));
    expect(events.filter((event) => String(event.id).startsWith('habit-day:'))).toHaveLength(1);
    expect(events.filter((event) => String(event.id).startsWith('habit-summary:flex:'))).toHaveLength(2);
    expect(events.filter((event) => String(event.id).startsWith('habit-summary:flex:'))).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'habit-summary:flex:2026-12-28', start: '2026-12-28', end: '2026-12-29' }),
      expect.objectContaining({ id: 'habit-summary:flex:2027-01-04', start: '2027-01-04', end: '2027-01-05' }),
    ]));
    expect(events.find((event) => event.id === 'habit-day:2026-12-29')?.title).toBe('Read · Scheduled');
  });

  it('groups same-day scheduled habits without changing their projected dates or states', () => {
    const habit = (id: string, title: string, status: 'scheduled-today' | 'completed-scheduled') => ({
      id: `habit:${id}:2026-12-29`, sourceType: 'habit' as const, sourceId: id, title, category: 'habits' as const,
      startDate: '2026-12-29', endDate: '2026-12-29', allDay: true, sourceCategory: 'daily' as const,
      status, scheduleType: 'daily' as const, archived: false, isFuture: false, checkedIn: status === 'completed-scheduled',
    });
    const events = calendarEntriesToEvents(result({ entries: [habit('one', 'Read', 'completed-scheduled'), habit('two', 'Stretch', 'scheduled-today')] }));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ id: 'habit-day:2026-12-29', start: '2026-12-29', end: '2026-12-30', allDay: true, title: '2 habits · Completed, Scheduled today' });
    expect(events[0].extendedProps).toMatchObject({ habitCount: 2, habitIds: ['one', 'two'], habitNames: ['Read', 'Stretch'], habitStatuses: ['Completed', 'Scheduled today'] });
  });

  it('preserves a null habit source category in event metadata', () => {
    const events = calendarEntriesToEvents(result({ entries: [{
      id: 'habit:one:2026-12-29', sourceType: 'habit', sourceId: 'one', title: 'Read', category: 'habits',
      startDate: '2026-12-29', endDate: '2026-12-29', allDay: true, sourceCategory: null,
      status: 'scheduled-today', scheduleType: null, archived: false, isFuture: false, checkedIn: false,
    }] }));
    expect(events[0].extendedProps).toMatchObject({ sourceCategory: null });
  });

  it('retains task and personal event entries beside aggregated same-day habits', () => {
    const date = '2026-12-29';
    const habit = (id: string) => ({
      id: `habit:${id}:${date}`, sourceType: 'habit' as const, sourceId: id, title: id, category: 'habits' as const,
      startDate: date, endDate: date, allDay: true, sourceCategory: 'daily' as const, status: 'scheduled-today' as const,
      scheduleType: 'daily' as const, archived: false, isFuture: false, checkedIn: false,
    });
    const task = { id: 'task:t', sourceType: 'task' as const, sourceId: 't', title: 'Task', category: 'tasks' as const, startDate: date, endDate: date, allDay: true, sourceCategory: 'personal' as const, status: 'open' as const, planningStatus: 'planned' as const, priority: 'medium' as const };
    const event = { id: 'personal-event:e', sourceType: 'personalEvent' as const, sourceId: 'e', title: 'Appointment', category: 'personalEvents' as const, startDate: date, endDate: date, allDay: true, sourceCategory: 'appointment' as const, eventCategory: 'appointment' as const };
    const events = calendarEntriesToEvents(result({ entries: [habit('read'), habit('walk'), task, event] }));
    expect(events).toHaveLength(3);
    expect(events.map(({ id }) => id)).toEqual(['habit-day:2026-12-29', 'personal-event:e', 'task:t']);
    expect(events[0].extendedProps).toMatchObject({ habitCount: 2, habitIds: ['read', 'walk'] });
    expect(events.map(({ extendedProps }) => extendedProps?.sourceType)).toEqual(['habit', 'personalEvent', 'task']);
  });
});
