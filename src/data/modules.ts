import type { ModuleId } from './schemas';

export interface ModuleInfo { id: ModuleId; label: string; path: string; description: string; implemented: boolean; group: 'Workspace' | 'Build' | 'Connect' | 'More' }
export const MODULES: ModuleInfo[] = [
  { id: 'plan', label: 'Plan & Organize', path: '/plan', description: 'Tasks, due dates, priorities and subtasks.', implemented: true, group: 'Workspace' },
  { id: 'focus', label: 'Focus', path: '/focus', description: 'A timer that survives reloads, with session history.', implemented: true, group: 'Workspace' },
  { id: 'habits', label: 'Habits & Routines', path: '/habits', description: 'Daily and weekly habits with dated check-ins.', implemented: true, group: 'Build' },
  { id: 'learn', label: 'Learn & Academics', path: '/learn', description: 'Subjects, syllabus units, and topic-level mastery.', implemented: true, group: 'Build' },
  { id: 'progress', label: 'Progress & Reflection', path: '/progress', description: 'Weekly review and trends. Preview only.', implemented: false, group: 'Build' },
  { id: 'community', label: 'Community', path: '/community', description: 'Optional study groups. Not built yet.', implemented: false, group: 'Connect' },
  { id: 'space', label: 'Progression & Personal Space', path: '/space', description: 'Optional XP and achievements. Preview only.', implemented: false, group: 'More' },
  { id: 'extensions', label: 'Extensions & Integrations', path: '/extensions', description: 'Calendar and tool connections. Not built yet.', implemented: false, group: 'More' },
];
/** Mobile bottom navigation. Discover is a hub of all modules, not a link to Community. */
export const MOBILE_NAV = [
  { id: 'today', label: 'Today', path: '/' },
  { id: 'plan', label: 'Plan', path: '/plan' },
  { id: 'focus', label: 'Focus', path: '/focus' },
  { id: 'discover', label: 'Discover', path: '/discover' },
  { id: 'more', label: 'More', path: '/more' },
] as const;
export const DESKTOP_NAV = [
  { id: 'today', label: 'Today', path: '/', moduleId: null },
  { id: 'plan', label: 'Plan', path: '/plan', moduleId: 'plan' },
  { id: 'calendar', label: 'Calendar', path: '/plan/calendar', moduleId: null },
  { id: 'habits', label: 'Habits', path: '/habits', moduleId: 'habits' },
  { id: 'focus', label: 'Focus', path: '/focus', moduleId: 'focus' },
  { id: 'learn', label: 'Learn', path: '/learn', moduleId: 'learn' },
  { id: 'discover', label: 'Discover', path: '/discover', moduleId: null },
] as const;
export const visibleDesktopNav = (hidden: ModuleId[]) =>
  DESKTOP_NAV.filter((item) => item.moduleId === null || !hidden.includes(item.moduleId));
export const visibleModules = (hidden: ModuleId[]) => MODULES.filter((m) => !hidden.includes(m.id));
