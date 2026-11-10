import type { WidgetConfig, WidgetType } from './schemas';

export interface WidgetGridBounds {
  minW: number;
  minH: number;
  maxW: number;
  maxH: number;
  defaultW: number;
  defaultH: number;
}

export interface WidgetMeta extends WidgetGridBounds {
  title: string;
  defaultSize: WidgetConfig['size'];
  description: string;
}

export const WIDGET_META: Record<WidgetType, WidgetMeta> = {
  welcome: {
    title: 'Daily overview', defaultSize: 'lg', description: 'Greeting and today’s progress',
    minW: 6, minH: 3, maxW: 12, maxH: 10, defaultW: 12, defaultH: 5,
  },
  priorities: {
    title: 'Today’s Focus', defaultSize: 'md', description: 'Choose up to three tasks for today',
    minW: 3, minH: 2, maxW: 12, maxH: 8, defaultW: 6, defaultH: 4,
  },
  schedule: {
    title: 'Schedule', defaultSize: 'sm', description: 'Unavailable until Life Calendar is connected',
    minW: 3, minH: 3, maxW: 12, maxH: 10, defaultW: 4, defaultH: 4,
  },
  habits: {
    title: 'Habit check-in', defaultSize: 'sm', description: 'Daily habits',
    minW: 3, minH: 3, maxW: 12, maxH: 10, defaultW: 4, defaultH: 5,
  },
  focus: {
    title: 'Focus timer', defaultSize: 'sm', description: 'Start a focus session',
    minW: 3, minH: 3, maxW: 6, maxH: 8, defaultW: 4, defaultH: 5,
  },
  academic: {
    title: 'Academic overview', defaultSize: 'md', description: 'Unavailable until real academic records exist',
    minW: 4, minH: 3, maxW: 12, maxH: 10, defaultW: 6, defaultH: 5,
  },
  weekly: {
    title: 'Weekly progress', defaultSize: 'md', description: 'Tasks completed each day this week',
    minW: 4, minH: 3, maxW: 12, maxH: 8, defaultW: 6, defaultH: 4,
  },
  stats: {
    title: 'Key statistics', defaultSize: 'md', description: 'Counts derived from your records',
    minW: 3, minH: 2, maxW: 12, maxH: 8, defaultW: 6, defaultH: 4,
  },
  xp: {
    title: 'Level and XP', defaultSize: 'sm', description: 'Optional progression',
    minW: 3, minH: 2, maxW: 6, maxH: 6, defaultW: 4, defaultH: 3,
  },
  quests: {
    title: 'Quests', defaultSize: 'md', description: 'Optional daily goals',
    minW: 4, minH: 3, maxW: 12, maxH: 8, defaultW: 6, defaultH: 4,
  },
  projectOverview: {
    title: 'Project overview', defaultSize: 'md', description: 'Progress and open tasks across active projects',
    minW: 4, minH: 3, maxW: 12, maxH: 12, defaultW: 6, defaultH: 5,
  },
  habitConsistency: {
    title: 'Habit consistency', defaultSize: 'md', description: 'Current streaks and weekly adherence across habits',
    minW: 4, minH: 3, maxW: 12, maxH: 12, defaultW: 6, defaultH: 5,
  },
};
