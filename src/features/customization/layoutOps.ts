import type { WidgetConfig, WidgetType } from '../../data/schemas';
import { WIDGET_META } from '../../data/widgets';

export const addWidget = (ws: WidgetConfig[], type: WidgetType): WidgetConfig[] =>
  ws.some((x) => x.type === type) ? ws : [...ws, { id: type, type, size: WIDGET_META[type].defaultSize, options: {} }];
export const removeWidget = (ws: WidgetConfig[], id: string): WidgetConfig[] => ws.filter((x) => x.id !== id);
export function moveWidget(ws: WidgetConfig[], id: string, delta: -1 | 1): WidgetConfig[] {
  const i = ws.findIndex((x) => x.id === id), j = i + delta;
  if (i < 0 || j < 0 || j >= ws.length) return ws;
  const next = [...ws];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}
export const resizeWidget = (ws: WidgetConfig[], id: string, size: WidgetConfig['size']): WidgetConfig[] =>
  ws.map((x) => (x.id === id ? { ...x, size } : x));
export const setWidgetOption = (ws: WidgetConfig[], id: string, key: string, value: string | number | boolean): WidgetConfig[] =>
  ws.map((x) => (x.id === id ? { ...x, options: { ...x.options, [key]: value } } : x));
export const availableWidgets = (ws: WidgetConfig[]): WidgetType[] => {
  const unavailable = new Set<WidgetType>(['schedule', 'academic', 'stats', 'xp', 'quests', 'priorities']);
  return (Object.keys(WIDGET_META) as WidgetType[]).filter((t) => !unavailable.has(t) && !ws.some((x) => x.type === t));
};
