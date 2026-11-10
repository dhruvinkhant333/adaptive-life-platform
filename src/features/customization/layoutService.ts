import type { Layout, PresetKey, WidgetConfig } from '../../data/schemas';
import { PRESET_LABELS, defaultWidgets } from '../../data/presets';
import type { LayoutRepository } from '../../data/repositories/types';
import { newId } from '../../utils/id';
import { deriveCanonicalLayout } from '../../utils/layoutEngine';

const presetId = (key: PresetKey) => `preset:${key}`;
/** Each preset keeps its own saved layout; falls back to the preset default if never customized. */
export async function loadPresetLayout(repo: LayoutRepository, key: PresetKey): Promise<WidgetConfig[]> {
  const saved = await repo.get(presetId(key));
  return saved ? deriveCanonicalLayout(saved.widgets) : defaultWidgets(key);
}
export const savePresetLayout = (repo: LayoutRepository, key: PresetKey, widgets: WidgetConfig[]) =>
  repo.save({ id: presetId(key), name: PRESET_LABELS[key], presetKey: key, widgets: deriveCanonicalLayout(widgets), updatedAt: Date.now() });
export const resetPresetLayout = (repo: LayoutRepository, key: PresetKey) => repo.remove(presetId(key));
export async function saveCustomLayout(repo: LayoutRepository, name: string, widgets: WidgetConfig[]): Promise<Layout> {
  const layout: Layout = { id: `custom:${newId()}`, name, presetKey: null, widgets: deriveCanonicalLayout(widgets), updatedAt: Date.now() };
  await repo.save(layout);
  return layout;
}
