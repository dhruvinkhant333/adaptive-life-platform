import type { PresetKey, WidgetConfig, WidgetType } from './schemas';
import { WIDGET_META } from './widgets';

const w = (type: WidgetType, size?: WidgetConfig['size']): WidgetConfig => ({ id: type, type, size: size ?? WIDGET_META[type].defaultSize, options: {} });

export const PRESET_LABELS: Record<PresetKey, string> = { minimal: 'Minimal', balanced: 'Balanced', academic: 'Academic', analyst: 'Analyst', rpg: 'RPG' };
const DEFAULTS: Record<PresetKey, () => WidgetConfig[]> = {
  minimal: () => [w('welcome'), w('priorities'), w('habits'), w('focus')],
  balanced: () => [w('welcome'), w('priorities'), w('schedule'), w('habits'), w('focus'), w('academic'), w('weekly')],
  academic: () => [w('welcome'), w('academic'), w('priorities'), w('focus'), w('schedule'), w('weekly')],
  analyst: () => [w('welcome'), w('weekly'), w('stats'), w('priorities'), w('habits'), w('focus')],
  rpg: () => [w('welcome'), w('xp'), w('quests'), w('habits'), w('priorities'), w('focus')],
};
/** Always returns a fresh copy so edits never mutate the defaults. */
export const defaultWidgets = (key: PresetKey): WidgetConfig[] => DEFAULTS[key]();
