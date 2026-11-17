import type { PresetKey, WidgetConfig, WidgetType } from './schemas';
import { WIDGET_REGISTRY } from './widgets';

const w = (
  type: WidgetType,
  grid?: { x: number; y: number; w: number; h: number },
  size?: WidgetConfig['size'],
): WidgetConfig => ({
  id: type,
  type,
  size: size ?? WIDGET_REGISTRY[type]?.defaultSize ?? 'md',
  grid: grid ?? {
    x: 0,
    y: 0,
    w: WIDGET_REGISTRY[type]?.defaultW ?? 6,
    h: WIDGET_REGISTRY[type]?.defaultH ?? 4,
  },
  options: {},
});

export const PRESET_LABELS: Record<PresetKey, string> = {
  minimal: 'Minimal',
  balanced: 'Balanced',
  academic: 'Academic',
  analyst: 'Analyst',
  rpg: 'RPG',
};

const DEFAULTS: Record<PresetKey, () => WidgetConfig[]> = {
  minimal: () => [
    w('welcome', { x: 0, y: 0, w: 12, h: 4 }, 'lg'),
    w('focus', { x: 0, y: 4, w: 5, h: 4 }, 'md'),
    w('habits', { x: 5, y: 4, w: 7, h: 4 }, 'md'),
    w('dailyPlan', { x: 0, y: 8, w: 12, h: 8 }, 'lg'),
  ],
  balanced: () => [
    w('welcome', { x: 0, y: 0, w: 7, h: 4 }, 'lg'),
    w('calendarCompact', { x: 7, y: 0, w: 5, h: 5 }, 'md'),
    w('dailyPlan', { x: 0, y: 4, w: 7, h: 8 }, 'lg'),
    w('focus', { x: 7, y: 5, w: 5, h: 4 }, 'md'),
    w('habits', { x: 7, y: 9, w: 5, h: 4 }, 'md'),
    w('upNext', { x: 7, y: 13, w: 5, h: 3 }, 'sm'),
    w('weekly', { x: 0, y: 12, w: 6, h: 5 }, 'md'),
  ],
  academic: () => [
    w('calendarCompact', { x: 0, y: 0, w: 5, h: 5 }, 'md'),
    w('focus', { x: 5, y: 0, w: 7, h: 5 }, 'md'),
    w('dailyPlan', { x: 0, y: 5, w: 8, h: 8 }, 'lg'),
    w('habits', { x: 8, y: 5, w: 4, h: 4 }, 'sm'),
    w('weekly', { x: 8, y: 9, w: 4, h: 4 }, 'sm'),
  ],
  analyst: () => [
    w('weekly', { x: 0, y: 0, w: 6, h: 5 }, 'md'),
    w('habitConsistency', { x: 6, y: 0, w: 6, h: 4 }, 'md'),
    w('dailyPlan', { x: 0, y: 5, w: 7, h: 8 }, 'lg'),
    w('projectOverview', { x: 7, y: 5, w: 5, h: 5 }, 'md'),
    w('focus', { x: 7, y: 10, w: 5, h: 4 }, 'md'),
  ],
  rpg: () => [
    w('welcome', { x: 0, y: 0, w: 7, h: 4 }, 'lg'),
    w('focus', { x: 7, y: 0, w: 5, h: 4 }, 'md'),
    w('dailyPlan', { x: 0, y: 4, w: 7, h: 8 }, 'lg'),
    w('habits', { x: 7, y: 4, w: 5, h: 4 }, 'md'),
    w('weekly', { x: 0, y: 12, w: 6, h: 5 }, 'md'),
  ],
};

/** Always returns a fresh copy so edits never mutate the defaults. */
export const defaultWidgets = (key: PresetKey): WidgetConfig[] => DEFAULTS[key]();
