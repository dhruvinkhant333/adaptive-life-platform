import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import { HabitScheduleRuleSchema, HabitScheduleSchema, HabitUpdateSchema, RoutineItemSchema } from '../data/schemas';
import { addDays, toDateKey } from '../utils/dates';
import {
  createHabitSchedule, effectiveHabitSchedule, habitScheduleAppliesOnDate, legacyHabitSchedule,
  validateHabitScheduleHistory,
} from '../utils/habitSchedules';
import { habitScheduleSummary, weeklyProgress } from '../utils/habits';

let sequence = 0;
const fresh = () => createRepositories(new AppDB(`habit-foundation-${++sequence}-${Math.random()}`));

describe('habit schedule schemas and selectors', () => {
  it('validates daily, ISO weekday, and weekly-target schedules', () => {
    expect(HabitScheduleRuleSchema.parse({ type: 'daily' })).toEqual({ type: 'daily' });
    expect(HabitScheduleRuleSchema.parse({ type: 'selectedWeekdays', weekdays: [1, 3, 7] }))
      .toEqual({ type: 'selectedWeekdays', weekdays: [1, 3, 7] });
    expect(HabitScheduleRuleSchema.parse({ type: 'weeklyTarget', weeklyTarget: 4 }))
      .toEqual({ type: 'weeklyTarget', weeklyTarget: 4 });
    expect(HabitScheduleRuleSchema.safeParse({ type: 'selectedWeekdays', weekdays: [] }).success).toBe(false);
    expect(HabitScheduleRuleSchema.safeParse({ type: 'selectedWeekdays', weekdays: [1, 1] }).success).toBe(false);
    expect(HabitScheduleRuleSchema.safeParse({ type: 'selectedWeekdays', weekdays: [0] }).success).toBe(false);
    expect(HabitScheduleRuleSchema.safeParse({ type: 'selectedWeekdays', weekdays: [8] }).success).toBe(false);
    expect(HabitScheduleRuleSchema.safeParse({ type: 'weeklyTarget', weeklyTarget: 0 }).success).toBe(false);
    expect(HabitScheduleRuleSchema.safeParse({ type: 'weeklyTarget', weeklyTarget: 8 }).success).toBe(false);
  });

  it('uses inclusive date boundaries and rejects overlapping schedule periods', () => {
    const first = createHabitSchedule('habit', { type: 'daily' }, '2026-11-02', {
      id: 'first', effectiveTo: '2026-11-05', createdAt: 1,
    });
    const second = createHabitSchedule('habit', { type: 'selectedWeekdays', weekdays: [1, 3, 5] }, '2026-11-06', {
      id: 'second', createdAt: 2,
    });
    expect(HabitScheduleSchema.safeParse({ ...first, effectiveTo: '2026-11-01' }).success).toBe(false);
    expect(effectiveHabitSchedule([second, first], '2026-11-05')).toEqual(first);
    expect(effectiveHabitSchedule([first, second], '2026-11-06')).toEqual(second);
    expect(effectiveHabitSchedule([first, second], '2026-11-01')).toBeUndefined();
    expect(() => validateHabitScheduleHistory([
      first, { ...second, effectiveFrom: '2026-11-05' },
    ])).toThrow(/overlap/);
    expect(() => validateHabitScheduleHistory([
      first, { ...second, id: 'other-habit', habitId: 'other' },
    ])).toThrow(/one habit/);
  });

  it('matches selected weekdays using Monday 1 through Sunday 7', () => {
    const schedule = createHabitSchedule('habit', { type: 'selectedWeekdays', weekdays: [1, 7] }, '2026-11-01');
    expect(habitScheduleAppliesOnDate(schedule, '2026-11-02')).toBe(true);
    expect(habitScheduleAppliesOnDate(schedule, '2026-11-08')).toBe(true);
    expect(habitScheduleAppliesOnDate(schedule, '2026-11-03')).toBe(false);
    expect(habitScheduleAppliesOnDate({ ...schedule, effectiveTo: '2026-11-02' }, '2026-11-08')).toBe(false);
  });
});

describe('schedule-aware weekly habit progress', () => {
  it('counts daily and selected-weekday completion only on scheduled days across a midweek change', async () => {
    const repos = fresh();
    const habit = await repos.habits.create({ name: 'Weekday routine' });
    const schedules = [
      createHabitSchedule(habit.id, { type: 'daily' }, '2026-11-02', {
        id: 'daily-period', effectiveTo: '2026-11-04',
      }),
      createHabitSchedule(habit.id, { type: 'selectedWeekdays', weekdays: [4, 6] }, '2026-11-05', {
        id: 'selected-period',
      }),
    ];
    const logs = ['2026-11-02', '2026-11-03', '2026-11-05', '2026-11-06']
      .map((date, index) => ({ id: `${habit.id}:${date}`, habitId: habit.id, date, createdAt: index }));

    expect(weeklyProgress(habit, logs, '2026-11-02', schedules, '2026-11-06'))
      .toMatchObject({ done: 3, target: 4, scheduled: 4 });
    expect(habitScheduleSummary(schedules[1])).toBe('Thursday, Saturday');
  });

  it('uses the weekly target and excludes future and off-period check-ins', async () => {
    const repos = fresh();
    const habit = await repos.habits.create({ name: 'Flexible practice' });
    const schedules = [
      createHabitSchedule(habit.id, { type: 'weeklyTarget', weeklyTarget: 3 }, '2026-11-02', {
        id: 'target-period', effectiveTo: '2026-11-04',
      }),
      createHabitSchedule(habit.id, { type: 'selectedWeekdays', weekdays: [4] }, '2026-11-05', {
        id: 'weekday-period',
      }),
    ];
    const logs = ['2026-11-02', '2026-11-04', '2026-11-05', '2026-11-07']
      .map((date, index) => ({ id: `${habit.id}:${date}`, habitId: habit.id, date, createdAt: index }));

    expect(weeklyProgress(habit, logs, '2026-11-02', schedules, '2026-11-06'))
      .toMatchObject({ done: 1, target: 1, scheduled: 1 });
    expect(weeklyProgress(habit, logs.slice(0, 2), '2026-11-02', schedules, '2026-11-04'))
      .toMatchObject({ done: 2, target: 3, scheduled: 3 });
  });

  it('carries forward only valid scheduled check-ins when a weekly target starts midweek', async () => {
    const repos = fresh();
    const habit = await repos.habits.create({ name: 'Changing schedule' });
    const schedules = [
      createHabitSchedule(habit.id, { type: 'selectedWeekdays', weekdays: [1, 3, 5] }, '2026-11-02', {
        id: 'weekday-period', effectiveTo: '2026-11-04',
      }),
      createHabitSchedule(habit.id, { type: 'weeklyTarget', weeklyTarget: 3 }, '2026-11-05', {
        id: 'weekly-period',
      }),
    ];
    const logs = ['2026-11-02', '2026-11-03', '2026-11-05', '2026-11-06', '2026-11-07']
      .map((date, index) => ({ id: `${habit.id}:${date}`, habitId: habit.id, date, createdAt: index }));

    expect(weeklyProgress(habit, logs, '2026-11-02', schedules, '2026-11-06'))
      .toMatchObject({ done: 3, target: 3, scheduled: 3 });
  });
});

describe('habit lifecycle and check-in history', () => {
  it('creates, updates, archives, and restores a habit without losing logs or schedules', async () => {
    const repos = fresh();
    const habit = await repos.habits.create({ name: '  Read  ', description: '  A chapter  ', frequency: 'weekly', weeklyTarget: 3 });
    expect(habit).toMatchObject({ name: 'Read', description: 'A chapter', frequency: 'weekly', weeklyTarget: 3, archived: false });
    expect(await repos.habits.get(habit.id)).toEqual(habit);
    expect(await repos.habitSchedules.listForHabit(habit.id)).toMatchObject([{ type: 'weeklyTarget', weeklyTarget: 3 }]);
    await repos.habitLogs.toggle(habit.id, '2026-11-04');

    const updated = await repos.habits.update(habit.id, { name: 'Read daily', description: 'Updated notes' });
    expect(updated).toMatchObject({ name: 'Read daily', description: 'Updated notes' });
    const archived = await repos.habits.archive(habit.id);
    expect(archived.archived).toBe(true);
    expect(await repos.habits.list()).toEqual([]);
    expect(await repos.habits.listArchived()).toContainEqual(archived);
    expect(await repos.habits.get(habit.id)).toEqual(archived);
    expect(await repos.habitLogs.listForHabit(habit.id)).toHaveLength(1);
    expect(await repos.habitSchedules.listForHabit(habit.id)).toHaveLength(1);

    const restored = await repos.habits.restore(habit.id);
    expect(restored).toMatchObject({ id: habit.id, archived: false });
    expect(await repos.habits.list()).toContainEqual(restored);
    expect(await repos.habitLogs.listForHabit(habit.id)).toHaveLength(1);
  });

  it('keeps toggle idempotency and supports correcting a historical dated check-in', async () => {
    const repos = fresh();
    const habit = await repos.habits.create({ name: 'Walk' });
    const before = await repos.habitSchedules.listForHabit(habit.id);
    expect(await repos.habitLogs.toggle(habit.id, '2026-11-02')).toBe(true);
    expect(await repos.habitLogs.setForDate(habit.id, '2026-11-02', true)).toBe(true);
    expect(await repos.habitLogs.listForHabit(habit.id)).toHaveLength(1);
    expect(await repos.habitLogs.setForDate(habit.id, '2026-11-02', false)).toBe(false);
    expect(await repos.habitLogs.listForHabit(habit.id)).toEqual([]);
    expect(await repos.habitSchedules.listForHabit(habit.id)).toEqual(before);
    await expect(repos.habitLogs.setForDate(habit.id, '2026-02-30', true)).rejects.toThrow();
    await expect(repos.habitLogs.listBetween('2026-11-10', '2026-11-01')).rejects.toThrow();
  });
});

describe('habit schedule repository', () => {
  it('creates initial and future schedules without rewriting prior dates', async () => {
    const repos = fresh();
    const habit = await repos.habits.create({ name: 'Study' });
    const first = (await repos.habitSchedules.listForHabit(habit.id))[0];
    await repos.habitLogs.setForDate(habit.id, toDateKey(), true);
    const originalLogs = await repos.habitLogs.listForHabit(habit.id);
    const effectiveFrom = addDays(toDateKey(), 3);
    const next = await repos.habitSchedules.scheduleFutureChange(
      habit.id, { type: 'selectedWeekdays', weekdays: [1, 3, 5] }, effectiveFrom,
    );
    expect(await repos.habitSchedules.getEffective(habit.id, addDays(effectiveFrom, -1))).toMatchObject({
      id: first.id, effectiveTo: addDays(effectiveFrom, -1),
    });
    expect(await repos.habitSchedules.getEffective(habit.id, effectiveFrom)).toEqual(next);
    expect(await repos.habitSchedules.listForHabit(habit.id)).toHaveLength(2);
    expect(await repos.habitLogs.listForHabit(habit.id)).toEqual(originalLogs);
    const replaced = await repos.habitSchedules.scheduleFutureChange(habit.id, { type: 'daily' }, effectiveFrom);
    expect(replaced).toMatchObject({ id: next.id, type: 'daily', effectiveFrom });
    expect(await repos.habitSchedules.getEffective(habit.id, effectiveFrom)).toEqual(replaced);
    await expect(repos.habitSchedules.applyEffectiveChange(habit.id, { type: 'daily' }, addDays(toDateKey(), -1))).rejects.toThrow(/backdated/);
  });

  it('inserts, replaces, and updates queued schedule periods without changing adjacent dates', async () => {
    const repos = fresh();
    const habit = await repos.habits.create({ name: 'Queued schedule' });
    const today = toDateKey();
    const day1 = addDays(today, 1);
    const day2 = addDays(today, 2);
    const day5 = addDays(today, 5);
    const day8 = addDays(today, 8);
    const day10 = addDays(today, 10);
    const original = (await repos.habitSchedules.listForHabit(habit.id))[0];

    const atDay5 = await repos.habitSchedules.scheduleFutureChange(
      habit.id, { type: 'selectedWeekdays', weekdays: [1, 3] }, day5,
    );
    const atDay2 = await repos.habitSchedules.scheduleFutureChange(
      habit.id, { type: 'weeklyTarget', weeklyTarget: 3 }, day2,
    );
    expect(await repos.habitSchedules.getEffective(habit.id, day1)).toMatchObject({ id: original.id });
    expect(await repos.habitSchedules.getEffective(habit.id, day2)).toEqual(atDay2);
    expect(await repos.habitSchedules.getEffective(habit.id, addDays(day5, -1))).toMatchObject({ id: atDay2.id });
    expect(await repos.habitSchedules.getEffective(habit.id, day5)).toEqual(atDay5);

    const atDay8 = await repos.habitSchedules.scheduleFutureChange(
      habit.id, { type: 'daily' }, day8,
    );
    const replacedDay5 = await repos.habitSchedules.scheduleFutureChange(
      habit.id, { type: 'weeklyTarget', weeklyTarget: 2 }, day5,
    );
    const atDay10 = await repos.habitSchedules.scheduleFutureChange(
      habit.id, { type: 'selectedWeekdays', weekdays: [2, 4, 6] }, day10,
    );
    const todayRule = await repos.habitSchedules.applyEffectiveChange(
      habit.id, { type: 'selectedWeekdays', weekdays: [2, 4] }, today,
    );

    expect(todayRule).toMatchObject({ id: original.id, type: 'selectedWeekdays', effectiveFrom: today });
    expect(await repos.habitSchedules.getEffective(habit.id, today)).toEqual(todayRule);
    expect(await repos.habitSchedules.getEffective(habit.id, day1)).toMatchObject({ id: original.id });
    expect(await repos.habitSchedules.getEffective(habit.id, day2)).toEqual(atDay2);
    expect(await repos.habitSchedules.getEffective(habit.id, day5)).toMatchObject({ ...replacedDay5, effectiveTo: addDays(day8, -1) });
    expect(await repos.habitSchedules.getEffective(habit.id, day8)).toMatchObject({ ...atDay8, effectiveTo: addDays(day10, -1) });
    expect(await repos.habitSchedules.getEffective(habit.id, day10)).toEqual(atDay10);
    expect(await repos.habitSchedules.getEffective(habit.id, addDays(day10, 1))).toEqual(atDay10);
    expect(await repos.habits.get(habit.id)).toMatchObject({ frequency: 'weekly', weeklyTarget: 2 });
    expect(() => validateHabitScheduleHistory([
      createHabitSchedule(habit.id, { type: 'daily' }, today, { id: 'overlap-a', effectiveTo: day2 }),
      createHabitSchedule(habit.id, { type: 'weeklyTarget', weeklyTarget: 2 }, day2, { id: 'overlap-b' }),
    ])).toThrow(/overlap/);
    expect(validateHabitScheduleHistory(await repos.habitSchedules.listForHabit(habit.id)).filter((schedule) => schedule.effectiveTo === null))
      .toHaveLength(1);
  });

  it('keeps schedule records authoritative and rejects schedule fields in metadata updates', async () => {
    const repos = fresh();
    const habit = await repos.habits.create({ name: 'Metadata only' });
    const futureDate = addDays(toDateKey(), 3);
    await repos.habitSchedules.scheduleFutureChange(habit.id, { type: 'weeklyTarget', weeklyTarget: 2 }, futureDate);
    const schedulesBefore = await repos.habitSchedules.listForHabit(habit.id);

    await repos.habits.update(habit.id, { name: 'Renamed', description: 'Metadata only' });
    expect(await repos.habitSchedules.listForHabit(habit.id)).toEqual(schedulesBefore);
    expect(await repos.habits.get(habit.id)).toMatchObject({ frequency: 'daily', weeklyTarget: 7 });

    const illegalPatch = { frequency: 'weekly' as const, weeklyTarget: 1 };
    expect(HabitUpdateSchema.safeParse(illegalPatch).success).toBe(false);
    // @ts-expect-error Schedule fields must be changed through HabitScheduleRepository.
    await expect(repos.habits.update(habit.id, illegalPatch)).rejects.toThrow();
    expect(await repos.habitSchedules.listForHabit(habit.id)).toEqual(schedulesBefore);
    expect(await repos.habits.get(habit.id)).toMatchObject({ frequency: 'daily', weeklyTarget: 7 });
  });

  it('applies an effective change and rejects duplicate initial or archived-habit changes', async () => {
    const repos = fresh();
    const habit = await repos.habits.create({ name: 'Stretch' });
    const before = (await repos.habitSchedules.listForHabit(habit.id))[0];
    const applyDate = addDays(toDateKey(), 1);
    const applied = await repos.habitSchedules.applyEffectiveChange(
      habit.id, { type: 'weeklyTarget', weeklyTarget: 2 }, applyDate,
    );
    expect(await repos.habitSchedules.getEffective(habit.id, applyDate)).toEqual(applied);
    expect(await repos.habitSchedules.listForHabit(habit.id)).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: before.id, effectiveTo: addDays(applyDate, -1) }),
    ]));
    await expect(repos.habitSchedules.createInitial(habit.id, { type: 'daily' }, toDateKey())).rejects.toThrow(/already has/);
    await repos.habits.archive(habit.id);
    await expect(repos.habitSchedules.applyEffectiveChange(habit.id, { type: 'daily' }, addDays(applyDate, 1)))
      .rejects.toThrow(/Archived/);
  });

  it('maps legacy frequency fields to the selected schedule for existing callers', async () => {
    const repos = fresh();
    const daily = await repos.habits.create({ name: 'Daily' });
    const weekly = await repos.habits.create({ name: 'Weekly', frequency: 'weekly', weeklyTarget: 2 });
    expect(await repos.habitSchedules.listForHabit(daily.id)).toMatchObject([{ type: 'daily' }]);
    expect(await repos.habitSchedules.listForHabit(weekly.id)).toMatchObject([{ type: 'weeklyTarget', weeklyTarget: 2 }]);
    const updatedSchedule = await repos.habitSchedules.applyEffectiveChange(
      weekly.id, { type: 'selectedWeekdays', weekdays: [2, 4] }, addDays(toDateKey(), 1),
    );
    expect(updatedSchedule.type).toBe('selectedWeekdays');
    expect(await repos.habits.get(weekly.id)).toMatchObject({ frequency: 'weekly', weeklyTarget: 2 });
  });

  it('creates an initial schedule for an existing habit that has no schedule yet', async () => {
    const db = new AppDB(`habit-initial-schedule-${Math.random()}`);
    const repos = createRepositories(db);
    const createdAt = new Date(2026, 10, 1, 12).getTime();
    await db.habits.add({
      id: 'existing-unscheduled', name: 'Existing habit', description: '', frequency: 'daily',
      weeklyTarget: 7, archived: false, createdAt, updatedAt: createdAt,
    });
    const initial = await repos.habitSchedules.createInitial(
      'existing-unscheduled', { type: 'daily' }, '2026-11-01',
    );
    expect(initial).toMatchObject({ habitId: 'existing-unscheduled', type: 'daily', effectiveFrom: '2026-11-01', effectiveTo: null });
    expect(await repos.habitSchedules.getEffective('existing-unscheduled', '2026-11-02')).toEqual(initial);
    db.close();
  });
});

describe('routine repository', () => {
  it('supports flexible and ordered routines, shared membership, reorder, and removal', async () => {
    const repos = fresh();
    const first = await repos.habits.create({ name: 'Read' });
    const second = await repos.habits.create({ name: 'Journal' });
    const flexible = await repos.routines.create({ name: 'Any order', orderingMode: 'flexible' });
    const ordered = await repos.routines.create({ name: 'Morning', orderingMode: 'ordered' });
    expect(flexible.orderingMode).toBe('flexible');
    expect(ordered.orderingMode).toBe('ordered');

    const firstItem = await repos.routines.addHabit(ordered.id, first.id);
    const secondItem = await repos.routines.addHabit(ordered.id, second.id);
    await expect(repos.routines.addHabit(ordered.id, first.id)).rejects.toThrow(/already a member/);
    await repos.routines.addHabit(flexible.id, first.id);
    await repos.habitLogs.toggle(first.id, '2026-11-06');
    const firstLogs = await repos.habitLogs.listForHabit(first.id);
    const reordered = await repos.routines.reorderHabits(ordered.id, [second.id, first.id]);
    expect(reordered.map((item) => item.habitId)).toEqual([second.id, first.id]);
    expect(await repos.routines.listItems(ordered.id)).toEqual(reordered);
    expect(await repos.habitLogs.listForHabit(first.id)).toEqual(firstLogs);
    await expect(repos.routines.reorderHabits(ordered.id, [first.id])).rejects.toThrow(/every routine habit/);

    await repos.routines.removeHabit(ordered.id, second.id);
    expect(await repos.routines.listItems(ordered.id)).toMatchObject([{ id: firstItem.id, habitId: first.id, position: 0 }]);
    expect(await repos.habits.get(first.id)).toEqual(first);
    expect(await repos.habitLogs.listForHabit(first.id)).toHaveLength(1);
    expect(await repos.routines.listItems(flexible.id)).toHaveLength(1);
    expect(secondItem.habitId).toBe(second.id);
    expect(RoutineItemSchema.safeParse({ ...firstItem, position: -1 }).success).toBe(false);
  });

  it('archives and restores a routine without affecting its habits or memberships', async () => {
    const repos = fresh();
    const habit = await repos.habits.create({ name: 'Breathe' });
    const routine = await repos.routines.create({ name: 'Reset' });
    await repos.routines.addHabit(routine.id, habit.id);
    await repos.habitLogs.toggle(habit.id, '2026-11-06');
    const habitLogs = await repos.habitLogs.listForHabit(habit.id);
    const archived = await repos.routines.archive(routine.id);
    expect(archived.archived).toBe(true);
    expect(await repos.routines.list()).toEqual([]);
    expect(await repos.routines.listArchived()).toContainEqual(archived);
    expect(await repos.routines.listItems(routine.id)).toHaveLength(1);
    expect(await repos.habits.get(habit.id)).toEqual(habit);
    expect(await repos.habitLogs.listForHabit(habit.id)).toEqual(habitLogs);
    const updated = await repos.routines.update(routine.id, { name: 'Reset gently', description: 'Restored notes' });
    expect(await repos.routines.get(routine.id)).toEqual(updated);
    expect(await repos.routines.restore(routine.id)).toMatchObject({ id: routine.id, archived: false });
    expect(await repos.routines.listItems(routine.id)).toHaveLength(1);
  });
});

describe('Dexie v6 habit migration', () => {
  it('migrates daily, weekly, archived, and historically logged habits without losing IDs', async () => {
    const name = `habit-v5-migration-${Math.random()}`;
    const old = new Dexie(name);
    old.version(5).stores({
      tasks: 'id, status, dueDate, category, createdAt, projectId, startDate, planningStatus, [planningStatus+status], [projectId+status], [projectId+dueDate]',
      habits: 'id, archived',
      habitLogs: 'id, habitId, date',
      focusSessions: 'id, status, startedAt, linkedTaskId',
      preferences: 'id',
      layouts: 'id, presetKey',
      projects: 'id, status, name, createdAt, updatedAt, archivedAt',
    });
    const createdAt = new Date(2025, 1, 3, 12).getTime();
    const daily = { id: 'migrated-daily', name: 'Daily', frequency: 'daily', weeklyTarget: 7, archived: false, createdAt };
    const weekly = { id: 'migrated-weekly', name: 'Weekly', frequency: 'weekly', weeklyTarget: 3, archived: true, createdAt };
    const history = { id: 'migrated-daily:2024-12-20', habitId: daily.id, date: '2024-12-20', createdAt: 5 };
    await old.table('habits').bulkPut([daily, weekly]);
    await old.table('habitLogs').put(history);
    old.close();

    const upgraded = new AppDB(name);
    await upgraded.open();
    const repos = createRepositories(upgraded);
    expect(await repos.habits.get(daily.id)).toMatchObject({
      id: daily.id, description: '', createdAt, updatedAt: createdAt, archived: false,
    });
    expect(await repos.habits.get(weekly.id)).toMatchObject({ id: weekly.id, archived: true, updatedAt: createdAt });
    expect(await repos.habitSchedules.listForHabit(daily.id)).toMatchObject([
      { id: `legacy:${daily.id}`, type: 'daily', effectiveFrom: history.date, effectiveTo: null },
    ]);
    expect(await repos.habitSchedules.listForHabit(weekly.id)).toMatchObject([
      { id: `legacy:${weekly.id}`, type: 'weeklyTarget', weeklyTarget: 3, effectiveFrom: toDateKey(createdAt) },
    ]);
    expect(await upgraded.habitLogs.get(history.id)).toEqual(history);
    expect(await repos.habits.list()).toMatchObject([{ id: daily.id }]);
    expect(await repos.habits.listArchived()).toMatchObject([{ id: weekly.id }]);
    upgraded.close();
  });
});

describe('backup v6 habit and routine data', () => {
  it('round-trips schedules, routine memberships, history, and legacy-compatible habit fields', async () => {
    const source = fresh();
    const habit = await source.habits.create({
      name: 'Plan reading', schedule: { type: 'selectedWeekdays', weekdays: [1, 3, 5] },
    });
    await source.habitLogs.setForDate(habit.id, '2026-11-02', true);
    const routine = await source.routines.create({ name: 'Study block', description: 'Before class', orderingMode: 'ordered' });
    const item = await source.routines.addHabit(routine.id, habit.id);
    const exported = await source.backup.exportData();
    expect(exported.version).toBe(11);

    const target = fresh();
    const report = await target.backup.importData(exported);
    expect(report.added).toMatchObject({ habits: 1, habitLogs: 1, habitSchedules: 1, routines: 1, routineItems: 1 });
    expect(await target.habits.get(habit.id)).toEqual(habit);
    expect(await target.habitLogs.listForHabit(habit.id)).toEqual(await source.habitLogs.listForHabit(habit.id));
    expect(await target.habitSchedules.listForHabit(habit.id)).toEqual(await source.habitSchedules.listForHabit(habit.id));
    expect(await target.routines.get(routine.id)).toEqual(routine);
    expect(await target.routines.listItems(routine.id)).toEqual([item]);
  });

  it('reports orphaned schedules and memberships without writing broken references', async () => {
    const source = fresh();
    const backup = await source.backup.exportData();
    const invalidReferences = {
      ...backup,
      data: {
        ...backup.data,
        habitSchedules: [legacyHabitSchedule({
          id: 'orphan-habit', frequency: 'daily', weeklyTarget: 7, createdAt: 1,
        }, '2026-11-06')],
        routines: [{ id: 'orphan-routine', name: 'Routine', description: '', orderingMode: 'flexible' as const, archived: false, createdAt: 1, updatedAt: 1 }],
        routineItems: [{ id: 'orphan-item', routineId: 'missing-routine', habitId: 'missing-habit', position: 0, createdAt: 1, updatedAt: 1 }],
      },
    };
    const target = fresh();
    const report = await target.backup.importData(invalidReferences);
    expect(report.skippedReferences).toMatchObject({ habitSchedules: 1, routineItems: 1 });
    expect(await target.habitSchedules.listForHabit('orphan-habit')).toEqual([]);
    expect(await target.routines.get('orphan-routine')).toBeDefined();
    expect(await target.routines.listItems('missing-routine')).toEqual([]);
  });

  it('rejects an active imported habit without a current schedule', async () => {
    const source = fresh();
    await source.habits.create({ name: 'Unscheduled active habit' });
    const backup = await source.backup.exportData();
    const missingSchedule = { ...backup, data: { ...backup.data, habitSchedules: [] } };
    const target = fresh();

    await expect(target.backup.importData(missingSchedule)).rejects.toThrow(/missing its current schedule/);
    expect(await target.habits.list()).toEqual([]);
  });

  it('rolls back related v6 records if a later record insert fails', async () => {
    const source = fresh();
    const project = await source.projects.create({ name: 'Backup project' });
    await source.tasks.create({ title: 'Backup task', projectId: project.id });
    const habit = await source.habits.create({ name: 'Backup habit' });
    const routine = await source.routines.create({ name: 'Backup routine' });
    await source.routines.addHabit(routine.id, habit.id);
    const backup = await source.backup.exportData();

    const db = new AppDB(`habit-backup-rollback-${Math.random()}`);
    const target = createRepositories(db);
    db.routines.hook('creating', () => { throw new Error('Injected routine write failure'); });
    await expect(target.backup.importData(backup)).rejects.toThrow('Injected routine write failure');
    expect(await db.projects.count()).toBe(0);
    expect(await db.tasks.count()).toBe(0);
    expect(await db.habits.count()).toBe(0);
    expect(await db.habitSchedules.count()).toBe(0);
    expect(await db.routines.count()).toBe(0);
    expect(await db.routineItems.count()).toBe(0);
    db.close();
  });
});
