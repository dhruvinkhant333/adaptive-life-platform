import { describe, expect, it } from 'vitest';
import { WIDGET_REGISTRY } from '../data/widgets';
import { defaultWidgets } from '../data/presets';
import type { WidgetConfig, PresetKey, WidgetType } from '../data/schemas';
import {
  deriveCanonicalLayout,
  findVacantGridSlots,
  GRID_COLUMNS,
  widgetsOverlap,
} from '../utils/layoutEngine';
import { loadPresetLayout, savePresetLayout, upgradeLegacyLayout } from '../features/customization/layoutService';
import { addWidget, availableWidgets, moveWidget, removeWidget, resizeWidget } from '../features/customization/layoutOps';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';

describe('Unified Adaptive Canvas — Authoritative Registry', () => {
  it('registers all 15 widget types with complete metadata and bounds', () => {
    const allTypes: WidgetType[] = [
      'welcome',
      'calendarCompact',
      'dailyPlan',
      'focus',
      'habits',
      'upNext',
      'weekly',
      'projectOverview',
      'habitConsistency',
      'schedule',
      'priorities',
      'academic',
      'stats',
      'xp',
      'quests',
    ];

    for (const type of allTypes) {
      const meta = WIDGET_REGISTRY[type];
      expect(meta).toBeDefined();
      expect(meta.title).toBeTruthy();
      expect(meta.description).toBeTruthy();
      expect(['Core', 'Schedule', 'Metrics', 'Future']).toContain(meta.category);
      expect(meta.minW).toBeGreaterThanOrEqual(1);
      expect(meta.maxW).toBeLessThanOrEqual(GRID_COLUMNS);
      expect(meta.minW).toBeLessThanOrEqual(meta.maxW);
      expect(meta.minH).toBeGreaterThanOrEqual(1);
      expect(meta.minH).toBeLessThanOrEqual(meta.maxH);
      expect(meta.defaultW).toBeGreaterThanOrEqual(meta.minW);
      expect(meta.defaultW).toBeLessThanOrEqual(meta.maxW);
      expect(meta.defaultH).toBeGreaterThanOrEqual(meta.minH);
      expect(meta.defaultH).toBeLessThanOrEqual(meta.maxH);
      expect(typeof meta.removable).toBe('boolean');
      expect(typeof meta.isFunctional).toBe('boolean');
    }
  });

  it('marks core and metrics widgets as functional, and future modules as non-functional', () => {
    const functionalTypes: WidgetType[] = [
      'welcome',
      'calendarCompact',
      'dailyPlan',
      'focus',
      'habits',
      'upNext',
      'weekly',
      'projectOverview',
      'habitConsistency',
    ];

    for (const type of functionalTypes) {
      expect(WIDGET_REGISTRY[type].isFunctional).toBe(true);
    }

    const futureTypes: WidgetType[] = ['academic', 'stats', 'xp', 'quests'];
    for (const type of futureTypes) {
      expect(WIDGET_REGISTRY[type].isFunctional).toBe(false);
    }
  });
});

describe('Unified Adaptive Canvas — Preset Default Layouts', () => {
  const presetKeys: PresetKey[] = ['minimal', 'balanced', 'academic', 'analyst', 'rpg'];

  it('provides distinct, non-overlapping default grid coordinates for every preset', () => {
    for (const key of presetKeys) {
      const widgets = defaultWidgets(key);
      expect(widgets.length).toBeGreaterThanOrEqual(3);

      for (const widget of widgets) {
        expect(widget.grid).toBeDefined();
        expect(widget.grid!.x).toBeGreaterThanOrEqual(0);
        expect(widget.grid!.y).toBeGreaterThanOrEqual(0);
        expect(widget.grid!.x + widget.grid!.w).toBeLessThanOrEqual(GRID_COLUMNS);
        expect(widget.grid!.w).toBeGreaterThanOrEqual(1);
        expect(widget.grid!.h).toBeGreaterThanOrEqual(1);
      }

      // Verify no overlap among default widgets in the preset
      for (let i = 0; i < widgets.length; i++) {
        for (let j = i + 1; j < widgets.length; j++) {
          const overlap = widgetsOverlap(widgets[i].grid!, widgets[j].grid!);
          expect(overlap).toBe(false);
        }
      }
    }
  });

  it('includes dailyPlan in all presets and preserves fresh copies', () => {
    for (const key of presetKeys) {
      const first = defaultWidgets(key);
      const second = defaultWidgets(key);
      expect(first).not.toBe(second);
      expect(first.some((w) => w.type === 'dailyPlan')).toBe(true);
    }
  });
});

describe('Unified Adaptive Canvas — Legacy Layout Upgrade Adapter', () => {
  it('automatically upgrades legacy layouts missing dailyPlan or calendarCompact', () => {
    const legacySaved: WidgetConfig[] = [
      { id: 'weekly', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 6, h: 5 }, options: { customOption: 'preserved' } },
    ];

    const upgraded = upgradeLegacyLayout(legacySaved, 'balanced');
    expect(upgraded.some((w) => w.type === 'dailyPlan')).toBe(true);
    expect(upgraded.some((w) => w.type === 'calendarCompact')).toBe(true);
    expect(upgraded.some((w) => w.type === 'weekly')).toBe(true);

    // Existing customized options must be preserved
    const weekly = upgraded.find((w) => w.type === 'weekly');
    expect(weekly?.options?.customOption).toBe('preserved');

    // No overlaps in upgraded layout
    for (let i = 0; i < upgraded.length; i++) {
      for (let j = i + 1; j < upgraded.length; j++) {
        expect(widgetsOverlap(upgraded[i].grid!, upgraded[j].grid!)).toBe(false);
      }
    }
  });

  it('leaves modern canvas layouts untouched without injecting duplicate core cards', () => {
    const modern: WidgetConfig[] = [
      { id: 'dailyPlan', type: 'dailyPlan', size: 'lg', grid: { x: 0, y: 0, w: 12, h: 8 }, options: {} },
      { id: 'weekly', type: 'weekly', size: 'md', grid: { x: 0, y: 8, w: 6, h: 5 }, options: {} },
    ];

    const result = upgradeLegacyLayout(modern, 'balanced');
    expect(result.filter((w) => w.type === 'dailyPlan')).toHaveLength(1);
    expect(result.find((w) => w.type === 'calendarCompact')).toBeUndefined();
  });
});

describe('Unified Adaptive Canvas — Whitespace Preservation and Vacant Slot Discovery', () => {
  it('preserves intentional vertical whitespace when widgets do not collide', () => {
    const spacedLayout: WidgetConfig[] = [
      { id: 'w1', type: 'welcome', size: 'lg', grid: { x: 0, y: 0, w: 12, h: 3 }, options: {} },
      // Intentionally positioned with an intentional gap at y: 6
      { id: 'w2', type: 'weekly', size: 'md', grid: { x: 0, y: 6, w: 6, h: 5 }, options: { customPosition: true } },
    ];

    const canonical = deriveCanonicalLayout(spacedLayout);
    const w2 = canonical.find((w) => w.id === 'w2');
    expect(w2?.grid?.y).toBe(6);
  });

  it('discovers unoccupied vacant grid slots within the layout vertical extent for insertion targets', () => {
    const widgets: WidgetConfig[] = [
      { id: 'w1', type: 'welcome', size: 'md', grid: { x: 0, y: 0, w: 6, h: 4 }, options: {} },
      // Right half (x: 6..12, y: 0..4) is completely empty!
      { id: 'w2', type: 'dailyPlan', size: 'lg', grid: { x: 0, y: 4, w: 12, h: 8 }, options: {} },
    ];

    const slots = findVacantGridSlots(widgets, 12, 4, 3, 2);
    expect(slots.length).toBeGreaterThan(0);
    // The slot should be located in the right-hand column gap
    const rightSlot = slots.find((s) => s.x >= 6 && s.y === 0);
    expect(rightSlot).toBeDefined();
    expect(rightSlot!.w).toBeGreaterThanOrEqual(4);
    expect(rightSlot!.h).toBeGreaterThanOrEqual(3);
  });
});

describe('Unified Adaptive Canvas — Operations on All Dashboard Cards', () => {
  it('supports moving, resizing, removing, and restoring core widgets alongside metrics', () => {
    let ws = defaultWidgets('balanced');

    // 1. Move dailyPlan up
    const initialIndex = ws.findIndex((w) => w.type === 'dailyPlan');
    ws = moveWidget(ws, 'dailyPlan', -1);
    expect(ws.findIndex((w) => w.type === 'dailyPlan')).toBe(initialIndex - 1);

    // 2. Resize weekly to lg (w: 12) and calendarCompact to lg (clamped to maxW: 6)
    ws = resizeWidget(ws, 'weekly', 'lg');
    const weekly = ws.find((w) => w.type === 'weekly');
    expect(weekly?.size).toBe('lg');
    expect(weekly?.grid?.w).toBe(12);

    ws = resizeWidget(ws, 'calendarCompact', 'lg');
    const calendar = ws.find((w) => w.type === 'calendarCompact');
    expect(calendar?.size).toBe('lg');
    expect(calendar?.grid?.w).toBe(6);

    // 3. Remove upNext
    ws = removeWidget(ws, 'upNext');
    expect(ws.some((w) => w.type === 'upNext')).toBe(false);

    // 4. availableWidgets now includes upNext for restoration
    const available = availableWidgets(ws);
    expect(available).toContain('upNext');

    // 5. Re-add upNext
    ws = addWidget(ws, 'upNext');
    expect(ws.some((w) => w.type === 'upNext')).toBe(true);
  });
});

describe('Unified Adaptive Canvas — Layout Versioning & Intentional Removal Retention', () => {
  it('detects unversioned legacy layout, upgrades once, stamps version 2, and preserves intentional core removals on reload', async () => {
    const db = new AppDB(`unified-versioning-${Math.random()}`);
    const { layouts } = createRepositories(db);

    // 1. Manually persist an unversioned legacy layout (version is undefined) containing only weekly
    await db.layouts.put({
      id: 'preset:minimal',
      name: 'Minimal',
      presetKey: 'minimal',
      widgets: [
        { id: 'weekly', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 6, h: 5 }, options: {} },
      ],
      updatedAt: Date.now() - 10000,
    } as never);

    // Verify raw record is unversioned
    const rawBefore = await db.layouts.get('preset:minimal');
    expect(rawBefore?.version).toBeUndefined();

    // 2. Load layout: should trigger one-time upgrade and stamp version: 2
    const upgraded = await loadPresetLayout(layouts, 'minimal');
    expect(upgraded.some((w) => w.type === 'dailyPlan')).toBe(true);

    const rawAfterUpgrade = await db.layouts.get('preset:minimal');
    expect(rawAfterUpgrade?.version).toBe(2);

    // 3. User intentionally removes BOTH dailyPlan and calendarCompact from this modern v2 layout
    const customized = upgraded.filter((w) => w.type !== 'dailyPlan' && w.type !== 'calendarCompact');
    expect(customized.some((w) => w.type === 'dailyPlan')).toBe(false);
    expect(customized.some((w) => w.type === 'calendarCompact')).toBe(false);

    // Save the customized layout
    await savePresetLayout(layouts, 'minimal', customized);

    const rawCustomized = await db.layouts.get('preset:minimal');
    expect(rawCustomized?.version).toBe(2);

    // 4. Reload the layout: because version is 2, it MUST NOT restore dailyPlan or calendarCompact!
    const reloaded = await loadPresetLayout(layouts, 'minimal');
    expect(reloaded.some((w) => w.type === 'dailyPlan')).toBe(false);
    expect(reloaded.some((w) => w.type === 'calendarCompact')).toBe(false);
    expect(reloaded.some((w) => w.type === 'weekly')).toBe(true);
  });

  it('keeps preset layouts completely independent across customizations', async () => {
    const db = new AppDB(`preset-independence-${Math.random()}`);
    const { layouts } = createRepositories(db);

    // Load and customize 'minimal' by keeping only focus
    const minimalWidgets = (await loadPresetLayout(layouts, 'minimal')).filter((w) => w.type === 'focus');
    await savePresetLayout(layouts, 'minimal', minimalWidgets);

    // Balanced preset should remain untouched and have its full defaults
    const balancedWidgets = await loadPresetLayout(layouts, 'balanced');
    expect(balancedWidgets.some((w) => w.type === 'dailyPlan')).toBe(true);
    expect(balancedWidgets.some((w) => w.type === 'calendarCompact')).toBe(true);

    // Minimal remains only focus
    const reloadedMinimal = await loadPresetLayout(layouts, 'minimal');
    expect(reloadedMinimal).toHaveLength(1);
    expect(reloadedMinimal[0].type).toBe('focus');
  });
});
