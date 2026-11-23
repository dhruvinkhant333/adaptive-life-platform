import type { Habit, Project, Task, WidgetType, NoteRecord, Subject, SyllabusTopic } from '../data/schemas';
import type { ModuleInfo } from '../data/modules';
import { WIDGET_META } from '../data/widgets';

export type SearchType = 'task' | 'project' | 'habit' | 'note' | 'academic' | 'module' | 'widget' | 'setting';
export interface SearchItem { type: SearchType; id: string; label: string; hint?: string; keywords?: string[]; to?: string }
export interface SearchGroup { type: SearchType; items: SearchItem[] }
export const GROUP_LABELS: Record<SearchType, string> = {
  task: 'Tasks',
  project: 'Projects',
  habit: 'Habits',
  note: 'Personal notes',
  academic: 'Academics',
  module: 'Destinations',
  widget: 'Dashboard widgets',
  setting: 'Settings',
};
const ORDER: SearchType[] = ['task', 'project', 'habit', 'note', 'academic', 'module', 'widget', 'setting'];

export function buildSearchItems(src: {
  tasks: Task[];
  projects?: Project[];
  habits: Habit[];
  notes?: NoteRecord[];
  modules: ModuleInfo[];
  subjects?: Subject[];
  topics?: Array<SyllabusTopic & { subjectName?: string }>;
  academics?: { id: string; label: string; hint?: string; keywords?: string[]; to?: string }[];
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
    ...(src.notes ?? []).map((n): SearchItem => {
      let label = n.title.trim();
      if (!label) {
        if (n.type === 'checklist') {
          label = n.items[0]?.text ? `Checklist: ${n.items[0].text.slice(0, 40)}` : 'Empty checklist';
        } else {
          const firstLine = n.content.trim().split('\n')[0]?.trim();
          label = firstLine ? firstLine.slice(0, 40) : (n.type === 'stickyNote' ? 'Sticky Note' : 'Quick Note');
        }
      }
      const typeLabel = n.type === 'checklist' ? 'Checklist' : n.type === 'stickyNote' ? 'Sticky Note' : 'Quick Note';
      const preview = n.type === 'checklist'
        ? `${n.items.length} ${n.items.length === 1 ? 'item' : 'items'}`
        : n.content.trim().slice(0, 60);
      const hint = preview ? `${typeLabel} · ${preview}` : `${typeLabel} · Note`;
      const keywords = n.type === 'checklist'
        ? n.items.map((i) => i.text.slice(0, 100))
        : [n.content.slice(0, 300)];
      const to = n.subjectId
        ? `/learn/subjects/${encodeURIComponent(n.subjectId)}?tab=notes`
        : `/?noteId=${encodeURIComponent(n.id)}#note-${encodeURIComponent(n.id)}`;
      return {
        type: 'note',
        id: n.id,
        label,
        hint,
        keywords,
        to,
      };
    }),
    ...(src.subjects ?? []).map((s): SearchItem => ({
      type: 'academic',
      id: `subject:${s.id}`,
      label: s.name,
      hint: s.code ? `${s.code} · Subject` : 'Subject',
      keywords: [s.code].filter(Boolean) as string[],
      to: `/learn/subjects/${encodeURIComponent(s.id)}`,
    })),
    ...(src.topics ?? []).map((t): SearchItem => ({
      type: 'academic',
      id: `topic:${t.id}`,
      label: t.title,
      hint: `${t.subjectName ?? 'Subject'} · Topic`,
      keywords: [t.subjectName].filter(Boolean) as string[],
      to: `/learn/subjects/${encodeURIComponent(t.subjectId)}?topicId=${encodeURIComponent(t.id)}`,
    })),
    ...(src.academics ?? []).map((a): SearchItem => ({
      type: 'academic',
      id: a.id,
      label: a.label,
      hint: a.hint,
      keywords: a.keywords,
      to: a.to ?? '/learn',
    })),
    ...src.modules.map((m): SearchItem => ({ type: 'module', id: m.id, label: m.label, hint: m.description, to: m.path })),
    ...(src.widgets ?? Object.keys(WIDGET_META) as WidgetType[]).map((t): SearchItem => ({ type: 'widget', id: t, label: WIDGET_META[t].title, hint: WIDGET_META[t].description, to: `/#widget-${t}` })),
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
