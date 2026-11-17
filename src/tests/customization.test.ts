import { describe, expect, it } from 'vitest';
import { AppDB } from '../data/db';
import { createRepositories } from '../data/repositories/dexie';
import { defaultWidgets } from '../data/presets';
import type { WidgetConfig } from '../data/schemas';
import { addWidget, availableWidgets, moveWidget, removeWidget, resizeWidget, setWidgetOption } from '../features/customization/layoutOps';
import { loadPresetLayout, resetPresetLayout, saveCustomLayout, savePresetLayout } from '../features/customization/layoutService';
import { deriveDisplayLayout, widgetsOverlap } from '../utils/layoutEngine';

describe('widget operations', () => {
  it('adds, removes, moves, resizes and configures without mutating the input', () => {
    const base = defaultWidgets('minimal');
    const snapshot = JSON.stringify(base);
    let ws = addWidget(base, 'weekly');
    expect(ws.at(-1)?.type).toBe('weekly');
    expect(addWidget(ws, 'weekly')).toHaveLength(ws.length);
    ws = moveWidget(ws, 'weekly', -1);
    expect(ws.at(-2)?.type).toBe('weekly');
    expect(moveWidget(ws, 'welcome', -1)[0].type).toBe('welcome');
    ws = resizeWidget(ws, 'weekly', 'lg');
    ws = setWidgetOption(ws, 'weekly', 'metric', 'tasks');
    expect(ws.find((w) => w.id === 'weekly')).toMatchObject({ size: 'lg', options: { metric: 'tasks' } });
    expect(removeWidget(ws, 'weekly').some((w) => w.id === 'weekly')).toBe(false);
    expect(availableWidgets(base)).not.toEqual(expect.arrayContaining(['xp', 'quests']));
    expect(availableWidgets(base)).toEqual(expect.arrayContaining(['projectOverview', 'habitConsistency', 'weekly']));
    expect(JSON.stringify(base)).toBe(snapshot);
  });

  it('supports adding, moving, resizing, and removing new Phase A widgets', () => {
    let ws = defaultWidgets('minimal');
    ws = addWidget(ws, 'projectOverview');
    ws = addWidget(ws, 'habitConsistency');
    expect(ws.some((w) => w.type === 'projectOverview')).toBe(true);
    expect(ws.some((w) => w.type === 'habitConsistency')).toBe(true);
    // Duplicate additions are idempotent
    expect(addWidget(ws, 'projectOverview')).toHaveLength(ws.length);

    // Resizing
    ws = resizeWidget(ws, 'projectOverview', 'lg');
    expect(ws.find((w) => w.id === 'projectOverview')?.size).toBe('lg');
    ws = resizeWidget(ws, 'habitConsistency', 'sm');
    expect(ws.find((w) => w.id === 'habitConsistency')?.size).toBe('sm');

    // Reordering
    const initialIndex = ws.findIndex((w) => w.id === 'habitConsistency');
    ws = moveWidget(ws, 'habitConsistency', -1);
    expect(ws.findIndex((w) => w.id === 'habitConsistency')).toBe(initialIndex - 1);

    // Removal
    ws = removeWidget(ws, 'projectOverview');
    expect(ws.some((w) => w.type === 'projectOverview')).toBe(false);
    ws = removeWidget(ws, 'habitConsistency');
    expect(ws.some((w) => w.type === 'habitConsistency')).toBe(false);
  });
});

describe('per-preset layouts', () => {
  it('keeps each preset layout separate and restores defaults', async () => {
    const { layouts } = createRepositories(new AppDB(`layouts-${Math.random()}`));
    await savePresetLayout(layouts, 'minimal', removeWidget(defaultWidgets('minimal'), 'habits'));
    expect((await loadPresetLayout(layouts, 'minimal')).some((w) => w.id === 'habits')).toBe(false);
    expect(await loadPresetLayout(layouts, 'rpg')).toEqual(defaultWidgets('rpg')); // untouched by minimal's edit
    await resetPresetLayout(layouts, 'minimal');
    expect(await loadPresetLayout(layouts, 'minimal')).toEqual(defaultWidgets('minimal'));
  });
  it('switching preset does not delete task records and saves personal layouts', async () => {
    const repos = createRepositories(new AppDB(`switch-${Math.random()}`));
    await repos.tasks.create({ title: 'Keep me' });
    await repos.preferences.save({ preset: 'rpg' });
    await repos.preferences.save({ preset: 'analyst' });
    expect(await repos.tasks.list()).toHaveLength(1);
    await saveCustomLayout(repos.layouts, 'Exam week', defaultWidgets('academic'));
    expect((await repos.layouts.listCustom()).map((l) => l.name)).toEqual(['Exam week']);
  });
});

describe('Phase 2A Final Integration — Standard Size Selection and Boundary Constraints', () => {
  it('removes customDimensions when selecting Medium after custom width', () => {
    const original: WidgetConfig = {
      id: 'w1',
      type: 'projectOverview',
      size: 'sm',
      grid: { x: 0, y: 0, w: 8, h: 5 },
      options: { customDimensions: true, metric: 'tasks' },
    };
    const ws = [original];
    const resized = resizeWidget(ws, 'w1', 'md');

    expect(resized[0].size).toBe('md');
    expect(resized[0].grid!.w).toBe(6);
    expect(resized[0].grid!.h).toBe(5);
    expect(resized[0].options.customDimensions).toBeUndefined();
    expect(resized[0].options.metric).toBe('tasks');
    // Pure function: original object not mutated
    expect(original.options.customDimensions).toBe(true);
    expect(original.size).toBe('sm');
  });

  it('removes customDimensions when selecting Large after custom height', () => {
    const original: WidgetConfig = {
      id: 'w1',
      type: 'weekly',
      size: 'md',
      grid: { x: 0, y: 0, w: 6, h: 8 },
      options: { customDimensions: true, customPosition: true },
    };
    const ws = [original];
    const resized = resizeWidget(ws, 'w1', 'lg');

    expect(resized[0].size).toBe('lg');
    expect(resized[0].grid!.w).toBe(12);
    expect(resized[0].grid!.h).toBe(6);
    expect(resized[0].options.customDimensions).toBeUndefined();
    expect(resized[0].options.customPosition).toBe(true);
  });

  it('preserves unrelated widget options during size selection', () => {
    const ws: WidgetConfig[] = [
      {
        id: 'w1',
        type: 'weekly',
        size: 'sm',
        grid: { x: 0, y: 0, w: 4, h: 4 },
        options: { customDimensions: true, customPosition: true, filterTag: 'work', alertThreshold: 5 },
      },
    ];
    const resized = resizeWidget(ws, 'w1', 'md');
    expect(resized[0].options).toEqual({
      customPosition: true,
      filterTag: 'work',
      alertThreshold: 5,
    });
  });

  it('clamps X to 0 when selecting Large near the right boundary', () => {
    const ws: WidgetConfig[] = [
      {
        id: 'w1',
        type: 'projectOverview',
        size: 'sm',
        grid: { x: 8, y: 0, w: 4, h: 5 },
        options: {},
      },
    ];
    const resized = resizeWidget(ws, 'w1', 'lg');
    const w1 = resized[0];

    expect(w1.size).toBe('lg');
    expect(w1.grid!.w).toBe(12);
    expect(w1.grid!.x).toBe(0);
    expect(w1.grid!.y).toBe(0);
    expect(w1.grid!.x + w1.grid!.w).toBeLessThanOrEqual(12);
  });

  it('clamps X to 6 when selecting Medium near the right boundary', () => {
    const ws: WidgetConfig[] = [
      {
        id: 'w1',
        type: 'habitConsistency',
        size: 'sm',
        grid: { x: 8, y: 0, w: 4, h: 4 },
        options: {},
      },
    ];
    const resized = resizeWidget(ws, 'w1', 'md');
    const w1 = resized[0];

    expect(w1.size).toBe('md');
    expect(w1.grid!.w).toBe(6);
    expect(w1.grid!.x).toBe(6);
    expect(w1.grid!.y).toBe(0);
    expect(w1.grid!.x + w1.grid!.w).toBeLessThanOrEqual(12);
  });

  it('reorders mixed positioned and unpositioned widgets correctly', () => {
    const ws: WidgetConfig[] = [
      { id: 'w1', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 6, h: 4 }, options: {} },
      { id: 'w2', type: 'projectOverview', size: 'md', options: {} }, // unpositioned
    ];
    // Move unpositioned w2 up
    const reordered = moveWidget(ws, 'w2', -1);

    expect(reordered[0].id).toBe('w2');
    expect(reordered[1].id).toBe('w1');
    expect(reordered[0].grid).toBeDefined();
    expect(reordered[1].grid).toBeDefined();

    // Visual order: w2 is at (0, 0) and w1 is at (6, 0)
    expect(reordered[0].grid!.x).toBe(0);
    expect(reordered[0].grid!.y).toBe(0);
    expect(reordered[1].grid!.x).toBe(6);
    expect(reordered[1].grid!.y).toBe(0);
    expect(widgetsOverlap(reordered[0].grid!, reordered[1].grid!)).toBe(false);
  });

  it('reorders immediately after adding a widget and preserves intended visual order in display layout', () => {
    // 1. Existing widget has canonical grid coordinates
    const initial: WidgetConfig[] = [
      { id: 'weekly', type: 'weekly', size: 'md', grid: { x: 0, y: 0, w: 6, h: 4 }, options: {} },
    ];

    // 2. User adds a new widget without coordinates
    const added = addWidget(initial, 'projectOverview');
    expect(added.find((w) => w.id === 'projectOverview')?.grid).toBeUndefined();

    // 3. User immediately uses Up to reorder
    const moved = moveWidget(added, 'projectOverview', -1);
    expect(moved[0].id).toBe('projectOverview');
    expect(moved[1].id).toBe('weekly');

    // 4. Layout is normalized and displayed
    const display = deriveDisplayLayout(moved, 12);
    expect(display[0].id).toBe('projectOverview');
    expect(display[1].id).toBe('weekly');
    expect(display[0].grid!.x).toBe(0);
    expect(display[0].grid!.y).toBe(0);
    expect(display[1].grid!.x).toBe(6);
    expect(display[1].grid!.y).toBe(0);
    expect(widgetsOverlap(display[0].grid!, display[1].grid!)).toBe(false);
  });

  it('guarantees no widget overlap or grid overflow after compound size and move operations', () => {
    let ws: WidgetConfig[] = [
      { id: 'a', type: 'weekly', size: 'sm', grid: { x: 0, y: 0, w: 4, h: 4 }, options: {} },
      { id: 'b', type: 'projectOverview', size: 'sm', grid: { x: 4, y: 0, w: 4, h: 4 }, options: {} },
      { id: 'c', type: 'habitConsistency', size: 'sm', grid: { x: 8, y: 0, w: 4, h: 4 }, options: {} },
    ];

    // Resize 'c' near right boundary to Large
    ws = resizeWidget(ws, 'c', 'lg');
    // Move 'c' to top
    ws = moveWidget(ws, 'c', -1);
    ws = moveWidget(ws, 'c', -1);

    // Verify all widgets stay within bounds and do not overlap
    for (const w of ws) {
      expect(w.grid!.x).toBeGreaterThanOrEqual(0);
      expect(w.grid!.y).toBeGreaterThanOrEqual(0);
      expect(w.grid!.x + w.grid!.w).toBeLessThanOrEqual(12);
    }
    for (let i = 0; i < ws.length; i++) {
      for (let j = i + 1; j < ws.length; j++) {
        expect(widgetsOverlap(ws[i].grid!, ws[j].grid!)).toBe(false);
      }
    }
  });
});
