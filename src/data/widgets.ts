import type { WidgetConfig, WidgetType } from './schemas';

export interface WidgetMeta { title: string; defaultSize: WidgetConfig['size']; description: string }
export const WIDGET_META: Record<WidgetType, WidgetMeta> = {
  welcome: { title: 'Daily overview', defaultSize: 'lg', description: 'Greeting and today\u2019s progress' },
  priorities: { title: 'Today\u2019s Focus', defaultSize: 'md', description: 'Choose up to three tasks for today' },
  schedule: { title: 'Schedule', defaultSize: 'sm', description: 'Unavailable until Life Calendar is connected' },
  habits: { title: 'Habit check-in', defaultSize: 'sm', description: 'Daily habits' },
  focus: { title: 'Focus timer', defaultSize: 'sm', description: 'Start a focus session' },
  academic: { title: 'Academic overview', defaultSize: 'md', description: 'Unavailable until real academic records exist' },
  weekly: { title: 'Weekly progress', defaultSize: 'md', description: 'Tasks completed each day this week' },
  stats: { title: 'Key statistics', defaultSize: 'md', description: 'Counts derived from your records' },
  xp: { title: 'Level and XP', defaultSize: 'sm', description: 'Optional progression' },
  quests: { title: 'Quests', defaultSize: 'md', description: 'Optional daily goals' },
};
