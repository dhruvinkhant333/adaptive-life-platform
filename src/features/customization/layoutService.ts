import type { Layout, PresetKey, WidgetConfig } from '../../data/schemas';
import { PRESET_LABELS, defaultWidgets } from '../../data/presets';
import type { LayoutRepository } from '../../data/repositories/types';
import { newId } from '../../utils/id';
import { deriveCanonicalLayout } from '../../utils/layoutEngine';

const presetId = (key: PresetKey) => `preset:${key}`;

/**
 * Upgrades legacy pre-canvas layouts (which lacked dailyPlan and calendarCompact in their widget list)
 * by merging missing core widgets from preset defaults so user tasks and calendar remain visible.
 */
export function upgradeLegacyLayout(saved: WidgetConfig[], key: PresetKey): WidgetConfig[] {
  const hasUnifiedCore = saved.some((w) => w.type === 'dailyPlan' || w.type === 'calendarCompact');
  if (hasUnifiedCore) {
    return deriveCanonicalLayout(saved);
  }

  // Legacy layout detected: merge missing core widgets from preset defaults
  const defaults = defaultWidgets(key);
  const existingTypes = new Set(saved.map((w) => w.type));
  const missingCore = defaults.filter((w) => !existingTypes.has(w.type));

  return deriveCanonicalLayout([...saved, ...missingCore]);
}

/** Each preset keeps its own saved layout; falls back to the preset default if never customized. */
export async function loadPresetLayout(repo: LayoutRepository, key: PresetKey): Promise<WidgetConfig[]> {
  const saved = await repo.get(presetId(key));
  if (!saved) return defaultWidgets(key);

  // If already stamped version >= 2, respect user customizations exactly (no legacy re-upgrades)
  if (saved.version && saved.version >= 2) {
    return deriveCanonicalLayout(saved.widgets);
  }

  // Legacy layout (version undefined or 1): perform one-time upgrade and stamp version: 2
  const upgradedWidgets = upgradeLegacyLayout(saved.widgets, key);
  const upgradedLayout: Layout = {
    ...saved,
    widgets: upgradedWidgets,
    version: 2,
    updatedAt: Date.now(),
  };
  await repo.save(upgradedLayout);
  return upgradedWidgets;
}

export const savePresetLayout = (repo: LayoutRepository, key: PresetKey, widgets: WidgetConfig[]) =>
  repo.save({
    id: presetId(key),
    name: PRESET_LABELS[key],
    presetKey: key,
    widgets: deriveCanonicalLayout(widgets),
    version: 2,
    updatedAt: Date.now(),
  });

export const resetPresetLayout = (repo: LayoutRepository, key: PresetKey) => repo.remove(presetId(key));

export async function saveCustomLayout(repo: LayoutRepository, name: string, widgets: WidgetConfig[]): Promise<Layout> {
  const layout: Layout = {
    id: `custom:${newId()}`,
    name,
    presetKey: null,
    widgets: deriveCanonicalLayout(widgets),
    version: 2,
    updatedAt: Date.now(),
  };
  await repo.save(layout);
  return layout;
}
