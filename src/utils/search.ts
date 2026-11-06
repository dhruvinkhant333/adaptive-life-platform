import type { Habit, Task, WidgetType } from '../data/schemas';
import type { ModuleInfo } from '../data/modules';
import { WIDGET_META } from '../data/widgets';

export type SearchType = 'task' | 'habit' | 'widget' | 'module' | 'academic';
export interface SearchItem { type: SearchType; id: string; label: string; hint?: string; to?: string }
export interface SearchGroup { type: SearchType; items: SearchItem[] }
export const GROUP_LABELS: Record<SearchType, string> = { task: 'Tasks', habit: 'Habits', widget: 'Dashboard widgets', module: 'Destinations', academic: 'Academics' };
const ORDER: SearchType[] = ['task', 'habit', 'module', 'widget', 'academic'];

export function buildSearchItems(src: { tasks: Task[]; habits: Habit[]; modules: ModuleInfo[]; academics: { id: string; label: string; hint?: string }[] }): SearchItem[] {
  return [
    ...src.tasks.map((t): SearchItem => ({ type: 'task', id: t.id, label: t.title, hint: t.category, to: '/plan' })),
    ...src.habits.map((h): SearchItem => ({ type: 'habit', id: h.id, label: h.name, to: '/habits' })),
    ...src.modules.map((m): SearchItem => ({ type: 'module', id: m.id, label: m.label, hint: m.description, to: m.path })),
    ...(Object.keys(WIDGET_META) as WidgetType[]).map((t): SearchItem => ({ type: 'widget', id: t, label: WIDGET_META[t].title, hint: WIDGET_META[t].description, to: '/' })),
    ...src.academics.map((a): SearchItem => ({ type: 'academic', id: a.id, label: a.label, hint: a.hint, to: '/learn' })),
  ];
}
/** Pure and synchronous, so the UI can run it per keystroke without re-rendering anything else. */
export function search(items: SearchItem[], query: string, perGroup = 5): SearchGroup[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const rank = (i: SearchItem) => (i.label.toLowerCase().startsWith(q) ? 0 : i.label.toLowerCase().includes(q) ? 1 : i.hint?.toLowerCase().includes(q) ? 2 : 3);
  return ORDER.map((type) => ({
    type,
    items: items.filter((i) => i.type === type && rank(i) < 3).sort((a, b) => rank(a) - rank(b)).slice(0, perGroup),
  })).filter((g) => g.items.length > 0);
}
