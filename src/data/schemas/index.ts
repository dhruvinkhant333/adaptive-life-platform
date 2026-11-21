import { z } from 'zod';
import { DateKeySchema } from './dateKey';
export { DateKeySchema };

export const PrioritySchema = z.enum(['high', 'medium', 'low']);
export const CategorySchema = z.enum(['academic', 'fitness', 'mind', 'work', 'personal']);
export const PlanningStatusSchema = z.enum(['inbox', 'planned']);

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
  subjectId: z.string().trim().min(1).nullable().default(null),
  topicId: z.string().trim().min(1).nullable().default(null),
  assessmentId: z.string().trim().min(1).nullable().default(null),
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
  subjectId: TaskSchema.shape.subjectId,
  topicId: TaskSchema.shape.topicId,
  assessmentId: TaskSchema.shape.assessmentId,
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

export const PersonalEventCategorySchema = z.enum([
  'birthday', 'anniversary', 'appointment', 'meeting', 'travel', 'celebration', 'personal', 'other',
]);
export const PersonalEventRecurrenceSchema = z.object({
  type: z.literal('yearly'),
  month: z.number().int().min(1).max(12),
  day: z.number().int().min(1).max(31),
  leapDayPolicy: z.literal('february28').default('february28'),
}).superRefine((rule, context) => {
  const date = DateKeySchema.safeParse(`2000-${String(rule.month).padStart(2, '0')}-${String(rule.day).padStart(2, '0')}`);
  if (!date.success) context.addIssue({ code: 'custom', message: 'Recurrence must use a real month/day combination', path: ['day'] });
});
const PersonalEventCommonShape = {
  id: z.string().trim().min(1),
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: z.string().trim().max(5000).default(''),
  category: PersonalEventCategorySchema,
  location: z.string().trim().max(500).nullable().default(null),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().default(null),
  reminderOffsets: z.array(z.number().int().min(1).max(525600)).max(10).default([])
    .refine((offsets) => new Set(offsets).size === offsets.length, 'Reminder offsets must be unique'),
  recurrence: PersonalEventRecurrenceSchema.nullable().default(null),
  createdAt: z.number().nonnegative(),
  updatedAt: z.number().nonnegative(),
};
const PersonalEventInputCommonShape = {
  title: PersonalEventCommonShape.title,
  description: PersonalEventCommonShape.description,
  category: PersonalEventCommonShape.category,
  location: PersonalEventCommonShape.location,
  color: PersonalEventCommonShape.color,
  reminderOffsets: PersonalEventCommonShape.reminderOffsets,
  recurrence: PersonalEventCommonShape.recurrence,
};
const PersonalEventAllDaySchema = z.object({
  ...PersonalEventCommonShape,
  type: z.literal('allDay'),
  startDate: DateKeySchema,
  endDate: DateKeySchema,
}).superRefine((event, context) => {
  if (event.endDate < event.startDate) {
    context.addIssue({ code: 'custom', message: 'Event end date must be on or after its start date', path: ['endDate'] });
  }
  if (event.recurrence && (event.category !== 'birthday' && event.category !== 'anniversary')) {
    context.addIssue({ code: 'custom', message: 'Yearly recurrence is supported for birthdays and anniversaries', path: ['recurrence'] });
  }
  if (event.recurrence && (Number(event.startDate.slice(5, 7)) !== event.recurrence.month
    || Number(event.startDate.slice(8, 10)) !== event.recurrence.day)) {
    context.addIssue({ code: 'custom', message: 'Yearly recurrence must match the event start month and day', path: ['recurrence'] });
  }
});
const PersonalEventTimedSchema = z.object({
  ...PersonalEventCommonShape,
  type: z.literal('timed'),
  startDate: DateKeySchema,
  endDate: DateKeySchema,
  startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:mm'),
  endTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:mm'),
  timeZone: z.string().min(1),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
}).superRefine((event, context) => {
  if (event.endDate < event.startDate) {
    context.addIssue({ code: 'custom', message: 'Event end date must be on or after its start date', path: ['endDate'] });
  }
  if (Date.parse(event.endAt) <= Date.parse(event.startAt)) {
    context.addIssue({ code: 'custom', message: 'Timed event end must follow its start', path: ['endAt'] });
  }
  if (event.recurrence) {
    context.addIssue({
      code: 'custom',
      message: 'Yearly recurrence is supported only for all-day birthdays and anniversaries',
      path: ['recurrence'],
    });
  }
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: event.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
  } catch {
    context.addIssue({ code: 'custom', message: 'Enter a valid IANA time-zone identifier', path: ['timeZone'] });
    return;
  }
  const matchesLocalTime = (instant: string, date: string, time: string) => {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(instant)).map(({ type, value }) => [type, value]));
    return `${parts.year}-${parts.month}-${parts.day}` === date && `${parts.hour}:${parts.minute}` === time;
  };
  if (!matchesLocalTime(event.startAt, event.startDate, event.startTime)) {
    context.addIssue({ code: 'custom', message: 'Start instant must match its local date and time in the selected time zone', path: ['startAt'] });
  }
  if (!matchesLocalTime(event.endAt, event.endDate, event.endTime)) {
    context.addIssue({ code: 'custom', message: 'End instant must match its local date and time in the selected time zone', path: ['endAt'] });
  }
});
export const PersonalEventSchema = z.discriminatedUnion('type', [
  PersonalEventAllDaySchema, PersonalEventTimedSchema,
]);
export const PersonalEventInputSchema = z.discriminatedUnion('type', [
  z.object({
    ...PersonalEventInputCommonShape, type: z.literal('allDay'), startDate: DateKeySchema, endDate: DateKeySchema,
  }),
  z.object({
    ...PersonalEventInputCommonShape, type: z.literal('timed'), startDate: DateKeySchema, endDate: DateKeySchema,
    recurrence: z.null().default(null),
    startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:mm'),
    endTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:mm'),
    timeZone: z.string().min(1), startAt: z.string().datetime(), endAt: z.string().datetime(),
  }),
]);
export const PersonalEventUpdateSchema = z.object({
  title: PersonalEventAllDaySchema.shape.title.optional(),
  description: PersonalEventAllDaySchema.shape.description.optional(),
  category: PersonalEventCategorySchema.optional(),
  type: z.enum(['allDay', 'timed']).optional(),
  startDate: DateKeySchema.optional(),
  endDate: DateKeySchema.optional(),
  startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).optional(),
  endTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).optional(),
  timeZone: z.string().min(1).optional(),
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime().optional(),
  location: z.string().trim().max(500).nullable().optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  reminderOffsets: PersonalEventAllDaySchema.shape.reminderOffsets.optional(),
  recurrence: PersonalEventRecurrenceSchema.nullable().optional(),
}).strict()
  .refine((patch) => Object.keys(patch).length > 0, 'At least one event field is required')
  .refine((patch) => patch.recurrence == null || patch.type === 'allDay', {
    message: 'Yearly recurrence updates must explicitly target an all-day event',
    path: ['recurrence'],
  });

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
  topicId: z.string().trim().min(1).nullable().default(null),
  studyBlockId: z.string().trim().min(1).nullable().default(null),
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
  todayFocus: z.object({
    date: DateKeySchema,
    taskIds: z.array(z.string().trim().min(1)).refine((ids) => new Set(ids).size === ids.length, 'Focus task IDs must be unique'),
  }).nullable().default(null),
});

export const WidgetTypeSchema = z.enum([
  'welcome', 'priorities', 'schedule', 'habits', 'focus', 'academic', 'weekly', 'stats', 'xp', 'quests',
  'projectOverview', 'habitConsistency',
  'dailyPlan', 'calendarCompact', 'upNext',
  'quickNote', 'stickyNote', 'checklist',
]);
export const WidgetGridSchema = z.object({
  x: z.number().int().min(0).max(11),
  y: z.number().int().min(0),
  w: z.number().int().min(1).max(12),
  h: z.number().int().min(1),
}).refine((g) => g.x + g.w <= 12, {
  message: 'Widget column span exceeds the 12-column grid limit',
});

export const WidgetConfigSchema = z.object({
  id: z.string(),
  type: WidgetTypeSchema,
  size: z.enum(['sm', 'md', 'lg']),
  grid: WidgetGridSchema.optional(),
  options: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
});
/** id is `preset:<key>` for a preset's working layout or `custom:<uuid>` for a saved personal layout. */
export const LayoutSchema = z.object({
  id: z.string(),
  name: z.string(),
  presetKey: PresetKeySchema.nullable(),
  widgets: z.array(WidgetConfigSchema),
  version: z.number().int().min(1).optional(),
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
export type PersonalEvent = z.infer<typeof PersonalEventSchema>;
export type PersonalEventInput = z.input<typeof PersonalEventInputSchema>;
export type PersonalEventUpdate = z.input<typeof PersonalEventUpdateSchema>;
export type PersonalEventRecurrence = z.infer<typeof PersonalEventRecurrenceSchema>;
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
export type WidgetGrid = z.infer<typeof WidgetGridSchema>;
export type WidgetConfig = z.infer<typeof WidgetConfigSchema>;
export type Layout = z.infer<typeof LayoutSchema>;

// Notes Domain Schemas
export const NoteTypeSchema = z.enum(['quickNote', 'stickyNote', 'checklist']);
export type NoteType = z.infer<typeof NoteTypeSchema>;

export const StickyColorSchema = z.enum([
  'yellow',
  'green',
  'blue',
  'purple',
  'pink',
  'neutral',
]);
export type StickyColor = z.infer<typeof StickyColorSchema>;

export const ChecklistItemSchema = z.object({
  id: z.string().trim().min(1, 'Item ID cannot be empty'),
  text: z.string().trim().min(1, 'Item text cannot be empty').max(500, 'Item text cannot exceed 500 characters'),
  done: z.boolean().default(false),
  position: z.number().int().min(0),
  createdAt: z.number().int(),
  completedAt: z.number().int().nullable().default(null),
});
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;

export const ChecklistItemInputSchema = z.object({
  id: z.string().trim().min(1).optional(),
  text: z.string().trim().min(1).max(500),
  done: z.boolean().optional().default(false),
});
export type ChecklistItemInput = z.input<typeof ChecklistItemInputSchema>;

const BaseNoteFields = {
  id: z.string().trim().min(1, 'Note ID is required'),
  title: z.string().trim().max(200, 'Title cannot exceed 200 characters').default(''),
  pinned: z.boolean().default(false),
  projectId: z.string().trim().min(1).nullable().default(null),
  taskId: z.string().trim().min(1).nullable().default(null),
  subjectId: z.string().trim().min(1).nullable().default(null),
  topicId: z.string().trim().min(1).nullable().default(null),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
};

export const QuickNoteRecordSchema = z.object({
  ...BaseNoteFields,
  type: z.literal('quickNote'),
  content: z.string().max(20000, 'quickNote content cannot exceed 20,000 characters').default(''),
  color: z.literal('neutral').default('neutral'),
  items: z.array(ChecklistItemSchema).max(0, 'quickNote cannot contain checklist items').default([]),
});

export const StickyNoteRecordSchema = z.object({
  ...BaseNoteFields,
  type: z.literal('stickyNote'),
  content: z.string().max(2000, 'stickyNote content cannot exceed 2,000 characters').default(''),
  color: StickyColorSchema.default('yellow'),
  items: z.array(ChecklistItemSchema).max(0, 'stickyNote cannot contain checklist items').default([]),
});

export const ChecklistRecordSchema = z.object({
  ...BaseNoteFields,
  type: z.literal('checklist'),
  content: z.literal('', { message: 'checklist content must be empty' }).default(''),
  color: z.literal('neutral').default('neutral'),
  items: z.array(ChecklistItemSchema).max(100, 'checklist cannot exceed 100 items').default([]),
});

export const NoteRecordSchema = z.discriminatedUnion('type', [
  QuickNoteRecordSchema,
  StickyNoteRecordSchema,
  ChecklistRecordSchema,
]).refine((note) => note.updatedAt >= note.createdAt, {
  message: 'updatedAt cannot be earlier than createdAt',
  path: ['updatedAt'],
}).refine((note) => {
  if (note.type !== 'checklist') return true;
  const ids = note.items.map((i) => i.id);
  return new Set(ids).size === ids.length;
}, {
  message: 'Checklist item IDs must be unique within a note',
  path: ['items'],
});

export type NoteRecord = z.infer<typeof NoteRecordSchema>;
export type QuickNoteRecord = z.infer<typeof QuickNoteRecordSchema>;
export type StickyNoteRecord = z.infer<typeof StickyNoteRecordSchema>;
export type ChecklistRecord = z.infer<typeof ChecklistRecordSchema>;

export const QuickNoteCreateInputSchema = z.object({
  id: z.string().optional(),
  type: z.literal('quickNote'),
  title: z.string().trim().max(200).optional(),
  content: z.string().max(20000).optional(),
  pinned: z.boolean().optional(),
  projectId: z.string().trim().min(1).nullable().optional(),
  taskId: z.string().trim().min(1).nullable().optional(),
  subjectId: z.string().trim().min(1).nullable().optional(),
  topicId: z.string().trim().min(1).nullable().optional(),
});

export const StickyNoteCreateInputSchema = z.object({
  id: z.string().optional(),
  type: z.literal('stickyNote'),
  title: z.string().trim().max(200).optional(),
  content: z.string().max(2000).optional(),
  color: StickyColorSchema.optional(),
  pinned: z.boolean().optional(),
  projectId: z.string().trim().min(1).nullable().optional(),
  taskId: z.string().trim().min(1).nullable().optional(),
  subjectId: z.string().trim().min(1).nullable().optional(),
  topicId: z.string().trim().min(1).nullable().optional(),
});

export const ChecklistCreateInputSchema = z.object({
  id: z.string().optional(),
  type: z.literal('checklist'),
  title: z.string().trim().max(200).optional(),
  items: z.array(ChecklistItemInputSchema).max(100).optional(),
  pinned: z.boolean().optional(),
  projectId: z.string().trim().min(1).nullable().optional(),
  taskId: z.string().trim().min(1).nullable().optional(),
  subjectId: z.string().trim().min(1).nullable().optional(),
  topicId: z.string().trim().min(1).nullable().optional(),
});

export const NoteCreateInputSchema = z.discriminatedUnion('type', [
  QuickNoteCreateInputSchema,
  StickyNoteCreateInputSchema,
  ChecklistCreateInputSchema,
]);
export type NoteCreateInput = z.input<typeof NoteCreateInputSchema>;

export const NoteUpdateInputSchema = z.object({
  title: z.string().trim().max(200).optional(),
  content: z.string().max(20000).optional(),
  color: StickyColorSchema.optional(),
  pinned: z.boolean().optional(),
  projectId: z.string().trim().min(1).nullable().optional(),
  taskId: z.string().trim().min(1).nullable().optional(),
  subjectId: z.string().trim().min(1).nullable().optional(),
  topicId: z.string().trim().min(1).nullable().optional(),
});
export type NoteUpdateInput = z.input<typeof NoteUpdateInputSchema>;

export * from './academic';
export * from './academicAssessments';
export * from './studyPlanBlocks';
