import { z } from 'zod';

export const PrioritySchema = z.enum(['high', 'medium', 'low']);
export const CategorySchema = z.enum(['academic', 'fitness', 'mind', 'work', 'personal']);
export const PlanningStatusSchema = z.enum(['inbox', 'planned']);
export const DateKeySchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .refine((value) => {
    const [year, month, day] = value.split('-').map(Number);
    if (!year || month < 1 || month > 12) return false;
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
    return day >= 1 && day <= daysInMonth;
  }, 'Enter a real calendar date');

export const SubtaskSchema = z.object({ id: z.string(), title: z.string().min(1), done: z.boolean() });
export const TaskV1Schema = z.object({
  id: z.string(),
  title: z.string().trim().min(1, 'Title is required').max(200),
  priority: PrioritySchema,
  category: CategorySchema,
  dueDate: DateKeySchema.nullable(),
  status: z.enum(['open', 'done']),
  completedAt: z.number().nullable(),
  subtasks: z.array(SubtaskSchema),
  createdAt: z.number(),
  updatedAt: z.number(),
});
export const TaskTagsSchema = z.array(z.string().trim().min(1).max(40)).max(30).transform((tags) => {
  const normalized = tags.map((tag) => tag.toLocaleLowerCase('en-US').replace(/\s+/g, ' '));
  return [...new Set(normalized)];
});
export const TaskSchema = TaskV1Schema.extend({
  planningStatus: PlanningStatusSchema.default('planned'),
  projectId: z.string().trim().min(1).nullable().default(null),
  startDate: DateKeySchema.nullable().default(null),
  description: z.string().trim().max(5000).default(''),
  tags: TaskTagsSchema.default([]),
});
export const TaskInputSchema = z.object({
  title: TaskSchema.shape.title,
  planningStatus: PlanningStatusSchema.default('planned'),
  priority: PrioritySchema.default('medium'),
  category: CategorySchema.default('personal'),
  dueDate: DateKeySchema.nullable().default(null),
  projectId: TaskSchema.shape.projectId,
  startDate: TaskSchema.shape.startDate,
  description: TaskSchema.shape.description,
  tags: TaskTagsSchema.default([]),
  subtasks: z.array(z.string().trim().min(1)).default([]),
});

export const ProjectSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1, 'Project name is required').max(100),
  description: z.string().trim().max(2000),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a six-digit hex color'),
  status: z.enum(['active', 'archived']),
  createdAt: z.number().nonnegative(),
  updatedAt: z.number().nonnegative(),
  archivedAt: z.number().nonnegative().nullable(),
}).refine((project) => (project.status === 'archived') === (project.archivedAt !== null), {
  message: 'Archived projects must have an archive timestamp; active projects must not',
  path: ['archivedAt'],
});
export const ProjectInputSchema = z.object({
  name: ProjectSchema.shape.name,
  description: ProjectSchema.shape.description.default(''),
  color: ProjectSchema.shape.color.default('#3B82F6'),
});
export const ProjectUpdateSchema = z.object({
  name: ProjectSchema.shape.name.optional(),
  description: ProjectSchema.shape.description.optional(),
  color: ProjectSchema.shape.color.optional(),
}).refine((patch) => Object.keys(patch).length > 0, 'At least one project field is required');

export const HabitScheduleRuleSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('daily') }),
  z.object({
    type: z.literal('selectedWeekdays'),
    weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7)
      .refine((weekdays) => new Set(weekdays).size === weekdays.length, 'Weekdays must be unique'),
  }),
  z.object({ type: z.literal('weeklyTarget'), weeklyTarget: z.number().int().min(1).max(7) }),
]);
export const HabitScheduleSchema = z.discriminatedUnion('type', [
  z.object({
    id: z.string().trim().min(1),
    habitId: z.string().trim().min(1),
    type: z.literal('daily'),
    effectiveFrom: DateKeySchema,
    effectiveTo: DateKeySchema.nullable(),
    createdAt: z.number().nonnegative(),
  }),
  z.object({
    id: z.string().trim().min(1),
    habitId: z.string().trim().min(1),
    type: z.literal('selectedWeekdays'),
    weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7)
      .refine((weekdays) => new Set(weekdays).size === weekdays.length, 'Weekdays must be unique'),
    effectiveFrom: DateKeySchema,
    effectiveTo: DateKeySchema.nullable(),
    createdAt: z.number().nonnegative(),
  }),
  z.object({
    id: z.string().trim().min(1),
    habitId: z.string().trim().min(1),
    type: z.literal('weeklyTarget'),
    weeklyTarget: z.number().int().min(1).max(7),
    effectiveFrom: DateKeySchema,
    effectiveTo: DateKeySchema.nullable(),
    createdAt: z.number().nonnegative(),
  }),
]).refine(
  (schedule) => schedule.effectiveTo === null || schedule.effectiveTo >= schedule.effectiveFrom,
  { message: 'Schedule end date must be on or after its effective date', path: ['effectiveTo'] },
);
const HabitNameSchema = z.string().trim().min(1).max(100);
const HabitDescriptionSchema = z.string().trim().max(2000);
const HabitRecordSchema = z.object({
  id: z.string(),
  name: HabitNameSchema,
  description: HabitDescriptionSchema.default(''),
  frequency: z.enum(['daily', 'weekly']),
  weeklyTarget: z.number().int().min(1).max(7),
  archived: z.boolean(),
  createdAt: z.number(),
  updatedAt: z.number().nonnegative().optional(),
});
export const HabitSchema = HabitRecordSchema.transform((habit) => ({ ...habit, updatedAt: habit.updatedAt ?? habit.createdAt }));
export const HabitInputSchema = z.object({
  name: HabitNameSchema,
  description: HabitDescriptionSchema.default(''),
  frequency: z.enum(['daily', 'weekly']).default('daily'),
  weeklyTarget: z.number().int().min(1).max(7).default(7),
  schedule: HabitScheduleRuleSchema.optional(),
});
export const HabitUpdateSchema = z.object({
  name: HabitNameSchema.optional(),
  description: HabitDescriptionSchema.optional(),
}).strict().refine((patch) => Object.keys(patch).length > 0, 'At least one habit field is required');
/** One record per habit per calendar day. Progress is always derived from these. */
export const HabitLogSchema = z.object({ id: z.string(), habitId: z.string(), date: DateKeySchema, createdAt: z.number() });

export const RoutineSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(2000).default(''),
  orderingMode: z.enum(['flexible', 'ordered']),
  archived: z.boolean(),
  createdAt: z.number().nonnegative(),
  updatedAt: z.number().nonnegative(),
});
export const RoutineInputSchema = z.object({
  name: RoutineSchema.shape.name,
  description: RoutineSchema.shape.description.default(''),
  orderingMode: RoutineSchema.shape.orderingMode.default('flexible'),
});
export const RoutineUpdateSchema = z.object({
  name: RoutineSchema.shape.name.optional(),
  description: z.string().trim().max(2000).optional(),
  orderingMode: RoutineSchema.shape.orderingMode.optional(),
}).refine((patch) => Object.keys(patch).length > 0, 'At least one routine field is required');
export const RoutineItemSchema = z.object({
  id: z.string().trim().min(1),
  routineId: z.string().trim().min(1),
  habitId: z.string().trim().min(1),
  position: z.number().int().nonnegative(),
  createdAt: z.number().nonnegative(),
  updatedAt: z.number().nonnegative(),
});

/** Elapsed time comes from timestamps. confirmedFocus is the user's own answer and stays null until given. */
export const FocusSessionSchema = z.object({
  id: z.string(),
  startedAt: z.number(),
  durationMs: z.number().int().positive(),
  status: z.enum(['running', 'paused', 'completed', 'abandoned']),
  pausedAt: z.number().nullable(),
  pausedTotalMs: z.number().min(0),
  completedAt: z.number().nullable(),
  confirmedFocus: z.boolean().nullable(),
  linkedTaskId: z.string().nullable().default(null),
  subjectId: z.string().nullable().default(null),
});

export const ThemeSchema = z.enum(['dark', 'light', 'system']);
export const PresetKeySchema = z.enum(['minimal', 'balanced', 'academic', 'analyst', 'rpg']);
export const ModuleIdSchema = z.enum(['plan', 'habits', 'focus', 'learn', 'progress', 'community', 'space', 'extensions']);
export const PreferencesSchema = z.object({
  id: z.literal('prefs'),
  theme: ThemeSchema,
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  density: z.enum(['comfortable', 'compact']),
  fontScale: z.number().min(0.85).max(1.3),
  reducedMotion: z.boolean(),
  hiddenModules: z.array(ModuleIdSchema),
  preset: PresetKeySchema,
  showCompletedTasks: z.boolean().default(false),
  showCompletedByContext: z.record(z.string(), z.boolean()).default({}),
});

export const WidgetTypeSchema = z.enum(['welcome', 'priorities', 'schedule', 'habits', 'focus', 'academic', 'weekly', 'stats', 'xp', 'quests']);
export const WidgetConfigSchema = z.object({
  id: z.string(),
  type: WidgetTypeSchema,
  size: z.enum(['sm', 'md', 'lg']),
  options: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
});
/** id is `preset:<key>` for a preset's working layout or `custom:<uuid>` for a saved personal layout. */
export const LayoutSchema = z.object({
  id: z.string(),
  name: z.string(),
  presetKey: PresetKeySchema.nullable(),
  widgets: z.array(WidgetConfigSchema),
  updatedAt: z.number(),
});

export type Task = z.infer<typeof TaskSchema>;
export type TaskV1 = z.infer<typeof TaskV1Schema>;
export type PlanningStatus = z.infer<typeof PlanningStatusSchema>;
export type TaskInput = z.input<typeof TaskInputSchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type ProjectInput = z.input<typeof ProjectInputSchema>;
export type ProjectUpdate = z.input<typeof ProjectUpdateSchema>;
export type Habit = z.infer<typeof HabitSchema>;
export type HabitInput = z.input<typeof HabitInputSchema>;
export type HabitLog = z.infer<typeof HabitLogSchema>;
export type HabitSchedule = z.infer<typeof HabitScheduleSchema>;
export type HabitScheduleRule = z.infer<typeof HabitScheduleRuleSchema>;
export type HabitUpdate = z.input<typeof HabitUpdateSchema>;
export type Routine = z.infer<typeof RoutineSchema>;
export type RoutineInput = z.input<typeof RoutineInputSchema>;
export type RoutineUpdate = z.input<typeof RoutineUpdateSchema>;
export type RoutineItem = z.infer<typeof RoutineItemSchema>;
export type FocusSession = z.infer<typeof FocusSessionSchema>;
export type Preferences = z.infer<typeof PreferencesSchema>;
export type PresetKey = z.infer<typeof PresetKeySchema>;
export type ModuleId = z.infer<typeof ModuleIdSchema>;
export type WidgetType = z.infer<typeof WidgetTypeSchema>;
export type WidgetConfig = z.infer<typeof WidgetConfigSchema>;
export type Layout = z.infer<typeof LayoutSchema>;
