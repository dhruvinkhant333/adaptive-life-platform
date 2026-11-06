import type { Habit, Project, Task, WidgetType } from '../data/schemas';
import type { ModuleInfo } from '../data/modules';
import { WIDGET_META } from '../data/widgets';

export type SearchType = 'task' | 'project' | 'habit' | 'widget' | 'module' | 'academic' | 'setting';
export interface SearchItem { type: SearchType; id: string; label: string; hint?: string; keywords?: string[]; to?: string }
export interface SearchGroup { type: SearchType; items: SearchItem[] }
export const GROUP_LABELS: Record<SearchType, string> = { task: 'Tasks', project: 'Projects', habit: 'Habits', widget: 'Dashboard widgets', module: 'Destinations', academic: 'Academics', setting: 'Settings' };
const ORDER: SearchType[] = ['task', 'project', 'habit', 'module', 'widget', 'academic', 'setting'];

export function buildSearchItems(src: {
  tasks: Task[];
  projects?: Project[];
  habits: Habit[];
  modules: ModuleInfo[];
  academics: { id: string; label: string; hint?: string }[];
  widgets?: WidgetType[];
}): SearchItem[] {
  return [
    ...src.tasks.map((t): SearchItem => {
      const project = src.projects?.find((item) => item.id === t.projectId);
      return {
        type: 'task', id: t.id, label: t.title, hint: project ? `${project.name} · ${t.category}` : t.category,
        keywords: [t.description, ...t.tags], to: `/plan/task/${encodeURIComponent(t.id)}`,
      };
    }),
    ...(src.projects ?? []).map((project): SearchItem => ({
      type: 'project', id: project.id, label: project.name, hint: project.status === 'archived' ? 'Archived project' : 'Project',
      keywords: [project.description], to: `/plan/projects/${encodeURIComponent(project.id)}`,
    })),
    ...src.habits.map((h): SearchItem => ({ type: 'habit', id: h.id, label: h.name, to: '/habits' })),
    ...src.modules.map((m): SearchItem => ({ type: 'module', id: m.id, label: m.label, hint: m.description, to: m.path })),
    ...(src.widgets ?? Object.keys(WIDGET_META) as WidgetType[]).map((t): SearchItem => ({ type: 'widget', id: t, label: WIDGET_META[t].title, hint: WIDGET_META[t].description, to: `/#widget-${t}` })),
    ...src.academics.map((a): SearchItem => ({ type: 'academic', id: a.id, label: a.label, hint: a.hint, to: '/learn' })),
    ...[
      ['appearance', 'Appearance', 'Theme, accent, density and text scaling'],
      ['dashboard', 'Dashboard settings', 'Manage the current dashboard layout'],
      ['experience-presets', 'Experience presets', 'Minimal, Balanced, Academic, Analyst and RPG layouts'],
      ['modules', 'Module visibility', 'Show or hide modules in navigation'],
      ['notifications', 'Notifications settings', 'Notification availability'],
      ['accessibility', 'Accessibility settings', 'Reduced motion and keyboard access'],
      ['profile', 'Profile settings', 'Local guest profile'],
      ['local-data', 'Local data and backups', 'Export or import a local JSON backup'],
    ].map(([id, label, hint]): SearchItem => ({ type: 'setting', id, label, hint, to: `/settings#settings-${id}` })),
  ];
}
/** Pure and synchronous, so the UI can run it per keystroke without re-rendering anything else. */
export function search(items: SearchItem[], query: string, perGroup = 5): SearchGroup[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const rank = (i: SearchItem) => {
    if (i.label.toLowerCase().startsWith(q)) return 0;
    if (i.label.toLowerCase().includes(q)) return 1;
    if (i.hint?.toLowerCase().includes(q)) return 2;
    if (i.keywords?.some((keyword) => keyword.toLowerCase().includes(q))) return 2;
    return 3;
  };
  return ORDER.map((type) => ({
    type,
    items: items.filter((i) => i.type === type && rank(i) < 3).sort((a, b) => rank(a) - rank(b)).slice(0, perGroup),
  })).filter((g) => g.items.length > 0);
}
