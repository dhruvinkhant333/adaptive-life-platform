import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import {
  PersonalEventInputSchema, PersonalEventSchema, PersonalEventUpdateSchema, type PersonalEventInput,
} from '../data/schemas';
import { personalEventOccurrences } from '../utils/personalEvents';

let sequence = 0;
const fresh = () => createRepositories(new AppDB(`personal-events-${++sequence}-${Math.random()}`));

type AllDayInput = Extract<PersonalEventInput, { type: 'allDay' }>;
type TimedInput = Extract<PersonalEventInput, { type: 'timed' }>;
const allDayEvent = (overrides: Partial<AllDayInput> = {}): AllDayInput => ({
  type: 'allDay',
  title: 'Family celebration',
  category: 'celebration',
  startDate: '2026-11-08',
  endDate: '2026-11-09',
  ...overrides,
});

const timedEvent = (overrides: Partial<TimedInput> = {}): TimedInput => ({
  type: 'timed',
  title: 'Appointment',
  category: 'appointment',
  startDate: '2026-03-08',
  endDate: '2026-03-08',
  startTime: '09:00',
  endTime: '10:00',
  timeZone: 'America/New_York',
  startAt: '2026-03-08T13:00:00.000Z',
  endAt: '2026-03-08T14:00:00.000Z',
  ...overrides,
});

describe('personal event validation', () => {
  it('accepts inclusive all-day and multi-day date ranges', () => {
    expect(PersonalEventSchema.safeParse({
      ...allDayEvent(), id: 'event-1', createdAt: 1, updatedAt: 1,
    }).success).toBe(true);
    expect(PersonalEventSchema.safeParse({
      ...allDayEvent({ startDate: '2026-11-10', endDate: '2026-11-09' }),
      id: 'event-2', createdAt: 1, updatedAt: 1,
    }).success).toBe(false);
    expect(PersonalEventSchema.safeParse({
      ...allDayEvent({ startDate: '2026-02-30' }), id: 'event-3', createdAt: 1, updatedAt: 1,
    }).success).toBe(false);
  });

  it('validates timed instants against local dates, times and IANA zone', () => {
    expect(PersonalEventSchema.safeParse({
      ...timedEvent(), id: 'timed-1', createdAt: 1, updatedAt: 1,
    }).success).toBe(true);
    expect(PersonalEventSchema.safeParse({
      ...timedEvent({
        endDate: '2026-03-09', endTime: '10:00', endAt: '2026-03-09T14:00:00.000Z',
      }),
      id: 'timed-multi-day', createdAt: 1, updatedAt: 1,
    }).success).toBe(true);
    for (const invalid of [
      timedEvent({ timeZone: 'Mars/Olympus' }),
      timedEvent({ endAt: '2026-03-08T12:30:00.000Z' }),
      timedEvent({ startDate: '2026-03-09' }),
      timedEvent({ startTime: '25:00' }),
      timedEvent({ startAt: '2026-03-08T12:00:00.000Z', endAt: '2026-03-08T11:00:00.000Z' }),
    ]) {
      expect(PersonalEventSchema.safeParse({ ...invalid, id: 'bad-time', createdAt: 1, updatedAt: 1 }).success).toBe(false);
    }
  });

  it('validates recurrence dates, birthday categories and reminder offsets', () => {
    const base = {
      ...allDayEvent({
        title: 'Birthday',
        category: 'birthday',
        startDate: '2000-02-29',
        endDate: '2000-03-01',
        recurrence: { type: 'yearly', month: 2, day: 29 },
        reminderOffsets: [10, 1440],
      }),
      id: 'leap-birthday', createdAt: 1, updatedAt: 1,
    };
    expect(PersonalEventSchema.safeParse(base).success).toBe(true);
    expect(PersonalEventSchema.safeParse({
      ...base, recurrence: { type: 'yearly', month: 2, day: 30 },
    }).success).toBe(false);
    expect(PersonalEventSchema.safeParse({
      ...base, category: 'personal',
    }).success).toBe(false);
    expect(PersonalEventSchema.safeParse({
      ...base, reminderOffsets: [0],
    }).success).toBe(false);
    expect(PersonalEventSchema.safeParse({
      ...base, reminderOffsets: [60, 60],
    }).success).toBe(false);
    expect(PersonalEventSchema.safeParse({
      ...base, category: 'anniversary',
    }).success).toBe(true);
  });

  it('rejects yearly recurrence on timed event input and persisted records', async () => {
    const recurrence = { type: 'yearly' as const, month: 3, day: 8 };
    const timedWithRecurrence = { ...timedEvent(), recurrence };
    expect(PersonalEventInputSchema.safeParse(timedWithRecurrence).success).toBe(false);
    expect(PersonalEventSchema.safeParse({
      ...timedWithRecurrence, id: 'timed-recurring', createdAt: 1, updatedAt: 1,
    }).success).toBe(false);
    expect(PersonalEventUpdateSchema.safeParse({ type: 'timed', recurrence }).success).toBe(false);
    expect(PersonalEventUpdateSchema.safeParse({ recurrence }).success).toBe(false);
    expect(PersonalEventUpdateSchema.safeParse({ type: 'allDay', recurrence }).success).toBe(true);

    const repos = fresh();
    await expect(repos.personalEvents.create(timedWithRecurrence as unknown as PersonalEventInput)).rejects.toThrow();
    const timed = await repos.personalEvents.create(timedEvent());
    await expect(repos.personalEvents.update(timed.id, { recurrence })).rejects.toThrow();
    expect(await repos.personalEvents.get(timed.id)).toEqual(timed);
  });
});

describe('yearly personal event occurrences', () => {
  it('generates inclusive yearly occurrences and handles February 29 on February 28 in non-leap years', () => {
    const event = PersonalEventSchema.parse({
      ...allDayEvent({
        title: 'Leap birthday',
        category: 'birthday',
        startDate: '2000-02-29',
        endDate: '2000-03-01',
        recurrence: { type: 'yearly', month: 2, day: 29 },
      }),
      id: 'leap-birthday', createdAt: 1, updatedAt: 1,
    });
    expect(personalEventOccurrences(event, '2025-02-28', '2028-03-01').map(({ startDate, endDate }) => [startDate, endDate]))
      .toEqual([
        ['2025-02-28', '2025-03-01'],
        ['2026-02-28', '2026-03-01'],
        ['2027-02-28', '2027-03-01'],
        ['2028-02-29', '2028-03-01'],
      ]);
    expect(personalEventOccurrences(event, '2026-03-02', '2027-02-27')).toEqual([]);
  });

  it('keeps a single source event while matching date ranges that overlap an occurrence', () => {
    const event = PersonalEventSchema.parse({
      ...allDayEvent({
        title: 'Annual anniversary',
        category: 'anniversary',
        startDate: '2020-06-10',
        endDate: '2020-06-12',
        recurrence: { type: 'yearly', month: 6, day: 10 },
      }),
      id: 'annual-event', createdAt: 1, updatedAt: 1,
    });
    expect(personalEventOccurrences(event, '2026-06-11', '2026-06-11')).toMatchObject([
      { eventId: event.id, startDate: '2026-06-10', endDate: '2026-06-12' },
    ]);
  });

  it('continues supporting yearly all-day anniversaries', () => {
    const event = PersonalEventSchema.parse({
      ...allDayEvent({
        title: 'Anniversary',
        category: 'anniversary',
        startDate: '2020-06-10',
        endDate: '2020-06-10',
        recurrence: { type: 'yearly', month: 6, day: 10 },
      }),
      id: 'anniversary', createdAt: 1, updatedAt: 1,
    });
    expect(personalEventOccurrences(event, '2027-06-10', '2027-06-10')).toMatchObject([
      { startDate: '2027-06-10', endDate: '2027-06-10' },
    ]);
  });
});

describe('personal event repository', () => {
  it('creates, gets, lists, updates and deletes validated event records', async () => {
    const repos = fresh();
    const created = await repos.personalEvents.create(allDayEvent());
    expect(await repos.personalEvents.get(created.id)).toEqual(created);
    expect(await repos.personalEvents.update(created.id, { title: 'Updated celebration' }))
      .toMatchObject({ title: 'Updated celebration', createdAt: created.createdAt });
    expect(await repos.personalEvents.list()).toHaveLength(1);
    await expect(repos.personalEvents.create(allDayEvent({ title: ' ' }))).rejects.toThrow();
    await expect(repos.personalEvents.update(created.id, { endDate: '2026-11-07' })).rejects.toThrow();
    await repos.personalEvents.delete(created.id);
    expect(await repos.personalEvents.get(created.id)).toBeUndefined();
  });

  it('queries inclusive date ranges, multi-day overlaps and yearly recurrences', async () => {
    const repos = fresh();
    const multiDay = await repos.personalEvents.create(allDayEvent());
    const timed = await repos.personalEvents.create(timedEvent());
    const recurring = await repos.personalEvents.create(allDayEvent({
      title: 'Annual birthday', category: 'birthday', startDate: '2000-11-09', endDate: '2000-11-09',
      recurrence: { type: 'yearly', month: 11, day: 9 },
    }));
    expect(await repos.personalEvents.listWithin('2026-11-09', '2026-11-09'))
      .toEqual(expect.arrayContaining([multiDay, recurring]));
    expect(await repos.personalEvents.listWithin('2026-03-08', '2026-03-08')).toEqual([timed]);
    await expect(repos.personalEvents.listWithin('2026-11-10', '2026-11-09')).rejects.toThrow();
  });
});

describe('Dexie v6 to v7 migration', () => {
  it('adds an empty personal event store and preserves all previous records', async () => {
    const name = `personal-events-v6-${Math.random()}`;
    const old = new Dexie(name);
    old.version(6).stores({
      tasks: 'id, status, dueDate, category, createdAt, projectId, startDate, planningStatus, [planningStatus+status], [projectId+status], [projectId+dueDate]',
      habits: 'id, archived, updatedAt',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt, linkedTaskId',
      preferences: 'id',
      layouts: 'id, presetKey',
      projects: 'id, status, name, createdAt, updatedAt, archivedAt',
      habitSchedules: 'id, habitId, effectiveFrom, effectiveTo, [habitId+effectiveFrom]',
      routines: 'id, archived, orderingMode, createdAt, updatedAt',
      routineItems: 'id, routineId, habitId, position, [routineId+position], &[routineId+habitId]',
    });
    const legacy = {
      tasks: { id: 't', status: 'open', dueDate: null, category: 'personal', createdAt: 1, projectId: null, startDate: null, planningStatus: 'inbox' },
      habits: { id: 'h', archived: false, updatedAt: 1 },
      habitLogs: { id: 'log', habitId: 'h', date: '2026-11-06' },
      focusSessions: { id: 'f', status: 'completed', startedAt: 1, linkedTaskId: null },
      preferences: { id: 'prefs', theme: 'dark' },
      layouts: { id: 'layout', presetKey: 'balanced' },
      projects: { id: 'p', status: 'active', name: 'Project', createdAt: 1, updatedAt: 1, archivedAt: null },
      habitSchedules: { id: 's', habitId: 'h', effectiveFrom: '2026-11-06', effectiveTo: null },
      routines: { id: 'r', archived: false, orderingMode: 'flexible', createdAt: 1, updatedAt: 1 },
      routineItems: { id: 'ri', routineId: 'r', habitId: 'h', position: 0 },
    };
    for (const [table, row] of Object.entries(legacy)) await old.table(table).put(row);
    old.close();

    const upgraded = new AppDB(name);
    await upgraded.open();
    for (const [table, row] of Object.entries(legacy)) {
      const expected = table === 'focusSessions'
        ? { ...row, topicId: null, studyBlockId: null }
        : table === 'tasks'
        ? { ...row, subjectId: null, topicId: null, assessmentId: null }
        : row;
      expect(await upgraded.table(table).get(row.id)).toEqual(expected);
    }
    expect(await upgraded.personalEvents.count()).toBe(0);
    upgraded.close();
  });
});

describe('personal event backup v7', () => {
  it('exports and transactionally imports all-day and timed events', async () => {
    const source = fresh();
    const day = await source.personalEvents.create(allDayEvent());
    const timed = await source.personalEvents.create(timedEvent());
    const backup = await source.backup.exportData();
    expect(backup.version).toBe(11);
    expect(backup.data.personalEvents).toEqual(expect.arrayContaining([day, timed]));

    const target = fresh();
    const report = await target.backup.importData(backup);
    expect(report.added.personalEvents).toBe(2);
    expect(await target.personalEvents.list()).toEqual(await source.personalEvents.list());
  });

  it('imports v6 backups with an empty event collection', async () => {
    const source = fresh();
    const event = await source.personalEvents.create(allDayEvent());
    const current = await source.backup.exportData();
    const { personalEvents: _personalEvents, ...v6Data } = current.data;
    const v6 = { ...current, version: 6 as const, data: v6Data };
    const target = fresh();
    const report = await target.backup.importData(v6);
    expect(report.added.personalEvents).toBe(0);
    expect(await target.personalEvents.list()).toEqual([]);
    expect(await source.personalEvents.get(event.id)).toEqual(event);
  });

  it('rolls back event and preceding records when an event write fails', async () => {
    const source = fresh();
    await source.tasks.create({ title: 'Atomic import task' });
    await source.personalEvents.create(allDayEvent());
    const backup = await source.backup.exportData();
    const db = new AppDB(`personal-events-rollback-${Math.random()}`);
    const target = createRepositories(db);
    db.personalEvents.hook('creating', () => { throw new Error('Injected event write failure'); });
    await expect(target.backup.importData(backup)).rejects.toThrow('Injected event write failure');
    expect(await db.tasks.count()).toBe(0);
    expect(await db.personalEvents.count()).toBe(0);
    db.close();
  });
});
