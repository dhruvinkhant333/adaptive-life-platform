import {
  DateKeySchema, HabitScheduleRuleSchema, HabitScheduleSchema,
  type Habit, type HabitSchedule, type HabitScheduleRule,
} from '../data/schemas';

export function createHabitSchedule(
  habitId: string,
  rule: HabitScheduleRule,
  effectiveFrom: string,
  options: { id?: string; effectiveTo?: string | null; createdAt?: number } = {},
): HabitSchedule {
  const parsedRule = HabitScheduleRuleSchema.parse(rule);
  return HabitScheduleSchema.parse({
    ...parsedRule,
    id: options.id ?? `schedule:${habitId}:${effectiveFrom}`,
    habitId,
    effectiveFrom: DateKeySchema.parse(effectiveFrom),
    effectiveTo: options.effectiveTo ?? null,
    createdAt: options.createdAt ?? Date.now(),
  });
}

export function legacyHabitSchedule(
  habit: Pick<Habit, 'id' | 'frequency' | 'weeklyTarget' | 'createdAt'>,
  effectiveFrom: string,
  id = `legacy:${habit.id}`,
): HabitSchedule {
  const rule: HabitScheduleRule = habit.frequency === 'daily'
    ? { type: 'daily' }
    : { type: 'weeklyTarget', weeklyTarget: habit.weeklyTarget };
  return createHabitSchedule(habit.id, rule, effectiveFrom, { id, createdAt: habit.createdAt });
}

export function validateHabitScheduleHistory(schedules: readonly HabitSchedule[]): HabitSchedule[] {
  const validated = schedules.map((schedule) => HabitScheduleSchema.parse(schedule))
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom) || a.id.localeCompare(b.id));
  if (new Set(validated.map((schedule) => schedule.habitId)).size > 1) {
    throw new Error('Schedule history must belong to one habit.');
  }
  for (let index = 1; index < validated.length; index++) {
    const previous = validated[index - 1];
    const current = validated[index];
    if (previous.effectiveTo === null || previous.effectiveTo >= current.effectiveFrom) {
      throw new Error(`Habit schedules overlap on ${current.effectiveFrom}.`);
    }
  }
  if (validated.filter((schedule) => schedule.effectiveTo === null).length > 1) {
    throw new Error('A habit can have only one current schedule.');
  }
  return validated;
}

export function effectiveHabitSchedule(schedules: readonly HabitSchedule[], date: string): HabitSchedule | undefined {
  const dateKey = DateKeySchema.parse(date);
  return validateHabitScheduleHistory(schedules).find((schedule) =>
    schedule.effectiveFrom <= dateKey && (schedule.effectiveTo === null || schedule.effectiveTo >= dateKey),
  );
}

export function habitScheduleAppliesOnDate(schedule: HabitSchedule, date: string): boolean {
  const dateKey = DateKeySchema.parse(date);
  if (dateKey < schedule.effectiveFrom || schedule.effectiveTo !== null && dateKey > schedule.effectiveTo) return false;
  if (schedule.type === 'daily' || schedule.type === 'weeklyTarget') return true;
  const [year, month, day] = dateKey.split('-').map(Number);
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const isoWeekday = utcDay === 0 ? 7 : utcDay;
  return schedule.weekdays.includes(isoWeekday);
}

export function legacyFieldsForSchedule(rule: HabitScheduleRule): Pick<Habit, 'frequency' | 'weeklyTarget'> {
  const parsed = HabitScheduleRuleSchema.parse(rule);
  if (parsed.type === 'daily') return { frequency: 'daily', weeklyTarget: 7 };
  if (parsed.type === 'weeklyTarget') return { frequency: 'weekly', weeklyTarget: parsed.weeklyTarget };
  return { frequency: 'weekly', weeklyTarget: parsed.weekdays.length };
}
