import { describe, expect, it } from 'vitest';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import {
  HabitLogSchema, HabitSchema, type Habit, type HabitLog, type HabitSchedule,
} from '../data/schemas';
import { getCalendarRange, projectHabitDays, summarizeWeeklyTargets } from '../features/calendar';
import { toDateKey } from '../utils/dates';
import { createHabitSchedule } from '../utils/habitSchedules';

let sequence = 0;
const fresh = () => {
  const db = new AppDB(`calendar-${++sequence}-${Math.random()}`);
  return { db, repositories: createRepositories(db) };
};
const makeHabit = (id: string, createdAt = 1): Habit => HabitSchema.parse({
  id, name: id, description: '', frequency: 'weekly', weeklyTarget: 3, archived: false, createdAt, updatedAt: createdAt,
});
const makeLog = (habitId: string, date: string): HabitLog => HabitLogSchema.parse({
  id: `${habitId}:${date}`, habitId, date, createdAt: 1,
});

describe('task calendar projections', () => {
  it('projects due-only, start-only and date-range tasks, omits undated tasks, and retains status metadata', async () => {
    const { repositories } = fresh();
    const due = await repositories.tasks.create({ title: 'Due only', dueDate: '2026-11-04' });
    const start = await repositories.tasks.create({ title: 'Starts only', startDate: '2026-11-05' });
    const range = await repositories.tasks.create({
      title: 'Multi-day task', startDate: '2026-11-02', dueDate: '2026-11-06', planningStatus: 'inbox',
    });
    const completed = await repositories.tasks.create({ title: 'Completed', dueDate: '2026-11-04' });
    await repositories.tasks.setStatus(completed.id, 'done');
    const undated = await repositories.tasks.create({ title: 'Undated' });

    const result = await getCalendarRange(repositories, { from: '2026-11-04', to: '2026-11-05' }, '2026-11-05');
    expect(result.entries.filter((entry) => entry.sourceType === 'task')).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceId: due.id, startDate: '2026-11-04', endDate: '2026-11-04' }),
      expect.objectContaining({ sourceId: start.id, startDate: '2026-11-05', endDate: '2026-11-05' }),
      expect.objectContaining({ sourceId: range.id, startDate: '2026-11-02', endDate: '2026-11-06', planningStatus: 'inbox' }),
      expect.objectContaining({ sourceId: completed.id, status: 'done' }),
    ]));
    expect(result.entries).not.toEqual(expect.arrayContaining([expect.objectContaining({ sourceId: undated.id })]));
    const singleDay = await getCalendarRange(repositories, { from: '2026-11-04', to: '2026-11-04' }, '2026-11-05');
    expect(singleDay.entries.filter((entry) => entry.sourceType === 'task')).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceId: due.id }),
      expect.objectContaining({ sourceId: range.id }),
      expect.objectContaining({ sourceId: completed.id, status: 'done' }),
    ]));
  });

  it('uses indexed range retrieval and excludes records outside the inclusive range', async () => {
    const { repositories } = fresh();
    const within = await repositories.tasks.create({ title: 'In range', dueDate: '2026-11-10' });
    await repositories.tasks.create({ title: 'Outside', dueDate: '2026-12-10' });
    await repositories.tasks.create({ title: 'No calendar date' });
    expect(await repositories.tasks.listWithinRange('2026-11-10', '2026-11-10')).toEqual([
      expect.objectContaining({ id: within.id }),
    ]);
    await expect(repositories.tasks.listWithinRange('2026-11-11', '2026-11-10')).rejects.toThrow();
  });

  it('retrieves reversed endpoints when their normalized interval overlaps without rewriting source dates', async () => {
    const { repositories } = fresh();
    const reversed = await repositories.tasks.create({
      title: 'Reversed endpoints', startDate: '2026-11-10', dueDate: '2026-11-01',
    });
    const normal = await repositories.tasks.create({
      title: 'Normal spanning range', startDate: '2026-11-01', dueDate: '2026-11-10',
    });
    await repositories.tasks.create({
      title: 'Reversed outside range', startDate: '2026-11-10', dueDate: '2026-11-07',
    });
    await repositories.tasks.create({
      title: 'Normal outside range', startDate: '2026-11-01', dueDate: '2026-11-02',
    });
    const matches = await repositories.tasks.listWithinRange('2026-11-03', '2026-11-05');
    expect(matches.map((task) => task.id)).toEqual(expect.arrayContaining([reversed.id, normal.id]));
    expect(matches).toHaveLength(2);
    expect(matches.find((task) => task.id === reversed.id)).toMatchObject({
      startDate: '2026-11-10', dueDate: '2026-11-01',
    });

    const projected = await getCalendarRange(
      repositories, { from: '2026-11-03', to: '2026-11-05', categories: ['tasks'] },
    );
    expect(projected.entries).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceId: reversed.id, startDate: '2026-11-01', endDate: '2026-11-10' }),
      expect.objectContaining({ sourceId: normal.id, startDate: '2026-11-01', endDate: '2026-11-10' }),
    ]));
  });

  it('projects multi-day tasks across their inclusive start and due date range', async () => {
    const { repositories } = fresh();
    const multiDayTask = await repositories.tasks.create({
      title: 'Five day workshop',
      startDate: '2026-11-07',
      dueDate: '2026-11-11',
    });

    const projected = await getCalendarRange(
      repositories, { from: '2026-11-01', to: '2026-11-30', categories: ['tasks'] },
    );
    const entry = projected.entries.find((e) => e.sourceId === multiDayTask.id);
    expect(entry).toBeDefined();
    expect(entry).toMatchObject({
      sourceId: multiDayTask.id,
      startDate: '2026-11-07',
      endDate: '2026-11-11',
      allDay: true,
    });

    for (const day of ['2026-11-07', '2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11']) {
      expect(entry!.startDate <= day && entry!.endDate >= day).toBe(true);
    }
    expect(entry!.startDate <= '2026-11-06' && entry!.endDate >= '2026-11-06').toBe(false);
    expect(entry!.startDate <= '2026-11-12' && entry!.endDate >= '2026-11-12').toBe(false);
  });
});

describe('habit day calendar projections', () => {
  it('uses selective inclusive schedule queries for finite overlaps, open periods, and stable ordering', async () => {
    const { db, repositories } = fresh();
    await db.habitSchedules.bulkAdd([
      createHabitSchedule('history-a', { type: 'daily' }, '2026-11-01', {
        id: 'a-ended-before', effectiveTo: '2026-11-04',
      }),
      createHabitSchedule('history-a', { type: 'daily' }, '2026-11-05', {
        id: 'a-finite-overlap', effectiveTo: '2026-11-06',
      }),
      createHabitSchedule('history-b', { type: 'daily' }, '2026-11-01', {
        id: 'b-open-before-range',
      }),
      createHabitSchedule('history-c', { type: 'daily' }, '2026-11-06', {
        id: 'c-open-start-in-range',
      }),
      createHabitSchedule('history-d', { type: 'daily' }, '2026-11-07', {
        id: 'd-start-after-range',
      }),
    ]);
    const range = await repositories.habitSchedules.listOverlappingRange(
      '2026-11-05',
      '2026-11-06',
      ['history-a', 'history-b', 'history-c', 'history-d'],
    );
    expect(range.schedules.map((schedule) => schedule.id)).toEqual([
      'a-finite-overlap', 'b-open-before-range', 'c-open-start-in-range',
    ]);
    expect(range.firstEffectiveFromByHabit).toEqual({
      'history-a': '2026-11-01',
      'history-b': '2026-11-01',
      'history-c': '2026-11-06',
      'history-d': '2026-11-07',
    });
  });

  it('represents past, today, future, before-start and rest-day states using effective schedules', () => {
    const today = '2026-11-04';
    const habit = makeHabit('daily');
    const schedule = createHabitSchedule(habit.id, { type: 'daily' }, today, { id: 'daily-schedule' });
    const entries = projectHabitDays([habit], [makeLog(habit.id, today)], [schedule], '2026-11-03', '2026-11-05', today);
    expect(entries).toEqual(expect.arrayContaining([
      expect.objectContaining({ startDate: '2026-11-03', status: 'before-schedule-start' }),
      expect.objectContaining({ startDate: today, status: 'completed-scheduled' }),
      expect.objectContaining({ startDate: '2026-11-05', status: 'future-scheduled', isFuture: true }),
    ]));

    const olderSchedule = createHabitSchedule(habit.id, { type: 'daily' }, '2026-11-02', { id: 'old-daily' });
    expect(projectHabitDays([habit], [], [olderSchedule], '2026-11-03', '2026-11-05', today))
      .toEqual(expect.arrayContaining([
        expect.objectContaining({ startDate: '2026-11-03', status: 'missed-past-scheduled' }),
        expect.objectContaining({ startDate: today, status: 'scheduled-today' }),
      ]));
  });

  it('marks selected weekdays, rest days and off-schedule check-ins distinctly', () => {
    const habit = makeHabit('selected');
    const wednesday = createHabitSchedule(habit.id, { type: 'selectedWeekdays', weekdays: [3] }, '2026-11-02');
    const entries = projectHabitDays(
      [habit], [makeLog(habit.id, '2026-11-05')], [wednesday], '2026-11-04', '2026-11-05', '2026-11-07',
    );
    expect(entries).toEqual(expect.arrayContaining([
      expect.objectContaining({ startDate: '2026-11-04', status: 'missed-past-scheduled' }),
      expect.objectContaining({ startDate: '2026-11-05', status: 'unscheduled-check-in', checkedIn: true }),
    ]));
  });

  it('treats weekly-target days as flexible and keeps archived output to recorded history', () => {
    const today = '2026-11-07';
    const active = makeHabit('flexible');
    const archived = HabitSchema.parse({ ...makeHabit('archived'), archived: true });
    const activeSchedule = createHabitSchedule(active.id, { type: 'weeklyTarget', weeklyTarget: 3 }, today);
    const archivedSchedule = createHabitSchedule(archived.id, { type: 'daily' }, '2026-11-01');
    const entries = projectHabitDays(
      [active, archived],
      [makeLog(active.id, today), makeLog(archived.id, '2026-11-05')],
      [activeSchedule, archivedSchedule],
      '2026-11-05',
      '2026-11-09',
      today,
    );
    expect(entries).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceId: active.id, status: 'completed-flexible-check-in' }),
      expect.objectContaining({ sourceId: active.id, status: 'flexible-weekly-target', isFuture: true }),
      expect.objectContaining({ sourceId: archived.id, startDate: '2026-11-05', status: 'completed-scheduled', archived: true }),
    ]));
    expect(entries.filter((entry) => entry.sourceId === archived.id)).toHaveLength(1);
  });

  it('summarizes weekly targets across midweek schedule changes and counts only schedule-valid check-ins', () => {
    const habit = makeHabit('transition');
    const schedules: HabitSchedule[] = [
      createHabitSchedule(habit.id, { type: 'weeklyTarget', weeklyTarget: 3 }, '2026-11-02', {
        id: 'target-3', effectiveTo: '2026-11-03',
      }),
      createHabitSchedule(habit.id, { type: 'selectedWeekdays', weekdays: [1] }, '2026-11-04', {
        id: 'fixed-wednesday', effectiveTo: '2026-11-04',
      }),
      createHabitSchedule(habit.id, { type: 'weeklyTarget', weeklyTarget: 4 }, '2026-11-05', { id: 'target-4' }),
    ];
    const logs = [
      '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06',
    ].map((date) => makeLog(habit.id, date));
    const [summary] = summarizeWeeklyTargets([habit], logs, schedules, '2026-11-04', '2026-11-08', '2026-11-08');
    expect(summary).toEqual({
      habitId: habit.id,
      habitName: habit.name,
      weekStart: '2026-11-02',
      weekEnd: '2026-11-08',
      target: 4,
      completed: 4,
      remaining: 0,
      achieved: true,
    });
  });
});

describe('unified calendar range engine', () => {
  it('classifies dates before a habit’s first schedule and gaps using repository schedule history', async () => {
    const { db, repositories } = fresh();
    const habit = await repositories.habits.create({ name: 'Scheduled later', frequency: 'daily' });
    const [initial] = await repositories.habitSchedules.listForHabit(habit.id);
    await db.habitSchedules.put({
      ...initial,
      effectiveFrom: '2026-11-10',
      effectiveTo: null,
    });

    const beforeFirst = await getCalendarRange(
      repositories, { from: '2026-11-03', to: '2026-11-04', categories: ['habits'] }, '2026-11-04',
    );
    expect(beforeFirst.habitDays).toEqual(expect.arrayContaining([
      expect.objectContaining({ startDate: '2026-11-03', status: 'before-schedule-start' }),
      expect.objectContaining({ startDate: '2026-11-04', status: 'before-schedule-start' }),
    ]));

    await db.habitSchedules.put({ ...initial, effectiveFrom: '2026-11-01', effectiveTo: '2026-11-02' });
    await db.habitSchedules.add({
      ...initial, id: 'later-history', effectiveFrom: '2026-11-05', effectiveTo: null,
    });
    const gap = await getCalendarRange(
      repositories, { from: '2026-11-03', to: '2026-11-04', categories: ['habits'] }, '2026-11-04',
    );
    expect(gap.habitDays).toEqual(expect.arrayContaining([
      expect.objectContaining({ startDate: '2026-11-03', status: 'rest-day' }),
      expect.objectContaining({ startDate: '2026-11-04', status: 'rest-day' }),
    ]));
  });

  it('aggregates source projections, recurring events and categories without mutating source records', async () => {
    const { repositories } = fresh();
    const today = toDateKey();
    const task = await repositories.tasks.create({ title: 'Task source', dueDate: today });
    const habit = await repositories.habits.create({ name: 'Habit source', frequency: 'daily' });
    await repositories.habitLogs.setForDate(habit.id, today, true);
    const event = await repositories.personalEvents.create({
      type: 'allDay',
      title: 'Annual birthday',
      category: 'birthday',
      startDate: `2000-${today.slice(5)}`,
      endDate: `2000-${today.slice(5)}`,
      recurrence: {
        type: 'yearly',
        month: Number(today.slice(5, 7)),
        day: Number(today.slice(8, 10)),
      },
    });
    const beforeTask = await repositories.tasks.list();
    const beforeHabits = await repositories.habits.listForCalendar();
    const beforeLogs = await repositories.habitLogs.listBetween(today, today);
    const beforeEvent = await repositories.personalEvents.get(event.id);

    const result = await getCalendarRange(repositories, { from: today, to: today }, today);
    expect(result.entries.map((entry) => entry.sourceType)).toEqual(['habit', 'personalEvent', 'task']);
    expect(result.entries).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: `task:${task.id}`, sourceId: task.id }),
      expect.objectContaining({
        id: `habit:${habit.id}:${today}`,
        sourceId: habit.id,
        status: 'completed-scheduled',
      }),
      expect.objectContaining({
        id: `personal-event:${event.id}:${today}`,
        sourceId: event.id,
        recurrenceOccurrenceDate: today,
      }),
    ]));
    expect(result.habitDays).toHaveLength(1);
    expect(await repositories.tasks.list()).toEqual(beforeTask);
    expect(await repositories.habits.listForCalendar()).toEqual(beforeHabits);
    expect(await repositories.habitLogs.listBetween(today, today)).toEqual(beforeLogs);
    expect(await repositories.personalEvents.get(event.id)).toEqual(beforeEvent);

    const taskAndHabit = await getCalendarRange(
      repositories, { from: today, to: today, categories: ['tasks', 'habits'] }, today,
    );
    expect(taskAndHabit.entries.every((entry) => entry.category === 'tasks' || entry.category === 'habits')).toBe(true);
    expect(taskAndHabit.entries.some((entry) => entry.category === 'personalEvents')).toBe(false);
    expect(taskAndHabit.categories).toEqual(['tasks', 'habits']);
    expect((await getCalendarRange(
      repositories, { from: today, to: today, categories: ['habits'] }, today,
    )).entries.map((entry) => entry.sourceType)).toEqual(['habit']);
    expect((await getCalendarRange(
      repositories, { from: today, to: today, categories: ['personalEvents'] }, today,
    )).entries.map((entry) => entry.sourceType)).toEqual(['personalEvent']);
  });

  it('returns stable sorted IDs, handles empty category results and validates range boundaries', async () => {
    const { repositories } = fresh();
    await repositories.tasks.create({ title: 'Timed ordering support', dueDate: '2026-11-07' });
    const empty = await getCalendarRange(repositories, { from: '2026-11-07', to: '2026-11-07', categories: [] });
    expect(empty.entries).toEqual([]);
    expect(empty.habitDays).toEqual([]);
    expect(empty.weeklyHabitSummaries).toEqual([]);

    const first = await getCalendarRange(repositories, { from: '2026-11-07', to: '2026-11-07' });
    const second = await getCalendarRange(repositories, { from: '2026-11-07', to: '2026-11-07' });
    expect(first.entries.map((entry) => entry.id)).toEqual(second.entries.map((entry) => entry.id));
    await expect(getCalendarRange(repositories, { from: '2026-11-08', to: '2026-11-07' })).rejects.toThrow();
    await expect(getCalendarRange(repositories, { from: '2026-02-30', to: '2026-03-01' })).rejects.toThrow();
    expect((await getCalendarRange(repositories, { from: '2026-11-07', to: '2026-11-07' })).range)
      .toEqual({ from: '2026-11-07', to: '2026-11-07' });
  });
});

describe('calendar retrieval on empty stores', () => {
  it('returns a valid empty result for a single-day range', async () => {
    const { repositories } = fresh();
    const today = toDateKey();
    expect(await getCalendarRange(repositories, { from: today, to: today })).toMatchObject({
      range: { from: today, to: today },
      entries: [],
      habitDays: [],
      weeklyHabitSummaries: [],
    });
  });
});

describe('academic calendar integration & pure projections', () => {
  it('projects timed and date-only academic assessments with subject metadata', async () => {
    const { repositories } = fresh();
    const profile = await repositories.academic.saveProfile({
      institution: 'ETH Zurich', degree: 'Computer Science', currentSemester: 1, totalSemesters: 6,
    });
    const subject = await repositories.academic.createSubject({
      profileId: profile.id, name: 'Distributed Systems', code: 'CS-401', color: '#0284c7', semester: 1,
    });

    // Timed exam
    const exam = await repositories.academic.createAssessment({
      subjectId: subject.id,
      title: 'Final Exam',
      type: 'exam',
      date: '2026-11-20',
      time: '09:00',
      endTime: '12:00',
      timeZone: 'Europe/Zurich',
      weightage: 50,
      maxScore: 100,
    });

    // Date-only assignment milestone
    const assignment = await repositories.academic.createAssessment({
      subjectId: subject.id,
      title: 'Lab 3 Raft Implementation',
      type: 'assignment',
      date: '2026-11-22',
      weightage: 20,
    });

    const result = await getCalendarRange(repositories, { from: '2026-11-20', to: '2026-11-25' });
    const assessmentEntries = result.entries.filter((e) => e.sourceType === 'academicAssessment');
    expect(assessmentEntries).toHaveLength(2);

    const projectedExam = assessmentEntries.find((e) => e.sourceId === exam.id);
    expect(projectedExam).toMatchObject({
      title: 'Final Exam',
      sourceType: 'academicAssessment',
      category: 'academicAssessments',
      assessmentType: 'exam',
      startDate: '2026-11-20',
      endDate: '2026-11-20',
      allDay: false,
      isTimed: true,
      startAt: '2026-11-20T09:00:00',
      endAt: '2026-11-20T12:00:00',
      timeZone: 'Europe/Zurich',
      subjectName: 'Distributed Systems',
      subjectCode: 'CS-401',
      subjectColor: '#0284c7',
      weightage: 50,
      status: 'upcoming',
    });

    const projectedAssignment = assessmentEntries.find((e) => e.sourceId === assignment.id);
    expect(projectedAssignment).toMatchObject({
      title: 'Lab 3 Raft Implementation',
      sourceType: 'academicAssessment',
      category: 'academicAssessments',
      assessmentType: 'assignment',
      startDate: '2026-11-22',
      endDate: '2026-11-22',
      allDay: true,
      isTimed: false,
      subjectName: 'Distributed Systems',
      subjectCode: 'CS-401',
      weightage: 20,
    });
  });

  it('projects study plan blocks across date_only, all_day and timed scheduling modes', async () => {
    const { repositories } = fresh();
    const profile = await repositories.academic.saveProfile({
      institution: 'ETH Zurich', degree: 'Computer Science', currentSemester: 1, totalSemesters: 6,
    });
    const subject = await repositories.academic.createSubject({
      profileId: profile.id, name: 'Machine Learning', code: 'CS-410', color: '#8b5cf6', semester: 1,
    });

    // Timed block
    const timed = await repositories.academic.createStudyBlock({
      subjectId: subject.id,
      title: 'Gradient Descent Practice',
      blockType: 'study',
      schedulingMode: 'timed',
      date: '2026-11-15',
      startTime: '10:00',
      endTime: '11:30',
      plannedDurationMinutes: 90,
      timeZone: 'Europe/Zurich',
    });

    // All-day block
    const allDay = await repositories.academic.createStudyBlock({
      subjectId: subject.id,
      title: 'ML Hackathon Study Day',
      blockType: 'study',
      schedulingMode: 'all_day',
      date: '2026-11-16',
      plannedDurationMinutes: 240,
    });

    // Date-only block
    const dateOnly = await repositories.academic.createStudyBlock({
      subjectId: subject.id,
      title: 'Review Lecture 4 Notes',
      blockType: 'revision',
      schedulingMode: 'date_only',
      date: '2026-11-17',
      plannedDurationMinutes: 45,
    });

    const result = await getCalendarRange(repositories, { from: '2026-11-15', to: '2026-11-18' });
    const blockEntries = result.entries.filter((e) => e.sourceType === 'studyPlanBlock');
    expect(blockEntries).toHaveLength(3);

    const projectedTimed = blockEntries.find((e) => e.sourceId === timed.id);
    expect(projectedTimed).toMatchObject({
      title: 'Gradient Descent Practice',
      sourceType: 'studyPlanBlock',
      category: 'studyPlanBlocks',
      schedulingMode: 'timed',
      allDay: false,
      startAt: '2026-11-15T10:00:00',
      endAt: '2026-11-15T11:30:00',
      plannedDurationMinutes: 90,
      subjectCode: 'CS-410',
    });

    const projectedAllDay = blockEntries.find((e) => e.sourceId === allDay.id);
    expect(projectedAllDay).toMatchObject({
      title: 'ML Hackathon Study Day',
      sourceType: 'studyPlanBlock',
      category: 'studyPlanBlocks',
      schedulingMode: 'all_day',
      allDay: true,
      plannedDurationMinutes: 240,
    });

    const projectedDateOnly = blockEntries.find((e) => e.sourceId === dateOnly.id);
    expect(projectedDateOnly).toMatchObject({
      title: 'Review Lecture 4 Notes',
      sourceType: 'studyPlanBlock',
      category: 'studyPlanBlocks',
      schedulingMode: 'date_only',
      allDay: false,
      plannedDurationMinutes: 45,
    });
  });

  it('supports category filtering for academicAssessments and studyPlanBlocks', async () => {
    const { repositories } = fresh();
    const profile = await repositories.academic.saveProfile({
      institution: 'MIT', degree: 'Physics', currentSemester: 1, totalSemesters: 8,
    });
    const subject = await repositories.academic.createSubject({
      profileId: profile.id, name: 'Classical Mechanics', code: '8.01', semester: 1,
    });
    await repositories.tasks.create({ title: 'Read Chapter 3', dueDate: '2026-11-20' });
    await repositories.personalEvents.create({
      title: 'Doctor Appointment',
      type: 'allDay',
      startDate: '2026-11-20',
      endDate: '2026-11-20',
      category: 'personal',
      recurrence: null,
      location: null,
      color: null,
      description: '',
      reminderOffsets: [],
    });
    await repositories.academic.createAssessment({
      subjectId: subject.id, title: 'Quiz 1', type: 'quiz', date: '2026-11-20',
    });
    await repositories.academic.createStudyBlock({
      subjectId: subject.id, title: 'Problem Set Solving', blockType: 'assignment_work', date: '2026-11-20', plannedDurationMinutes: 60,
    });

    // 1. Only assessments
    const assessmentOnly = await getCalendarRange(repositories, {
      from: '2026-11-20', to: '2026-11-20', categories: ['academicAssessments'],
    });
    expect(assessmentOnly.entries.map((e) => e.sourceType)).toEqual(['academicAssessment']);

    // 2. Only study blocks
    const blockOnly = await getCalendarRange(repositories, {
      from: '2026-11-20', to: '2026-11-20', categories: ['studyPlanBlocks'],
    });
    expect(blockOnly.entries.map((e) => e.sourceType)).toEqual(['studyPlanBlock']);

    // 3. Academic assessments + study blocks
    const academicCombined = await getCalendarRange(repositories, {
      from: '2026-11-20', to: '2026-11-20', categories: ['academicAssessments', 'studyPlanBlocks'],
    });
    expect(academicCombined.entries.map((e) => e.sourceType).sort()).toEqual(['academicAssessment', 'studyPlanBlock']);
  });

  it('filters by subjectId for academic items while preserving unrelated personal events and habits', async () => {
    const { repositories } = fresh();
    const profile = await repositories.academic.saveProfile({
      institution: 'MIT', degree: 'Physics', currentSemester: 1, totalSemesters: 8,
    });
    const physics = await repositories.academic.createSubject({
      profileId: profile.id, name: 'Physics', code: 'PHYS', semester: 1,
    });
    const math = await repositories.academic.createSubject({
      profileId: profile.id, name: 'Mathematics', code: 'MATH', semester: 1,
    });

    await repositories.academic.createAssessment({
      subjectId: physics.id, title: 'Physics Midterm', type: 'exam', date: '2026-11-25',
    });
    await repositories.academic.createAssessment({
      subjectId: math.id, title: 'Math Midterm', type: 'exam', date: '2026-11-25',
    });
    await repositories.academic.createStudyBlock({
      subjectId: physics.id, title: 'Physics Revision', blockType: 'revision', date: '2026-11-25', plannedDurationMinutes: 60,
    });
    await repositories.academic.createStudyBlock({
      subjectId: math.id, title: 'Math Revision', blockType: 'revision', date: '2026-11-25', plannedDurationMinutes: 60,
    });
    await repositories.personalEvents.create({
      title: 'Dinner with Parents',
      type: 'allDay',
      startDate: '2026-11-25',
      endDate: '2026-11-25',
      category: 'personal',
      recurrence: null,
      location: null,
      color: null,
      description: '',
      reminderOffsets: [],
    });

    // Filter by Physics subject:
    // Should return Physics exam, Physics revision, and Dinner with Parents (personal events are NOT hidden)
    const filtered = await getCalendarRange(repositories, {
      from: '2026-11-25', to: '2026-11-25', subjectId: physics.id,
    });

    const titles = filtered.entries.map((e) => e.title);
    expect(titles).toContain('Physics Midterm');
    expect(titles).toContain('Physics Revision');
    expect(titles).toContain('Dinner with Parents');
    expect(titles).not.toContain('Math Midterm');
    expect(titles).not.toContain('Math Revision');
  });
});
